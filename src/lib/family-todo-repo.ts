import { installmentPayPath } from "@/lib/installment-pay";
import { familyTodos, type Todo } from "@/lib/family-todo";
import { exactEmail } from "@/lib/parent-password";
import { money } from "@/lib/parent-billing";
import type { FamilyRegistration } from "@/lib/parent-repo";
import { consentState } from "@/lib/players-repo";
import { getSheetsForRegistrations } from "@/lib/player-sheet-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Ce que la famille a à faire, et ses commandes de la boutique. Tout ce qui vient d'un courriel exige qu'il soit confirmé. */

function db() {
  return getSupabaseAdminClient() as any;
}

export async function getConsents(family: FamilyRegistration[]): Promise<{ registrationId: string; firstName: string; state: "oui" | "non" | "sans-reponse" }[]> {
  const ids = family.map((f) => f.playerId).filter(Boolean);
  if (!ids.length) return [];
  const { data } = await db().from("players").select("id, image_consent, image_consent_at").in("id", ids);
  const by = new Map<string, "oui" | "non" | "sans-reponse">(((data ?? []) as any[]).map((p) => [p.id, consentState(p)]));
  return family.filter((f) => f.playerId && by.has(f.playerId)).map((f) => ({ registrationId: f.registrationId, firstName: f.firstName, state: by.get(f.playerId!)! }));
}

export interface FamilyOrder {
  id: string;
  date: string;
  items: string;
  totalCents: number;
  state: "a-choisir" | "seance" | "commande" | "remise";
  when: string | null;
  token: string | null;
}

/** Les commandes payées de la boutique (courriel confirmé). */
export async function getFamilyOrders(email: string): Promise<FamilyOrder[]> {
  const { data } = await db().from("shop_orders").select("id, created_at, status, distribution_status, in_stock, pickup_token, pickup_date, pickup_start, pickup_location, total_cents, items:shop_order_items(product_name, variant_label, quantity)").ilike("customer_email", exactEmail(email)).in("status", ["paid", "fulfilled"]).order("created_at", { ascending: false });
  return ((data ?? []) as any[]).map((o) => {
    const done = o.distribution_status === "remis" || o.status === "fulfilled";
    const date = o.pickup_date ? String(o.pickup_date).slice(0, 10) : null;
    return {
      id: o.id,
      date: String(o.created_at).slice(0, 10),
      items: ((o.items ?? []) as any[]).map((i) => `${i.quantity > 1 ? `${i.quantity} × ` : ""}${i.product_name}${i.variant_label ? ` (${i.variant_label})` : ""}`).join(", "),
      totalCents: Number(o.total_cents) || 0,
      state: done ? ("remise" as const) : date ? ("seance" as const) : o.in_stock && o.pickup_token ? ("a-choisir" as const) : ("commande" as const),
      when: date ? `${new Date(`${date}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}${o.pickup_location ? `, ${String(o.pickup_location).split(/[,–]/)[0].trim()}` : ""}` : null,
      token: done ? null : (o.pickup_token as string | null)
    };
  });
}

async function failedInstallments(registrationIds: string[]) {
  if (!registrationIds.length) return [];
  const { data: plans } = await db().from("registration_payment_plans").select("id, registration_id").in("registration_id", registrationIds);
  const ids = ((plans ?? []) as any[]).map((p) => p.id);
  if (!ids.length) return [];
  const { data } = await db().from("registration_payment_plan_installments").select("id, sequence_no, amount_cents, status").in("plan_id", ids).in("status", ["failed", "failed_final"]);
  return ((data ?? []) as any[]).map((i) => ({ label: `Versement ${i.sequence_no}`, amount: money(i.amount_cents), href: i.status === "failed" ? installmentPayPath("season", i.id) : null }));
}

/** `registrationIds` = les inscriptions au courriel CONFIRMÉ du compte (données de paiement). */
export async function getFamilyTodos(family: FamilyRegistration[], email: string | null): Promise<Todo[]> {
  const [sheets, consents, orders, invites, regs] = await Promise.all([
    getSheetsForRegistrations(family.map((f) => f.registrationId)).catch(() => new Map()),
    getConsents(family).catch(() => []),
    email ? getFamilyOrders(email).catch(() => []) : [],
    email ? db().from("survey_invites").select("token, survey:surveys(title, status, kind, closes_on)").ilike("parent_email", exactEmail(email)).not("sent_at", "is", null).is("responded_at", null).order("sent_at", { ascending: false }).limit(10).then((r: any) => (r.data ?? []) as any[]) : [],
    email ? db().from("registrations").select("id").ilike("parent_email", exactEmail(email)).eq("status", "paid").then((r: any) => ((r.data ?? []) as any[]).map((x) => x.id as string)) : []
  ]);
  const failed = await failedInstallments(regs).catch(() => []);
  const consent = new Map(consents.map((c) => [c.registrationId, c.state]));
  return familyTodos({
    verified: Boolean(email),
    girls: family.map((f) => ({ firstName: f.firstName, sheet: sheets.has(f.registrationId), consent: consent.get(f.registrationId) ?? "oui" })),
    surveys: invites.filter((i: any) => i.survey?.status === "envoye" && i.survey.kind !== "bulletin" && (!i.survey.closes_on || String(i.survey.closes_on).slice(0, 10) >= new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" }))).map((i: any) => ({ title: String(i.survey.title), token: i.token as string })),
    pickups: orders.filter((o) => o.state === "a-choisir" && o.token).map((o) => ({ items: o.items, token: o.token! })),
    failed
  });
}
