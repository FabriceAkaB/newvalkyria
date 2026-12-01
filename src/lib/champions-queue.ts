"use client";

/** Gagnantes gardées sur la tablette (IndexedDB, photo comprise) tant que le serveur ne les a pas reçues : rien ne se
 *  perd hors réseau ni si la page est rechargée, et un renvoi ne publie jamais deux fois (`clientId`). */

export interface QueuedChampions {
  clientId: string;
  activityId: string;
  kind: string;
  title: string;
  points: number;
  ids: string[];
  names: string;
  photo: Blob | null;
  at: number;
  /** Refus du serveur à montrer (la fiche reste gardée pour être corrigée ou retirée). */
  error?: string | null;
}

const STORE = "attente";
let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("nv-championnes", 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "clientId" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      opening = null;
      reject(req.error);
    };
  });
  return opening;
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const putQueued = (q: QueuedChampions) => run("readwrite", (s) => s.put(q));
export const removeQueued = (clientId: string) => run("readwrite", (s) => s.delete(clientId));
export const listQueued = async (activityId: string) => ((await run("readonly", (s) => s.getAll())) as QueuedChampions[]).filter((q) => q.activityId === activityId).sort((a, b) => a.at - b.at);
export const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
