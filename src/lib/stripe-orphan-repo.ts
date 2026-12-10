import type Stripe from "stripe";

import { PROGRAMS, type ProgramCode } from "@/lib/season-2027";
import { SEASON_DB_ID } from "@/lib/season-2027-db-map";
import { matchOrphanPayment, type OrphanMatch } from "@/lib/stripe-orphan-match";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

function db() {
  return getSupabaseAdminClient() as any;
}

/** Un paiement Stripe sans métadonnée (lien générique) : à quelle inscription en attente appartient-il ?
 *  Retourne la métadonnée à appliquer (offre personnelle ou essai converti), ou rien. */
export async function resolveOrphanPayment(session: Stripe.Checkout.Session): Promise<{ metadata: Record<string, string>; match: OrphanMatch } | { metadata: null; match: OrphanMatch }> {
  const { data: regs } = await db()
    .from("registrations")
    .select("id, parent_email, parent_name, program_id")
    .eq("season_id", SEASON_DB_ID)
    .eq("status", "pending")
    .limit(2000);
  const since = new Date(Date.now() - 90 * 86_400_000).toISOString();
  const { data: offers } = await db().from("special_offers").select("token, amount_cents, registrations").is("paid_at", null).gte("created_at", since).limit(500);
  const match = matchOrphanPayment(
    { email: session.customer_details?.email ?? session.customer_email ?? null, name: session.customer_details?.name ?? null, amountCents: session.amount_total ?? 0 },
    ((regs ?? []) as any[]).map((r) => ({
      id: r.id,
      parentEmail: r.parent_email,
      parentName: r.parent_name,
      priceCents: r.program_id && PROGRAMS[r.program_id as ProgramCode] ? Math.round(PROGRAMS[r.program_id as ProgramCode].price * 100) : null
    })),
    ((offers ?? []) as any[]).map((o) => ({ token: o.token, amountCents: o.amount_cents, registrationIds: ((o.registrations ?? []) as any[]).map((x) => x.registrationId).filter(Boolean) }))
  );
  if (match.kind === "offer") return { metadata: { checkoutType: "special-offer", offerToken: match.offerToken, linkedBy: `paiement relié par ${match.by}` }, match };
  if (match.kind === "registration") return { metadata: { checkoutType: "trial-conversion", registrationId: match.registrationId, linkedBy: `paiement relié par ${match.by}` }, match };
  return { metadata: null, match };
}

/** Paiement qu'on n'a pas pu relier : une tâche pour JP, avec qui a payé et combien. */
export async function flagOrphanPayment(session: Stripe.Checkout.Session, reason: string): Promise<void> {
  const { syncRefTask } = await import("@/lib/team-tasks-repo");
  const amount = ((session.amount_total ?? 0) / 100).toLocaleString("fr-CA", { style: "currency", currency: "CAD" });
  const who = [session.customer_details?.name, session.customer_details?.email].filter(Boolean).join(", ") || "inconnu";
  await syncRefTask(`stripe-non-relie:${session.id}`, {
    title: `Paiement Stripe de ${amount} à relier : ${who}`,
    details: `Payé par un lien Stripe sans information sur l'inscription, et le site n'a pas trouvé à qui il appartient (${reason}). Retrouver la famille et l'inscrire (ou demander à Claude). Session ${session.id}. https://www.newvalkyria.com/admin/revenus/rapprochement`,
    due: new Date().toISOString().slice(0, 10)
  });
}
