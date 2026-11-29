import Anthropic from "@anthropic-ai/sdk";

import {
  attribute,
  chunkPath,
  followUpRef,
  EDUCATOR_NAME,
  UNKNOWN_SPEAKER,
  MAX_CHUNK_BYTES,
  missingChunks,
  REPORT_SCHEMA,
  sanitizeMarks,
  sanitizeReport,
  sanitizeSegments,
  seqFromPath,
  shortName,
  simpleReport,
  stripLastNames,
  transcriptText,
  TRANSCRIPTION_TASK_REF,
  validClientId,
  type Line,
  type Participant,
  type ReportStatus,
  type Segment,
  type SpeakerMark,
  type TalkReport
} from "@/lib/group-talk";
import { getSurveyData } from "@/lib/practice-survey-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { syncRefTask } from "@/lib/team-tasks-repo";

/** Causerie de groupe enregistrée sur la borne (table `group_talks`, compartiment privé `causeries`). La tablette
 *  envoie d'abord la causerie (« debut »), puis chaque morceau d'audio (5 s), puis « fin » avec le texte en direct et
 *  les « Qui parle ? ». Le rapport se fait ensuite : transcription de l'audio si OPENAI_API_KEY existe, sinon le texte
 *  en direct ; rapport structuré par Claude si ANTHROPIC_API_KEY existe, sinon rapport simple. Audio supprimé dès que
 *  le rapport est fait (Loi 25). Règles pures : group-talk.ts. */

const BUCKET = "causeries";
const MODEL = "claude-sonnet-5-5";

function db() {
  return getSupabaseAdminClient() as any;
}

export interface GroupTalk {
  id: string;
  activityId: string;
  activityDate: string | null;
  groupLabel: string;
  startedAt: string | null;
  endedAt: string | null;
  durationSeconds: number | null;
  status: ReportStatus;
  reportError: string | null;
  transcript: string | null;
  transcriptSource: "audio" | "direct" | "manuel" | null;
  report: TalkReport | null;
  reportBy: string | null;
  reportAt: string | null;
  audioKept: boolean;
  audioChunks: number;
  participants: Participant[];
  retained: number[];
  recordedBy: string | null;
}

const toTalk = (r: any): GroupTalk => ({
  id: r.id,
  activityId: r.activity_id,
  activityDate: r.activity_date ? String(r.activity_date).slice(0, 10) : null,
  groupLabel: r.group_label || "Pratique",
  startedAt: r.started_at,
  endedAt: r.ended_at,
  durationSeconds: r.duration_seconds,
  status: r.report_status,
  reportError: r.report_error ?? null,
  transcript: r.transcript ?? null,
  transcriptSource: r.transcript_source ?? null,
  report: r.report ?? null,
  reportBy: r.report_by ?? null,
  reportAt: r.report_at ?? null,
  audioKept: !r.audio_deleted_at && Number(r.audio_chunks) > 0,
  audioChunks: Number(r.audio_chunks) || 0,
  participants: Array.isArray(r.participants) ? r.participants : [],
  retained: Array.isArray(r.retained) ? r.retained : [],
  recordedBy: r.recorded_by ?? null
});

export const canTranscribe = () => Boolean(process.env.OPENAI_API_KEY?.trim());
export const canStructure = () => Boolean(process.env.ANTHROPIC_API_KEY?.trim());

/* ── Lecture ───────────────────────────────────────────────────────── */

export async function getTalksForActivity(activityId: string): Promise<GroupTalk[]> {
  const { data } = await db().from("group_talks").select("*").eq("activity_id", activityId).order("started_at", { ascending: true });
  return ((data ?? []) as any[]).map(toTalk);
}

export async function getTalk(id: string): Promise<GroupTalk | null> {
  const { data } = await db().from("group_talks").select("*").eq("id", id).maybeSingle();
  return data ? toTalk(data) : null;
}

/** L'historique : les causeries les plus récentes, d'un groupe ou de tous, et la liste des groupes. */
export async function getTalkHistory(opts: { group?: string | null; limit?: number } = {}): Promise<{ talks: GroupTalk[]; groups: { label: string; count: number; last: string | null }[] }> {
  const { data } = await db().from("group_talks").select("*").order("started_at", { ascending: false }).limit(opts.limit ?? 300);
  const all = ((data ?? []) as any[]).map(toTalk);
  const per = new Map<string, { label: string; count: number; last: string | null }>();
  for (const t of all) {
    const g = per.get(t.groupLabel) ?? { label: t.groupLabel, count: 0, last: null };
    g.count++;
    if (!g.last || (t.activityDate ?? "") > g.last) g.last = t.activityDate;
    per.set(t.groupLabel, g);
  }
  return { talks: opts.group ? all.filter((t) => t.groupLabel === opts.group) : all, groups: [...per.values()].sort((a, b) => a.label.localeCompare(b.label, "fr")) };
}

/** Ce que la borne affiche : l'état de chaque causerie déjà reçue (par identifiant de la tablette). */
export async function getKioskTalkStatus(activityId: string): Promise<{ clientId: string; status: ReportStatus }[]> {
  const { data } = await db().from("group_talks").select("client_id, report_status").eq("activity_id", activityId);
  return ((data ?? []) as any[]).map((r) => ({ clientId: r.client_id, status: r.report_status }));
}

/* ── Réception depuis la tablette ──────────────────────────────────── */

async function roster(activityId: string) {
  const data = await getSurveyData(activityId);
  if (!data) return null;
  const people = data.roster.map((p) => ({ id: p.registrationId, first: p.firstName, last: p.lastName, name: shortName(p.firstName, p.lastName) }));
  return { data, people };
}

async function findByClient(activityId: string, clientId: string) {
  const { data } = await db().from("group_talks").select("*").eq("client_id", clientId).maybeSingle();
  if (data && data.activity_id !== activityId) throw new Error("Causerie d'une autre pratique");
  return data as any | null;
}

/** « debut » : crée la causerie une seule fois (renvoyer le même client_id rend la même). */
export async function startTalk(activityId: string, clientId: string, meta: { startedAt?: unknown; mimeType?: unknown; by?: string }): Promise<{ id: string }> {
  if (!validClientId(clientId)) throw new Error("Identifiant de la tablette invalide");
  const existing = await findByClient(activityId, clientId);
  if (existing) return { id: existing.id };
  const ctx = await roster(activityId);
  if (!ctx) throw new Error("Pratique introuvable");
  const started = typeof meta.startedAt === "string" && !Number.isNaN(Date.parse(meta.startedAt)) ? new Date(meta.startedAt).toISOString() : new Date().toISOString();
  const row = {
    activity_id: activityId,
    client_id: clientId,
    activity_date: String(ctx.data.activity.activity_date).slice(0, 10),
    group_label: ctx.data.label.replace(/^Filles\s+/i, "").trim() || "Pratique",
    started_at: started,
    mime_type: typeof meta.mimeType === "string" ? meta.mimeType.slice(0, 80) : null,
    participants: ctx.people.map((p) => ({ id: p.id, name: p.name })),
    recorded_by: meta.by ?? "Borne",
    report_status: "envoi"
  };
  const { data, error } = await db().from("group_talks").insert(row).select("id").single();
  if (error) {
    // Deux envois en même temps : l'autre a gagné, on rend la même causerie.
    if (/duplicate/i.test(error.message)) {
      const again = await findByClient(activityId, clientId);
      if (again) return { id: again.id };
    }
    throw new Error(error.message);
  }
  return { id: data.id };
}

/** Un morceau d'audio : écrit (ou réécrit) à sa place, jamais en double. */
export async function putChunk(activityId: string, clientId: string, seq: number, bytes: ArrayBuffer, mime: string | null): Promise<{ ok: true; ignored?: boolean }> {
  if (!Number.isInteger(seq) || seq < 0 || seq > 5000) throw new Error("Numéro de morceau invalide");
  if (bytes.byteLength > MAX_CHUNK_BYTES) throw new Error("Morceau trop gros");
  const talk = await findByClient(activityId, clientId);
  if (!talk) throw new Error("Causerie inconnue : envoie d'abord le début");
  // Rapport déjà fait et audio supprimé : on ne garde pas un morceau qui arriverait en retard.
  if (talk.audio_deleted_at) return { ok: true, ignored: true };
  const { error } = await db()
    .storage.from(BUCKET)
    .upload(chunkPath(talk.id, seq), Buffer.from(bytes), { upsert: true, contentType: (mime || talk.mime_type || "application/octet-stream").split(";")[0] });
  if (error) throw new Error(error.message);
  return { ok: true };
}

async function storedChunks(talkId: string): Promise<{ seq: number; size: number }[]> {
  const { data, error } = await db().storage.from(BUCKET).list(talkId, { limit: 5000, sortBy: { column: "name", order: "asc" } });
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map((o) => ({ seq: seqFromPath(o.name), size: Number(o.metadata?.size) || 0 })).filter((o): o is { seq: number; size: number } => o.seq != null);
}

/** « fin » : tous les morceaux sont-ils là ? Sinon la tablette renvoie ceux qui manquent. */
export async function finishTalk(
  activityId: string,
  clientId: string,
  body: { endedAt?: unknown; durationSeconds?: unknown; chunks?: unknown; segments?: unknown; marks?: unknown }
): Promise<{ id: string; missing: number[]; alreadyDone: boolean }> {
  const talk = await findByClient(activityId, clientId);
  if (!talk) throw new Error("Causerie inconnue : envoie d'abord le début");
  if (talk.report_status !== "envoi") return { id: talk.id, missing: [], alreadyDone: true };
  const expected = Math.max(0, Math.min(5000, Math.round(Number(body.chunks) || 0)));
  const stored = await storedChunks(talk.id);
  const missing = missingChunks(expected, stored.map((s) => s.seq));
  if (missing.length) return { id: talk.id, missing, alreadyDone: false };
  const allowed = new Set(((talk.participants ?? []) as Participant[]).map((p) => p.id));
  const ended = typeof body.endedAt === "string" && !Number.isNaN(Date.parse(body.endedAt)) ? new Date(body.endedAt).toISOString() : new Date().toISOString();
  const { error } = await db()
    .from("group_talks")
    .update({
      ended_at: ended,
      duration_seconds: Math.max(0, Math.round(Number(body.durationSeconds) || 0)),
      audio_chunks: expected,
      audio_bytes: stored.reduce((s, c) => s + c.size, 0),
      live_segments: sanitizeSegments(body.segments),
      speaker_marks: sanitizeMarks(body.marks, allowed),
      report_status: "en_attente",
      updated_at: new Date().toISOString()
    })
    .eq("id", talk.id)
    .eq("report_status", "envoi");
  if (error) throw new Error(error.message);
  return { id: talk.id, missing: [], alreadyDone: false };
}

/* ── Transcription et rapport ──────────────────────────────────────── */

async function audioOf(talk: any): Promise<Buffer | null> {
  const parts: Buffer[] = [];
  for (let i = 0; i < Number(talk.audio_chunks); i++) {
    const { data, error } = await db().storage.from(BUCKET).download(chunkPath(talk.id, i));
    if (error || !data) return null;
    parts.push(Buffer.from(await data.arrayBuffer()));
  }
  return parts.length ? Buffer.concat(parts) : null;
}

/** Transcription de l'audio (OpenAI whisper-1, avec les temps de chaque phrase pour savoir qui parlait). */
async function transcribe(talk: any): Promise<Segment[] | null> {
  if (!canTranscribe()) return null;
  const audio = await audioOf(talk);
  if (!audio) return null;
  const mime = String(talk.mime_type || "audio/webm").split(";")[0];
  const ext = mime.includes("mp4") || mime.includes("m4a") || mime.includes("aac") ? "mp4" : mime.includes("ogg") ? "ogg" : "webm";
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(audio)], { type: mime }), `causerie.${ext}`);
  form.append("model", "whisper-1");
  form.append("language", "fr");
  form.append("response_format", "verbose_json");
  form.append("prompt", "Causerie de fin de pratique de soccer entre un éducateur et des filles de 7 à 14 ans, au Québec.");
  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, body: form });
  if (!res.ok) throw new Error(`Transcription refusée (${res.status}) : ${(await res.text()).slice(0, 200)}`);
  const json = (await res.json()) as { text?: string; segments?: { start: number; text: string }[] };
  const segs = (json.segments ?? []).map((s) => ({ t: Math.round(Number(s.start) * 1000), text: String(s.text ?? "").trim() })).filter((s) => s.text);
  return segs.length ? segs : json.text?.trim() ? [{ t: 0, text: json.text.trim() }] : [];
}

const SYSTEM = `Tu fais le rapport d'une causerie de fin de pratique de soccer de l'académie New Valkyria (filles de 7 à 14 ans, au Québec).
L'éducateur demande aux filles ce qu'elles aiment, ce qu'elles voudraient faire de plus, ce qui les dérange.
Le texte vient d'une transcription automatique : il peut contenir des erreurs. N'invente rien, ne garde que ce qui a été dit.
Écris en français québécois simple, phrases courtes, sans émoji.
- who : exactement un nom de la liste des filles (prénom + initiale), ou « Le groupe » si plusieurs filles, ou « Une fille » si on ne sait pas. Jamais un nom de famille.
- summary : 2 ou 3 phrases : l'ambiance et ce qui ressort.
- ideas : chaque idée ou proposition d'une fille (qui, l'idée).
- improvements : ce qu'elles aimeraient améliorer ou changer, pourquoi (leur raison, vide si elles n'en ont pas donné), et qui l'a demandé.
- decisions : ce qui a été décidé pendant la causerie, ou les suites concrètes à donner (followUp : quoi faire, par qui si c'est dit).`;

async function structure(lines: Line[], names: string[]): Promise<TalkReport | null> {
  if (!canStructure() || !lines.length) return null;
  const client = new Anthropic();
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: REPORT_SCHEMA as unknown as Record<string, unknown> } },
    system: SYSTEM,
    messages: [{ role: "user", content: [{ type: "text", text: `Filles de la causerie : ${names.join(", ") || "(aucune liste)"}\n\nTranscription (qui parle : touché par l'éducateur sur la tablette) :\n${transcriptText(lines).slice(0, 60000)}` }] }]
  });
  if (response.stop_reason === "refusal") return null;
  const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  return sanitizeReport(JSON.parse(text), names);
}

async function deleteAudio(talk: any) {
  const n = Number(talk.audio_chunks) || 0;
  const stored = await storedChunks(talk.id).catch(() => []);
  const paths = [...new Set([...stored.map((s) => s.seq), ...Array.from({ length: n }, (_, i) => i)])].map((i) => chunkPath(talk.id, i));
  for (let i = 0; i < paths.length; i += 100) await db().storage.from(BUCKET).remove(paths.slice(i, i + 100));
  await db().from("group_talks").update({ audio_deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", talk.id);
}

async function syncTranscriptionTask(missingText: boolean) {
  const missing = [!canTranscribe() ? "OPENAI_API_KEY (transcription de l'audio, modèle whisper-1)" : null, !canStructure() ? "ANTHROPIC_API_KEY (rapport structuré par Claude)" : null].filter(Boolean);
  if (!missing.length) {
    await syncRefTask(TRANSCRIPTION_TASK_REF, { title: "Causeries : ajouter les clés de transcription", done: true, doneNote: "Clés présentes" }).catch(() => {});
    return;
  }
  if (!missingText && canTranscribe()) return;
  await syncRefTask(TRANSCRIPTION_TASK_REF, {
    title: `Causeries : ajouter ${missing.length > 1 ? "les clés OPENAI_API_KEY et ANTHROPIC_API_KEY" : missing[0]?.split(" ")[0]} dans Vercel`,
    details:
      `La borne enregistre chaque causerie de groupe. Sans réseau au terrain, le texte en direct de l'iPad ne marche souvent pas : il faut transcrire l'audio. ` +
      `Ajouter dans Vercel (Settings › Environment Variables, Production) : ${missing.join(" ; ")}. ` +
      `OPENAI_API_KEY se crée sur platform.openai.com (API keys), environ 0,006 $ US la minute d'audio (5 min aux 2 semaines par groupe = quelques sous). ` +
      `Puis redéployer : les causeries « En attente de la transcription » se refont avec le bouton « Refaire le rapport » (Coaching › Causeries).`
  }).catch(() => {});
}

/** Fait (ou refait) le rapport d'une causerie. Appelé après « fin » (en arrière-plan) et par le bouton de l'admin. */
export async function buildReport(talkId: string, opts: { force?: boolean } = {}): Promise<GroupTalk | null> {
  const { data: talk } = await db().from("group_talks").select("*").eq("id", talkId).maybeSingle();
  if (!talk) return null;
  if (talk.report_status === "envoi") return toTalk(talk);
  if (talk.report_status === "pret" && !opts.force) return toTalk(talk);
  const participants = (talk.participants ?? []) as Participant[];
  const names = new Map(participants.map((p) => [p.id, p.name] as const));
  const marks = (talk.speaker_marks ?? []) as SpeakerMark[];
  const ctx = await roster(talk.activity_id).catch(() => null);
  const people = ctx?.people.map((p) => ({ first: p.first, last: p.last })) ?? [];
  try {
    let lines: Line[] = [];
    let source: "audio" | "direct" | "manuel" | null = null;
    if (talk.transcript_source === "manuel" && talk.transcript?.trim()) {
      // Texte corrigé à la main par JP : chaque ligne « Prénom I. : texte ».
      lines = String(talk.transcript)
        .split("\n")
        .map((raw): Line => {
          const m = raw.match(/^\s*([^:]{1,40})\s*:\s*(.+)$/);
          if (!m) return { who: UNKNOWN_SPEAKER, id: null, text: raw.trim() };
          const who = m[1].trim();
          return { who, id: who === EDUCATOR_NAME ? "educateur" : participants.find((p) => p.name === who)?.id ?? null, text: m[2].trim() };
        })
        .filter((l) => l.text);
      source = "manuel";
    }
    if (!lines.length && !talk.audio_deleted_at) {
      const segs = await transcribe(talk);
      if (segs?.length) {
        lines = attribute(segs, marks, names);
        source = "audio";
      }
    }
    if (!lines.length) {
      const live = (talk.live_segments ?? []) as Segment[];
      if (live.length) {
        lines = attribute(live, marks, names);
        source = "direct";
      }
    }
    if (!lines.length) {
      await db().from("group_talks").update({ report_status: "sans_texte", report_error: null, updated_at: new Date().toISOString() }).eq("id", talkId);
      await syncTranscriptionTask(true);
      return getTalk(talkId);
    }
    lines = lines.map((l) => ({ ...l, text: stripLastNames(l.text, people) }));
    let report: TalkReport | null = null;
    let by = "simple";
    try {
      report = await structure(lines, participants.map((p) => p.name));
      if (report) by = "claude";
    } catch (error) {
      console.error("[group-talk] rapport", error instanceof Error ? error.message : error);
    }
    report ??= simpleReport(lines);
    const now = new Date().toISOString();
    await db()
      .from("group_talks")
      .update({ transcript: transcriptText(lines), transcript_source: source, report, report_by: by, report_status: "pret", report_error: null, report_at: now, updated_at: now })
      .eq("id", talkId);
    // Le rapport est fait : la voix des filles ne reste pas (Loi 25), seul le texte est gardé.
    if (!talk.audio_deleted_at && Number(talk.audio_chunks) > 0) await deleteAudio(talk);
    await syncTranscriptionTask(false);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[group-talk]", message);
    await db().from("group_talks").update({ report_status: "erreur", report_error: message.slice(0, 500), updated_at: new Date().toISOString() }).eq("id", talkId);
  }
  return getTalk(talkId);
}

/* ── Actions de JP ─────────────────────────────────────────────────── */

/** Une suite à donner retenue par JP devient une tâche (team_tasks) ; la retirer coche la tâche. */
export async function setFollowUpRetained(talkId: string, index: number, retained: boolean): Promise<GroupTalk | null> {
  const talk = await getTalk(talkId);
  const d = talk?.report?.decisions?.[index];
  if (!talk || !d) throw new Error("Suite introuvable");
  const ref = followUpRef(talkId, index);
  if (retained) {
    await syncRefTask(ref, {
      title: `Causerie ${talk.groupLabel} : ${d.decision.replace(/^Demande : /, "")}`.slice(0, 200),
      details: `Décision de la causerie du ${talk.activityDate ?? ""} (${talk.groupLabel}) : ${d.decision}${d.followUp ? `\nSuite : ${d.followUp}` : ""}\nRapport : https://www.newvalkyria.com/admin/coaching/causeries?groupe=${encodeURIComponent(talk.groupLabel)}`
    });
  } else {
    await syncRefTask(ref, { title: d.decision, done: true, doneNote: "Retirée des suites de la causerie" });
  }
  const next = retained ? [...new Set([...talk.retained, index])] : talk.retained.filter((i) => i !== index);
  await db().from("group_talks").update({ retained: next.sort((a, b) => a - b), updated_at: new Date().toISOString() }).eq("id", talkId);
  return getTalk(talkId);
}

/** JP corrige le texte (« Prénom I. : … » une ligne par personne) : le rapport se refait à partir de ce texte. */
export async function setManualTranscript(talkId: string, text: string): Promise<GroupTalk | null> {
  const clean = text.slice(0, 60000).trim();
  if (!clean) throw new Error("Texte vide");
  await db().from("group_talks").update({ transcript: clean, transcript_source: "manuel", report_status: "en_attente", updated_at: new Date().toISOString() }).eq("id", talkId).neq("report_status", "envoi");
  return buildReport(talkId, { force: true });
}

export async function deleteTalk(talkId: string): Promise<void> {
  const { data: talk } = await db().from("group_talks").select("*").eq("id", talkId).maybeSingle();
  if (!talk) return;
  await deleteAudio(talk).catch(() => {});
  await db().from("group_talks").delete().eq("id", talkId);
}

export async function removeAudio(talkId: string): Promise<GroupTalk | null> {
  const { data: talk } = await db().from("group_talks").select("*").eq("id", talkId).maybeSingle();
  if (!talk) return null;
  await deleteAudio(talk);
  return getTalk(talkId);
}

export const talkKeys = () => ({ transcription: canTranscribe(), report: canStructure() });

