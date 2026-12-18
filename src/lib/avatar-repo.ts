/** L'avatar client vivant : lit chaque source de la voix des parents et les inscriptions, recalcule l'avatar
 *  (avatar-core.ts) et le garde dans app_settings « avatar_client » avec un instantané par jour. Recalculé chaque
 *  matin par le cron `reseaux` (avant les scripts du jour) et à la lecture s'il a plus de 26 h. Lu par le brief des
 *  agents, le Scénariste, la veille, les Contacts du jour, la page des pubs et /admin/acquisition/avatar. */

import { CLUB_ID } from "@/lib/club";
import {
  avatarBrief,
  baselineOf,
  changesSince,
  computeAvatar,
  coverage,
  nameSet,
  pushSnapshot,
  snapshotOf,
  VOICE_FIELDS,
  type AvatarBrief,
  type AvatarSnapshot,
  type CoverageItem,
  type LiveAvatar,
  type VoiceInput
} from "@/lib/avatar-core";
import { readJson, writeJson } from "@/lib/content-machine-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

const db = () => getSupabaseAdminClient() as any;

export const AVATAR_KEY = "avatar_client";
const MAX_AGE_HOURS = 26;
const DAY_MS = 86_400_000;

export interface StoredAvatar {
  avatar: LiveAvatar;
  history: AvatarSnapshot[];
  /** Voix des 14 derniers jours, par source (pour « ce qui a changé »). */
  recent: { source: string; count: number }[];
}

const surveySource = (kind: string, title: string) =>
  kind === "bulletin" ? "Sondage du bulletin" : kind === "fin-saison" ? title : kind === "interet" ? "Sondages d'intérêt (projets, tournois, voyage)" : kind === "mi-saison" ? "Sondage de mi-saison" : "Autres sondages (matchs)";

/** Toutes les sources, lues en parallèle. Une source qui échoue est ignorée (l'avatar se calcule avec le reste). */
async function collect(now: Date) {
  const safe = <T,>(p: PromiseLike<{ data: T | null }>, dflt: T) => Promise.resolve(p).then((r) => r.data ?? dflt, () => dflt);
  const since90 = new Date(now.getTime() - 90 * DAY_MS).toISOString();
  const [seasons, surveys, reviews, ideas, inbox, spr, irritantRaw] = await Promise.all([
    safe<any[]>(db().from("seasons").select("id, is_active"), []),
    safe<any[]>(db().from("surveys").select("id, kind, title").eq("club_id", CLUB_ID), []),
    safe<any[]>(db().from("family_reviews").select("site_quote, body, created_at, parent_name, player_names").eq("club_id", CLUB_ID), []),
    safe<any[]>(db().from("idea_box").select("message, created_at, author_name, player_name, source").eq("club_id", CLUB_ID), []),
    safe<any[]>(db().from("inbox_messages").select("category, received_at, body_text, from_name, sender_kind").eq("club_id", CLUB_ID).eq("sender_kind", "famille").gte("received_at", since90), []),
    safe<any[]>(db().from("session_program_registrations").select("player_first_name, player_last_name, parent_name"), []),
    readJson<unknown>("voix_parents_solutions").catch(() => null)
  ]);
  const active = seasons.filter((s) => s.is_active).map((s) => s.id);
  const [regs, programs] = await Promise.all([
    safe<any[]>(db().from("registrations").select("player_first_name, player_last_name, parent_name, player_dob, city, status, season_id, program_id").limit(5000), []),
    safe<any[]>(db().from("programs").select("id, name"), [])
  ]);
  const programName = new Map(programs.map((p) => [p.id, p.name as string]));
  const surveyIds = surveys.map((s) => s.id);
  const responses = surveyIds.length
    ? await safe<any[]>(db().from("survey_responses").select("survey_id, answers, created_at, invite:survey_invites(parent_name, player_names)").in("survey_id", surveyIds).limit(5000), [])
    : [];

  // Les noms à retirer des citations : chaque fille et chaque parent connus.
  const names = nameSet(
    [
    ...regs.flatMap((r) => [r.player_first_name, r.player_last_name, r.parent_name]),
    ...spr.flatMap((r) => [r.player_first_name, r.player_last_name, r.parent_name]),
    ...responses.flatMap((r) => [r.invite?.parent_name, ...(Array.isArray(r.invite?.player_names) ? r.invite.player_names : [r.invite?.player_names])]),
    ...reviews.flatMap((r) => [r.parent_name, ...(Array.isArray(r.player_names) ? r.player_names : [r.player_names])]),
    ...ideas.flatMap((r) => [r.author_name, r.player_name]),
    ...inbox.map((m) => m.from_name)
    ],
    [...responses.flatMap((r) => Object.values(r.answers ?? {}).filter((v): v is string => typeof v === "string")), ...reviews.map((r) => String(r.site_quote ?? r.body ?? ""))]
  );

  const byId = new Map(surveys.map((s) => [s.id, s]));
  const voices: VoiceInput[] = [];
  const children: { kids: string | null; soccer: string | null }[] = [];
  for (const r of responses) {
    const s = byId.get(r.survey_id);
    if (!s) continue;
    const a = (r.answers ?? {}) as Record<string, unknown>;
    for (const field of VOICE_FIELDS) {
      const v = a[field];
      if (typeof v === "string" && v.trim().length >= 4) voices.push({ kind: "sondage", source: surveySource(s.kind, s.title), field, text: v.trim(), at: r.created_at });
    }
    if (typeof a.famille_enfants === "string" || typeof a.famille_soccer === "string") children.push({ kids: (a.famille_enfants as string) ?? null, soccer: (a.famille_soccer as string) ?? null });
  }
  for (const r of reviews) {
    const text = String(r.site_quote || r.body || "").trim();
    if (text) voices.push({ kind: "avis", source: "Avis des parents", field: "avis", text, at: r.created_at });
  }
  for (const i of ideas) {
    if (i.message) voices.push({ kind: "idee", source: i.source === "coach" ? "Boîte à idées (éducateurs)" : i.source === "joueuse" ? "Boîte à idées (joueuses)" : "Boîte à idées (parents)", field: "idee", text: String(i.message), at: i.created_at });
  }
  // Les courriels comptent dans les thèmes, mais on ne les cite jamais (texte privé, effacé après 120 jours).
  for (const m of inbox) if (m.body_text) voices.push({ kind: "courriel", source: "Courriels des familles", field: "courriel", text: String(m.body_text).slice(0, 1500), at: m.received_at, quotable: false });

  const { PARENT_IRRITANTS, readIrritantState, solutionsOf } = await import("@/lib/parent-irritants");
  const state = readIrritantState(irritantRaw?.value ?? null);
  const irritants = PARENT_IRRITANTS.map((i) => ({
    id: i.id,
    title: i.title,
    parents: i.parents,
    retained: solutionsOf(i, state).filter((s) => state.picks[s.id]?.choice === "oui").map((s) => s.text)
  }));

  const { getAcquisitionStats } = await import("@/lib/acquisition");
  const acq = await getAcquisitionStats().catch(() => null);
  const girls = regs
    .filter((r) => active.includes(r.season_id) && r.status === "paid")
    .map((r) => ({ dob: r.player_dob ? String(r.player_dob).slice(0, 10) : null, city: r.city ?? null, program: programName.get(r.program_id) ?? null }));

  const cutoff = now.getTime() - 14 * DAY_MS;
  const recentMap = new Map<string, number>();
  for (const v of voices) if (Date.parse(v.at) >= cutoff) recentMap.set(v.source, (recentMap.get(v.source) ?? 0) + 1);

  return {
    input: {
      now: now.toISOString(),
      girls,
      voices,
      children,
      channels: (acq?.channels ?? []).map((c) => ({ label: c.label, inscriptions: c.inscriptions, trials: c.trials, details: c.topDetails.map((d) => d.label) })),
      knownSourcePct: acq?.share.pct ?? null,
      inbox: inbox.map((m) => ({ category: m.category ?? null, at: m.received_at })),
      irritants,
      names
    },
    recent: [...recentMap.entries()].map(([source, count]) => ({ source, count })).sort((a, b) => b.count - a.count)
  };
}

/** Recalcule l'avatar et le garde (cron `reseaux` chaque matin, bouton « Recalculer maintenant »). */
export async function refreshAvatar(now = new Date()): Promise<StoredAvatar> {
  const [{ input, recent }, prev] = await Promise.all([collect(now), readJson<StoredAvatar>(AVATAR_KEY).catch(() => null)]);
  const avatar = computeAvatar(input);
  const history = pushSnapshot(prev?.value?.history ?? [], snapshotOf(avatar));
  const stored: StoredAvatar = { avatar, history, recent };
  await writeJson(AVATAR_KEY, stored);
  return stored;
}

/** L'avatar gardé ; recalculé s'il manque ou a plus de 26 h (jamais d'erreur : l'ancien reste si le calcul échoue). */
export async function getLiveAvatar(opts: { now?: Date; refreshIfOld?: boolean } = {}): Promise<StoredAvatar | null> {
  const now = opts.now ?? new Date();
  const saved = await readJson<StoredAvatar>(AVATAR_KEY).catch(() => null);
  const fresh = saved?.value?.avatar && now.getTime() - Date.parse(saved.value.avatar.computedAt) < MAX_AGE_HOURS * 3_600_000;
  if (fresh || opts.refreshIfOld === false) return saved?.value ?? null;
  return refreshAvatar(now).catch(() => saved?.value ?? null);
}

/** L'avatar résumé pour les agents et les scripts : vivant, sinon la fiche du 16 déc. (ICP). */
export async function getAvatarBrief(): Promise<AvatarBrief> {
  const [stored, { ICP }] = await Promise.all([getLiveAvatar().catch(() => null), import("@/lib/content-machine")]);
  return avatarBrief(stored?.avatar ?? null, ICP);
}

/** Le contenu des 30 prochains jours, les scripts du Scénariste des 14 derniers jours et la réserve des Fêtes. */
async function contentItems(now: Date): Promise<CoverageItem[]> {
  const today = now.toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const until = new Date(now.getTime() + 30 * DAY_MS).toISOString().slice(0, 10);
  const since = new Date(now.getTime() - 14 * DAY_MS).toISOString();
  const [{ data: plan }, { data: scripts }, holiday] = await Promise.all([
    db().from("jp_video_shoots").select("title, hook, message, angle, publish_on").eq("club_id", CLUB_ID).eq("account", "newvalkyria").gte("publish_on", today).lte("publish_on", until),
    db().from("jp_video_shoots").select("title, hook, message, angle, created_at").eq("club_id", CLUB_ID).eq("agent", "scenariste").gte("created_at", since),
    import("@/lib/content-holiday-shoots").then((m) => m.PIECE_SCRIPTS).catch(() => ({}) as Record<string, { alt: string[]; body: string }>)
  ]);
  const text = (r: any) => [r.angle, r.hook, r.title, r.message].filter(Boolean).join("\n");
  return [
    ...((plan ?? []) as any[]).map((r) => ({ title: r.hook || r.title, text: text(r), when: String(r.publish_on).slice(0, 10), kind: "Calendrier (30 jours)" })),
    ...((scripts ?? []) as any[]).map((r) => ({ title: r.hook || r.title, text: text(r), when: String(r.created_at).slice(0, 10), kind: "Scripts du Scénariste (14 jours)" })),
    ...Object.entries(holiday).map(([id, p]) => ({ title: p.alt?.[0] ?? id, text: [p.alt?.join("\n"), p.body].filter(Boolean).join("\n"), when: null, kind: "Réserve des Fêtes" }))
  ];
}

/** Tout ce que montre /admin/acquisition/avatar. */
export async function getAvatarPage(now = new Date()) {
  const stored = await getLiveAvatar({ now });
  if (!stored) return null;
  const items = await contentItems(now).catch(() => [] as CoverageItem[]);
  const { ICP } = await import("@/lib/content-machine");
  return {
    ...stored,
    changes: changesSince(stored.avatar, baselineOf(stored.history, stored.avatar.computedAt.slice(0, 10)), stored.recent),
    coverage: coverage(items, stored.avatar),
    items,
    brief: avatarBrief(stored.avatar, ICP)
  };
}
