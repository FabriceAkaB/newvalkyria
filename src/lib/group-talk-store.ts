"use client";

import type { Segment, SpeakerMark } from "@/lib/group-talk";

/** La causerie gardée sur la tablette (IndexedDB) : l'audio en morceaux de 5 s, le texte en direct et les « Qui
 *  parle ? ». Tout reste sur l'iPad tant que le serveur n'a pas tout confirmé, même si la page est rechargée ou
 *  l'iPad sans réseau ; puis l'envoi reprend tout seul, morceau par morceau, sans doublon (identifiant de la tablette). */

export interface LocalTalk {
  clientId: string;
  activityId: string;
  startedAt: string;
  mimeType: string;
  /** Nombre de morceaux enregistrés. */
  chunks: number;
  endedAt: string | null;
  durationSeconds: number;
  segments: Segment[];
  marks: SpeakerMark[];
  /** Le serveur a reçu le début. */
  metaSent: boolean;
  /** Morceaux confirmés par le serveur. */
  sentSeqs: number[];
  /** Le serveur a tout reçu (« fin » acceptée) : les morceaux sont effacés de la tablette. */
  finished: boolean;
  /** La page a été rechargée ou fermée pendant l'enregistrement : la causerie s'arrête au dernier morceau gardé. */
  interrupted: boolean;
  updatedAt: number;
}

const DB_NAME = "nv-causeries";
const TALKS = "talks";
const CHUNKS = "chunks";

let opening: Promise<IDBDatabase> | null = null;
function openDb(): Promise<IDBDatabase> {
  if (opening) return opening;
  opening = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(TALKS)) db.createObjectStore(TALKS, { keyPath: "clientId" });
      if (!db.objectStoreNames.contains(CHUNKS)) db.createObjectStore(CHUNKS, { keyPath: "key" }).createIndex("clientId", "clientId");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      opening = null;
      reject(req.error);
    };
  });
  return opening;
}

function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return openDb().then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        const tx = db.transaction(store, mode);
        let result: T | undefined;
        const req = fn(tx.objectStore(store));
        if (req) req.onsuccess = () => (result = req.result);
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      })
  );
}

export const newClientId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);

export async function saveTalk(talk: LocalTalk): Promise<void> {
  await run(TALKS, "readwrite", (s) => s.put({ ...talk, updatedAt: Date.now() }));
}

/** Met à jour seulement certains champs, dans une seule transaction : l'enregistrement (morceaux, texte) et l'envoi
 *  (morceaux confirmés) écrivent la même causerie sans s'écraser. */
export async function patchTalk(clientId: string, patch: Partial<LocalTalk> | ((t: LocalTalk) => Partial<LocalTalk>)): Promise<LocalTalk | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TALKS, "readwrite");
    const store = tx.objectStore(TALKS);
    let out: LocalTalk | null = null;
    const req = store.get(clientId);
    req.onsuccess = () => {
      const cur = req.result as LocalTalk | undefined;
      if (!cur) return;
      out = { ...cur, ...(typeof patch === "function" ? patch(cur) : patch), updatedAt: Date.now() };
      store.put(out);
    };
    tx.oncomplete = () => resolve(out);
    tx.onerror = () => reject(tx.error);
  });
}

async function loadTalk(clientId: string): Promise<LocalTalk | null> {
  return ((await run(TALKS, "readonly", (s) => s.get(clientId))) as LocalTalk | undefined) ?? null;
}

export async function loadTalks(activityId: string): Promise<LocalTalk[]> {
  const all = ((await run<LocalTalk[]>(TALKS, "readonly", (s) => s.getAll() as IDBRequest<LocalTalk[]>)) ?? []) as LocalTalk[];
  return all.filter((t) => t.activityId === activityId).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

export async function saveChunk(clientId: string, seq: number, blob: Blob): Promise<void> {
  // Un ArrayBuffer plutôt qu'un Blob : plus sûr dans l'IndexedDB de Safari.
  const data = await blob.arrayBuffer();
  await run(CHUNKS, "readwrite", (s) => s.put({ key: `${clientId}:${seq}`, clientId, seq, data, type: blob.type }));
}

async function loadChunk(clientId: string, seq: number): Promise<{ data: ArrayBuffer; type: string } | null> {
  const row = (await run(CHUNKS, "readonly", (s) => s.get(`${clientId}:${seq}`))) as { data: ArrayBuffer; type: string } | undefined;
  return row ?? null;
}

async function deleteChunks(clientId: string, count: number): Promise<void> {
  await run(CHUNKS, "readwrite", (s) => {
    for (let i = 0; i < count; i++) s.delete(`${clientId}:${i}`);
  });
}

/** Les causeries de plus de 14 jours, déjà envoyées, disparaissent de la tablette. */
export async function pruneOld(): Promise<void> {
  const all = ((await run<LocalTalk[]>(TALKS, "readonly", (s) => s.getAll() as IDBRequest<LocalTalk[]>)) ?? []) as LocalTalk[];
  const old = all.filter((t) => t.finished && Date.now() - t.updatedAt > 14 * 86_400_000);
  if (old.length) await run(TALKS, "readwrite", (s) => old.forEach((t) => s.delete(t.clientId)));
}

export interface SyncTarget {
  endpoint: string;
  cle: string;
}

let syncing: Promise<void> | null = null;

/** Envoie tout ce qui reste sur la tablette pour cette pratique. Une seule fois à la fois ; s'arrête sans rien perdre
 *  dès qu'un envoi échoue (réseau coupé) et reprend au prochain appel. */
export function syncTalks(activityId: string, target: SyncTarget, onChange: (talks: LocalTalk[]) => void): Promise<void> {
  if (syncing) return syncing;
  syncing = (async () => {
    try {
      for (const talk of await loadTalks(activityId)) {
        if (talk.finished) continue;
        await syncOne(talk, target, async () => onChange(await loadTalks(activityId)));
      }
    } finally {
      syncing = null;
      onChange(await loadTalks(activityId).catch(() => []));
    }
  })();
  return syncing;
}

async function post(target: SyncTarget, body: Record<string, unknown>) {
  const res = await fetch(target.endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, cle: target.cle }) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Erreur ${res.status}`);
  return json;
}

async function syncOne(start: LocalTalk, target: SyncTarget, changed: () => Promise<void>) {
  if (typeof navigator !== "undefined" && !navigator.onLine) return;
  const id = start.clientId;
  if (!start.metaSent) {
    await post(target, { action: "debut", clientId: id, startedAt: start.startedAt, mimeType: start.mimeType });
    await patchTalk(id, { metaSent: true });
    await changed();
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    // Relire à chaque tour : l'enregistrement en cours ajoute des morceaux et du texte pendant l'envoi.
    let talk = await loadTalk(id);
    if (!talk) return;
    for (let seq = 0; seq < talk.chunks; seq++) {
      if (talk.sentSeqs.includes(seq)) continue;
      const chunk = await loadChunk(id, seq);
      if (!chunk) continue;
      const q = new URLSearchParams({ cle: target.cle, client: id, seq: String(seq) });
      const res = await fetch(`${target.endpoint}?${q}`, { method: "PUT", headers: { "content-type": chunk.type || talk.mimeType || "application/octet-stream" }, body: chunk.data });
      if (!res.ok) throw new Error(`Morceau ${seq} : erreur ${res.status}`);
      talk = (await patchTalk(id, (t) => ({ sentSeqs: [...new Set([...t.sentSeqs, seq])].sort((a, b) => a - b) }))) ?? talk;
      await changed();
    }
    if (!talk.endedAt) return;
    if (talk.sentSeqs.length < talk.chunks) continue;
    const res = await post(target, { action: "fin", clientId: id, endedAt: talk.endedAt, durationSeconds: talk.durationSeconds, chunks: talk.chunks, segments: talk.segments, marks: talk.marks });
    const missing: number[] = Array.isArray(res.missing) ? res.missing : [];
    if (!missing.length) {
      await patchTalk(id, { finished: true });
      await deleteChunks(id, talk.chunks);
      await changed();
      return;
    }
    // Le serveur n'a pas tout : on renvoie seulement ce qui manque.
    await patchTalk(id, (t) => ({ sentSeqs: t.sentSeqs.filter((x) => !missing.includes(x)) }));
  }
}

/** Le format d'audio que le navigateur sait enregistrer (Safari de l'iPad : mp4 ; Chrome : webm). */
export function pickMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  for (const m of ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/aac"]) if (MediaRecorder.isTypeSupported?.(m)) return m;
  return "";
}
