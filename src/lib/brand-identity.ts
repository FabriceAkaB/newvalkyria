/** Identité visuelle de New Valkyria (JP, 9 déc. 2026, P3.2.10 « charte graphique ») : le seul endroit où vivent
 *  les couleurs, les polices, le lettrage, les règles, le texte de chaque compte et les images prêtes à déposer.
 *  Lu par la page admin /admin/contenu/identite et par le générateur d'images scripts/brand/make-social.ts.
 *  Toute nouvelle image de marque se fabrique à partir d'ici, jamais avec des couleurs ou des textes écrits ailleurs. */

export const SITE = "https://www.newvalkyria.com";

export interface BrandColor {
  name: string;
  hex: string;
  /** Variable CSS du site (fichier public/brand/valkyria-tokens.css). */
  token: string;
  group: "Base" | "Violet" | "Neutre" | "Accent rare";
  role: string;
  /** Part de la surface dans une image ou une page (règle 70 / 20 / 10). */
  share: string;
}

/** La palette exacte (JP, 9 déc. 2026). Le violet et la lavande sont ceux de l'écusson (échantillonnés sur le logo).
 *  Rien d'autre : une couleur qui n'est pas ici n'existe pas pour New Valkyria. */
export const BRAND_COLORS: BrandColor[] = [
  { name: "Nuit", hex: "#09070E", token: "--nv-nuit", group: "Base", role: "Le fond de New Valkyria : site, images, vidéos, maillots sombres.", share: "≈ 70 %" },
  { name: "Nuit profonde", hex: "#100E21", token: "--nv-nuit-2", group: "Base", role: "Cartes et sections posées sur la nuit (un cran plus clair).", share: "dans les 70 %" },
  { name: "Blanc", hex: "#FFFFFF", token: "--nv-blanc", group: "Base", role: "Titres et texte principal sur la nuit.", share: "≈ 20 %" },
  { name: "Violet Valkyria", hex: "#5B2A86", token: "--nv-violet", group: "Violet", role: "L'action : boutons « Essai gratuit », liens importants, bouton des courriels. Une seule action violette par écran.", share: "≤ 5 %" },
  { name: "Mauve", hex: "#72499A", token: "--nv-mauve", group: "Violet", role: "Profondeur : dégradés, survol des boutons, fonds de reflets.", share: "≤ 5 %" },
  { name: "Lavande", hex: "#B090C8", token: "--nv-lavande", group: "Violet", role: "L'accent : le mot important d'un titre, la bande des couvertures de reel, les petites étiquettes. Jamais en texte sur fond blanc.", share: "≈ 5 à 10 %" },
  { name: "Lavande douce", hex: "#C8AAE0", token: "--nv-lavande-douce", group: "Violet", role: "Sous-titres, chiffres et surtitres sur la nuit.", share: "petites touches" },
  { name: "Brume", hex: "#E8D8F5", token: "--nv-brume", group: "Violet", role: "Le seul fond clair : documents imprimés, affiches claires, encadrés de l'espace famille.", share: "fond des pièces claires" },
  { name: "Argent", hex: "#C3C2C8", token: "--nv-argent", group: "Neutre", role: "Texte courant secondaire sur la nuit (paragraphes, descriptions).", share: "texte" },
  { name: "Ardoise", hex: "#8E8D96", token: "--nv-ardoise", group: "Neutre", role: "Légendes, mentions, dates : le texte le plus discret permis sur la nuit (reste lisible).", share: "texte" },
  { name: "Or des étoiles", hex: "#F2B53A", token: "--nv-or", group: "Accent rare", role: "Seulement pour les étoiles, les avis, les championnes et les récompenses. Jamais un bouton, jamais un titre.", share: "≤ 2 %" }
];

/** Combinaisons de couleurs, à la manière du « Dictionary of Color Combinations » de Sanzo Wada : on ne choisit
 *  jamais une couleur seule, on choisit une combinaison numérotée de 2, 3 ou 4 couleurs, toujours la même pour le
 *  même usage. Les combinaisons sont les nôtres (tirées de notre palette) ; l'idée de les numéroter vient du livre. */
export interface BrandCombo {
  n: number;
  name: string;
  colors: { hex: string; share: number }[];
  use: string;
  /** Texte et fond qui portent la lecture dans cette combinaison (vérifiés par le test de contraste). */
  text: { fg: string; bg: string };
}

const HEX = Object.fromEntries(BRAND_COLORS.map((c) => [c.name, c.hex])) as Record<string, string>;

export const BRAND_COMBOS: BrandCombo[] = [
  { n: 1, name: "La signature", colors: [{ hex: HEX["Nuit"], share: 75 }, { hex: HEX["Blanc"], share: 25 }], use: "Le logo en mot, les titres, le pied de page, toute image sans photo.", text: { fg: HEX["Blanc"], bg: HEX["Nuit"] } },
  { n: 2, name: "Le mot qui compte", colors: [{ hex: HEX["Nuit"], share: 85 }, { hex: HEX["Lavande"], share: 15 }], use: "Un mot en lavande dans un titre blanc (« Essai GRATUIT »), surtitres, chiffres clés.", text: { fg: HEX["Lavande"], bg: HEX["Nuit"] } },
  { n: 3, name: "La bande", colors: [{ hex: HEX["Lavande"], share: 70 }, { hex: HEX["Nuit"], share: 30 }], use: "Bande de titre des couvertures de reel et des vidéos (texte nuit sur lavande).", text: { fg: HEX["Nuit"], bg: HEX["Lavande"] } },
  { n: 4, name: "L'action", colors: [{ hex: HEX["Violet Valkyria"], share: 80 }, { hex: HEX["Blanc"], share: 20 }], use: "Boutons « Essai gratuit », « S'inscrire », bouton des courriels.", text: { fg: HEX["Blanc"], bg: HEX["Violet Valkyria"] } },
  { n: 5, name: "La photo de match", colors: [{ hex: HEX["Nuit"], share: 70 }, { hex: HEX["Blanc"], share: 22 }, { hex: HEX["Lavande douce"], share: 8 }], use: "Publications épinglées, couvertures Facebook et YouTube : photo assombrie, titre blanc, sous-titre lavande douce.", text: { fg: HEX["Lavande douce"], bg: HEX["Nuit"] } },
  { n: 6, name: "La lueur", colors: [{ hex: HEX["Nuit profonde"], share: 60 }, { hex: HEX["Mauve"], share: 30 }, { hex: HEX["Lavande douce"], share: 10 }], use: "Reflets Instagram, fonds sans photo, écrans d'attente : lueur mauve au centre de la nuit.", text: { fg: HEX["Blanc"], bg: HEX["Mauve"] } },
  { n: 7, name: "Le papier", colors: [{ hex: HEX["Brume"], share: 70 }, { hex: HEX["Violet Valkyria"], share: 20 }, { hex: HEX["Nuit"], share: 10 }], use: "Pièces claires : affiches, dépliants, attestations, encadrés de l'espace famille.", text: { fg: HEX["Violet Valkyria"], bg: HEX["Brume"] } },
  { n: 8, name: "La championne", colors: [{ hex: HEX["Nuit"], share: 70 }, { hex: HEX["Blanc"], share: 20 }, { hex: HEX["Lavande"], share: 7 }, { hex: HEX["Or des étoiles"], share: 3 }], use: "Avis des parents, championnes du jour, récompenses, note 4,9 ★.", text: { fg: HEX["Or des étoiles"], bg: HEX["Nuit"] } },
  { n: 9, name: "Le courriel", colors: [{ hex: HEX["Blanc"], share: 75 }, { hex: HEX["Nuit"], share: 15 }, { hex: HEX["Violet Valkyria"], share: 7 }, { hex: HEX["Brume"], share: 3 }], use: "Courriels aux familles et pages imprimables : fond blanc, texte nuit, un bouton violet, encadré brume.", text: { fg: HEX["Nuit"], bg: HEX["Blanc"] } }
];

/** Paires interdites (contraste trop faible), vérifiées par le test. */
export const BRAND_FORBIDDEN_PAIRS: { fg: string; bg: string; why: string }[] = [
  { fg: HEX["Lavande"], bg: HEX["Blanc"], why: "Lavande sur blanc : illisible (contraste 2,7)." },
  { fg: "#7A7982", bg: HEX["Nuit profonde"], why: "L'ancien gris du site sur la nuit profonde : sous le seuil de lecture (4,4). Remplacé par Ardoise." },
  { fg: HEX["Mauve"], bg: HEX["Nuit"], why: "Mauve sur nuit : trop sombre pour du texte." }
];

export interface TypeStyle {
  name: string;
  font: "Valkyria Rune" | "Oswald" | "Barlow Semi Condensed" | "Inter";
  weight: number;
  /** Taille en pixels : ordinateur / téléphone. */
  size: [number, number];
  lineHeight: number;
  /** Espacement des lettres en em. */
  tracking: number;
  uppercase: boolean;
  use: string;
}

/** Échelle typographique du site vitrine (et des images). Une taille qui n'est pas ici ne s'utilise pas. */
export const TYPE_SCALE: TypeStyle[] = [
  { name: "Signature", font: "Valkyria Rune", weight: 400, size: [72, 44], lineHeight: 1, tracking: 0.17, uppercase: true, use: "Le nom NEW VALKYRIA et 2 à 4 mots-chocs (couvertures, héros d'une page de campagne). Dessiné en SVG, jamais en texte." },
  { name: "Titre 1", font: "Oswald", weight: 600, size: [56, 36], lineHeight: 1.05, tracking: 0.01, uppercase: true, use: "Le titre unique de chaque page." },
  { name: "Titre 2", font: "Oswald", weight: 600, size: [40, 28], lineHeight: 1.1, tracking: 0.01, uppercase: true, use: "Titre de section." },
  { name: "Titre 3", font: "Oswald", weight: 500, size: [24, 20], lineHeight: 1.2, tracking: 0.02, uppercase: false, use: "Titre de carte, de question." },
  { name: "Surtitre", font: "Oswald", weight: 500, size: [13, 12], lineHeight: 1.3, tracking: 0.18, uppercase: true, use: "Petite ligne au-dessus d'un titre, en lavande." },
  { name: "Texte", font: "Barlow Semi Condensed", weight: 400, size: [18, 16], lineHeight: 1.6, tracking: 0, uppercase: false, use: "Paragraphes, en blanc ou argent." },
  { name: "Petit texte", font: "Barlow Semi Condensed", weight: 400, size: [14, 14], lineHeight: 1.5, tracking: 0, uppercase: false, use: "Légendes, mentions, en ardoise." },
  { name: "Bouton", font: "Oswald", weight: 600, size: [15, 15], lineHeight: 1, tracking: 0.08, uppercase: true, use: "Texte des boutons." },
  { name: "Admin et espace famille", font: "Inter", weight: 400, size: [14, 15], lineHeight: 1.5, tracking: 0, uppercase: false, use: "Écrans de travail (charte docs/DESIGN_ADMIN.md)." }
];

/** Les numéros et les prénoms du chandail (JP, 21 déc. 2026 : « c'est vraiment la base »). Toujours ces chiffres-là, dessinés
 *  dans valkyria-rune.ts : jamais une police choisie par l'imprimeur, un fournisseur ou un générateur d'images. */
export const JERSEY_TRACKING = 3.8;
export const JERSEY_NUMBER_RULES: string[] = [
  "Toujours ces dix chiffres, sur chaque chandail, affiche et boîte. Aucune autre police.",
  "Seulement des traits droits. Le zéro est un losange étiré.",
  "L'épaisseur du trait est de 15 % de la hauteur, partout.",
  "Une seule couleur, sans contour ni ombre : nuit sur blanc, blanc ou lavande sur noir.",
  "Dans le dos : le prénom, puis le numéro dessous. Rien d'autre. Aucun numéro devant.",
  "Le prénom prend les mêmes lettres, en majuscules, avec ses accents. Les lettres ne se touchent jamais."
];

/** Mesures du site vitrine. */
export const BRAND_LAYOUT = {
  spacing: [4, 8, 12, 16, 24, 32, 48, 64, 96],
  radius: { bouton: 8, champ: 8, carte: 16, section: 32, pastille: 999 },
  grid: { maxWidth: 1200, desktop: "12 colonnes, gouttière 24 px, marges 32 px", mobile: "4 colonnes, gouttière 16 px, marges 20 px" },
  button: { height: 48, paddingX: 24, mobileMinTarget: 44 },
  motion: "Apparition douce de 0,75 s vers le haut (classe reveal) ; rien ne clignote ; tout s'arrête si « réduire les mouvements »."
};

/** Éléments qui disent New Valkyria au premier coup d'œil. */
export const BRAND_ELEMENTS: { name: string; rule: string }[] = [
  { name: "L'écusson", rule: "La valkyrie ailée et ses trois étoiles. Toujours entier, sur la nuit ou sur blanc, avec un espace libre autour égal à la hauteur d'une étoile." },
  { name: "Le losange", rule: "Le O en losange du lettrage Valkyria Rune : sert de puce, de séparateur et de motif (reflets, filigrane des images)." },
  { name: "La bande lavande", rule: "Rectangle lavande derrière un titre nuit : signe des couvertures de reel et des vignettes vidéo." },
  { name: "Le trait", rule: "Trait lavande de 64 × 5 px avant une ligne d'appel (« Essai gratuit · lien en bio »)." },
  { name: "Le maillot", rule: "Un maillot offert à chaque saison, une couleur l'été et une autre l'hiver : il apparaît sur nos photos, jamais un autre club." },
  { name: "Les étoiles d'or", rule: "Seul usage de l'or : la note des parents et les championnes." }
];

/** Style des photos et vidéos. */
export const BRAND_PHOTO: { word: string; rule: string }[] = [
  { word: "Vraie", rule: "Nos filles, nos terrains, nos pratiques. Aucune photo d'agence." },
  { word: "Au ballon", rule: "La joueuse et le ballon au centre ; geste en cours plutôt que pose." },
  { word: "Sombre", rule: "Photo assombrie de 35 à 60 % sous le texte, contraste fort, jamais de filtre coloré." },
  { word: "Proche", rule: "Plan serré sur le visage concentré ou les pieds ; un plan large par série au plus." },
  { word: "Fière", rule: "Effort, sourire, coéquipières : on montre la progression, jamais le pointage." },
  { word: "Permise", rule: "Seulement les filles dont la famille a donné l'autorisation ; jamais de garçon." }
];

/** Ton de voix (comment New Valkyria parle). */
export const BRAND_VOICE = {
  sentence: "On parle comme une coach qui croit en ta fille : directe, chaleureuse, concrète.",
  attributes: ["Directe", "Chaleureuse", "Concrète", "Fière", "Exigeante avec bienveillance", "Québécoise"],
  say: ["école de soccer 100 % filles", "votre fille", "essai gratuit", "progression", "petits groupes", "ballon au pied"],
  avoid: ["académie (seul, en public)", "élite", "les meilleures", "garanti à 100 %", "promo", "points d'exclamation à la chaîne"]
};

/** Pour qui on parle. */
export const BRAND_AUDIENCE: { who: string; want: string }[] = [
  { who: "La mère ou le père d'une fille de 8 à 14 ans", want: "Que sa fille aime y aller, prenne confiance et progresse, près de chez eux et sans casse-tête d'horaire." },
  { who: "La joueuse", want: "Toucher le ballon tout le temps, être avec des filles, sentir qu'elle s'améliore." },
  { who: "Le club ou l'école partenaire", want: "Un partenaire sérieux, organisé, qui livre ce qui est promis." }
];

export const BRAND_INSIGHT = "Beaucoup de filles décrochent du soccer vers 12 ou 13 ans faute d'un milieu pensé pour elles. New Valkyria est ce milieu : 100 % filles, petits groupes, ballon au pied, progression qu'on voit.";

export const BRAND_PRINCIPLES: { name: string; text: string }[] = [
  { name: "La joueuse d'abord", text: "Chaque image montre une fille en action avant de montrer l'école." },
  { name: "Une idée par image", text: "Un titre de 2 à 4 mots, une ligne d'appui, un appel. Jamais plus." },
  { name: "Sombre et lumineux", text: "La nuit pour le fond, le blanc pour lire, la lavande pour guider l'œil." },
  { name: "Toujours la même main", text: "Mêmes combinaisons numérotées, mêmes tailles, mêmes marges : on nous reconnaît sans lire le nom." },
  { name: "Lisible par tous", text: "Toute paire texte et fond passe le contraste AA (4,5) ; la palette est vérifiée par un test." }
];

/** Ce qui ne suit pas encore la charte sur le site vitrine (relevé du 9 déc. 2026, avant toute refonte). */
export const BRAND_AUDIT: { finding: string; fix: string }[] = [
  { finding: "Plus de 120 codes de couleur différents dans la feuille de style commune du site, au lieu des 11 de la palette (gris et violets presque pareils, écrits à la main).", fix: "Remplacer chaque couleur par la variable de la palette la plus proche (valkyria-tokens.css)." },
  { finding: "Texte en blanc transparent à une quinzaine de niveaux différents (55 %, 58 %, 60 %, 62 %, 65 %…).", fix: "Deux niveaux seulement : Argent pour le texte secondaire, Ardoise pour les légendes." },
  { finding: "Le gris #7A7982 des petites mentions ne passe pas le contraste sur la nuit profonde (4,4 au lieu de 4,5).", fix: "Ardoise #8E8D96 (5,8)." },
  { finding: "Or ambre (#F59E0B, #FBBF24) et violet générique (#8B5CF6) qui ne viennent pas de l'écusson.", fix: "Or des étoiles #F2B53A pour les étoiles seulement ; Violet Valkyria ou Lavande à la place du violet générique." },
  { finding: "Une police Public Sans chargée pour une seule section, en plus d'Oswald et Barlow.", fix: "La retirer : Oswald pour les titres, Barlow pour le texte." },
  { finding: "Le lettrage Valkyria Rune n'apparaît nulle part sur le site.", fix: "L'utiliser pour la signature NEW VALKYRIA (en-tête, pied de page, héros des pages de campagne) ; l'accueil et l'inscription ne changent pas sans l'accord de JP." },
  { finding: "Le titre par défaut du site dit encore « Académie technique féminine ».", fix: "« New Valkyria | École de soccer 100 % filles » partout (déjà fait page par page)." }
];

/** Les variables CSS de la palette, prêtes à coller dans le site (aussi dans public/brand/valkyria-tokens.css). */
export function brandTokensCss(): string {
  const lines = BRAND_COLORS.map((c) => `  ${c.token}: ${c.hex}; /* ${c.name} */`);
  const type = TYPE_SCALE.filter((t) => t.font !== "Inter").map((t) => {
    const k = t.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-");
    return `  --nv-type-${k}: ${t.weight} ${t.size[0]}px/${t.lineHeight} "${t.font}"; /* téléphone : ${t.size[1]}px, lettres ${t.tracking}em */`;
  });
  const space = BRAND_LAYOUT.spacing.map((v, i) => `  --nv-space-${i + 1}: ${v}px;`);
  const r = BRAND_LAYOUT.radius;
  return [
    "/* Identité visuelle New Valkyria : généré depuis src/lib/brand-identity.ts, ne pas modifier à la main. */",
    ":root {",
    ...lines,
    "",
    ...type,
    "",
    ...space,
    `  --nv-radius-bouton: ${r.bouton}px;`,
    `  --nv-radius-carte: ${r.carte}px;`,
    `  --nv-radius-section: ${r.section}px;`,
    `  --nv-max-width: ${BRAND_LAYOUT.grid.maxWidth}px;`,
    "}"
  ].join("\n");
}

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
    url: "https://www.instagram.com/new_valkyria",
    link: essai("instagram"),
    fields: [
      { label: "Nom (cherché par Instagram)", value: "New Valkyria | Soccer filles", limit: 64 },
      { label: "Catégorie", value: "École de sport" },
      { label: "Bio", value: "Votre fille plus confiante avec le ballon ⚽\nÉcole de soccer 100 % filles · 8 à 14 ans\n📍 Sainte-Thérèse · Prévost · Terrebonne\n👇 Essai gratuit", limit: 150 },
      { label: "Lien", value: essai("instagram") }
    ],
    extras: [
      { label: "Reflets (stories à la une), dans l'ordre où un parent décide", items: ["Essai : l'offre d'abord, comment se passe l'essai gratuit et le lien pour réserver", "Avis : ce que disent les familles (la preuve)", "Progrès : avant / après, bulletins, vidéos (le résultat promis)", "Pratique : à quoi ressemble une pratique (on enlève l'inconnu)", "Coachs : qui s'occupe de sa fille (la confiance)", "Été 2027 : les camps et Valkyria Été (l'offre du moment)", "FAQ : prix, horaire, lieu, niveau (les objections)", "Pictogrammes dessinés dans la langue du lettrage Valkyria Rune (traits droits, O en losange), les trois étoiles de l'écusson au-dessus, lueur mauve : à nous, pas des icônes de banque"] },
      { label: "Couverture de chaque reel", items: ["Titre en bande lavande en haut (gabarit « couverture-reel »), 2 à 5 mots, pour que la grille se lise comme celle de Footie Elite"] },
      { label: "Publications épinglées (3)", items: ["Essai gratuit", "100 % filles", "Ils en parlent (mot d'un parent)"] }
    ],
    images: ["instagram-epingle-1-essai.jpg", "instagram-epingle-2-filles.jpg", "instagram-epingle-3-parents.jpg", "reflet-essai.png", "reflet-avis.png", "reflet-progres.png", "reflet-pratique.png", "reflet-coachs.png", "reflet-ete-2027.png", "reflet-faq.png", "couverture-reel-geste.jpg", "couverture-reel-match.jpg", "couverture-reel-progres.jpg", "photo-profil.png"]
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
      { label: "Heures", value: "Tous les jours, 5 h à minuit (comme la fiche Google)" },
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
      { label: "Liens", value: `Essai gratuit : ${essai("youtube")}\nSite : ${SITE}\nInstagram : https://www.instagram.com/new_valkyria` },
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
  { file: "reflet-essai.png", label: "Reflet : Essai", size: "1080 × 1920" },
  { file: "reflet-avis.png", label: "Reflet : Avis", size: "1080 × 1920" },
  { file: "reflet-progres.png", label: "Reflet : Progrès", size: "1080 × 1920" },
  { file: "reflet-pratique.png", label: "Reflet : Pratique", size: "1080 × 1920" },
  { file: "reflet-coachs.png", label: "Reflet : Coachs", size: "1080 × 1920" },
  { file: "reflet-ete-2027.png", label: "Reflet : Été 2027", size: "1080 × 1920" },
  { file: "reflet-faq.png", label: "Reflet : FAQ", size: "1080 × 1920" },
  { file: "couverture-reel-geste.jpg", label: "Couverture de reel : Le geste du jour", size: "1080 × 1920" },
  { file: "couverture-reel-match.jpg", label: "Couverture de reel : Match", size: "1080 × 1920" },
  { file: "couverture-reel-progres.jpg", label: "Couverture de reel : Avant / après", size: "1080 × 1920" },
  { file: "photo-profil.png", label: "Photo de profil (logo)", size: "720 × 720" },
  { file: "lettrage-valkyria-rune.png", label: "Planche du lettrage Valkyria Rune", size: "1600 × 1100" }
];
