import { randomBytes } from "node:crypto";

import { CLUB } from "@/lib/club";
import { env } from "@/lib/env";
import { PROGRESS_BUCKET } from "@/lib/progress-videos-repo";
import { getSlotsFor, PROGRAMS, type BirthYear, type ProgramCode } from "@/lib/season-2027";
import { SLOT_DB_ID } from "@/lib/season-2027-db-map";
import { fullGroupsForOffer, type OfferRegistration } from "@/lib/special-offers";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { offerablePrograms, offerPrice, practicesPassed, programPractices, trialOfferMessages } from "@/lib/trial-offer";

/** Offre d'après l'essai, côté base (voir trial-offer.ts). Saison filles seulement (table `registrations`). */

const db = () => getSupabaseAdminClient() as any;
const VIDEO_LINK_SECONDS = 7 * 86_400;
/** La place et le prix sont gardés 4 jours (le jour de l'envoi compris). */
const OFFER_DAYS = 3;

const todayIso = () => new Date().toLocaleDateString("en-CA", { timeZone: CLUB.timezone });
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const isYear = (x: unknown): x is BirthYear => x === "2017" || x === "2016" || x === "2015" || x === "2014-2013";

/** Fin de journée à Montréal (23 h 59) en ISO, heure d'été ou d'hiver. */
function endOfDayMontreal(iso: string): string {
  const probe = new Date(`${iso}T12:00:00Z`);
  const tz = new Intl.DateTimeFormat("en-US", { timeZone: CLUB.timezone, timeZoneName: "shortOffset" }).formatToParts(probe).find((p) => p.type === "timeZoneName")?.value ?? "GMT-5";
  const h = Number(tz.replace("GMT", "") || -5);
  return `${iso}T23:59:00${h < 0 ? "-" : "+"}${String(Math.abs(h)).padStart(2, "0")}:00`;
}

export interface TrialOfferChoice {
  code: ProgramCode;
  name: string;
  priceCents: number;
  total: number;
  slots: { id: string; label: string; remaining: number }[];
}

export interface TrialOfferContext {
  registrationId: string;
  girlFirstName: string;
  girlName: string;
  parentFirstName: string;
  parentName: string;
  parentEmail: string;
  parentPhone: string | null;
  year: BirthYear | null;
  seasonStart: string | null;
  seasonEnd: string | null;
  today: string;
  programs: TrialOfferChoice[];
  /** Pratiques passées estimées, par programme. */
  passed: Record<string, number>;
  videos: string[];
  coachNote: string | null;
  /** Offre encore ouverte pour elle (lien déjà créé). */
  openOffer: { token: string; url: string; amountCents: number; expiresAt: string; programId: string; slotId: string } | null;
}

const firstOf = (name: string | null | undefined) => String(name ?? "").trim().split(/\s+/)[0] ?? "";

function groupLabel(code: ProgramCode, year: BirthYear | null, slot: { day: string; time: string; location: string }) {
  return `${PROGRAMS[code].name} (${code}) · groupe ${year ?? ""} · ${slot.day.toLowerCase()}, ${slot.time.replace(" – ", " à ")} · ${slot.location}`.replace("groupe  ·", "·");
}

export async function getTrialOfferContext(registrationId: string): Promise<TrialOfferContext> {
  const { data: r, error } = await db()
    .from("registrations")
    .select("id, season_id, category_id, player_first_name, player_last_name, parent_name, parent_email, parent_phone, is_trial, status")
    .eq("id", registrationId)
    .maybeSingle();
  if (error) throw error;
  if (!r) throw new Error("Essai introuvable");
  if (r.status === "paid") throw new Error("Cette joueuse est déjà inscrite");

  const year = isYear(r.category_id) ? r.category_id : null;
  const [{ data: season }, { data: vids }, { data: evals }, { data: offers }, { data: slotRows }, { data: paid }] = await Promise.all([
    db().from("seasons").select("starts_on, ends_on").eq("id", r.season_id).maybeSingle(),
    db().from("player_progress_videos").select("storage_path, created_at").eq("registration_id", registrationId).order("created_at", { ascending: false }).limit(3),
    db().from("player_evaluations").select("comment, updated_at").eq("registration_id", registrationId).order("updated_at", { ascending: false }).limit(1),
    db().from("special_offers").select("token, amount_cents, expires_at, registrations").is("paid_at", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(200),
    db().from("time_slot_templates").select("id, max_places").in("id", Object.values(SLOT_DB_ID)),
    db().from("registrations").select("time_slot_template_id").eq("season_id", r.season_id).eq("status", "paid")
  ]);

  const taken = new Map<string, number>();
  for (const p of (paid ?? []) as any[]) if (p.time_slot_template_id) taken.set(p.time_slot_template_id, (taken.get(p.time_slot_template_id) ?? 0) + 1);
  const remainingOf = (slotId: string) => {
    const dbId = SLOT_DB_ID[slotId];
    const max = (slotRows ?? []).find((x: any) => x.id === dbId)?.max_places ?? 0;
    return Math.max(0, max - (taken.get(dbId) ?? 0));
  };

  const today = todayIso();
  const seasonStart = season?.starts_on ? String(season.starts_on).slice(0, 10) : null;
  const seasonEnd = season?.ends_on ? String(season.ends_on).slice(0, 10) : null;
  const programs: TrialOfferChoice[] = offerablePrograms(year).map((p) => ({
    code: p.code,
    name: p.name,
    priceCents: Math.round(p.price * 100),
    total: programPractices(p),
    slots: year
      ? getSlotsFor(p.code, year).map((s) => ({ id: s.id, label: groupLabel(p.code, year, s), remaining: remainingOf(s.id) }))
      : []
  }));
  const passed = Object.fromEntries(programs.map((p) => [p.code, practicesPassed(p.total, seasonStart, seasonEnd, today)]));

  const paths = ((vids ?? []) as any[]).map((v) => v.storage_path).filter(Boolean);
  const { data: signed } = paths.length ? await db().storage.from(PROGRESS_BUCKET).createSignedUrls(paths, VIDEO_LINK_SECONDS) : { data: [] };
  const videos = ((signed ?? []) as any[]).map((s) => s.signedUrl).filter(Boolean);

  const open = ((offers ?? []) as any[]).find((o) => Array.isArray(o.registrations) && o.registrations.some((x: OfferRegistration) => x.registrationId === registrationId));
  const reg = open ? (open.registrations as OfferRegistration[]).find((x) => x.registrationId === registrationId) : null;
  const slotId = reg ? Object.entries(SLOT_DB_ID).find(([, v]) => v === reg.timeSlotTemplateId)?.[0] ?? "" : "";

  return {
    registrationId,
    girlFirstName: String(r.player_first_name ?? "").trim(),
    girlName: `${String(r.player_first_name ?? "").trim()} ${String(r.player_last_name ?? "").trim()}`.trim(),
    parentFirstName: firstOf(r.parent_name),
    parentName: String(r.parent_name ?? "").trim(),
    parentEmail: String(r.parent_email ?? "").trim(),
    parentPhone: r.parent_phone ?? null,
    year,
    seasonStart,
    seasonEnd,
    today,
    programs,
    passed,
    videos,
    coachNote: ((evals ?? []) as any[])[0]?.comment?.trim() || null,
    openOffer: open && reg
      ? { token: open.token, url: `${env.publicSiteUrl}/offre/${open.token}`, amountCents: open.amount_cents, expiresAt: open.expires_at, programId: reg.programId, slotId }
      : null
  };
}

/** Crée (ou remplace) l'offre personnelle de la joueuse et rend le courriel et le texto à copier. Rien n'est envoyé. */
export async function createTrialOffer(input: { registrationId: string; program: ProgramCode; slotId: string; passed: number; coachNote?: string | null }) {
  const ctx = await getTrialOfferContext(input.registrationId);
  const program = ctx.programs.find((p) => p.code === input.program);
  if (!program) throw new Error("Programme pas offert à cette catégorie");
  const slot = program.slots.find((s) => s.id === input.slotId);
  if (!slot) throw new Error("Choisissez un groupe");
  const passed = Math.min(program.total, Math.max(0, Math.round(input.passed)));
  const amount = offerPrice(program.priceCents, program.total, passed);
  const registrations: OfferRegistration[] = [
    { registrationId: ctx.registrationId, playerName: ctx.girlName, programId: program.code, timeSlotTemplateId: SLOT_DB_ID[slot.id], groupLabel: slot.label }
  ];
  const full = await fullGroupsForOffer({ registrations });
  if (full.length) throw new Error(`Ce groupe est complet : ${full.join(", ")}`);

  const deadline = addDays(ctx.today, OFFER_DAYS);
  // Une seule offre ouverte par joueuse : l'ancienne se ferme.
  if (ctx.openOffer) await db().from("special_offers").update({ expires_at: new Date().toISOString() }).eq("token", ctx.openOffer.token);
  await db().from("registrations").update({ program_id: program.code, time_slot_template_id: SLOT_DB_ID[slot.id], updated_at: new Date().toISOString() }).eq("id", ctx.registrationId);

  const token = randomBytes(12).toString("base64url");
  const { error } = await db().from("special_offers").insert({
    token,
    title: `${program.name} (${program.code}) — ${ctx.girlFirstName}`,
    description:
      passed > 0
        ? `La saison ${program.name}, sans les ${passed} pratiques déjà passées sur ${program.total} : on les a retirées du prix.`
        : `La saison ${program.name} complète.`,
    parent_name: ctx.parentName || null,
    parent_email: ctx.parentEmail || null,
    amount_cents: amount,
    regular_amount_cents: amount < program.priceCents ? program.priceCents : null,
    registrations,
    expires_at: endOfDayMontreal(deadline)
  });
  if (error) throw error;

  const url = `${env.publicSiteUrl}/offre/${token}`;
  const messages = trialOfferMessages({
    parentFirstName: ctx.parentFirstName,
    girlFirstName: ctx.girlFirstName,
    programName: program.name,
    groupLabel: slot.label.split(" · ").slice(1).join(" · "),
    regularCents: program.priceCents,
    offerCents: amount,
    passed,
    total: program.total,
    url,
    deadline,
    videos: ctx.videos,
    coachNote: input.coachNote === undefined ? ctx.coachNote : input.coachNote
  });
  return { token, url, amountCents: amount, regularCents: program.priceCents, deadline, messages, videos: ctx.videos.length };
}
