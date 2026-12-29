import { NextResponse } from "next/server";

import { jsonError } from "@/lib/http";
import { offerPlanSchedule, readOfferInstallments } from "@/lib/offer-installments";
import { getRequestOrigin } from "@/lib/request-origin";
import { alreadyPaidPlayers, fullGroupsForOffer, getOfferByToken, isOfferExpired } from "@/lib/special-offers";
import { getStripeClient } from "@/lib/stripe";

export const dynamic = "force-dynamic";

/** Ouvre le paiement Stripe d'une offre spéciale, seulement si elle n'est ni expirée ni déjà payée. */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const offer = await getOfferByToken(token);
  if (!offer) return jsonError("Offre introuvable.", 404);
  if (offer.paid_at) return jsonError("Cette offre a déjà été payée. Merci !", 409);
  if (isOfferExpired(offer)) return jsonError("Cette offre est expirée.", 410);
  const paid = await alreadyPaidPlayers(offer);
  if (paid.length) return jsonError(`${paid.join(" et ")} ${paid.length > 1 ? "sont déjà inscrites" : "est déjà inscrite"} : rien de plus à payer. Merci !`, 409);
  const full = await fullGroupsForOffer(offer);
  if (full.length) return jsonError(`Désolé, ce groupe est maintenant complet (${full.join(", ")}). Écrivez-nous à info@newvalkyria.com : nous vous proposerons une autre option.`, 409);

  // Payer en versements : seulement si l'offre porte un calendrier valide ; les montants viennent toujours de la base.
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const installments = readOfferInstallments(offer.installments, offer.amount_cents, today);
  const body = (await request.json().catch(() => null)) as { mode?: string } | null;
  const inPlan = body?.mode === "versements";
  if (inPlan && !installments) return jsonError("Le paiement en versements n'est pas offert ici. Vous pouvez payer en une fois.", 409);

  const origin = getRequestOrigin(request);
  // Une session Stripe vit au plus 24 h (minimum 30 min) : elle ne dépasse jamais l'expiration de l'offre.
  const nowSec = Math.floor(Date.now() / 1000);
  const offerEnd = Math.floor(new Date(offer.expires_at).getTime() / 1000);
  // Offre à versements (envoyée à plusieurs familles pour peu de places) : la page de paiement ne reste ouverte que 31 minutes.
  const expiresAt = installments ? nowSec + 31 * 60 : Math.max(nowSec + 31 * 60, Math.min(offerEnd, nowSec + 23 * 3600));

  const session = await getStripeClient().checkout.sessions.create({
    mode: "payment",
    payment_method_types: ["card"],
    customer_email: offer.parent_email ?? undefined,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "cad",
          unit_amount: inPlan ? installments![0].amountCents : offer.amount_cents,
          product_data: {
            name: inPlan ? `${offer.title} (versement 1 de ${installments!.length})` : offer.title,
            description: [offer.registrations.map((r) => `${r.playerName} : ${r.groupLabel}`).join(" · "), offer.bonus ? `Bonus : ${offer.bonus}` : null].filter(Boolean).join(" · ")
          }
        }
      }
    ],
    metadata: { checkoutType: "special-offer", offerToken: offer.token, ...(inPlan ? { planSchedule: offerPlanSchedule(installments!, today) } : {}) },
    // La carte est gardée pour les versements suivants.
    ...(inPlan ? { customer_creation: "always" as const, payment_intent_data: { setup_future_usage: "off_session" as const } } : {}),
    expires_at: expiresAt,
    success_url: `${origin}/offre/${offer.token}?merci=1`,
    cancel_url: `${origin}/offre/${offer.token}`
  });
  return NextResponse.json({ url: session.url });
}
