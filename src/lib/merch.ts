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
  sketch?: "impermeable" | "tapis" | "ballon";
  /** Fiche du fournisseur (Alibaba) envoyée par JP. */
  supplierUrl?: string;
}

export const MERCH_STATUSES: MerchStatus[] = ["En création", "Échantillon", "Commandé", "En place"];

export const MERCH_ITEMS: MerchItem[] = [
  {
    id: "impermeable",
    name: "Imperméable New Valkyria",
    status: "En création",
    purpose: "Le cadeau des 30 premières inscrites de la saison 2027-2028 (comme le sac à dos de cette saison) : leur imperméable pour les journées de pluie, en plus du maillot (JP, 16 déc. 2026).",
    specs: [
      "Veste double couche imperméable (fiche du fournisseur), capuche, fermeture éclair pleine longueur, cordon de serrage au bas",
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
    supplierUrl: "https://www.alibaba.com/product-detail/Kids-Double-Layer-Jacket-Waterproof-Outdoor_1601584327259.html",
    boards: [
      { src: "/brand/marchandisage/impermeable-choix.jpg", label: "Nuit ou Blanc : les deux côte à côte" },
      { src: "/brand/marchandisage/impermeable-nuit.jpg", label: "Planche fournisseur, version Nuit" },
      { src: "/brand/marchandisage/impermeable-blanc.jpg", label: "Planche fournisseur, version Blanc" }
    ],
    sketch: "impermeable"
  },
  {
    id: "tapis",
    name: "Tapis d'entraînement Valkyria Lab",
    status: "En création",
    purpose: "Le tapis des routines de ball mastery à la maison : offert ou vendu dans le Valkyria Lab, pour que la joueuse travaille ses gestes entre deux pratiques.",
    specs: [
      "60 × 90 cm, polyester sur caoutchouc antidérapant, pliable (modèle de départ du fournisseur)",
      "Impression pleine surface aux couleurs de l'école : fond Nuit ou Violet, lignes et flèches lavande, 7 pastilles de pied numérotées dans l'ordre de la routine",
      "NEW VALKYRIA en lettrage Valkyria Rune en haut, VALKYRIA LAB en bas, terrain de soccer en filigrane",
      "Prix du fournisseur : 4,03 $ US pièce de 5 à 199, 3,31 $ US de 200 à 499 ; échantillon à 4,32 $ US (logo personnalisé possible)"
    ],
    colorways: [
      { name: "Nuit", combo: 2, body: "#09070E", accent: "#B090C8", ink: "#FFFFFF" },
      { name: "Violet", combo: 4, body: "#5B2A86", accent: "#C8AAE0", ink: "#FFFFFF" }
    ],
    steps: [
      "Choisir la version : Nuit ou Violet",
      "Envoyer la planche au fournisseur et commander un échantillon imprimé à nos couleurs",
      "Tester l'échantillon avec la routine Maestro 2.0 (les pastilles suivent l'ordre des gestes)",
      "Décider : offert avec le Valkyria Lab ou vendu à part, et le prix",
      "L'ajouter au Valkyria Lab et à la boutique"
    ],
    reference: "/brand/marchandisage/tapis-modele.jpg",
    supplierUrl: "https://www.alibaba.com/product-detail/Soccer-Footstep-Training-Mat-60x90CM-Non_1601177584955.html",
    boards: [{ src: "/brand/marchandisage/tapis-choix.jpg", label: "Nuit ou Violet : planche fournisseur" }],
    link: { href: "/admin/valkyria-lab", label: "Ouvrir le Valkyria Lab" },
    sketch: "tapis"
  },
  {
    id: "ballon",
    name: "Ballon de l'académie",
    status: "En création",
    purpose: "Le ballon New Valkyria, d'une couleur contraire à celle de l'académie (l'or et le blanc, à l'opposé du violet) : il ressort sur le gazon, devant nos maillots et dans chaque photo ou vidéo. Six designs au choix, tous posés sur les panneaux « étoiles » du fournisseur.",
    specs: [
      "Coupe : panneaux « étoiles » du fournisseur (12 étoiles et 20 panneaux triangulaires), la même construction que le ballon de la Ligue des champions ; seuls les couleurs et le motif changent",
      "Couleurs contraires au violet : or des étoiles (#F2B53A), blanc et nuit ; jamais de violet ni de vert dans le ballon",
      "Écusson New Valkyria au cœur d'une étoile ; filets et motifs qui font lire la rotation du ballon à la vidéo",
      "Taille 4 pour les 8 à 12 ans, taille 5 pour les 13 ans et plus ; cousu thermiquement (qualité match), modèle Aiju « Euro »",
      "Prix et minimum de commande : à lire sur la fiche du fournisseur (Alibaba bloque la lecture automatique)"
    ],
    colorways: [],
    steps: [
      "Choisir un des six designs",
      "Envoyer la planche au fournisseur : panneaux « étoiles », prix en taille 4 et 5, minimum avec logo, délai",
      "Commander un échantillon, le filmer à une pratique (gazon, gymnase) pour vérifier qu'il ressort",
      "Décider : ballon des pratiques, cadeau, vente à la boutique ou au Valkyria Lab"
    ],
    reference: "/brand/marchandisage/ballon-modele.jpg",
    supplierUrl: "https://www.alibaba.com/product-detail/Aiju-Euro-High-Quality-Professional-Customized_1601266473845.html",
    boards: [{ src: "/brand/marchandisage/ballon-choix.jpg", label: "Les six designs sur gazon et devant nos maillots" }],
    sketch: "ballon"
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
