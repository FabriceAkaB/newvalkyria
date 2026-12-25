import type { GirlsLevel } from "@/lib/club-map-core";
import { randomBytes, randomInt, randomUUID } from "node:crypto";

import { cache } from "react";

import {
  codeBase,
  dollars,
  effectiveTerms,
  familyLink,
  offerLink,
  GUARANTEE_DAYS,
  guaranteeDue,
  heldSentence,
  messageLate,
  nextAskOn,
  needsFollowUp,
  newPartner,
  normalizePartner,
  normalizeTerms,
  parsePartnerCode,
  partnerResults,
  withStatus,
  type Partner,
  type PartnerResults,
  type PartnerRow,
  type PartnerStatus,
  type PartnerTerms,
  type Reward
} from "@/lib/club-partners";
import { birthYearOf, partnerFunnel, type PartnerFunnel } from "@/lib/partner-trial";
import { channelStats, partnerKit, potentialGirls, type ChannelRow, type PartnerKit, type PotentialGirls } from "@/lib/partner-kit";
import { env } from "@/lib/env";
import { logAudit } from "@/lib/audit-repo";
import { addClub, getClubs } from "@/lib/match-opponents-repo";
import { normName } from "@/lib/stripe-orphan-match";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { syncRefTask } from "@/lib/team-tasks-repo";

/** Académies partenaires (JP, 18 déc. 2026). Règles et textes : club-partners.ts. L'entente vit sur la ligne du carnet
 *  des clubs (`match_clubs.partner`), le lien suivi sur l'inscription (`registrations.partner_code`). */

function db() {
  return getSupabaseAdminClient() as any;
}

const todayIso = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
const dayOf = (v: string | number) => new Date(v).toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

async function rows(q: PromiseLike<{ data: any[] | null; error: { message: string } | null }>): Promise<any[]> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export interface PartnerClub {
  key: string;
  name: string;
  logo: string | null;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  /** Même fiche que le carnet et la carte des clubs. */
  city: string | null;
  girls: GirlsLevel | null;
  info: string | null;
  code: string;
  token: string;
  partner: Partner;
  results: PartnerResults;
  /** Depuis le début de la saison : visites, coordonnées laissées, essais, inscrites, et les formulaires pas finis. */
  funnel: PartnerFunnel;
  /** Ce que chaque moyen rapporte : courriel, texto, photo, site. */
  channels: ChannelRow[];
  /** Interne seulement : les filles dont l'académie nous a parlé, lues dans les notes du carnet. */
  potential: { on: string; girls: PotentialGirls[] } | null;
  /** Les messages prêts à envoyer ; null tant que l'entente n'est pas acceptée. */
  kit: PartnerKit | null;
}

/* ── Le lien de la famille ─────────────────────────────────────────── */

export interface PartnerPublic {
  key: string;
  name: string;
  logo: string | null;
  code: string;
  city: string | null;
  partner: Partner;
}

async function publicBy(column: "partner_code" | "partner_token", value: string): Promise<(PartnerPublic & { token: string; contactName: string }) | null> {
  const { data } = await db().from("match_clubs").select("*").eq(column, value).maybeSingle();
  const partner = normalizePartner(data?.partner);
  if (!data || !partner) return null;
  let logo = data.logo_url as string | null;
  if (!logo) {
    const { data: t } = await db().from("match_team_profiles").select("logo_url").eq("org_key", data.org_key).not("logo_url", "is", null).limit(1);
    logo = (t ?? [])[0]?.logo_url ?? null;
  }
  return { key: data.org_key, name: data.org_name, logo, code: data.partner_code, city: data.city ?? null, partner, token: data.partner_token, contactName: data.contact_name ?? "" };
}

/** Page de la famille (/avec/CODE) : seulement une académie qui a accepté. */
export const getPartnerByCode = cache(async (raw: string): Promise<PartnerPublic | null> => {
  const code = parsePartnerCode(raw);
  const p = code ? await publicBy("partner_code", code) : null;
  return p && p.partner.status === "accepte" ? p : null;
});

/** Page de l'académie (/partenaire-club/[token]). */
export const getPartnerByToken = cache(async (token: string) => (/^[a-f0-9]{32}$/.test(token) ? publicBy("partner_token", token) : null));

/** La fiche qui vient d'être créée arrive par le lien d'une académie. Jamais bloquant : une inscription passe avant tout. */
export async function attachPartner(registrationId: string | null | undefined, raw: unknown): Promise<void> {
  const code = parsePartnerCode(raw);
  if (!registrationId || !code) return;
  try {
    const p = await getPartnerByCode(code);
    if (!p) return;
    const { data: r } = await db().from("registrations").select("acquisition_source").eq("id", registrationId).maybeSingle();
    const patch: Record<string, unknown> = { partner_code: p.code };
    // La réponse du parent reste la sienne, sauf « Club partenaire » : on y écrit le vrai nom du club.
    if (!r?.acquisition_source || r.acquisition_source === "club_partenaire") Object.assign(patch, { acquisition_source: "club_partenaire", acquisition_detail: p.name });
    const { error } = await db().from("registrations").update(patch).eq("id", registrationId);
    if (error) throw new Error(error.message);
  } catch (err) {
    console.error(`Lien de l'académie partenaire (${registrationId})`, err);
  }
}

/* ── L'argent vraiment reçu, fille par fille ───────────────────────── */

const girlKey = (r: any) => `${normName(r.player_first_name)}|${normName(r.player_last_name)}`;

/** Filles envoyées avant une entente : inscription → code de l'académie. */
export async function creditedGirls(): Promise<Map<string, string>> {
  const list = await rows(db().from("match_clubs").select("partner, partner_code").not("partner", "is", null));
  return new Map(list.flatMap((r) => (normalizePartner(r.partner)?.before ?? []).map((id): [string, string] => [id, r.partner_code])));
}
/** Les filles qu'on peut mettre au crédit d'une académie. */
export async function girlsToCredit(): Promise<{ id: string; name: string }[]> {
  const list = await rows(db().from("registrations").select("id, player_first_name, player_last_name, created_at").neq("season_id", "demo").order("created_at", { ascending: false }).limit(1000));
  return list.map((r) => ({ id: r.id, name: `${r.player_first_name ?? ""} ${r.player_last_name ?? ""}`.trim() })).filter((r) => r.name);
}
export async function setCredit(key: string, registrationId: string, on: boolean, actor: string): Promise<void> {
  const { partner } = await load(key);
  if (on && (await creditedGirls()).has(registrationId)) throw new Error("Cette fille est déjà au crédit d'une académie.");
  await save(key, { ...partner, before: on ? [...partner.before, registrationId] : partner.before.filter((x) => x !== registrationId) });
  await logAudit({ actorRole: actor === "JP" ? "admin" : "gerante", actorLabel: actor, action: "partner_credit", entityType: "match_clubs", entityId: key, after: { registrationId, on } } as any).catch(() => null);
}

/** Toutes les fiches des filles arrivées par un lien, avec ce que leur famille a payé. */
async function loadRows(): Promise<PartnerRow[]> {
  const credit = await creditedGirls();
  const [byLink, byCredit] = await Promise.all([
    rows(db().from("registrations").select("player_first_name, player_last_name").not("partner_code", "is", null).neq("season_id", "demo").limit(5000)),
    credit.size ? rows(db().from("registrations").select("player_first_name, player_last_name").in("id", [...credit.keys()])) : Promise.resolve([])
  ]);
  const sent = [...byLink, ...byCredit];
  if (!sent.length) return [];
  const girls = new Set(sent.map(girlKey));
  const [regsAll, sessAll, programs, sessionPrograms] = await Promise.all([
    rows(db().from("registrations").select("id, season_id, program_id, player_first_name, player_last_name, player_dob, partner_code, created_at, updated_at, is_trial, status, stripe_checkout_session_id").neq("season_id", "demo").limit(5000)),
    rows(db().from("session_program_registrations").select("id, program_slug, player_first_name, player_last_name, player_dob, created_at, updated_at, status, price_cents, total_due_cents, stripe_checkout_session_id").limit(5000)),
    rows(db().from("programs").select("id, season_id, name, price_cents")),
    rows(db().from("session_programs").select("slug, name, program_kind"))
  ]);
  const regs = regsAll.filter((r) => girls.has(girlKey(r)));
  const sess = sessAll.filter((r) => girls.has(girlKey(r)));
  const paidRegs = regs.filter((r) => r.status === "paid" && !r.is_trial);
  const paidSess = sess.filter((r) => r.status === "paid");

  const installments = async (plans: string, items: string, ids: string[]) => {
    const out = new Map<string, { cents: number; on: string }[]>();
    if (!ids.length) return out;
    const ps = await rows(db().from(plans).select("id, registration_id").in("registration_id", ids));
    if (!ps.length) return out;
    const its = await rows(db().from(items).select("plan_id, amount_cents, paid_at, due_date").in("plan_id", ps.map((p) => p.id)).eq("status", "paid"));
    for (const p of ps) out.set(p.registration_id, its.filter((i) => i.plan_id === p.id).map((i) => ({ cents: i.amount_cents, on: i.paid_at ? dayOf(i.paid_at) : String(i.due_date).slice(0, 10) })));
    return out;
  };
  const sessionIds = [...paidRegs, ...paidSess].map((r) => r.stripe_checkout_session_id).filter(Boolean);
  const [regPlans, sessPlans, offers, events] = await Promise.all([
    installments("registration_payment_plans", "registration_payment_plan_installments", paidRegs.map((r) => r.id)),
    installments("session_program_payment_plans", "session_program_payment_plan_installments", paidSess.map((r) => r.id)),
    rows(db().from("special_offers").select("registrations, amount_cents, paid_at").not("paid_at", "is", null).limit(2000)),
    sessionIds.length ? rows(db().from("stripe_events").select("payload").eq("payload->>type", "checkout.session.completed").in("payload->data->object->>id", sessionIds)) : Promise.resolve([])
  ]);
  const checkout = new Map<string, { cents: number; on: string }>();
  for (const e of events) {
    const o = e.payload?.data?.object;
    if (o?.payment_status === "paid") checkout.set(o.id, { cents: Number(o.amount_total) || 0, on: dayOf((o.created ?? 0) * 1000) });
  }

  const out: PartnerRow[] = [];
  for (const r of regs) {
    const prog = programs.find((p) => p.season_id === r.season_id && p.id === r.program_id);
    let receipts: PartnerRow["receipts"] = [];
    if (r.status === "paid" && !r.is_trial) {
      const offer = offers.find((o) => ((o.registrations ?? []) as any[]).some((x) => x.registrationId === r.id));
      const session = r.stripe_checkout_session_id ? checkout.get(r.stripe_checkout_session_id) : undefined;
      const price = Number(prog?.price_cents) || 0;
      if (regPlans.has(r.id)) receipts = regPlans.get(r.id)!;
      else if (offer) receipts = [{ cents: Math.round(offer.amount_cents / Math.max(1, offer.registrations.length)), on: dayOf(offer.paid_at) }];
      // Le paiement peut contenir un uniforme ou un sac : jamais plus que le prix du programme.
      else if (session) receipts = [{ cents: price ? Math.min(session.cents, price) : session.cents, on: session.on }];
      else if (price) receipts = [{ cents: price, on: dayOf(r.updated_at ?? r.created_at) }];
    }
    out.push({ id: r.id, girl: girlKey(r), firstName: String(r.player_first_name ?? "").trim(), lastName: String(r.player_last_name ?? "").trim(), dob: r.player_dob ? String(r.player_dob).slice(0, 10) : null, partnerCode: credit.get(r.id) ?? r.partner_code ?? null, createdAt: String(r.created_at), isTrial: Boolean(r.is_trial), status: r.status, program: prog?.name ?? r.program_id ?? "Essai", excluded: false, receipts });
  }
  for (const r of sess) {
    const prog = sessionPrograms.find((p) => p.slug === r.program_slug);
    const session = r.stripe_checkout_session_id ? checkout.get(r.stripe_checkout_session_id) : undefined;
    const cents = Number(r.total_due_cents ?? r.price_cents) || 0;
    const receipts = r.status !== "paid" ? [] : sessPlans.get(r.id) ?? (cents ? [{ cents, on: session?.on ?? dayOf(r.updated_at ?? r.created_at) }] : []);
    out.push({ id: r.id, girl: girlKey(r), firstName: String(r.player_first_name ?? "").trim(), lastName: String(r.player_last_name ?? "").trim(), dob: r.player_dob ? String(r.player_dob).slice(0, 10) : null, partnerCode: null, createdAt: String(r.created_at), isTrial: false, status: r.status, program: prog?.name ?? r.program_slug, excluded: prog?.program_kind === "tournoi" || String(r.program_slug).startsWith("solo-"), receipts });
  }
  return out;
}

/** Chaque académie à qui on a préparé l'offre, la plus rentable d'abord. */
export async function getPartners(): Promise<PartnerClub[]> {
  const { getPartnerLeads, getSeasonStart } = await import("@/lib/partner-trial-repo");
  const [book, clubs, data, leads, since] = await Promise.all([rows(db().from("match_clubs").select("*").not("partner", "is", null)), getClubs(), loadRows(), getPartnerLeads(), getSeasonStart()]);
  const today = todayIso();
  // Une fille arrivée par un lien et payée depuis : sa fiche d'essai et son inscription se reconnaissent par son nom.
  const paid = new Set(data.filter((r) => r.receipts.length).map((r) => r.girl));
  const signedRefs = new Set(data.filter((r) => r.partnerCode && paid.has(r.girl)).map((r) => r.id));
  const out = await Promise.all(book
    .map(async (r) => {
      const partner = normalizePartner(r.partner)!;
      const c = clubs.find((x) => x.key === r.org_key);
      const results = partnerResults(r.partner_code, partner, data, today);
      return { key: r.org_key, name: r.org_name, logo: c?.logo ?? r.logo_url ?? null, contactName: c?.contact.name ?? "", contactEmail: c?.contact.email ?? "", contactPhone: c?.contact.phone ?? "", city: c?.city ?? null, girls: c?.girls ?? null, info: c?.info ?? null, code: r.partner_code, token: r.partner_token, partner, results, funnel: partnerFunnel(r.partner_visits, leads.get(r.partner_code) ?? [], results.girls, since),
        channels: channelStats(r.partner_channels, leads.get(r.partner_code) ?? [], signedRefs, since),
        potential: potentialGirls(((c?.notes ?? r.notes ?? []) as any[]).map((n) => ({ text: String(n.text ?? ""), on: String(n.on ?? n.at ?? "").slice(0, 10) })), (leads.get(r.partner_code) ?? []).filter((l) => l.done).map((l) => birthYearOf(l.draft)).filter((y): y is number => y !== null)),
        kit: partner.status === "accepte" ? await getPartnerKit({ name: r.org_name, code: r.partner_code, token: r.partner_token, contactName: c?.contact.name ?? "", partner }) : null
      } as PartnerClub;
    }));
  return out
    .sort((a, b) => b.results.netCents - a.results.netCents || b.results.sent - a.results.sent || a.name.localeCompare(b.name, "fr"));
}

/** Les chiffres que l'académie voit sur sa page : des nombres, jamais un nom de fille. */
export async function getPartnerResults(code: string, partner: Partner): Promise<PartnerResults> {
  return partnerResults(code, partner, await loadRows(), todayIso());
}

/** Prix des programmes de la saison active, pour l'exemple chiffré de l'offre. */
export async function getExamplePrices(): Promise<{ name: string; cents: number }[]> {
  const [season] = await rows(db().from("seasons").select("id").eq("is_active", true).limit(1));
  if (!season) return [];
  const list = await rows(db().from("programs").select("id, name, price_cents").eq("season_id", season.id).in("id", ["TV", "NV"]));
  return list.map((p) => ({ name: p.name, cents: Number(p.price_cents) })).filter((p) => p.cents > 0).sort((a, b) => b.cents - a.cents);
}

/* ── Créer et suivre l'entente ─────────────────────────────────────── */

async function load(key: string): Promise<{ row: any; partner: Partner }> {
  const { data } = await db().from("match_clubs").select("*").eq("org_key", key).maybeSingle();
  const partner = normalizePartner(data?.partner);
  if (!data || !partner) throw new Error("Cette académie n'a pas encore d'offre.");
  return { row: data, partner };
}

async function save(key: string, partner: Partner): Promise<void> {
  const { error } = await db().from("match_clubs").update({ partner, updated_at: new Date().toISOString() }).eq("org_key", key);
  if (error) throw new Error(error.message);
}

export interface PartnerInput {
  orgName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  actor: string;
}

/** Prépare l'offre d'une académie : déjà dans le carnet, elle garde sa fiche ; sinon elle y est ajoutée. Rien n'est envoyé. */
export async function createPartner(input: PartnerInput): Promise<{ key: string; name: string; existed: boolean }> {
  const { data: before } = await db().from("match_clubs").select("org_key");
  const { key, name, existed } = await addClub({ orgName: input.orgName, contactName: input.contactName, contactEmail: input.contactEmail, contactPhone: input.contactPhone, actor: input.actor });
  const { data: row } = await db().from("match_clubs").select("partner").eq("org_key", key).maybeSingle();
  if (row?.partner) return { key, name, existed: true };
  const isNew = !existed && !((before ?? []) as any[]).some((b) => b.org_key === key);
  const partner = newPartner(isNew);
  const base = codeBase(name);
  for (let i = 0; i < 12; i++) {
    const { error } = await db().from("match_clubs").update({ partner, partner_code: `${base}${randomInt(10, 99)}`, partner_token: randomBytes(16).toString("hex"), updated_at: new Date().toISOString() }).eq("org_key", key);
    if (!error) return { key, name, existed: false };
    if (error.code !== "23505") throw new Error(error.message);
  }
  throw new Error("Impossible de créer le lien, réessayez.");
}

/** « Pourrait nous envoyer des filles » (JP, 24 déc. 2026) : le club entre dans les partenaires à proposer. Rien n'est envoyé.
 *  On l'enlève seulement tant que l'offre n'est pas partie. */
export async function addReferrer(orgName: string, actor: string): Promise<void> {
  await createPartner({ orgName, contactName: "", contactEmail: "", contactPhone: "", actor });
}
export async function removeReferrer(key: string): Promise<void> {
  const { data: r } = await db().from("match_clubs").select("org_key, partner").eq("org_key", key).maybeSingle();
  const partner = normalizePartner(r?.partner);
  if (!partner) return;
  if (partner.status !== "a-proposer") throw new Error("L'offre est déjà partie : change son statut dans Académies partenaires.");
  const { error } = await db().from("match_clubs").update({ partner: null, partner_code: null, partner_token: null, updated_at: new Date().toISOString() }).eq("org_key", key);
  if (error) throw new Error(error.message);
}

export async function setPartnerStatus(key: string, status: PartnerStatus, actor: string): Promise<void> {
  const { partner } = await load(key);
  await save(key, withStatus(partner, status, todayIso()));
  await logAudit({ actorRole: actor === "JP" ? "admin" : "gerante", actorLabel: actor, action: "partner_status", entityType: "match_clubs", entityId: key, before: { status: partner.status }, after: { status } } as any).catch(() => null);
  await syncPartnerTasks().catch(() => null);
}

export async function setPartnerTerms(key: string, input: { terms: PartnerTerms; reward: Reward; extras: string[] }, actor: string): Promise<void> {
  const { partner } = await load(key);
  // L'académie a dit oui à ces conditions-là : on ne les change pas dans son dos.
  if (partner.status === "accepte") throw new Error("L'académie a accepté ces conditions. Repassez l'offre à « À proposer » pour en préparer une nouvelle.");
  const next = normalizePartner({ ...partner, terms: normalizeTerms(input.terms), reward: input.reward, extras: input.extras })!;
  await save(key, next);
  await logAudit({ actorRole: "admin", actorLabel: actor, action: "partner_terms", entityType: "match_clubs", entityId: key, before: { terms: partner.terms }, after: { terms: next.terms } } as any).catch(() => null);
}

/** Le courriel à l'académie à chaque essai : allumé ou éteint. */
export async function setPartnerNotify(key: string, notify: boolean, actor: string): Promise<void> {
  const { partner } = await load(key);
  await save(key, { ...partner, notify });
  await logAudit({ actorRole: actor === "JP" ? "admin" : "gerante", actorLabel: actor, action: "partner_notify", entityType: "match_clubs", entityId: key, after: { notify } } as any).catch(() => null);
}

/** Une fille inscrite reste-t-elle une joueuse de l'académie ? Change les mots de sa page et de son message. */
export async function setPartnerTransfer(key: string, transfer: boolean, actor: string): Promise<void> {
  const { partner } = await load(key);
  await save(key, { ...partner, transfer });
  await logAudit({ actorRole: actor === "JP" ? "admin" : "gerante", actorLabel: actor, action: "partner_transfer", entityType: "match_clubs", entityId: key, after: { transfer } } as any).catch(() => null);
}

const kitNumbers = cache(async () => {
  const [{ getGirlCount }, { getSatisfaction }] = await Promise.all([import("@/lib/partner-trial-repo"), import("@/lib/launch-glance-repo")]);
  return Promise.all([getGirlCount().catch(() => null), getSatisfaction().catch(() => null)]);
});
/** Les messages de l'académie : l'entente, le courriel pour ses parents, les textos et la photo. Chiffres du moment. */
export async function getPartnerKit(p: { name: string; code: string; token: string; contactName: string; partner: Partner }): Promise<PartnerKit> {
  const [girls, satisfaction] = await kitNumbers();
  const last = satisfaction?.seasons.at(-1);
  return partnerKit({
    club: p.name, contact: p.contactName, link: familyLink(env.publicSiteUrl, p.code), page: offerLink(env.publicSiteUrl, p.token), site: env.publicSiteUrl.replace(/\/$/, ""), code: p.code,
    terms: effectiveTerms(p.partner), reward: p.partner.reward, transfer: p.partner.transfer, girls, score: last && last.responses >= 20 ? { average: last.average, families: last.responses } : null
  });
}
async function getKitByKey(key: string): Promise<{ kit: PartnerKit; email: string; partner: Partner }> {
  const { row, partner } = await load(key);
  if (partner.status !== "accepte") throw new Error("L'académie doit d'abord accepter l'entente.");
  return { kit: await getPartnerKit({ name: row.org_name, code: row.partner_code, token: row.partner_token, contactName: row.contact_name ?? "", partner }), email: String(row.contact_email ?? "").trim(), partner };
}
/** Les deux courriels à l'académie, au clic de JP seulement : l'entente, puis celui qu'elle transfère à ses parents. */
export async function sendPartnerKit(key: string, actor: string): Promise<void> {
  const { kit, email, partner } = await getKitByKey(key);
  if (!email) throw new Error("Ajoute d'abord son courriel dans le carnet des clubs.");
  if (partner.kitSentAt && Date.now() - Date.parse(partner.kitSentAt) < 10 * 60_000) throw new Error("Les courriels viennent de partir.");
  await save(key, { ...partner, kitSentAt: new Date().toISOString() });
  const { getResendClient } = await import("@/lib/resend");
  const cc = "Christinedurand.2@hotmail.com";
  const one: any = await getResendClient().emails.send({ to: email, cc, ...kit.welcome } as never);
  if (one?.error) {
    await save(key, partner);
    throw new Error(`Rien n'est parti : ${one.error.message}`);
  }
  const two: any = await getResendClient().emails.send({ to: email, cc, ...kit.family, signature: false } as never);
  await logAudit({ actorRole: "admin", actorLabel: actor, action: "partner_kit", entityType: "match_clubs", entityId: key, after: { email, both: !two?.error } } as any).catch(() => null);
  if (two?.error) throw new Error(`Le premier courriel est parti, pas celui pour ses parents : ${two.error.message}`);
}

/** « C'est demandé » : la question est posée, la prochaine dans 2 semaines. */
export async function markAsked(key: string, actor: string): Promise<void> {
  const { partner } = await load(key);
  await save(key, { ...partner, askedOn: todayIso() });
  await logAudit({ actorRole: actor === "JP" ? "admin" : "gerante", actorLabel: actor, action: "partner_asked", entityType: "match_clubs", entityId: key } as any).catch(() => null);
  await syncPartnerTasks().catch(() => null);
}

/** Note une part déjà versée par JP. Le site ne déplace jamais d'argent. */
export async function addPayout(key: string, input: { cents: number; on: string; note: string }, actor: string): Promise<void> {
  const { partner } = await load(key);
  const payout = { id: randomUUID(), on: input.on, cents: input.cents, note: input.note || null, by: actor };
  await save(key, { ...partner, payouts: [...partner.payouts, payout] });
  await logAudit({ actorRole: "admin", actorLabel: actor, action: "partner_payout", entityType: "match_clubs", entityId: key, after: payout } as any).catch(() => null);
  await syncPartnerTasks().catch(() => null);
}

export async function removePayout(key: string, id: string, actor: string): Promise<void> {
  const { partner } = await load(key);
  await save(key, { ...partner, payouts: partner.payouts.filter((p) => p.id !== id) });
  await logAudit({ actorRole: "admin", actorLabel: actor, action: "partner_payout_removed", entityType: "match_clubs", entityId: key, before: partner.payouts.find((p) => p.id === id) } as any).catch(() => null);
  await syncPartnerTasks().catch(() => null);
}

export async function markPartnerViewed(key: string): Promise<void> {
  const { partner } = await load(key);
  await save(key, { ...partner, viewedAt: new Date().toISOString() });
}

/** L'académie répond sur sa page : oui (argent ou crédit) ou non, avec un mot. JP reçoit une tâche. */
export async function answerOffer(token: string, input: { accept: boolean; reward: Reward; name: string; note: string; messageOn: string | null }): Promise<void> {
  const p = await getPartnerByToken(token);
  if (!p) throw new Error("Cette offre n'existe plus.");
  if (p.partner.status !== "propose" && p.partner.status !== "a-proposer") throw new Error("Vous avez déjà répondu. Écrivez-nous à info@newvalkyria.com pour changer votre réponse.");
  const next = normalizePartner({ ...withStatus(p.partner, input.accept ? "accepte" : "refuse", todayIso()), reward: input.accept ? input.reward : p.partner.reward, answeredBy: input.name, answerNote: input.note, messageOn: input.accept ? input.messageOn : null })!;
  await save(p.key, next);
  await logAudit({ actorRole: "system", actorLabel: `${input.name} (${p.name})`, action: "partner_answer", entityType: "match_clubs", entityId: p.key, after: { status: next.status, terms: next.terms, reward: next.reward } } as any).catch(() => null);
  await syncRefTask(`partenariat-reponse:${p.key}`, {
    title: input.accept ? `${p.name} a accepté de nous référer ses filles : l'appeler` : `${p.name} a refusé le partenariat : proposer plus petit`,
    details: `Réponse de ${input.name}.${input.note ? ` « ${input.note} »` : ""} ${input.accept ? `Son lien est ouvert.${next.messageOn ? ` Son message part aux familles le ${next.messageOn}.` : ""} Demande combien de filles elle a et leur âge.${heldSentence(next.terms, todayIso()) ? ` Garde-lui ${next.terms.heldPlaces} places de l'été jusqu'au ${next.terms.heldUntil}.` : ""}` : "Une Journée filles gratuite ou un match amical garde le contact."} Tout est dans /admin/matchs/partenaires.`,
    due: todayIso()
  }).catch(() => null);
  await syncPartnerTasks().catch(() => null);
}

/** Le message est parti aux familles : c'est ce jour qui compte (la garantie de 60 jours commence ici). */
export async function markMessageSent(key: string, on: string, actor: string): Promise<void> {
  const { partner } = await load(key);
  if (partner.status !== "accepte") throw new Error("L'entente n'est pas en cours.");
  if (on > todayIso()) throw new Error("Cette date n'est pas encore passée.");
  await save(key, { ...partner, messageSentOn: on });
  await logAudit({ actorRole: "system", actorLabel: actor, action: "partner_message_sent", entityType: "match_clubs", entityId: key, before: { on: partner.messageSentOn }, after: { on } } as any).catch(() => null);
  await syncPartnerTasks().catch(() => null);
}

/** Les suites pour JP : une part à verser, une offre sans réponse depuis 4 jours, un message pas parti, la garantie due. Fermées toutes seules. */
export async function syncPartnerTasks(): Promise<{ due: number; followUp: number }> {
  const list = await getPartners();
  const today = todayIso();
  let due = 0;
  let followUp = 0;
  for (const p of list) {
    const owed = p.results.dueCents;
    const credit = p.partner.reward === "credit";
    if (owed > 0) due++;
    await syncRefTask(`partenariat-part:${p.key}`, {
      title: credit ? `Donner ${dollars(owed)} de crédit à ${p.name}` : `Verser ${dollars(owed)} à ${p.name}`,
      details: `Sa part pour ${p.results.registered} fille${p.results.registered > 1 ? "s" : ""} référée${p.results.registered > 1 ? "s" : ""}. Vérifie la liste, demande une facture au nom de l'académie, puis note le versement dans /admin/matchs/partenaires.`,
      due: today,
      done: owed <= 0
    });
    const ask = nextAskOn(p.partner);
    const expected = p.potential?.girls.reduce((n, g) => n + g.count, 0) ?? 0;
    const missing = p.potential?.girls.reduce((n, g) => n + Math.max(0, g.count - g.came), 0) ?? 0;
    await syncRefTask(`partenariat-suivi:${p.key}`, {
      title: missing ? `${p.name} : ${missing} fille${missing > 1 ? "s" : ""} pas encore venue${missing > 1 ? "s" : ""}, demander pourquoi` : `${p.name} : a-t-il de nouvelles filles ?`,
      details: `Suivi aux 2 semaines. ${expected ? `Il nous a parlé de ${expected} fille${expected > 1 ? "s" : ""}. ` : ""}Le texto est prêt dans /admin/matchs/partenaires. Note sa réponse au même endroit : la raison reste dans le carnet.`,
      due: ask ?? today,
      updateDue: true,
      done: !ask || ask > today
    });
    const chase = needsFollowUp(p.partner, today);
    if (chase) followUp++;
    await syncRefTask(`partenariat-relance:${p.key}`, {
      title: `Relancer ${p.name} (filles à nous référer)`,
      details: `Offre envoyée le ${p.partner.proposedOn}, pas de réponse${p.partner.viewedAt ? ", mais la page a été ouverte" : ""}. Le texto est prêt dans /admin/matchs/partenaires.`,
      due: today,
      done: !chase,
      skipIfDone: true
    });
    await syncRefTask(`partenariat-message:${p.key}`, {
      title: `${p.name} : son message est-il parti aux familles ?`,
      details: `${p.partner.messageOn ? `Il devait partir le ${p.partner.messageOn}. ` : ""}Sans ce message, aucune fille ne vient. Appelle, puis note la date dans /admin/matchs/partenaires.`,
      due: today,
      done: !messageLate(p.partner, today)
    });
    await syncRefTask(`partenariat-garantie:${p.key}`, {
      title: `Offrir une Journée filles gratuite à ${p.name} (garantie)`,
      details: `Son message est parti le ${p.partner.messageSentOn} et aucune fille n'est venue en ${GUARANTEE_DAYS} jours. C'est promis dans l'entente : une heure avec notre équipe, gratuite.`,
      due: today,
      done: !guaranteeDue(p.partner, p.results.sent, today),
      skipIfDone: true
    });
  }
  return { due, followUp };
}
