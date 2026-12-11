/** Offre de Noël du sac à dos (JP, 11 déc. 2026) : lien privé /prive/sac-noel envoyé aux familles.
 *  Les 10 premiers sacs à 45 $, les 10 suivants à 55 $, ensuite le prix régulier du produit,
 *  jusqu'au dimanche 13 décembre 2026 à 23 h 59 (heure de Montréal). Le prix est toujours
 *  calculé côté serveur à partir des commandes déjà passées, jamais fait confiance au client. */

export const CHRISTMAS_BAG_OFFER_KEY = "sac-noel" as const;

/** Libellé posé sur l'article de commande : c'est lui qui sert à compter les sacs vendus au prix de Noël. */
export const CHRISTMAS_BAG_LABEL = "Prix de Noël";

/** Dimanche 13 déc. 2026, 23 h 59 59 à Montréal (UTC-5). */
export const CHRISTMAS_BAG_ENDS_AT = new Date("2026-12-14T04:59:59Z");

export const CHRISTMAS_BAG_TIERS = [
  { size: 10, priceCents: 4500 },
  { size: 10, priceCents: 5500 }
] as const;

export const CHRISTMAS_BAG_MAX_QUANTITY = 3;

export function isChristmasBagOfferOpen(now = Date.now()): boolean {
  return now <= CHRISTMAS_BAG_ENDS_AT.getTime();
}

/** Prix de chaque sac d'une commande, selon le nombre de sacs déjà réservés au prix de Noël. */
export function christmasBagUnitPrices(alreadyReserved: number, quantity: number, regularPriceCents: number): number[] {
  const prices: number[] = [];
  for (let i = 0; i < quantity; i++) {
    const position = alreadyReserved + i;
    let limit = 0;
    let price = regularPriceCents;
    for (const tier of CHRISTMAS_BAG_TIERS) {
      limit += tier.size;
      if (position < limit) {
        price = tier.priceCents;
        break;
      }
    }
    prices.push(price);
  }
  return prices;
}

export interface ChristmasBagStatus {
  open: boolean;
  /** Prix du prochain sac. */
  currentPriceCents: number;
  /** Sacs qui restent au prix du prochain sac (0 quand on est au prix régulier). */
  leftAtCurrentPrice: number;
  /** Sacs qui restent au prix de Noël, tous paliers confondus. */
  leftAtChristmasPrice: number;
  regularPriceCents: number;
}

export function christmasBagStatus(alreadyReserved: number, regularPriceCents: number, now = Date.now()): ChristmasBagStatus {
  const total = CHRISTMAS_BAG_TIERS.reduce((sum, t) => sum + t.size, 0);
  let limit = 0;
  let leftAtCurrentPrice = 0;
  for (const tier of CHRISTMAS_BAG_TIERS) {
    limit += tier.size;
    if (alreadyReserved < limit) {
      leftAtCurrentPrice = limit - alreadyReserved;
      break;
    }
  }
  return {
    open: isChristmasBagOfferOpen(now),
    currentPriceCents: christmasBagUnitPrices(alreadyReserved, 1, regularPriceCents)[0],
    leftAtCurrentPrice,
    leftAtChristmasPrice: Math.max(0, total - alreadyReserved),
    regularPriceCents
  };
}

/** Une commande en attente de paiement garde son prix 30 minutes (durée de la page Stripe) ;
 *  passé ce délai, Stripe annule la session et la commande est annulée par le webhook. */
export const CHRISTMAS_BAG_HOLD_MINUTES = 30;
