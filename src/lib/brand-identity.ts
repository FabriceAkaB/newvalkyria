/** Identité visuelle de New Valkyria (JP, 9 déc. 2026, P3.2.10 « charte graphique ») : le seul endroit où vivent
 *  les couleurs, les polices, le lettrage, les règles, le texte de chaque compte et les images prêtes à déposer.
 *  Lu par la page admin /admin/contenu/identite et par le générateur d'images scripts/brand/make-social.ts.
 *  Toute nouvelle image de marque se fabrique à partir d'ici, jamais avec des couleurs ou des textes écrits ailleurs. */

export const SITE = "https://www.newvalkyria.com";

export interface BrandColor {
  name: string;
  hex: string;
  role: string;
}

export const BRAND_COLORS: BrandColor[] = [
  { name: "Nuit", hex: "#09070E", role: "Fond de toutes nos images et du site. Le noir de New Valkyria." },
  { name: "Violet Valkyria", hex: "#5B2A86", role: "Boutons d'action (courriels, essai gratuit). La couleur qui fait agir." },
  { name: "Mauve", hex: "#72499A", role: "Deuxième couleur : bandes, détails, dégradés." },
  { name: "Lavande", hex: "#B090C8", role: "Couleur d'accent : le mot important d'une image, les pastilles." },
  { name: "Lavande douce", hex: "#C8AAE0", role: "Sous-titres et chiffres sur fond sombre." },
  { name: "Blanc", hex: "#FFFFFF", role: "Titres sur photo sombre." }
];

export interface BrandFont {
  name: string;
  role: string;
  usage: string;
  source: string;
}

export const BRAND_FONTS: BrandFont[] = [
  {
    name: "Valkyria Rune",
    role: "Lettrage principal",
    usage: "Les gros titres des images (2 à 4 mots) : couvertures, reflets, publications épinglées, miniatures. Jamais pour un paragraphe.",
    source: "Dessiné pour New Valkyria (traits droits, O en losange, esprit nordique du maillot de la Norvège 2026). Il nous appartient : aucune licence à payer."
  },
  {
    name: "Oswald",
    role: "Police d'appui",
    usage: "Sous-titres, phrases courtes, lieux et dates sur les images ; titres du site.",
    source: "Google Fonts, libre (OFL). Déjà celle du site."
  },
  {
    name: "Barlow Semi Condensed",
    role: "Texte du site",
    usage: "Les paragraphes du site public.",
    source: "Google Fonts, libre (OFL)."
  },
  {
    name: "Inter",
    role: "Admin et espace famille",
    usage: "Les écrans de l'admin, du portail et de l'espace famille.",
    source: "Libre (OFL)."
  }
];

/** La phrase qui décrit l'école, identique partout (Google, Facebook, Instagram, YouTube, TikTok, annuaires). */
export const BRAND_SENTENCE = "New Valkyria, école de soccer 100 % filles, 8 à 14 ans, Laurentides et Lanaudière.";

/** La promesse, construite avec l'équation de valeur d'Alex Hormozi ($100M Offers) : le résultat rêvé, la preuve
 *  que ça marche, le peu de temps et d'effort, et le risque enlevé. Chaque bio, couverture et publication épinglée
 *  en reprend au moins deux morceaux, et finit par l'essai gratuit. */
export const BRAND_PROMISE: { label: string; text: string }[] = [
  { label: "Résultat rêvé (ce que le parent veut)", text: "Votre fille plus confiante avec le ballon, et qui aime y aller." },
  { label: "Preuve que ça marche", text: "Bulletin de progression deux fois par saison, vidéos de progression, mots des parents (note de 4,9 sur 5 sur le site)." },
  { label: "Peu d'effort pour la famille", text: "Près de chez vous (Sainte-Thérèse, Prévost, Terrebonne), en soirée, horaire par année de naissance." },
  { label: "Risque enlevé", text: "Essai gratuit, sans engagement ; garantie progression annoncée sur le site." },
  { label: "Ce qui nous rend uniques", text: "100 % filles, petits groupes (un éducateur pour 6 à 8), ballon au pied dès la première minute." }
];

/** Ce que font les meilleurs (regardé le 9 déc. 2026) et ce qu'on en garde. */
export const BRAND_BENCHMARK: { who: string; keep: string }[] = [
  { who: "Footie Elite (concurrent direct, Montréal)", keep: "Bio en 4 lignes : quoi, âge, villes, appel. Reflets en icônes (résultats, camp, coachs, témoignages). Chaque vidéo a un titre en bande de couleur lisible dans la grille." },
  { who: "Barça Academy", keep: "Le nom de l'école partout, catégorie « école », âges dans la bio, une seule couleur de marque dans toutes les images." },
  { who: "Alex Hormozi", keep: "Une seule offre gratuite et claire dans chaque bio (son « roadmap », pour nous l'essai gratuit), même photo et même phrase sur tous les réseaux, la preuve avant tout." }
];

export const BRAND_RULES: string[] = [
  "On écrit « école de soccer 100 % filles », jamais « académie » seul, dans tout ce qui est public.",
  "Toujours « soccer pour filles » et le nom de la ville dans la légende d'une publication (Sainte-Thérèse, Prévost, Terrebonne).",
  "Photos sombres et contrastées, la joueuse et le ballon au centre ; jamais de garçon sur nos images ni dans nos vidéos.",
  "Seulement des filles dont la famille a donné l'autorisation photo et vidéo.",
  "Une seule couleur d'accent par image (lavande) ; le reste en blanc sur la nuit.",
  "Le lettrage Valkyria Rune pour 2 à 4 mots, Oswald pour le reste. Jamais plus de deux polices sur une image.",
  "Jamais le pointage d'un match sur une image publique : on montre l'effort, les gestes, la progression.",
  "Chaque bio et chaque légende finit par le même appel : l'essai gratuit.",
  "Le logo garde toujours ses couleurs et de l'espace autour ; on ne le déforme pas et on ne change pas sa couleur."
];

export interface BrandAccountKit {
  id: "instagram" | "facebook" | "youtube" | "tiktok";
  service: string;
  url: string;
  /** Lien de la bio : l'essai gratuit avec le réseau, pour compter les familles que chaque compte amène. */
  link: string;
  fields: { label: string; value: string; limit?: number }[];
  extras: { label: string; items: string[] }[];
  images: string[];
}

const essai = (source: string) => `${SITE}/inscription/essai?source=${source}`;

export const ACCOUNT_KITS: BrandAccountKit[] = [
  {
    id: "instagram",
    service: "Instagram",
    url: "https://www.instagram.com/newvalkyria_ac",
    link: essai("instagram"),
    fields: [
      { label: "Nom (cherché par Instagram)", value: "New Valkyria | Soccer filles", limit: 64 },
      { label: "Catégorie", value: "École de sport" },
      { label: "Bio", value: "Votre fille plus confiante avec le ballon ⚽\nÉcole de soccer 100 % filles · 8 à 14 ans\n📍 Sainte-Thérèse · Prévost · Terrebonne\n👇 Essai gratuit", limit: 150 },
      { label: "Lien", value: essai("instagram") }
    ],
    extras: [
      { label: "Reflets (stories à la une), dans cet ordre", items: ["Résultats : les progrès des filles (avant / après, bulletins, vidéos)", "Essai : comment se passe l'essai gratuit", "Programmes : les groupes et l'horaire", "Parents : ce que disent les familles", "Matchs : nos matchs contre d'autres clubs", "Été 2027 : les camps et Valkyria Été", "Équipe : les éducateurs"] },
      { label: "Couverture de chaque reel", items: ["Titre en bande lavande en haut (gabarit « couverture-reel »), 2 à 5 mots, pour que la grille se lise comme celle de Footie Elite"] },
      { label: "Publications épinglées (3)", items: ["Essai gratuit", "100 % filles", "Ils en parlent (mot d'un parent)"] }
    ],
    images: ["instagram-epingle-1-essai.jpg", "instagram-epingle-2-filles.jpg", "instagram-epingle-3-parents.jpg", "reflet-resultats.png", "reflet-essai.png", "reflet-programmes.png", "reflet-matchs.png", "reflet-parents.png", "reflet-ete-2027.png", "reflet-equipe.png", "couverture-reel-geste.jpg", "couverture-reel-match.jpg", "couverture-reel-progres.jpg", "photo-profil.png"]
  },
  {
    id: "facebook",
    service: "Facebook",
    url: "https://www.facebook.com/profile.php?id=61578578825876",
    link: essai("facebook"),
    fields: [
      { label: "Nom de la page", value: "New Valkyria" },
      { label: "Catégories", value: "École de sport · Club sportif · Camp d'été" },
      { label: "Intro", value: "Votre fille plus confiante avec le ballon. École de soccer 100 % filles, 8-14 ans. Essai gratuit.", limit: 101 },
      { label: "Site Web", value: essai("facebook") },
      { label: "Courriel", value: "info@newvalkyria.com" },
      { label: "Heures", value: "Tous les jours, 9 h à 20 h (comme la fiche Google)" },
      { label: "Bouton d'action", value: "« S'inscrire » vers le lien de l'essai gratuit" }
    ],
    extras: [
      { label: "À régler aussi", items: ["Avis (recommandations) ouverts", "Zone desservie : Laurentides et Lanaudière, sans adresse publique", "Publication épinglée : l'essai gratuit", "Même photo de profil que Google (le logo)"] }
    ],
    images: ["facebook-couverture.jpg", "photo-profil.png", "instagram-epingle-1-essai.jpg"]
  },
  {
    id: "youtube",
    service: "YouTube",
    url: "https://www.youtube.com/@academie_newvalkyria",
    link: essai("youtube"),
    fields: [
      { label: "Nom de la chaîne", value: "New Valkyria | École de soccer 100 % filles" },
      {
        label: "Description",
        value:
          "Votre fille plus confiante avec le ballon. New Valkyria est une école de soccer 100 % filles pour les joueuses de 8 à 14 ans dans les Laurentides et Lanaudière (Sainte-Thérèse, Prévost, Terrebonne). Ici : nos pratiques, nos matchs, les progrès de nos joueuses et des conseils aux parents. Petits groupes (un éducateur pour 6 à 8 joueuses), ballon au pied dès la première minute, bulletin de progression deux fois par saison. Votre fille peut faire un essai gratuit avec son groupe d'âge, sans engagement : lien ci-dessous.",
        limit: 1000
      },
      { label: "Liens", value: `Essai gratuit : ${essai("youtube")}\nSite : ${SITE}\nInstagram : https://www.instagram.com/newvalkyria_ac` },
      { label: "Mots-clés de la chaîne", value: "soccer pour filles, école de soccer, soccer féminin, Sainte-Thérèse, Prévost, Terrebonne, Laurentides, Lanaudière, ball mastery, New Valkyria" }
    ],
    extras: [
      { label: "Listes de lecture", items: ["Nos pratiques", "Nos matchs", "La progression de nos joueuses", "Conseils aux parents", "Ce que disent les familles"] },
      { label: "Titres des vidéos", items: ["Toujours « soccer pour filles » + la ville quand ça s'y prête, ex. « Une pratique de soccer pour filles à Sainte-Thérèse »"] }
    ],
    images: ["youtube-banniere.jpg", "photo-profil.png"]
  },
  {
    id: "tiktok",
    service: "TikTok",
    url: "https://www.tiktok.com/@newvalkyria",
    link: essai("tiktok"),
    fields: [
      { label: "Nom", value: "New Valkyria | Soccer filles", limit: 30 },
      { label: "Bio", value: "Soccer 100 % filles · 8-14 ans ⚽\n📍 Laurentides · 👇 Essai gratuit", limit: 80 },
      { label: "Lien", value: `${essai("tiktok")} (compte professionnel requis)` }
    ],
    extras: [{ label: "Listes de lecture", items: ["Ball mastery", "Nos matchs", "Coulisses des pratiques", "Parents"] }],
    images: ["photo-profil.png"]
  }
];

/** Images de marque générées (public/brand/reseaux), avec leur format. */
export const BRAND_IMAGES: { file: string; label: string; size: string }[] = [
  { file: "facebook-couverture.jpg", label: "Couverture Facebook", size: "1640 × 624" },
  { file: "youtube-banniere.jpg", label: "Bannière YouTube", size: "2560 × 1440" },
  { file: "instagram-epingle-1-essai.jpg", label: "Publication épinglée : Essai gratuit", size: "1080 × 1350" },
  { file: "instagram-epingle-2-filles.jpg", label: "Publication épinglée : 100 % filles", size: "1080 × 1350" },
  { file: "instagram-epingle-3-parents.jpg", label: "Publication épinglée : Ils en parlent", size: "1080 × 1350" },
  { file: "reflet-resultats.png", label: "Reflet : Résultats", size: "1080 × 1920" },
  { file: "reflet-essai.png", label: "Reflet : Essai", size: "1080 × 1920" },
  { file: "reflet-programmes.png", label: "Reflet : Programmes", size: "1080 × 1920" },
  { file: "reflet-matchs.png", label: "Reflet : Matchs", size: "1080 × 1920" },
  { file: "reflet-parents.png", label: "Reflet : Parents", size: "1080 × 1920" },
  { file: "reflet-ete-2027.png", label: "Reflet : Été 2027", size: "1080 × 1920" },
  { file: "reflet-equipe.png", label: "Reflet : Équipe", size: "1080 × 1920" },
  { file: "couverture-reel-geste.jpg", label: "Couverture de reel : Le geste du jour", size: "1080 × 1920" },
  { file: "couverture-reel-match.jpg", label: "Couverture de reel : Match", size: "1080 × 1920" },
  { file: "couverture-reel-progres.jpg", label: "Couverture de reel : Avant / après", size: "1080 × 1920" },
  { file: "photo-profil.png", label: "Photo de profil (logo)", size: "720 × 720" },
  { file: "lettrage-valkyria-rune.png", label: "Planche du lettrage Valkyria Rune", size: "1600 × 1100" }
];
