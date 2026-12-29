import { heldPlaces, splitSchedule } from "@/lib/offer-installments";
import { activatePaymentPlan, createPaymentPlan } from "@/lib/season-admin-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Offre spéciale personnelle (ex. 2 pour 1 pour deux sœurs), valide jusqu'à `expires_at`. */
export interface OfferRegistration {
  registrationId: string;
  playerName: string;
  programId: string;
  timeSlotTemplateId: string;
  groupLabel: string;
}

export interface SpecialOffer {
  id: string;
  token: string;
  title: string;
  description: string | null;
  parent_name: string | null;
  parent_email: string | null;
  amount_cents: number;
  regular_amount_cents: number | null;
  registrations: OfferRegistration[];
  expires_at: string;
  paid_at: string | null;
  stripe_checkout_session_id?: string | null;
  /** Bonus affiché sur l'offre (ex. « Sac à dos New Valkyria offert »). */
  bonus: string | null;
  /** Produit remis gratuitement au paiement (commande à 0 $ à remettre). */
  bonus_product_id: string | null;
  /** Combien d'articles offerts (deux sœurs = 2). */
  bonus_quantity?: number | null;
  /** Calendrier de versements facultatif (offer-installments.ts) ; vide = paiement unique. */
  installments?: unknown;
  /** Place gardée jusqu'à la date limite : la famille a dit oui, elle n'a pas encore payé. */
  place_held?: boolean | null;
}

function db() {
  return getSupabaseAdminClient() as any;
}

export async function getOfferByToken(token: string): Promise<SpecialOffer | null> {
  const { data } = await db().from("special_offers").select("*").eq("token", token).maybeSingle();
  return data ?? null;
}

export function isOfferExpired(offer: Pick<SpecialOffer, "expires_at">, now = Date.now()): boolean {
  return new Date(offer.expires_at).getTime() <= now;
}

export async function markOfferPaid(token: string, sessionId: string, paymentIntentId: string | null) {
  await db()
    .from("special_offers")
    .update({ paid_at: new Date().toISOString(), stripe_checkout_session_id: sessionId, stripe_payment_intent_id: paymentIntentId })
    .eq("token", token);
}

/** Ce que chaque inscription a vraiment payé par une offre personnelle (partagé entre les sœurs), et quel jour. */
export async function getPaidOfferAmounts(): Promise<Map<string, { amountCents: number; date: string }>> {
  const { data, error } = await db().from("special_offers").select("registrations, amount_cents, paid_at").not("paid_at", "is", null).limit(2000);
  if (error) throw new Error(error.message);
  const out = new Map<string, { amountCents: number; date: string }>();
  for (const o of (data ?? []) as any[]) {
    const regs = (o.registrations ?? []) as OfferRegistration[];
    const date = new Date(o.paid_at).toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
    for (const r of regs) if (r.registrationId) out.set(r.registrationId, { amountCents: Math.round(o.amount_cents / regs.length), date });
  }
  return out;
}

/** Joueuses de l'offre déjà inscrites et payées (ex. la famille a payé l'autre version de l'offre, avec ou sans sac) :
 *  l'offre ne se paie plus, pour qu'une famille ne paie jamais deux fois la même place. */
export async function alreadyPaidPlayers(offer: Pick<SpecialOffer, "registrations">): Promise<string[]> {
  const ids = offer.registrations.map((r) => r.registrationId).filter(Boolean);
  if (!ids.length) return [];
  const { data } = await db().from("registrations").select("id").in("id", ids).eq("status", "paid");
  const paid = new Set(((data ?? []) as any[]).map((r) => r.id));
  return offer.registrations.filter((r) => paid.has(r.registrationId)).map((r) => r.playerName);
}

/** Places gardées par une offre pas encore payée ni expirée, groupe par groupe. */
export async function getHeldPlaces(except: string[] = []): Promise<Map<string, number>> {
  const { data, error } = await db().from("special_offers").select("registrations").eq("place_held", true).is("paid_at", null).gt("expires_at", new Date().toISOString()).limit(500);
  if (error) throw new Error(error.message);
  return heldPlaces((data ?? []) as any[], except);
}

/** Groupes de l'offre qui n'ont plus assez de places (inscriptions payées et places gardées),
 *  pour ne jamais vendre plus de places qu'un groupe en contient. */
export async function fullGroupsForOffer(offer: Pick<SpecialOffer, "registrations">): Promise<string[]> {
  const needed = new Map<string, { count: number; label: string }>();
  for (const r of offer.registrations) {
    if (!r.timeSlotTemplateId) continue;
    const cur = needed.get(r.timeSlotTemplateId) ?? { count: 0, label: r.groupLabel };
    cur.count += 1;
    needed.set(r.timeSlotTemplateId, cur);
  }
  if (needed.size === 0) return [];
  const ids = [...needed.keys()];
  const [{ data: slots }, { data: taken }, held] = await Promise.all([
    db().from("time_slot_templates").select("id, max_places").in("id", ids),
    db()
      .from("registrations")
      .select("id, time_slot_template_id")
      .in("time_slot_template_id", ids)
      .eq("status", "paid")
      .not("id", "in", `(${offer.registrations.map((r) => r.registrationId).join(",")})`),
    getHeldPlaces(offer.registrations.map((r) => r.registrationId))
  ]);
  const full: string[] = [];
  for (const [slotId, need] of needed) {
    const max = (slots ?? []).find((x: any) => x.id === slotId)?.max_places ?? 0;
    const used = (taken ?? []).filter((x: any) => x.time_slot_template_id === slotId).length + (held.get(slotId) ?? 0);
    if (used + need.count > max) full.push(need.label);
  }
  return full;
}

/** Offre payée en versements : un plan par joueuse (le 1er versement est ce paiement), pour que chaque inscription compte
 *  son vrai montant. Les suivants sont prélevés par /api/cron/charge-installments. Une erreur remonte : l'appelant avise JP. */
export async function createOfferPlans(
  offer: Pick<SpecialOffer, "registrations">,
  schedule: { amountCents: number; dueDate: string }[],
  payment: { paymentIntentId: string; stripeCustomerId?: string; stripePaymentMethodId?: string }
): Promise<void> {
  const parts = splitSchedule(schedule, offer.registrations.length);
  for (const [i, r] of offer.registrations.entries()) {
    const planId = await createPaymentPlan({
      registrationId: r.registrationId,
      totalAmountCents: parts[i].reduce((t, x) => t + x.amountCents, 0),
      installments: parts[i].map((x, k) => ({ sequenceNo: k + 1, amountCents: x.amountCents, dueDate: x.dueDate }))
    });
    if (!payment.stripeCustomerId || !payment.stripePaymentMethodId) throw new Error(`Carte absente pour le plan ${planId}`);
    await activatePaymentPlan(planId, { stripeCustomerId: payment.stripeCustomerId, stripePaymentMethodId: payment.stripePaymentMethodId, firstInstallmentPaymentIntentId: payment.paymentIntentId });
  }
}
