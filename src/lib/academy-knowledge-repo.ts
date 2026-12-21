import { randomUUID } from "node:crypto";

import { jpSection, knowledgeText, practicesSection, shareableSections, seasonSection, staticSections, type KnowledgeSection, type PracticeRow, type SeasonInfo } from "@/lib/academy-knowledge";
import { CLUB, CLUB_ID } from "@/lib/club";
import { getFamilyMaintenance } from "@/lib/family-maintenance-repo";
import { sectionOf } from "@/lib/family-maintenance";
import { KNOWLEDGE_KEY, knowledgeState, norm, readKnowledgeEntries, type KnowledgeEntry } from "@/lib/inbox-agent";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Lecture de la base de connaissances de l'académie (voir academy-knowledge.ts) et des ajouts de JP. */

function db() {
  return getSupabaseAdminClient() as any;
}

const PRACTICE_DAYS = 28;
const WEEKDAY_ORDER = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

export const todayIso = () => new Date().toLocaleDateString("en-CA", { timeZone: CLUB.timezone });

export async function getKnowledgeEntries(): Promise<KnowledgeEntry[]> {
  const { data } = await db().from("app_settings").select("value").eq("key", KNOWLEDGE_KEY).maybeSingle();
  return readKnowledgeEntries(data?.value ?? null);
}

async function writeEntries(entries: KnowledgeEntry[]): Promise<void> {
  const row = { club_id: CLUB_ID, key: KNOWLEDGE_KEY, value: JSON.stringify(entries), updated_at: new Date().toISOString() };
  const { data } = await db().from("app_settings").select("key").eq("key", KNOWLEDGE_KEY).maybeSingle();
  const { error } = data ? await db().from("app_settings").update(row).eq("key", KNOWLEDGE_KEY) : await db().from("app_settings").insert(row);
  if (error) throw new Error(error.message);
}

/** JP ajoute ou corrige une réponse (titre + réponse) ; sans id = nouvelle entrée. */
export async function saveKnowledgeEntry(input: { id?: string | null; title: string; answer: string; internal?: boolean }): Promise<KnowledgeEntry[]> {
  const title = input.title.trim().slice(0, 200);
  const answer = input.answer.trim().slice(0, 4000);
  if (!title || !answer) throw new Error("Il faut un titre et une réponse.");
  const entries = await getKnowledgeEntries();
  const now = new Date().toISOString();
  const state = knowledgeState(title, answer, input.internal ? "interne" : "actif");
  const i = input.id ? entries.findIndex((e) => e.id === input.id) : -1;
  if (i >= 0) entries[i] = { ...entries[i], title, answer, state, updatedAt: now };
  else entries.push({ id: randomUUID(), title, answer, state, updatedAt: now });
  await writeEntries(entries);
  return entries;
}

/** Une réponse envoyée par JP ou Christine à une question que l'agent ne savait pas répondre : proposée pour la boîte. */
export async function proposeKnowledgeEntry(input: { title: string; answer: string }): Promise<void> {
  const title = input.title.trim().slice(0, 200);
  const answer = input.answer.trim().slice(0, 4000);
  if (!title || answer.length < 20) return;
  const entries = await getKnowledgeEntries();
  if (entries.some((e) => norm(e.answer) === norm(answer)) || entries.filter((e) => e.state === "propose").length >= 30) return;
  entries.push({ id: randomUUID(), title, answer, updatedAt: new Date().toISOString(), state: "propose" });
  await writeEntries(entries);
}

export async function deleteKnowledgeEntry(id: string): Promise<KnowledgeEntry[]> {
  const entries = (await getKnowledgeEntries()).filter((e) => e.id !== id);
  await writeEntries(entries);
  return entries;
}

async function loadSeason(): Promise<SeasonInfo | null> {
  const { data: season } = await db().from("seasons").select("id, label, starts_on, ends_on").eq("is_active", true).order("starts_on", { ascending: false }).limit(1).maybeSingle();
  if (!season) return null;
  const [{ data: programs }, { data: slots }] = await Promise.all([
    db().from("programs").select("name, includes, invitation, active, display_order").eq("season_id", season.id).order("display_order"),
    db().from("time_slot_templates").select("day, start_time, end_time, location, active").eq("season_id", season.id)
  ]);
  const seen = new Set<string>();
  const slotRows = ((slots ?? []) as any[])
    .filter((s) => s.active !== false)
    .map((s) => ({ day: String(s.day ?? ""), start: s.start_time ?? null, end: s.end_time ?? null, location: s.location ?? null }))
    .filter((s) => {
      const k = `${s.day}|${s.start}|${s.end}|${s.location}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => WEEKDAY_ORDER.indexOf(a.day.toLowerCase()) - WEEKDAY_ORDER.indexOf(b.day.toLowerCase()) || String(a.start).localeCompare(String(b.start)));
  return {
    label: String(season.label ?? ""),
    startsOn: season.starts_on ? String(season.starts_on).slice(0, 10) : null,
    endsOn: season.ends_on ? String(season.ends_on).slice(0, 10) : null,
    programs: ((programs ?? []) as any[]).filter((p) => p.active !== false && !p.invitation).map((p) => ({ name: String(p.name), includes: Array.isArray(p.includes) ? p.includes.map(String) : [] })),
    slots: slotRows
  };
}

/** Pratiques de l'Académie à venir (organisation vide = Académie). Jamais une séance solo ou privée : elles portent le
 *  nom d'une enfant. */
async function loadPractices(today: string): Promise<PracticeRow[]> {
  const to = new Date(Date.parse(`${today}T12:00:00Z`) + PRACTICE_DAYS * 86_400_000).toISOString().slice(0, 10);
  const { data } = await db().from("coach_activities").select("activity_date, start_time, end_time, title, location, organization, activity_type, mcs_cancelled").gte("activity_date", today).lte("activity_date", to).is("organization", null);
  return ((data ?? []) as any[])
    .filter((a) => !/priv/i.test(String(a.activity_type ?? "")) && !/solo|priv/i.test(String(a.title ?? "")))
    .map((a) => ({ date: String(a.activity_date).slice(0, 10), start: a.start_time ?? null, end: a.end_time ?? null, title: String(a.title ?? "Pratique"), location: a.location ?? null, cancelled: a.mcs_cancelled === true }));
}

/** Toute la base, section par section. Une lecture qui échoue retire sa section (jamais un faux « rien de prévu »). */
export async function getAcademyKnowledge(): Promise<{ sections: KnowledgeSection[]; text: string; entries: KnowledgeEntry[] }> {
  const today = todayIso();
  const [season, practices, entries, maintenance] = await Promise.all([loadSeason().catch(() => null), loadPractices(today).catch(() => null), getKnowledgeEntries().catch(() => [] as KnowledgeEntry[]), getFamilyMaintenance().catch(() => null)]);
  const closed = [...(maintenance ?? [])].map((id) => sectionOf(id));
  const sections = shareableSections([
    ...staticSections(),
    seasonSection(season),
    practices ? practicesSection(practices, today, PRACTICE_DAYS) : null,
    closed.length ? { key: "maintenance", title: "Sections de l'espace famille en maintenance", source: "Réglage de l'espace famille", text: closed.map((s) => `${s.label} : ${s.message}`).join("\n") } : null,
    jpSection(entries)
  ].filter((s): s is KnowledgeSection => Boolean(s)));
  return { sections, text: knowledgeText(sections), entries };
}
