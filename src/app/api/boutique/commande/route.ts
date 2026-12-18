import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { jsonError } from "@/lib/http";
import { getRequestOrigin } from "@/lib/request-origin";
import {
  CHRISTMAS_BAG_HOLD_MINUTES,
  CHRISTMAS_BAG_LABEL,
  CHRISTMAS_BAG_MAX_QUANTITY,
  CHRISTMAS_BAG_TIERS,
  christmasBagUnitPrices,
  isChristmasBagOfferOpen
} from "@/lib/christmas-bag-offer";
import {
  cancelOrder,
  countOfferItemsReserved,
  createOrder,
  getProduct,
  getSignupBonusProduct,
  getUniformBundleProducts,
  setOrderCheckoutSession
} from "@/lib/shop-repo";
import { getStripeClient } from "@/lib/stripe";
import { shopCheckoutSchema } from "@/lib/validations";

interface ResolvedItem {
  productId: string;
  variantId: string | null;
  productName: string;
  variantLabel: string | null;
  unitPriceCents: number;
  quantity: number;
}

/** Offre "2e uniforme" — quand le panier contient au moins 1 chandail + 1 short
 *  + 1 paire de bas (produits marqués comme rôles du bundle), une paire de bas
 *  par combo devient gratuite. Recalculé côté serveur, jamais fait confiance au client. */
async function applyUniformBundleDiscount(items: ResolvedItem[]): Promise<ResolvedItem[]> {
  const { jersey, short, socks } = await getUniformBundleProducts();
  if (!jersey || !short || !socks) return items;

  const qtyFor = (productId: string) => items.filter((i) => i.productId === productId).reduce((sum, i) => sum + i.quantity, 0);
  let freeRemaining = Math.min(qtyFor(jersey.id), qtyFor(short.id), qtyFor(socks.id));
  if (freeRemaining <= 0) return items;

  const result: ResolvedItem[] = [];
  for (const item of items) {
    if (item.productId === socks.id && freeRemaining > 0) {
      const freeQty = Math.min(freeRemaining, item.quantity);
      const paidQty = item.quantity - freeQty;
      freeRemaining -= freeQty;
      if (freeQty > 0) result.push({ ...item, quantity: freeQty, unitPriceCents: 0, variantLabel: "Offert — 2e uniforme" });
      if (paidQty > 0) result.push({ ...item, quantity: paidQty });
    } else {
      result.push(item);
    }
  }
  return result;
}

export async function POST(request: Request) {
  try {
    const payload = shopCheckoutSchema.parse(await request.json());

    // ── Les prix et l'inventaire viennent toujours du serveur, jamais du client ──
    const resolvedItems: ResolvedItem[] = [];
    for (const cartItem of payload.items) {
      const product = await getProduct(cartItem.productId);
      if (!product || !product.active) return jsonError("Un des articles du panier n'est plus disponible.", 409);

      let variant = null;
      if (cartItem.variantId) {
        variant = product.variants.find((v) => v.id === cartItem.variantId) ?? null;
        if (!variant || !variant.active) return jsonError("Une des variantes choisies n'est plus disponible.", 409);
        if (variant.inventory_count < cartItem.quantity) {
          return jsonError(`Il ne reste plus assez de "${product.name} — ${variant.label}" en stock.`, 409);
        }
      } else if (product.inventory_count < cartItem.quantity) {
        return jsonError(`Il ne reste plus assez de "${product.name}" en stock.`, 409);
      }

      resolvedItems.push({
        productId: product.id,
        variantId: variant?.id ?? null,
        productName: product.name,
        variantLabel: variant?.label ?? null,
        unitPriceCents: product.price_cents,
        quantity: cartItem.quantity
      });
    }

    let finalItems: ResolvedItem[];
    const isChristmasBag = payload.offer === "sac-noel";
    if (isChristmasBag) {
      // Offre de Noël du sac à dos (lien privé /prive/sac-noel) : un seul article, le sac, prix par palier.
      if (!isChristmasBagOfferOpen()) return jsonError("L'offre de Noël sur le sac à dos est terminée.", 409);
      const bag = await getSignupBonusProduct();
      const only = resolvedItems[0];
      if (!bag || resolvedItems.length !== 1 || only.productId !== bag.id || only.variantId) {
        return jsonError("Cette offre vaut seulement pour le sac à dos New Valkyria.", 422);
      }
      if (only.quantity > CHRISTMAS_BAG_MAX_QUANTITY) return jsonError(`${CHRISTMAS_BAG_MAX_QUANTITY} sacs au maximum par commande.`, 422);
      const reserved = await countOfferItemsReserved(CHRISTMAS_BAG_LABEL, CHRISTMAS_BAG_HOLD_MINUTES + 5);
      const left = CHRISTMAS_BAG_TIERS.reduce((sum, t) => sum + t.size, 0) - reserved;
      if (left <= 0) return jsonError("Les derniers sacs à 45 $ sont tous partis. Merci !", 409);
      if (only.quantity > left) return jsonError(`Il reste seulement ${left} sac${left > 1 ? "s" : ""} à 45 $.`, 409);
      const prices = christmasBagUnitPrices(reserved, only.quantity, bag.price_cents);
      const byPrice = new Map<number, number>();
      for (const price of prices) byPrice.set(price, (byPrice.get(price) ?? 0) + 1);
      finalItems = [...byPrice].map(([price, quantity]) => ({
        ...only,
        quantity,
        unitPriceCents: price,
        // Le libellé sert à compter les sacs vendus au prix de Noël : le prix régulier n'en porte pas.
        variantLabel: price < bag.price_cents ? CHRISTMAS_BAG_LABEL : null
      }));
    } else {
      finalItems = await applyUniformBundleDiscount(resolvedItems);
    }

    const { orderId, totalCents } = await createOrder({
      customerName: payload.customerName,
      customerEmail: payload.customerEmail,
      customerPhone: payload.customerPhone || null,
      shippingAddress: payload.shippingAddress || null,
      shippingCity: payload.shippingCity || null,
      shippingPostalCode: payload.shippingPostalCode || null,
      items: finalItems,
      // Chaque article vient d'être vérifié en stock : le parent choisira la séance de la remise (JP, 25 nov. 2026).
      inStock: true
    });

    try {
      const stripe = getStripeClient();
      const baseUrl = getRequestOrigin(request);

      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer_email: payload.customerEmail,
        payment_method_types: ["card"],
        // Pas de code promo par-dessus le prix de Noël ; la page garde le prix 30 minutes.
        allow_promotion_codes: !isChristmasBag,
        ...(isChristmasBag ? { expires_at: Math.floor(Date.now() / 1000) + CHRISTMAS_BAG_HOLD_MINUTES * 60 + 60 } : {}),
        line_items: finalItems.map((item) => ({
          quantity: item.quantity,
          price_data: {
            currency: "cad",
            product_data: { name: item.variantLabel ? `${item.productName} — ${item.variantLabel}` : item.productName },
            unit_amount: item.unitPriceCents
          }
        })),
        metadata: { checkoutType: "shop-order", orderId, ...(isChristmasBag ? { offer: "sac-noel" } : {}) },
        success_url: `${baseUrl}/confirmation?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: isChristmasBag ? `${baseUrl}/prive/sac-noel?cancelled=1` : `${baseUrl}/boutique?cancelled=1`
      });

      if (!session.url) throw new Error("Stripe n'a pas retourné d'URL de paiement.");

      await setOrderCheckoutSession(orderId, session.id);

      return NextResponse.json({ checkoutUrl: session.url, totalCents });
    } catch (stripeError) {
      await cancelOrder(orderId).catch(() => {});
      throw stripeError;
    }
  } catch (error) {
    if (error instanceof ZodError) return jsonError(error.issues[0]?.message ?? "Données invalides", 422);
    if (error instanceof Error) return jsonError(error.message, 422);
    return jsonError("Erreur serveur", 500);
  }
}
