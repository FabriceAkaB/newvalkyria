import { playerKey } from "@/lib/acquisition-core";
import {
  ageOn,
  birthdayEmail,
  buildBirthdayMessage,
  dobOf,
  isBirthday,
  monthLabel,
  nextBirthday,
  plausibleDob,
  type BirthdayFacts,
  type BirthdayRelation
} from "@/lib/birthday-messages";
import { BULLETIN_PRESENCE_KEY } from "@/lib/bulletin-presence";
import { CLUB_ID } from "@/lib/club";
import { getResendClient } from "@/lib/resend";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Anniversaires des filles (JP, 17 déc. 2026) : un message pré-enregistré et pré-autorisé par fille connue de
 *  l'académie (saison filles, programmes à dates fixes de filles ; inscrites, venues à l'essai, anciennes ; jamais
 *  les garçons ni la saison démo), refait chaque matin avec ce qu'on sait d'elle, envoyé au parent le jour de sa fête
 *  entre 8 h et 20 h (cron horaire `mcs-robot`). Un texte modifié par JP est figé. */

const db = () => getSupabaseAdminClient() as any;
const TZ = "America/Toronto";

export const torontoDay = (d: Date = new Date()) => d.toLocaleDateString("en-CA", { timeZone: TZ });
const torontoHour = (d: Date = new Date()) => Number(d.toLocaleString("en-US", { timeZone: TZ, hour: "numeric", hour12: false })) % 24;

async function all(query: any): Promise<any[]> {
  const { data, error } = await query.limit(20000);
  if (error) throw new Error(error.message);
  return (data ?? []) as any[];
}

type Entry = {
  source: "saison" | "programme";
  id: string;
  key: string;
  first: string;
  last: string;
  dob: string | null;
  email: string;
  parentName: string | null;
  paid: boolean;
  current: boolean;
  trial: boolean;
  trialDate: string | null;
  group: string | null;
  seasonKey: string;
  createdAt: string;
};

export type Girl = {
  key: string;
  firstName: string;
  lastName: string;
  dob: string | null;
  email: string;
  parentName: string | null;
  relation: BirthdayRelation;
  facts: BirthdayFacts;
};

/** Toutes les filles connues, une fois chacune (prénom + nom, accents ignorés), avec ce qu'on sait d'elles. */
export async function collectGirls(today = torontoDay()): Promise<{ girls: Girl[]; missingDob: { name: string; relation: BirthdayRelation }[] }> {
  const [regs, seasons, programs, sprs, sps, players, children, attendance, activities, points, posts, segments, presenceSetting] = await Promise.all([
    all(db().from("registrations").select("id, season_id, program_id, parent_name, parent_email, player_first_name, player_last_name, player_dob, player_id, status, is_trial, trial_date, created_at")),
    all(db().from("seasons").select("id, is_active")),
    all(db().from("programs").select("id, name")),
    all(db().from("session_program_registrations").select("id, program_slug, parent_name, parent_email, player_first_name, player_last_name, player_dob, player_id, status, created_at")),
    all(db().from("session_programs").select("slug, name, gender, program_kind")),
    all(db().from("players").select("id, first_name, last_name, dob")),
    all(db().from("children").select("first_name, last_name, dob")),
    all(db().from("activity_player_attendance").select("activity_id, registration_id, status").in("status", ["present", "late", "left_early"])),
    all(db().from("coach_activities").select("id, activity_date, mcs_cancelled")),
    all(db().from("player_points").select("registration_id, post_id").not("post_id", "is", null)),
    all(db().from("champion_posts").select("id, hidden")),
    all(db().from("match_playtime_segments").select("activity_id, registration_id")),
    all(db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", BULLETIN_PRESENCE_KEY))
  ]);

  const activeSeason = new Set(seasons.filter((s) => s.is_active).map((s) => String(s.id)));
  const programName = new Map(programs.map((p) => [String(p.id), String(p.name)]));
  const girlPrograms = new Map(sps.filter((p) => p.gender === "filles").map((p) => [String(p.slug), p]));
  const playerDob = new Map(players.map((p) => [String(p.id), dobOf(p.dob)]));
  const childDob = new Map(children.filter((c) => c.dob).map((c) => [playerKey(c.first_name, c.last_name), dobOf(c.dob)]));
  const yearAgo = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;

  const entries: Entry[] = [];
  for (const r of regs) {
    if (r.season_id === "demo" || !r.player_first_name || !r.parent_email) continue;
    entries.push({
      source: "saison",
      id: String(r.id),
      key: playerKey(r.player_first_name, r.player_last_name),
      first: String(r.player_first_name).trim(),
      last: String(r.player_last_name ?? "").trim(),
      dob: dobOf(r.player_dob) ?? (r.player_id ? playerDob.get(String(r.player_id)) ?? null : null),
      email: String(r.parent_email).trim().toLowerCase(),
      parentName: r.parent_name ?? null,
      paid: r.status === "paid",
      current: r.status === "paid" && activeSeason.has(String(r.season_id)),
      trial: Boolean(r.is_trial || r.trial_date),
      trialDate: dobOf(r.trial_date),
      group: programName.get(String(r.program_id)) ?? null,
      seasonKey: `saison:${r.season_id}`,
      createdAt: String(r.created_at ?? "")
    });
  }
  for (const r of sprs) {
    const p = girlPrograms.get(String(r.program_slug));
    if (!p || !r.player_first_name || !r.parent_email) continue;
    const created = String(r.created_at ?? "").slice(0, 10);
    entries.push({
      source: "programme",
      id: String(r.id),
      key: playerKey(r.player_first_name, r.player_last_name),
      first: String(r.player_first_name).trim(),
      last: String(r.player_last_name ?? "").trim(),
      dob: dobOf(r.player_dob) ?? (r.player_id ? playerDob.get(String(r.player_id)) ?? null : null),
      email: String(r.parent_email).trim().toLowerCase(),
      parentName: r.parent_name ?? null,
      paid: r.status === "paid",
      current: r.status === "paid" && created >= yearAgo && p.program_kind !== "tournoi",
      trial: false,
      trialDate: null,
      group: p.program_kind === "tournoi" ? null : String(p.name),
      seasonKey: `programme:${r.program_slug}`,
      createdAt: String(r.created_at ?? "")
    });
  }

  // Présences, titres et matchs par inscription.
  const pastActivity = new Set(activities.filter((a) => !a.mcs_cancelled && String(a.activity_date ?? "").slice(0, 10) <= today).map((a) => String(a.id)));
  const shownPost = new Set(posts.filter((p) => !p.hidden).map((p) => String(p.id)));
  const practicesBy = new Map<string, Set<string>>();
  for (const a of attendance) {
    if (!pastActivity.has(String(a.activity_id))) continue;
    const set = practicesBy.get(String(a.registration_id)) ?? new Set<string>();
    set.add(String(a.activity_id));
    practicesBy.set(String(a.registration_id), set);
  }
  // Présence exacte lue dans MonClubSportif pour les bulletins (MCS fait foi) ; sinon les présences du site.
  const mcsPresent = new Map<string, number>();
  try {
    const rows = (JSON.parse(presenceSetting[0]?.value ?? "{}").rows ?? {}) as Record<string, { present?: number }>;
    for (const [k, v] of Object.entries(rows)) {
      const reg = k.split(":")[0];
      mcsPresent.set(reg, (mcsPresent.get(reg) ?? 0) + Number(v?.present ?? 0));
    }
  } catch {
    /* lecture impossible : les présences du site suffisent */
  }
  const titlesBy = new Map<string, number>();
  for (const p of points) if (shownPost.has(String(p.post_id))) titlesBy.set(String(p.registration_id), (titlesBy.get(String(p.registration_id)) ?? 0) + 1);
  const matchesBy = new Map<string, Set<string>>();
  for (const s of segments) {
    const set = matchesBy.get(String(s.registration_id)) ?? new Set<string>();
    set.add(String(s.activity_id));
    matchesBy.set(String(s.registration_id), set);
  }

  const byKey = new Map<string, Entry[]>();
  for (const e of entries) byKey.set(e.key, [...(byKey.get(e.key) ?? []), e]);

  const girls: Girl[] = [];
  const missingDob: { name: string; relation: BirthdayRelation }[] = [];
  for (const [key, list] of byKey) {
    // La fiche qui parle le mieux d'elle : inscription en cours, puis payée, puis la plus récente.
    const ranked = [...list].sort((a, b) => Number(b.current) - Number(a.current) || Number(b.paid) - Number(a.paid) || b.createdAt.localeCompare(a.createdAt));
    const main = ranked[0];
    const relation: BirthdayRelation = list.some((e) => e.current) ? "membre" : list.some((e) => e.paid) ? "ancienne" : list.some((e) => e.trial) ? "essai" : "contact";
    const dob = [main.dob, ...list.map((e) => e.dob), childDob.get(key) ?? null].find((d) => plausibleDob(d, today)) ?? null;
    const name = `${main.first} ${main.last}`.trim();
    if (!dob) {
      missingDob.push({ name, relation });
      continue;
    }
    const regIds = list.filter((e) => e.source === "saison").map((e) => e.id);
    const practices = new Set<string>();
    const matches = new Set<string>();
    let titles = 0;
    let mcs = 0;
    for (const id of regIds) {
      mcs += mcsPresent.get(id) ?? 0;
      for (const a of practicesBy.get(id) ?? []) practices.add(a);
      for (const a of matchesBy.get(id) ?? []) matches.add(a);
      titles += titlesBy.get(id) ?? 0;
    }
    const currentEntry = list.find((e) => e.current && e.group) ?? null;
    const trialEntry = list.filter((e) => e.trial && e.trialDate).sort((a, b) => String(b.trialDate).localeCompare(String(a.trialDate)))[0];
    girls.push({
      key,
      firstName: main.first,
      lastName: main.last,
      dob,
      email: main.email,
      parentName: main.parentName,
      relation,
      facts: {
        firstName: main.first,
        age: null,
        relation,
        group: currentEntry?.group ?? null,
        seasons: new Set(list.filter((e) => e.paid).map((e) => e.seasonKey)).size,
        practices: Math.max(mcs, practices.size),
        championTitles: titles,
        matches: matches.size,
        trialMonth: trialEntry ? monthLabel(trialEntry.trialDate) : null
      }
    });
  }
  return { girls, missingDob: missingDob.sort((a, b) => a.name.localeCompare(b.name, "fr")) };
}

/** Âge qu'elle aura à sa prochaine fête (le message dit l'âge du jour de la fête). */
function ageAtNext(dob: string, today: string): number | null {
  const age = ageOn(dob, nextBirthday(dob, today));
  return age >= 3 && age <= 20 ? age : null;
}

/** Crée le message des nouvelles filles et refait celui des autres avec les données du jour (sauf texte modifié par JP). */
export async function syncBirthdayMessages(opts: { today?: string } = {}): Promise<{ created: number; refreshed: number; total: number; missingDob: number }> {
  const today = opts.today ?? torontoDay();
  const { girls, missingDob } = await collectGirls(today);
  const existing = await all(db().from("birthday_messages").select("id, player_key, edited_at").eq("club_id", CLUB_ID));
  const byKey = new Map(existing.map((r) => [String(r.player_key), r]));
  let created = 0;
  let refreshed = 0;
  const now = new Date().toISOString();
  for (const g of girls) {
    const facts = { ...g.facts, age: ageAtNext(g.dob!, today) };
    const msg = buildBirthdayMessage(g.key, facts);
    const base = { first_name: g.firstName, last_name: g.lastName || null, dob: g.dob, parent_email: g.email, parent_name: g.parentName, relation: g.relation, facts, updated_at: now };
    const row = byKey.get(g.key);
    if (!row) {
      const { error } = await db().from("birthday_messages").insert({ club_id: CLUB_ID, player_key: g.key, ...base, subject: msg.subject, body: msg.body, personalized: msg.personalized, approved_at: now });
      if (error) throw new Error(error.message);
      created += 1;
    } else {
      const patch = row.edited_at ? base : { ...base, subject: msg.subject, body: msg.body, personalized: msg.personalized };
      const { error } = await db().from("birthday_messages").update(patch).eq("id", row.id);
      if (error) throw new Error(error.message);
      refreshed += 1;
    }
  }
  return { created, refreshed, total: girls.length, missingDob: missingDob.length };
}

/** Cron horaire : à 7 h, messages créés ou refaits ; de 8 h à 20 h, les fêtes du jour partent (une fois par année). */
export async function runBirthdays(opts: { now?: Date; dryRun?: boolean } = {}): Promise<{ synced?: unknown; due: number; sent: number; failed: number }> {
  const now = opts.now ?? new Date();
  const today = torontoDay(now);
  const hour = torontoHour(now);
  let synced: unknown;
  if (hour === 7) synced = await syncBirthdayMessages({ today });
  if (hour < 8 || hour >= 20) return { synced, due: 0, sent: 0, failed: 0 };
  const year = Number(today.slice(0, 4));
  const rows = await all(db().from("birthday_messages").select("*").eq("club_id", CLUB_ID).eq("paused", false));
  const due = rows.filter((r) => isBirthday(dobOf(r.dob)!, today) && r.last_sent_year !== year);
  let sent = 0;
  let failed = 0;
  for (const r of due) {
    if (opts.dryRun) continue;
    const dob = dobOf(r.dob)!;
    const age = ageOn(dob, today);
    const { html, text } = birthdayEmail({ parentName: r.parent_name, firstName: r.first_name, age: age >= 3 && age <= 20 ? age : null, body: r.body });
    const res = await getResendClient().emails.send({ to: r.parent_email, subject: r.subject, html, text } as never).catch((e: unknown) => ({ error: { message: e instanceof Error ? e.message : "erreur" } }));
    const err = (res as { error?: { message?: string } | null }).error;
    if (err) {
      failed += 1;
      await db().from("birthday_messages").update({ last_error: err.message ?? "erreur", updated_at: new Date().toISOString() }).eq("id", r.id);
    } else {
      sent += 1;
      await db().from("birthday_messages").update({ last_sent_year: year, last_sent_at: new Date().toISOString(), last_error: null }).eq("id", r.id);
    }
    await new Promise((ok) => setTimeout(ok, 1200));
  }
  return { synced, due: due.length, sent, failed };
}

export type BirthdayRow = {
  id: string;
  firstName: string;
  lastName: string | null;
  dob: string;
  next: string;
  ageNext: number | null;
  parentEmail: string;
  parentName: string | null;
  relation: BirthdayRelation;
  subject: string;
  body: string;
  personalized: boolean;
  edited: boolean;
  paused: boolean;
  sentThisYear: boolean;
  lastError: string | null;
};

export async function getBirthdayOverview(today = torontoDay()) {
  const rows = await all(db().from("birthday_messages").select("*").eq("club_id", CLUB_ID));
  const year = Number(today.slice(0, 4));
  const list: BirthdayRow[] = rows
    .map((r) => {
      const dob = dobOf(r.dob)!;
      const next = nextBirthday(dob, today);
      const ageNext = ageOn(dob, next);
      return {
        id: String(r.id),
        firstName: r.first_name,
        lastName: r.last_name,
        dob,
        next,
        ageNext: ageNext >= 3 && ageNext <= 20 ? ageNext : null,
        parentEmail: r.parent_email,
        parentName: r.parent_name,
        relation: r.relation,
        subject: r.subject,
        body: r.body,
        personalized: Boolean(r.personalized),
        edited: Boolean(r.edited_at),
        paused: Boolean(r.paused),
        sentThisYear: r.last_sent_year === year,
        lastError: r.last_error ?? null
      } satisfies BirthdayRow;
    })
    .sort((a, b) => a.next.localeCompare(b.next) || a.firstName.localeCompare(b.firstName, "fr"));
  const count = (rel: BirthdayRelation) => list.filter((r) => r.relation === rel).length;
  return {
    list,
    total: list.length,
    active: list.filter((r) => !r.paused).length,
    personalized: list.filter((r) => r.personalized).length,
    byRelation: { membre: count("membre"), ancienne: count("ancienne"), essai: count("essai"), contact: count("contact") }
  };
}

/** JP modifie le texte (il devient figé), le remet automatique, ou met le message en pause. */
export async function updateBirthdayMessage(id: string, patch: { subject?: string; body?: string; paused?: boolean; reset?: boolean }, by: string) {
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof patch.paused === "boolean") update.paused = patch.paused;
  if (patch.reset) {
    update.edited_at = null;
    update.edited_by = null;
  } else if (typeof patch.body === "string" || typeof patch.subject === "string") {
    const body = String(patch.body ?? "").trim();
    const subject = String(patch.subject ?? "").trim();
    if (typeof patch.body === "string" && body.length < 20) throw new Error("Le message est trop court.");
    if (body) update.body = body;
    if (subject) update.subject = subject;
    update.edited_at = new Date().toISOString();
    update.edited_by = by;
  }
  const { error } = await db().from("birthday_messages").update(update).eq("id", id).eq("club_id", CLUB_ID);
  if (error) throw new Error(error.message);
  if (patch.reset) await syncBirthdayMessages();
}
