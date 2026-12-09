/** Comptes de l'académie (JP, 9 déc. 2026) : chaque compte en ligne de New Valkyria (fiche Google, réseaux, site,
 *  courriel, paiements…) avec son lien, son identifiant et ses numéros, au même endroit. Règles pures.
 *  Jamais de mot de passe ni de clé ici : ils restent dans le gestionnaire de mots de passe ou `.env.local`. */

export interface AcademyAccount {
  id: string;
  /** Famille du compte, pour ranger la page. */
  group: AccountGroup;
  service: string;
  /** À quoi il sert, en mots simples. */
  usage: string;
  /** Lien public ou lien de gestion. */
  url: string;
  /** Nom d'utilisateur, @, courriel de connexion. */
  handle: string;
  /** Numéros (id de page, id de fiche, numéro de compte), un par ligne. */
  ids: string;
  note: string;
}

export const ACCOUNT_GROUPS = [
  { id: "google", label: "Google" },
  { id: "reseaux", label: "Réseaux sociaux" },
  { id: "site", label: "Site et courriel" },
  { id: "operations", label: "Paiements et opérations" },
  { id: "autre", label: "Autres" }
] as const;
export type AccountGroup = (typeof ACCOUNT_GROUPS)[number]["id"];

/** Ce qu'on connaît déjà (9 déc. 2026). JP corrige ou ajoute dans l'admin ; sa version remplace celle-ci. */
export const DEFAULT_ACCOUNTS: AcademyAccount[] = [
  {
    id: "google-fiche",
    group: "google",
    service: "Fiche Google (Google Business Profile)",
    usage: "Ce que les parents voient quand ils cherchent « New Valkyria » sur Google et Maps : logo, photos, avis, zones desservies.",
    url: "https://business.google.com/locations",
    handle: "Compte Google de JP (celui qui a créé la fiche le 9 déc. 2026)",
    ids: "Fiche : 02321929925688229201\nÉtablissement (lid) : 7261919859552004769",
    note: "Catégories : Club de soccer (principale), École de sports, Camp d'été. 20 zones (Laurentides, Lanaudière et 18 villes). Ouvert tous les jours de 9 h à 20 h. Ouverture : avril 2026. Sans numéro de téléphone. À faire valider par JP, puis logo et photos (dossier « Fiche Google New Valkyria » du Bureau)."
  },
  {
    id: "google-search-console",
    group: "google",
    service: "Google Search Console",
    usage: "Voir comment Google lit le site et lui donner le plan du site.",
    url: "https://search.google.com/search-console",
    handle: "",
    ids: "Propriété https://www.newvalkyria.com/ · Plan du site : https://www.newvalkyria.com/sitemap.xml",
    note: "Branché le 9 déc. 2026 dans le compte Google d'info@ : validé par le fichier public/googleaf3e5830d5f8614e.html (ne jamais l'effacer), plan du site envoyé (20 pages)."
  },
  {
    id: "bing-webmaster",
    group: "google",
    service: "Bing Webmaster Tools",
    usage: "Voir comment Bing lit le site. Bing alimente ChatGPT, Copilot et DuckDuckGo.",
    url: "https://www.bing.com/webmasters",
    handle: "Connexion avec Google : info@newvalkyria.com",
    ids: "Site importé de Search Console · IndexNow : fichier public/fb64688e61d4903dfe72bd8d40f74e18.txt",
    note: "Branché le 9 déc. 2026. IndexNow prévient Bing dès qu'une page change (ne jamais effacer le fichier)."
  },
  {
    id: "instagram",
    group: "reseaux",
    service: "Instagram",
    usage: "Compte principal de l'académie.",
    url: "https://www.instagram.com/new_valkyria",
    handle: "@new_valkyria",
    ids: "",
    note: ""
  },
  {
    id: "facebook",
    group: "reseaux",
    service: "Facebook",
    usage: "Page de l'académie.",
    url: "https://www.facebook.com/profile.php?id=61578578825876",
    handle: "New valkyria",
    ids: "Page : 61578578825876",
    note: ""
  },
  {
    id: "tiktok",
    group: "reseaux",
    service: "TikTok",
    usage: "Vidéos courtes de l'académie (pas JP Coach).",
    url: "https://www.tiktok.com/@newvalkyria",
    handle: "@newvalkyria",
    ids: "",
    note: ""
  },
  {
    id: "youtube",
    group: "reseaux",
    service: "YouTube",
    usage: "Chaîne de l'académie (Shorts et vidéos).",
    url: "https://www.youtube.com/@academie_newvalkyria",
    handle: "@académie_newvalkyria",
    ids: "",
    note: "Le lien sans accent (@academie_newvalkyria) mène à la même chaîne."
  },
  {
    id: "site",
    group: "site",
    service: "Site web",
    usage: "newvalkyria.com : inscriptions, espace famille, admin.",
    url: "https://www.newvalkyria.com",
    handle: "",
    ids: "Code : github.com/FabriceAkaB/newvalkyria\nHébergement : Vercel\nBase de données : Supabase",
    note: "Mis en ligne à chaque envoi sur main."
  },
  {
    id: "courriel",
    group: "site",
    service: "Courriel de l'académie",
    usage: "Tous les courriels aux familles partent de cette adresse (signature d'Annie Tremblay ajoutée toute seule).",
    url: "https://mail.google.com",
    handle: "info@newvalkyria.com",
    ids: "",
    note: ""
  },
  {
    id: "stripe",
    group: "operations",
    service: "Stripe",
    usage: "Paiements des familles, versements, remboursements.",
    url: "https://dashboard.stripe.com",
    handle: "",
    ids: "",
    note: ""
  },
  {
    id: "monclubsportif",
    group: "operations",
    service: "MonClubSportif",
    usage: "Équipes, calendrier, présences des joueuses et des éducateurs.",
    url: "https://www.monclubsportif.com",
    handle: "",
    ids: "",
    note: "Le robot du site s'y connecte tout seul (réglages dans MonClubSportif > Robot)."
  },
  {
    id: "veo",
    group: "operations",
    service: "Veo (caméra)",
    usage: "Matchs et pratiques filmés ; le site télécharge chaque vidéo « Newval… ».",
    url: "https://app.veo.co",
    handle: "",
    ids: "",
    note: ""
  }
];

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const isGroup = (v: unknown): v is AccountGroup => ACCOUNT_GROUPS.some((g) => g.id === v);

/** Ce qui ressemble à un mot de passe ou à une clé n'est jamais gardé (le champ est vidé). */
export function looksLikeSecret(text: string): boolean {
  return /mot de passe|password|mdp\s*[:=]|\b(sk|rk|pk)_(live|test)_|\bsecret\b|api[_ -]?key/i.test(text);
}

export function normalizeAccounts(input: unknown): AcademyAccount[] {
  if (!Array.isArray(input)) return DEFAULT_ACCOUNTS;
  const seen = new Set<string>();
  const out: AcademyAccount[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const service = clean(r.service, 120);
    if (!service) continue;
    let id = clean(r.id, 60) || service.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    while (seen.has(id)) id += "-2";
    seen.add(id);
    const safe = (v: string) => (looksLikeSecret(v) ? "" : v);
    const url = clean(r.url, 500);
    out.push({
      id,
      group: isGroup(r.group) ? r.group : "autre",
      service,
      usage: safe(clean(r.usage, 400)),
      url: /^https?:\/\//i.test(url) ? url : url ? `https://${url}` : "",
      handle: safe(clean(r.handle, 200)),
      ids: safe(clean(r.ids, 600)),
      note: safe(clean(r.note, 1000))
    });
  }
  return out.slice(0, 100);
}

/** Adresse du logo de la plateforme : l'icône officielle de son site (business.google.com = fiche Google,
 *  mail.google.com = Gmail…), servie par Google ; seul le nom de domaine public part. Vide sans lien valide. */
export function platformLogoUrl(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (!host) return "";
    // Gmail : seule l'adresse complète de la boîte donne son logo (le domaine seul donne le « G » de Google).
    if (host === "mail.google.com") return "https://www.google.com/s2/favicons?domain_url=https%3A%2F%2Fmail.google.com%2Fmail%2F&sz=64";
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`;
  } catch {
    return "";
  }
}
