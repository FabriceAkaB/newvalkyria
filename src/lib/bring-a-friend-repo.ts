/** « Amène ton amie » : l'édition (app_settings « amene_ton_amie »), les pratiques ouvertes et leurs places, les
 *  familles à qui l'annoncer, les amies venues grâce au lien de parrainage et leurs points. Rien ne part sans la
 *  validation de JP : `validateEdition` programme alors un courriel par famille inscrite (Christine en copie). */

import { announcementEmail, FRIEND_KEY, friendPlaces, friendPointsNote, normalizeEditions, type FriendEdition } from "@/lib/bring-a-friend";
import { CLUB_ID } from "@/lib/club";
import { getRules } from "@/lib/player-points-repo";
import { findCode, getOrCreateReferralCode, normalizeEmail } from "@/lib/referrals-repo";
import { scheduleEmails } from "@/lib/scheduled-emails";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { inviteUrl } from "@/lib/trial-invite";
import { notForGirlsTrial } from "@/lib/trial-schedule";

const db = () => getSupabaseAdminClient() as any;
const CHRISTINE = "Christinedurand.2@hotmail.com";
const DAYS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
const weekday = (iso: string) => DAYS[new Date(`${iso.slice(0, 10)}T12:00:00Z`).getUTCDay()];
const hm = (t: unknown) => String(t ?? "").slice(0, 5);
const siteUrl = async () => (await import("@/lib/env")).env.publicSiteUrl;

export async function getEditions(): Promise<FriendEdition[]> {
  const { data } = await db().from("app_settings").select("value").eq("key", FRIEND_KEY).maybeSingle();
  return normalizeEditions(data?.value ?? null);
}

async function saveEditions(list: FriendEdition[]): Promise<void> {
  const { error } = await db().from("app_settings").upsert({ key: FRIEND_KEY, value: JSON.stringify(list), updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}

/** Réglage d'une édition (dates, places par groupe, pratiques fermées). Une édition validée ne change plus de dates. */
export async function saveEdition(n: number, patch: Partial<Pick<FriendEdition, "announce" | "from" | "to" | "maxPerGroup" | "closedIds">>): Promise<FriendEdition> {
  const list = await getEditions();
  const cur = list.find((e) => e.n === n);
  if (!cur) throw new Error("Édition introuvable");
  if (cur.validatedAt && (patch.announce || patch.from || patch.to)) throw new Error("L'annonce est déjà programmée : les dates ne changent plus.");
  const next = normalizeEditions(list.map((e) => (e.n === n ? { ...e, ...patch } : e)));
  await saveEditions(next);
  return next.find((e) => e.n === n)!;
}

async function activeSeasonId(): Promise<string | null> {
  const { data } = await db().from("seasons").select("id").eq("is_active", true).maybeSingle();
  return data?.id ?? null;
}

export interface FriendPractice {
  id: string;
  date: string;
  start: string;
  title: string;
  location: string | null;
  maxPlaces: number | null;
  registered: number;
  places: number;
  known: boolean;
  open: boolean;
}

/** Les pratiques de filles de l'Académie pendant la semaine, et les places d'amies de chacune. */
export async function editionPractices(e: FriendEdition): Promise<FriendPractice[]> {
  const seasonId = await activeSeasonId();
  const [{ data: acts }, { data: slots }, { data: regs }] = await Promise.all([
    db().from("coach_activities").select("id, activity_date, start_time, title, category, activity_type, location, organization, mcs_cancelled").gte("activity_date", e.from).lte("activity_date", e.to).order("activity_date").order("start_time"),
    seasonId ? db().from("time_slot_templates").select("id, day, start_time, max_places, active").eq("season_id", seasonId) : { data: [] },
    seasonId ? db().from("registrations").select("time_slot_template_id").eq("season_id", seasonId).eq("status", "paid").eq("is_trial", false) : { data: [] }
  ]);
  const taken = new Map<string, number>();
  for (const r of (regs ?? []) as any[]) if (r.time_slot_template_id) taken.set(r.time_slot_template_id, (taken.get(r.time_slot_template_id) ?? 0) + 1);
  return ((acts ?? []) as any[])
    .filter((a) => !a.mcs_cancelled && /pratique/i.test(String(a.activity_type ?? "")) && !notForGirlsTrial({ title: String(a.title ?? ""), type: String(a.activity_type ?? ""), organization: a.organization }))
    .map((a) => {
      const date = String(a.activity_date).slice(0, 10);
      // Plusieurs plages au même jour et à la même heure = un seul groupe sur le terrain : on additionne.
      const same = ((slots ?? []) as any[]).filter((s) => s.active !== false && s.max_places !== null && s.day === weekday(date) && hm(s.start_time) === hm(a.start_time));
      const maxPlaces = same.length ? same.reduce((t, s) => t + Number(s.max_places), 0) : null;
      const registered = same.reduce((t, s) => t + (taken.get(s.id) ?? 0), 0);
      const p = friendPlaces({ maxPerGroup: e.maxPerGroup, maxPlaces, registered });
      return { id: a.id, date, start: hm(a.start_time), title: String(a.title ?? a.category ?? "Pratique"), location: a.location ?? null, maxPlaces, registered, places: p.places, known: p.known, open: p.places > 0 && !e.closedIds.includes(a.id) };
    });
}

export interface FriendFamily {
  email: string;
  parentName: string;
  girls: string[];
  registrationIds: string[];
  code: string | null;
}

/** Les familles inscrites à la saison (payée, pas un essai) : une ligne par courriel de parent. */
export async function editionAudience(): Promise<FriendFamily[]> {
  const seasonId = await activeSeasonId();
  if (!seasonId) return [];
  const { data } = await db().from("registrations").select("id, parent_name, parent_email, player_first_name").eq("season_id", seasonId).eq("status", "paid").eq("is_trial", false);
  const byEmail = new Map<string, FriendFamily>();
  for (const r of (data ?? []) as any[]) {
    const email = normalizeEmail(r.parent_email);
    if (!email) continue;
    const f = byEmail.get(email) ?? { email, parentName: String(r.parent_name ?? "").trim(), girls: [], registrationIds: [], code: null };
    const first = String(r.player_first_name ?? "").trim();
    if (first && !f.girls.includes(first)) f.girls.push(first);
    f.registrationIds.push(r.id);
    byEmail.set(email, f);
  }
  const { data: codes } = await db().from("referral_codes").select("code, family_email").in("family_email", [...byEmail.keys()]);
  for (const c of (codes ?? []) as any[]) {
    const f = byEmail.get(normalizeEmail(c.family_email));
    if (f) f.code = c.code;
  }
  return [...byEmail.values()].sort((a, b) => a.parentName.localeCompare(b.parentName, "fr"));
}

const firstNameOf = (parentName: string) => parentName.trim().split(/\s+/)[0] ?? "";

/** L'annonce telle qu'elle partira pour une famille (le lien est celui de sa famille, créé à la validation). */
export async function previewAnnouncement(n: number): Promise<{ subject: string; text: string; families: number; sample: string | null }> {
  const [list, audience, rules] = await Promise.all([getEditions(), editionAudience(), getRules()]);
  const e = list.find((x) => x.n === n);
  if (!e) throw new Error("Édition introuvable");
  const f = audience[0];
  const url = inviteUrl(await siteUrl(), f?.code ?? "VOTRECODE");
  const m = announcementEmail({ edition: e, parentFirstName: f ? firstNameOf(f.parentName) : "", girls: f?.girls ?? ["votre fille"], inviteUrl: url, points: { essai: rules.amieEssai, inscrite: rules.amieInscrite } });
  return { subject: m.subject, text: m.text, families: audience.length, sample: f ? f.parentName : null };
}

/** JP valide : un courriel par famille inscrite, programmé le jour de l'annonce à 8 h (Christine en copie de chacun). */
export async function validateEdition(n: number, by: string): Promise<{ scheduled: number; sendAt: string }> {
  const list = await getEditions();
  const e = list.find((x) => x.n === n);
  if (!e) throw new Error("Édition introuvable");
  if (e.validatedAt) throw new Error("Cette annonce est déjà programmée.");
  const [audience, rules, site] = await Promise.all([editionAudience(), getRules(), siteUrl()]);
  if (!audience.length) throw new Error("Aucune famille inscrite à qui l'annoncer.");
  const at = new Date(`${e.announce}T08:00:00-05:00`);
  const sendAt = (at.getTime() > Date.now() ? at : new Date(Date.now() + 10 * 60_000)).toISOString();
  const rows = [];
  for (const f of audience) {
    const code = f.code ?? (await getOrCreateReferralCode(f.email, f.parentName)).code;
    const m = announcementEmail({ edition: e, parentFirstName: firstNameOf(f.parentName), girls: f.girls, inviteUrl: inviteUrl(site, code), points: { essai: rules.amieEssai, inscrite: rules.amieInscrite } });
    rows.push({ sendAt, to: f.email, cc: CHRISTINE, subject: m.subject, html: m.html, text: m.text, campaign: `Amène ton amie n°${n}`, parentName: f.parentName, playerName: f.girls.join(", "), ref: `amie:${n}:${f.email}` });
  }
  const scheduled = await scheduleEmails(rows);
  await saveEditions(list.map((x) => (x.n === n ? { ...x, validatedAt: new Date().toISOString(), validatedBy: by, scheduled } : x)));
  return { scheduled, sendAt };
}

export interface FriendVisit {
  registrationId: string;
  friend: string;
  friendFirst: string;
  createdAt: string;
  trialDate: string | null;
  signedUp: boolean;
  referrer: string;
  referrerGirlId: string | null;
  referrerGirl: string | null;
  pointsEssai: boolean;
  pointsInscrite: boolean;
}

/** Les amies venues par le lien de parrainage d'une famille, depuis l'annonce jusqu'à une semaine après l'édition. */
export async function editionFriends(e: FriendEdition): Promise<FriendVisit[]> {
  const until = new Date(`${e.to}T23:59:59-05:00`).getTime() + 7 * 86_400_000;
  const { data } = await db()
    .from("registrations")
    .select("id, player_first_name, player_last_name, created_at, trial_date, status, is_trial, acquisition_detail")
    .eq("acquisition_source", "parrainage")
    .gte("created_at", new Date(`${e.announce}T00:00:00-05:00`).toISOString())
    .lte("created_at", new Date(until).toISOString());
  const rows = (data ?? []) as any[];
  const codes = [...new Set(rows.map((r) => String(r.acquisition_detail ?? "").trim().toUpperCase()).filter(Boolean))];
  const families = new Map<string, { name: string; email: string }>();
  for (const c of codes) {
    const found = await findCode(c);
    if (found) families.set(c, { name: found.family_name ?? found.family_email, email: normalizeEmail(found.family_email) });
  }
  const audience = await editionAudience();
  const { data: given } = await db().from("player_points").select("note").eq("kind", "bonus").like("note", `Amène ton amie n°${e.n} :%`);
  const notes = new Set(((given ?? []) as any[]).map((g) => g.note));
  return rows.map((r) => {
    const fam = families.get(String(r.acquisition_detail ?? "").trim().toUpperCase());
    const ref = fam ? audience.find((a) => a.email === fam.email) : undefined;
    const friend = String(r.player_first_name ?? "").trim();
    return {
      registrationId: r.id,
      friend: [friend, String(r.player_last_name ?? "").trim().slice(0, 1)].filter(Boolean).join(" ") + (String(r.player_last_name ?? "").trim() ? "." : ""),
      friendFirst: friend,
      createdAt: String(r.created_at),
      trialDate: r.trial_date ? String(r.trial_date).slice(0, 10) : null,
      signedUp: r.status === "paid" && !r.is_trial,
      referrer: fam?.name ?? "Famille inconnue",
      referrerGirlId: ref?.registrationIds[0] ?? null,
      referrerGirl: ref?.girls[0] ?? null,
      pointsEssai: notes.has(friendPointsNote(e.n, friend, "essai")),
      pointsInscrite: notes.has(friendPointsNote(e.n, friend, "inscrite"))
    };
  });
}

/** Donne les points à la joueuse qui a amené son amie (une seule fois par étape). */
export async function awardFriendPoints(n: number, friendRegistrationId: string, step: "essai" | "inscrite"): Promise<number> {
  const e = (await getEditions()).find((x) => x.n === n);
  if (!e) throw new Error("Édition introuvable");
  const visit = (await editionFriends(e)).find((v) => v.registrationId === friendRegistrationId);
  if (!visit?.referrerGirlId) throw new Error("La joueuse qui l'a amenée n'est pas retrouvée.");
  if (step === "inscrite" && !visit.signedUp) throw new Error("Son amie n'est pas encore inscrite.");
  if ((step === "essai" && visit.pointsEssai) || (step === "inscrite" && visit.pointsInscrite)) return 0;
  const rules = await getRules();
  const points = step === "essai" ? rules.amieEssai : rules.amieInscrite;
  const { data: reg } = await db().from("registrations").select("player_id").eq("id", visit.referrerGirlId).maybeSingle();
  const { error } = await db()
    .from("player_points")
    .insert({ club_id: CLUB_ID, registration_id: visit.referrerGirlId, player_id: reg?.player_id ?? null, kind: "bonus", points, note: friendPointsNote(n, visit.friendFirst, step) });
  if (error) throw new Error(error.message);
  return points;
}
