/** Marchandisage de New Valkyria (JP, 9 déc. 2026) : les articles aux couleurs de l'école, offerts ou vendus,
 *  du « en création » au « en place ». Pur : lu par /admin/contenu/marchandisage. Couleurs tirées de la charte
 *  (brand-identity.ts) ; le dessin technique de chaque article est fait par merch-sketch.tsx. */

export type MerchStatus = "En création" | "Échantillon" | "Commandé" | "En place";

export interface MerchColorway {
  name: string;
  /** Combinaison numérotée de la charte (BRAND_COMBOS). */
  combo: number;
  body: string;
  accent: string;
  ink: string;
}

export interface MerchItem {
  id: string;
  name: string;
  status: MerchStatus;
  purpose: string;
  specs: string[];
  colorways: MerchColorway[];
  steps: string[];
  /** Photo du modèle de départ (fournisseur), si on en a une. */
  reference?: string;
  /** Planches de présentation prêtes à envoyer (scripts/brand/make-merch.ts). */
  boards?: { src: string; label: string }[];
  /** Écran de l'admin qui gère déjà l'article. */
  link?: { href: string; label: string };
  sketch?: "impermeable";
}

export const MERCH_STATUSES: MerchStatus[] = ["En création", "Échantillon", "Commandé", "En place"];

export const MERCH_ITEMS: MerchItem[] = [
  {
    id: "impermeable",
    name: "Imperméable New Valkyria",
    status: "En création",
    purpose: "Le cadeau de la prochaine saison : chaque fille de l'académie reçoit son imperméable, en plus de son maillot.",
    specs: [
      "Coupe sport légère avec capuche, fermeture éclair pleine longueur, cordon de serrage au bas",
      "Tissu déperlant, séchage rapide, respirant et extensible (comme le modèle de départ)",
      "Panneaux de côté et bande d'épaule en couleur d'accent, poignets élastiques",
      "Écusson New Valkyria brodé sur le cœur, NEW VALKYRIA en lettrage Valkyria Rune dans le dos",
      "Option cadeau : le prénom de la joueuse sous le lettrage, dans le dos",
      "Tailles enfant 8 à 14 ans ; quantité : filles de la saison + 10 %"
    ],
    colorways: [
      { name: "Nuit", combo: 2, body: "#09070E", accent: "#B090C8", ink: "#FFFFFF" },
      { name: "Blanc", combo: 9, body: "#FFFFFF", accent: "#5B2A86", ink: "#09070E" }
    ],
    steps: [
      "Choisir la version : Nuit ou Blanc",
      "Demander à 2 ou 3 fournisseurs avec marquage : prix pour 100, délais, tailles",
      "Recevoir un échantillon et le faire essayer à 2 filles",
      "Ajouter le coût au kit de la saison (Lancer un projet › Ce que la famille reçoit)",
      "Commander au moins 60 jours avant le début de la saison"
    ],
    reference: "/brand/marchandisage/impermeable-modele.jpg",
    boards: [
      { src: "/brand/marchandisage/impermeable-choix.jpg", label: "Nuit ou Blanc : les deux côte à côte" },
      { src: "/brand/marchandisage/impermeable-nuit.jpg", label: "Planche fournisseur, version Nuit" },
      { src: "/brand/marchandisage/impermeable-blanc.jpg", label: "Planche fournisseur, version Blanc" }
    ],
    sketch: "impermeable"
  },
  {
    id: "maillot",
    name: "Maillot de la saison",
    status: "En place",
    purpose: "Offert à chaque fille inscrite, à chaque saison : une couleur l'été, une autre l'hiver.",
    specs: ["Jamais facturé aux parents", "Commande suivie automatiquement (tâche 45 jours avant la date limite)"],
    colorways: [],
    steps: [],
    link: { href: "/admin/inventaire", label: "Voir le maillot de la saison" }
  }
];
