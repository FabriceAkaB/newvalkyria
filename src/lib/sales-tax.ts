import { SALES_TAX_RATE, STRIPE_PERCENT } from "@/lib/launch-calculator";

/** TPS et TVQ des programmes (JP, 27 déc. 2026 : « applique-la, même si ce n'est pas de l'argent qu'on va garder » et « pour
 *  pas qu'on soit délusionnel »). Pur, testé. Lu le 27 déc. 2026 :
 *  - l'instruction d'un sport par une compagnie à but lucratif est taxable, même pour des enfants de 14 ans et moins ;
 *    l'exemption des programmes récréatifs est pour les organismes sans but lucratif et les villes ;
 *  - un camp de jour peut être exempté si son but principal est de garder les enfants, pas de les entraîner : à confirmer ;
 *  - 30 000 $ de ventes dans un seul trimestre : les taxes commencent dès la vente qui dépasse ; sur quatre trimestres :
 *    un mois après la fin du trimestre. */
export const GST = 0.05;
export const QST = 0.09975;
export const TAX_SOURCES = [
  { label: "Cours de sport et camps, Agence du revenu du Canada", url: "https://www.canada.ca/en/revenue-agency/services/forms-publications/publications/21-1/child-care-services.html" },
  { label: "Quand s'inscrire et commencer à percevoir", url: "https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/gst-hst-businesses/when-register-charge.html" },
  { label: "Petit fournisseur, Revenu Québec", url: "https://www.revenuquebec.ca/fr/entreprises/taxes/tpstvh-et-tvq/inscription-aux-fichiers-de-la-tps-et-de-la-tvq/petit-fournisseur/" }
];
/** Prix que la famille paie, au cent près. */
export const withTax = (price: number) => Math.round(price * (1 + SALES_TAX_RATE) * 100) / 100;
/** Le prix de l'académie quand la taxe est déjà dedans. */
export const beforeTax = (price: number) => price / (1 + SALES_TAX_RATE);

export interface TaxOf {
  gst: number;
  qst: number;
  total: number;
  /** Ce que la carte prend sur la partie taxes : ça, l'académie le paie. */
  cardFee: number;
}
/** Taxes sur des ventes avant taxes, en dollars. */
export const taxOn = (sales: number): TaxOf => ({ gst: sales * GST, qst: sales * QST, total: sales * (GST + QST), cardFee: sales * (GST + QST) * STRIPE_PERCENT });
