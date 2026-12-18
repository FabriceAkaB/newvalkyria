/** L'avatar client vivant (JP, 18 déc. 2026 : « chaque info doit nourrir notre avatar, automatiquement »).
 *  Toutes les voix des parents (sondages, avis, boîte à idées, courriels, problèmes des parents) et les inscriptions
 *  (âges, villes, programmes, d'où elles viennent) sont rangées ici par thème : douleurs et désirs pour sa fille, ce
 *  qu'elle attend de nous, ses freins. Chaque thème garde sa fréquence, sa dernière date et les mots exacts des
 *  parents (anonymes : aucun nom d'enfant, Loi 25). Le récit reste dans docs/marketing/avatar-client.md ; les chiffres
 *  vivent ici. Pur, sans base (avatar-core.test.ts). Base et cron : avatar-repo.ts. */

/* ── Les mots ─────────────────────────────────────────────────────────── */

export const normText = (s: string | null | undefined) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’`]/g, "'");

/* ── Les thèmes ───────────────────────────────────────────────────────── */

export type ThemeGroup = "fille" | "attente" | "frein";
export const GROUP_LABEL: Record<ThemeGroup, string> = {
  fille: "Douleurs et désirs pour sa fille",
  attente: "Ce qu'elle attend de nous",
  frein: "Ses freins (et ce qu'on répond)"
};

export interface AvatarTheme {
  id: string;
  group: ThemeGroup;
  label: string;
  /** La douleur, dite comme le parent la vit. */
  pain?: string;
  /** Le désir, le résultat de rêve. */
  desire?: string;
  /** Pour un frein : ce qu'on répond (remplacé par les solutions que JP a retenues dans Problèmes des parents). */
  reply?: string;
  /** Les problèmes des parents (parent-irritants.ts) rattachés à ce frein. */
  irritants?: string[];
  /** Mots-clés cherchés dans le texte, sans accents. */
  keys: RegExp[];
}

export const AVATAR_THEMES: AvatarTheme[] = [
  // Sa fille : ce qui l'empêche de dormir, et ce qu'elle veut voir.
  { id: "confiance", group: "fille", label: "La confiance", pain: "Elle manque de confiance : elle n'ose pas, se débarrasse du ballon", desire: "Une fille confiante qui ose : elle affronte au lieu de se débarrasser du ballon", keys: [/confian/, /\bn'?ose\b|\boser\b|\bose pas\b|\bosent\b/, /se debarass|se debarrass/, /timide|gene\b|s'affirm|affirmation/] },
  { id: "progres", group: "fille", label: "Le progrès", pain: "Son progrès est trop lent : elle stagne, elle plafonne", desire: "Voir qu'elle progresse pour vrai, semaine après semaine", keys: [/progres|progress/, /stagn|plafon/, /evolu/, /\blent(e)?\b/, /amelioration|s'ameliore|ameliore/] },
  { id: "technique", group: "fille", label: "La technique et le ballon", pain: "Elle touche peu le ballon, sa technique ne suit pas", desire: "Le ballon colle à son pied : première touche, 1 contre 1, frappe", keys: [/techni/, /premiere touche|controle|jeu de pied|pied faible|pied gauche|pied droit/, /dribbl|feinte|1 ?(contre|c|v|vs) ?1|un contre un/, /\btir(s|er)?\b|frappe|\bpasses\b|bonnes? passes?/, /ball mastery|jongl|touches? de ballon|ballon dans les pieds/] },
  { id: "defis", group: "fille", label: "Les défis", pain: "Elle s'ennuie, elle a besoin d'être poussée", desire: "Être poussée et relever des défis à sa mesure", keys: [/defi/, /pouss(e|er|ee)/, /repousser|ses limites|ses propres limites/, /s'?ennu/, /exigean|intensit|challeng/] },
  { id: "niveau", group: "fille", label: "Monter de niveau", pain: "Elle veut une équipe supérieure sans savoir comment y arriver", desire: "Monter en avancé, au AA ou en compétitif", keys: [/(?<!a l'|d')avancee?s?\b|\bav\b/, /\baa\b|\baaa\b|\bp1\b|elite|competiti/, /equipe superieure|monter|transfer|selection|repechage/] },
  { id: "plaisir", group: "fille", label: "Le plaisir", pain: "Elle perd le goût du soccer", desire: "Qu'elle adore ça et ait hâte à chaque pratique", keys: [/\badore\b|\badorent\b/, /plaisir|s'amuse|amusant/, /\ba hate\b|tellement hate|hate a/, /passion|en mange|repris gout|gout de/] },
  { id: "jeu", group: "fille", label: "La lecture du jeu", pain: "Elle ne voit pas le jeu, elle court après le ballon", desire: "Elle lève la tête, lit le jeu et anticipe", keys: [/lecture du jeu|lire le jeu|vision|anticip/, /\bplacement|positionn|leve la tete|lever la tete/, /tactique|intelligence de jeu|sans ballon/] },
  { id: "mental", group: "fille", label: "Le mental", pain: "La pression et la peur de l'erreur la bloquent", desire: "Un mental fort : elle ne se décourage plus", keys: [/mental/, /stress|anxi|pression/, /peur de (faire|l'erreur|se tromper)|erreurs?\b/, /decourag|frustr/] },
  // Ce qu'elle attend de l'académie.
  { id: "preuve", group: "attente", label: "La preuve du progrès", desire: "Voir la preuve : bulletin, vidéos, retour individuel", keys: [/bulletin/, /video/, /retour individuel|commentaires? (constructif|individuel)|compte rendu|suivi (individuel|de (sa|son) progr)/, /evaluation|rapport/] },
  { id: "serieux", group: "attente", label: "Un milieu sérieux", desire: "Un milieu structuré et sérieux, « sans niaisage »", keys: [/serieu/, /rigueur|structur|discipl|niaisage|encadr/] },
  { id: "filles", group: "attente", label: "Juste pour les filles", desire: "Un endroit juste pour les filles, entre filles de son niveau", keys: [/juste pour (les )?filles|seulement (des|les) filles|entre filles|dediee aux filles|soccer feminin|academie (feminine|de filles)/] },
  { id: "coachs", group: "attente", label: "Des coachs qui la connaissent", desire: "Des coachs qui la connaissent et veulent la faire progresser", keys: [/\bcoachs?\b|entraineu|educat/, /\bjp\b|jean-paul/] },
  { id: "matchs", group: "attente", label: "Plus de matchs", desire: "Des matchs pour mettre en pratique ce qu'elle apprend", keys: [/\bmatchs?\b|tournoi|partie(s)? (amicale|exterieure)|competition/] },
  { id: "prive", group: "attente", label: "Du temps seule avec le coach", desire: "Des séances solo ou semi-privées", keys: [/\bprive|semi-prive|solo\b|individuel(le)?s?\b|seule avec/] },
  { id: "maison", group: "attente", label: "Quoi faire à la maison", desire: "Une routine à faire à la maison entre les pratiques", keys: [/a la maison|entre les pratiques|devoirs?\b|routine/] },
  { id: "fierte", group: "attente", label: "La fierté des couleurs", desire: "Porter les couleurs de l'académie avec fierté", keys: [/vetement|chandail|hoodie|coton ouate|\bsacs?\b|bouteille|effigie|maillot|fierement|fierte/] },
  // Ses freins : ce qui la fait hésiter.
  { id: "distance", group: "frein", label: "La distance et le trafic", reply: "Des pratiques à Prévost et à Saint-Jérôme, nommées clairement.", irritants: ["distance"], keys: [/distance|trafic|deplacement|kilometr|autoroute|voyagement|\bla 15\b/, /(trop|tres|c'est|sont|si|assez) loin\b(?! (de|du) (ballon|but))|loin (pour nous|de chez)/] },
  { id: "tard", group: "frein", label: "L'heure et les soirées chargées", reply: "L'horaire et la durée affichés d'avance ; 90 minutes au plus.", irritants: ["tard", "duree"], keys: [/trop tard|\btard\b|heure du coucher|se coucher|soirees? (trop )?charge|souper|fin(it|issent)? (a|vers) (20|21)/] },
  { id: "infos", group: "frein", label: "Les infos et les changements d'horaire", reply: "Tout au même endroit : l'espace famille et l'horaire tiré de MonClubSportif.", irritants: ["horaire", "communication", "annulations"], keys: [/communic/, /informations?\b|\binfos?\b/, /changements? (d'horaire|dans les horaires|de dernier)|horaires?\b/, /whatsapp|annul/] },
  { id: "prix", group: "frein", label: "Le prix", reply: "La preuve en vidéo et en bulletin, et ce qu'elle paierait en privé.", irritants: ["prix", "voyages"], keys: [/\bprix\b|\bcher\b|chere|\bcouts?\b|budget|tarif|\bfrais\b|\$/] },
  { id: "groupe", group: "frein", label: "Le groupe gros, le niveau mêlé", reply: "Groupes par niveau, 12 filles au plus par plage, un ballon par fille.", irritants: ["groupes", "constance", "espace", "serieux"], keys: [/groupe (trop )?(gros|grand|nombreux)|trop de filles|trop de monde/, /niveau (inegal|melange|different)|meme niveau|pas du meme niveau|dilu|chimie/, /gymnase (trop )?petit|manque d'espace/] },
  { id: "club", group: "frein", label: "Les conflits avec son club", reply: "En plus de son club, jamais contre lui ; une séance par semaine est possible.", irritants: ["club"], keys: [/conflit|en meme temps que|meme soir que|pratique du club|match du club|horaire du club|son club/] }
];

export const themeOf = (id: string | null | undefined) => AVATAR_THEMES.find((t) => t.id === id) ?? null;

/** Combien de mots-clés d'un thème on trouve dans un texte. */
export function themeHits(theme: AvatarTheme, text: string): number {
  const t = normText(text);
  return theme.keys.reduce((n, k) => n + (k.test(t) ? 1 : 0), 0);
}

export const themesIn = (text: string) => AVATAR_THEMES.filter((t) => themeHits(t, text) > 0).map((t) => t.id);

/* ── Les voix ─────────────────────────────────────────────────────────── */

export type VoiceKind = "sondage" | "avis" | "idee" | "courriel";
export const VOICE_KIND_LABEL: Record<VoiceKind, string> = { sondage: "Sondages", avis: "Avis des parents", idee: "Boîte à idées", courriel: "Courriels des familles" };

/** Les questions dont la réponse dit une douleur ou un frein (le reste dit un désir ou un résultat). */
const PAIN_FIELDS = new Set(["ameliorer", "moins", "irritant", "hesiter", "hesitation", "decu", "probleme", "ete_frein", "retour_pourquoi", "sans_nous"]);
/** « Avant de l'inscrire, qu'est-ce qui n'allait pas ? Qu'est-ce qui a changé ? » : la douleur et le désir à la fois. */
const BOTH_FIELDS = new Set(["changement"]);
/** Les réponses écrites des sondages qu'on lit (jamais « reference », qui nomme d'autres familles, ni les disponibilités). */
export const VOICE_FIELDS = [
  "changement", "ameliorer", "phrase", "progres", "aime", "reve", "decu", "probleme", "hesitation", "retour_pourquoi", "ete_frein", "sans_nous",
  "experience", "davantage", "moins", "irritant", "objectif", "format_pourquoi", "hesiter", "baguette", "autres", "commentaire", "idees"
];

export interface VoiceInput {
  kind: VoiceKind;
  /** D'où elle vient, en mots (« Sondage du bulletin de mi-saison »). */
  source: string;
  field?: string | null;
  text: string;
  at: string;
  /** Faux pour un courriel : il compte, mais on ne le cite jamais. */
  quotable?: boolean;
}

export type Side = "douleur" | "desir";
export const sideOfField = (kind: VoiceKind, field: string | null | undefined): Side[] =>
  kind === "courriel" ? ["douleur"] : field && BOTH_FIELDS.has(field) ? ["douleur", "desir"] : field && PAIN_FIELDS.has(field) ? ["douleur"] : ["desir"];

/* ── L'anonymat (Loi 25) ──────────────────────────────────────────────── */

/** Des prénoms qui sont aussi des mots courants : jamais retirés d'une phrase. */
const COMMON_WORDS = new Set(["fille", "filles", "fils", "maman", "papa", "parent", "parents", "famille", "soccer", "jean", "paul", "jean-paul", "christine", "annie", "valkyria", "new", "coach", "belle", "rose", "grace", "joie", "lune", "claire", "fleur", "aurore", "ange", "victoire", "olive", "prune", "maelle", "bon", "elle", "mon", "ma", "les", "des", "une"]);

/** Les prénoms et noms à retirer des citations (filles, parents), comparés sans accents. `corpus` : les textes des
 *  parents ; un mot qu'ils écrivent en minuscules au moins 2 fois est un mot courant (« filles », « maman »), jamais
 *  un nom, même si une fiche l'a mal rempli. */
export function nameSet(names: (string | null | undefined)[], corpus: string[] = []): Set<string> {
  const lower = new Map<string, number>();
  for (const t of corpus)
    for (const w of String(t).match(/[\p{Ll}][\p{L}-]*/gu) ?? []) {
      const k = normText(w);
      lower.set(k, (lower.get(k) ?? 0) + 1);
    }
  const keep = (k: string) => k.length >= 3 && !COMMON_WORDS.has(k) && !CITY_WORDS.has(k) && (lower.get(k) ?? 0) < 2;
  const out = new Set<string>();
  for (const n of names) {
    // Une fiche pas remplie (« (à compléter — lien direct NV 16 mercredis) ») n'est pas un nom.
    if (!n || /[()\d@—]|compl[eé]ter|lien direct|inconnu/i.test(n)) continue;
    for (const w of normText(n).split(/[^a-z'-]+/)) {
      const k = w.replace(/^['-]+|['-]+$/g, "");
      if (keep(k)) out.add(k);
      for (const part of k.split("-")) if (keep(part)) out.add(part);
    }
  }
  return out;
}

/** Retire les noms, courriels et numéros d'une phrase : « Aliss adore » devient « ma fille adore ». */
export function anonymize(text: string, names: Set<string>): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[courriel]")
    .replace(/\+?\d[\d\s().-]{7,}\d/g, "[numéro]")
    .replace(/[\p{L}][\p{L}'’-]*/gu, (w) =>
      names.has(normText(w))
        ? "ma fille"
        : w
            .split(/(['’])/)
            .map((p) => (names.has(normText(p)) ? "ma fille" : p))
            .join("")
    )
    .replace(/ma fille(\s+ma fille)+/g, "ma fille")
    .replace(/\b(notre|votre|sa|la|leur|une|cette) ma fille/gi, "$1 fille")
    .replace(/\b(mon|ma) ma fille/gi, "ma fille")
    .replace(/\s+/g, " ")
    .trim();
}

/** La phrase d'un texte qui parle du thème (la première), jamais plus de `max` caractères : une longue phrase est
 *  coupée autour du mot trouvé, pour qu'on voie toujours de quoi elle parle. */
export function quoteFor(text: string, theme: AvatarTheme, max = 190): string | null {
  const sentences = String(text).split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => s.length >= 8);
  const hit = sentences.find((s) => themeHits(theme, s) > 0);
  if (!hit) return null;
  const chars = Array.from(hit);
  if (chars.length <= max) return hit;
  const n = chars.map((c) => normText(c).charAt(0) || " ").join("");
  const idx = Math.min(...theme.keys.map((k) => k.exec(n)?.index ?? Infinity));
  const start = Number.isFinite(idx) ? Math.max(0, Math.min(idx - 50, chars.length - max)) : 0;
  const piece = chars.slice(start, start + max - 2).join("").replace(/\s+\S*$/, "").replace(/^\S*\s+/, start > 0 ? "" : "$&");
  return `${start > 0 ? "…" : ""}${piece.trim()}…`;
}

/* ── Les chiffres des inscriptions ────────────────────────────────────── */

export interface GirlInput {
  dob: string | null;
  city: string | null;
  program: string | null;
}

const CITY_CANON = [
  "Prévost", "Saint-Jérôme", "Laval", "Boisbriand", "Saint-Colomban", "Lorraine", "Saint-Eustache", "Saint-Hippolyte", "Mascouche", "Pointe-Calumet",
  "Sainte-Anne-des-Plaines", "Rosemère", "Saint-Sauveur", "Terrebonne", "Deux-Montagnes", "Montréal", "Morin-Heights", "Sainte-Marthe-sur-le-Lac",
  "Blainville", "Sainte-Thérèse", "Mirabel", "Sainte-Sophie", "Saint-Lin–Laurentides", "Bois-des-Filion", "Piedmont", "Sainte-Adèle", "Val-David",
  "Saint-Colomban", "Saint-Joseph-du-Lac", "Oka", "Gore", "Lachute", "Sainte-Anne-des-Lacs", "Saint-Lin", "Repentigny", "Bellefeuille", "Lafontaine"
];
const cityKey = (s: string) => normText(s).replace(/[^a-z]/g, "").replace(/^sainte/, "ste").replace(/^saint/, "st");
const CANON_BY_KEY = new Map(CITY_CANON.map((c) => [cityKey(c), c]));
const CITY_WORDS = new Set(CITY_CANON.flatMap((c) => normText(c).split(/[^a-z]+/)).filter((w) => w.length >= 3));
const NOT_A_CITY = new Set(["nonspecifie", "aucune", "na", "", "autre", "inconnu"]);

/** « Stjerome », « St-Jérôme » et « Saint-Jérôme » sont la même ville. Null quand ce n'est pas une ville. */
export function normalizeCity(raw: string | null | undefined): string | null {
  const k = cityKey(String(raw ?? ""));
  if (NOT_A_CITY.has(k)) return null;
  const canon = CANON_BY_KEY.get(k);
  if (canon) return canon;
  const t = String(raw).trim().replace(/\s+/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function ageAt(dob: string | null | undefined, now: string): number | null {
  const m = String(dob ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  const n = now.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m || !n) return null;
  let a = Number(n[1]) - Number(m[1]);
  if (n[2] < m[2] || (n[2] === m[2] && n[3] < m[3])) a--;
  return a >= 3 && a <= 19 ? a : null;
}

export interface Count {
  label: string;
  count: number;
}

const countBy = (values: (string | null)[]): Count[] => {
  const m = new Map<string, number>();
  for (const v of values) if (v) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "fr"));
};

const quantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * q)))];

/* ── L'avatar calculé ─────────────────────────────────────────────────── */

export interface Quote {
  text: string;
  source: string;
  at: string;
  side: Side;
}

export interface ThemeStat {
  id: string;
  group: ThemeGroup;
  label: string;
  pain: string | null;
  desire: string | null;
  reply: string | null;
  /** Voix (réponses, avis, idées, courriels) qui en parlent. */
  mentions: number;
  painMentions: number;
  desireMentions: number;
  /** Dans les 30 derniers jours. */
  recent: number;
  /** Part des voix (0 à 1). */
  share: number;
  lastAt: string | null;
  bySource: Record<VoiceKind, number>;
  quotes: Quote[];
  /** Pour un frein : parents qui l'ont nommé dans Problèmes des parents, et ce que JP a retenu. */
  irritantParents: number;
  retained: string[];
}

export interface AvatarFact {
  label: string;
  value: string;
  source: string;
}

export interface SourceCount {
  label: string;
  count: number;
  lastAt: string | null;
}

export interface LiveAvatar {
  computedAt: string;
  /** Combien de voix lues, par sorte. */
  voices: number;
  bySource: SourceCount[];
  girls: number;
  ages: { known: number; p25: number | null; p75: number | null; mode: number | null; byAge: Count[]; under7: number };
  cities: Count[];
  programs: Count[];
  children: { answers: number; kids: Count[]; soccer: Count[] };
  channels: { label: string; inscriptions: number; trials: number; details: string[] }[];
  knownSourcePct: number | null;
  inbox: Count[];
  themes: ThemeStat[];
  who: string;
  where: string;
  facts: AvatarFact[];
}

export interface IrritantInput {
  id: string;
  title: string;
  parents: number;
  /** Les solutions que JP a retenues (« On le fait »). */
  retained: string[];
}

export interface AvatarInput {
  now: string;
  girls: GirlInput[];
  voices: VoiceInput[];
  children: { kids: string | null; soccer: string | null }[];
  channels: { label: string; inscriptions: number; trials: number; details: string[] }[];
  knownSourcePct: number | null;
  inbox: { category: string | null; at: string }[];
  irritants: IrritantInput[];
  names: Set<string>;
}

const DAY_MS = 86_400_000;
const INBOX_LABEL: Record<string, string> = { argent: "Argent et paiements", annulation: "Annulations et absences", information: "Demandes d'information", sante: "Santé et blessures", remerciement: "Remerciements", plainte: "Plaintes", inscription: "Inscriptions", horaire: "Horaire" };
const QUOTES_PER_SIDE = 3;

const childLabel = (v: string | null) => (v ? (v === "5etplus" || /5/.test(v) ? "5 et plus" : v.replace(/\D/g, "") || null) : null);
const listFr = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} et ${xs[xs.length - 1]}`);

/** Recalcule l'avatar à partir de tout ce qu'on sait. Jamais de chiffre inventé : ce qui manque reste « — ». */
export function computeAvatar(input: AvatarInput): LiveAvatar {
  const nowMs = Date.parse(input.now);
  const day = input.now.slice(0, 10);

  // Les filles : âges, villes, programmes.
  const ages = input.girls.map((g) => ageAt(g.dob, day)).filter((a): a is number => a !== null).sort((a, b) => a - b);
  const byAge = countBy(ages.map((a) => `${a} ans`));
  const modeAge = byAge[0] ? Number(byAge[0].label.split(" ")[0]) : null;
  const cities = countBy(input.girls.map((g) => normalizeCity(g.city)));
  const programs = countBy(input.girls.map((g) => g.program?.replace(/\s*\(d[ée]mo\)\s*$/i, "").trim() || null));

  // Les voix : une voix peut toucher plusieurs thèmes.
  const voices = input.voices.filter((v) => v.text && v.text.trim().length >= 4);
  const bySourceMap = new Map<string, SourceCount>();
  for (const v of voices) {
    const s = bySourceMap.get(v.source) ?? { label: v.source, count: 0, lastAt: null };
    s.count++;
    if (!s.lastAt || v.at > s.lastAt) s.lastAt = v.at;
    bySourceMap.set(v.source, s);
  }
  const themes: ThemeStat[] = AVATAR_THEMES.map((t) => {
    const irr = input.irritants.filter((i) => t.irritants?.includes(i.id));
    const st: ThemeStat = {
      id: t.id,
      group: t.group,
      label: t.label,
      pain: t.pain ?? null,
      desire: t.desire ?? null,
      reply: t.reply ?? null,
      mentions: 0,
      painMentions: 0,
      desireMentions: 0,
      recent: 0,
      share: 0,
      lastAt: null,
      bySource: { sondage: 0, avis: 0, idee: 0, courriel: 0 },
      quotes: [],
      irritantParents: irr.reduce((n, i) => n + i.parents, 0),
      retained: irr.flatMap((i) => i.retained)
    };
    const candidates: Quote[] = [];
    for (const v of voices) {
      if (themeHits(t, v.text) === 0) continue;
      st.mentions++;
      st.bySource[v.kind]++;
      const sides = sideOfField(v.kind, v.field);
      if (sides.includes("douleur")) st.painMentions++;
      if (sides.includes("desir")) st.desireMentions++;
      if (nowMs - Date.parse(v.at) <= 30 * DAY_MS) st.recent++;
      if (!st.lastAt || v.at > st.lastAt) st.lastAt = v.at;
      if (v.quotable === false || v.kind === "courriel") continue;
      const q = quoteFor(v.text, t);
      if (q) candidates.push({ text: anonymize(q, input.names), source: v.source, at: v.at, side: sides.length > 1 ? "douleur" : sides[0] });
    }
    st.share = voices.length ? st.mentions / voices.length : 0;
    // Les mots des parents : les plus récents d'abord, une phrase différente chaque fois.
    const seen = new Set<string>();
    const perSide: Record<Side, number> = { douleur: 0, desir: 0 };
    for (const q of candidates.sort((a, b) => b.at.localeCompare(a.at))) {
      const k = normText(q.text).slice(0, 60);
      if (seen.has(k) || q.text.length < 12 || perSide[q.side] >= QUOTES_PER_SIDE) continue;
      seen.add(k);
      perSide[q.side]++;
      st.quotes.push(q);
    }
    if (st.retained.length) st.reply = st.retained.slice(0, 2).join(" ");
    return st;
  }).sort((a, b) => b.mentions - a.mentions || b.irritantParents - a.irritantParents);

  // Les enfants de la famille (sondage du bulletin, jamais dans les formulaires d'inscription).
  const kids = countBy(input.children.map((c) => childLabel(c.kids)));
  const soccer = countBy(input.children.map((c) => childLabel(c.soccer)));
  const inbox = countBy(input.inbox.filter((m) => m.category && nowMs - Date.parse(m.at) <= 90 * DAY_MS).map((m) => INBOX_LABEL[m.category!] ?? m.category!));

  const p25 = ages.length ? quantile(ages, 0.25) : null;
  const p75 = ages.length ? quantile(ages, 0.75) : null;
  const topCities = cities.slice(0, 4).map((c) => c.label);
  const topChannel = input.channels.filter((c) => c.inscriptions > 0 && !/inconnu/i.test(c.label)).sort((a, b) => b.inscriptions - a.inscriptions)[0] ?? null;
  const kidsMode = kids[0]?.label ?? null;
  const soccerMode = soccer[0]?.label ?? null;
  const topPain = [...themes].filter((t) => t.group === "fille" && t.painMentions > 0).sort((a, b) => b.painMentions - a.painMentions)[0];
  const p10 = ages.length ? quantile(ages, 0.1) : null;
  const p90 = ages.length ? quantile(ages, 0.9) : null;
  const ageText =
    p25 === null || p75 === null
      ? "8 à 14 ans"
      : `${p25 === p75 ? p25 : p75 - p25 === 1 ? `${p25} ou ${p75}` : `${p25} à ${p75}`} ans${p10 !== null && p90 !== null && (p10 < p25 || p90 > p75) ? ` (de ${p10} à ${p90} ans pour 8 filles sur 10)` : ""}`;

  const who = [
    `Le parent d'une fille de ${ageText}`,
    topCities.length ? `qui habite ${listFr(topCities.slice(0, 3))}` : "des Laurentides",
    kidsMode ? `avec ${kidsMode} enfant${kidsMode === "1" ? "" : "s"}${soccerMode ? ` dont ${soccerMode} au soccer` : ""}` : null,
    topChannel ? `qui nous a connus surtout par ${topChannel.label.toLowerCase()}` : null
  ]
    .filter(Boolean)
    .join(", ")
    .concat(topPain?.pain ? `. Sa plus grande inquiétude : ${topPain.pain.charAt(0).toLowerCase()}${topPain.pain.slice(1)}.` : ".");

  const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)} %` : "—");
  const facts: AvatarFact[] = [
    { label: "Filles inscrites cette saison", value: input.girls.length ? String(input.girls.length) : "—", source: "Inscriptions payées de la saison active" },
    { label: "Âge le plus fréquent", value: modeAge !== null ? `${modeAge} ans (${byAge[0].count} filles)` : "—", source: `Date de naissance (${ages.length} sur ${input.girls.length})` },
    { label: "La moitié du milieu", value: p25 !== null && p75 !== null ? `${p25} à ${p75} ans` : "—", source: "Date de naissance" },
    { label: "Première ville", value: cities[0] ? `${cities[0].label} (${cities[0].count} filles, ${pct(cities[0].count, input.girls.length)})` : "—", source: "Ville écrite à l'inscription (orthographes réunies)" },
    { label: "Enfants dans la famille", value: kidsMode ? `${kidsMode} le plus souvent (${kids[0].count} familles sur ${input.children.length})` : "—", source: "Sondage du bulletin (« Combien d'enfants avez-vous ? »)" },
    { label: "Au soccer dans la famille", value: soccerMode ? `${soccerMode} le plus souvent (${soccer[0].count} familles)` : "—", source: "Sondage du bulletin (« Combien jouent au soccer ? »)" },
    { label: "Comment elles nous ont connus", value: topChannel ? `${topChannel.label} d'abord (${topChannel.inscriptions} inscriptions)` : "—", source: `« Comment nous avez-vous connus ? » (${input.knownSourcePct === null ? "—" : `${Math.round(input.knownSourcePct)} %`} des familles ont répondu)` },
    { label: "Voix des parents lues", value: String(voices.length), source: [...bySourceMap.values()].map((s) => `${s.label} : ${s.count}`).join(" · ") || "—" }
  ];

  return {
    computedAt: input.now,
    voices: voices.length,
    bySource: [...bySourceMap.values()].sort((a, b) => b.count - a.count),
    girls: input.girls.length,
    ages: { known: ages.length, p25, p75, mode: modeAge, byAge: byAge.sort((a, b) => parseInt(a.label) - parseInt(b.label)), under7: ages.filter((a) => a < 7).length },
    cities,
    programs,
    children: { answers: input.children.length, kids, soccer },
    channels: input.channels,
    knownSourcePct: input.knownSourcePct,
    inbox,
    themes,
    who,
    where: topCities.length ? `${listFr(cities.slice(0, 8).map((c) => c.label))} (Laurentides et Basses-Laurentides)` : "Les Laurentides",
    facts
  };
}

/* ── Ce qui a changé ──────────────────────────────────────────────────── */

export interface AvatarSnapshot {
  day: string;
  voices: number;
  girls: number;
  counts: Record<string, number>;
  topCity: string | null;
}

export const snapshotOf = (a: LiveAvatar): AvatarSnapshot => ({
  day: a.computedAt.slice(0, 10),
  voices: a.voices,
  girls: a.girls,
  counts: Object.fromEntries(a.themes.map((t) => [t.id, t.mentions])),
  topCity: a.cities[0]?.label ?? null
});

/** Garde un instantané par jour, 60 jours au plus. */
export function pushSnapshot(history: AvatarSnapshot[], snap: AvatarSnapshot): AvatarSnapshot[] {
  const rest = history.filter((h) => h.day !== snap.day);
  return [...rest, snap].sort((a, b) => a.day.localeCompare(b.day)).slice(-60);
}

/** L'instantané de comparaison : celui d'il y a au moins 7 jours, sinon le plus ancien d'un autre jour. */
export function baselineOf(history: AvatarSnapshot[], today: string): AvatarSnapshot | null {
  const others = history.filter((h) => h.day < today);
  if (!others.length) return null;
  const weekAgo = new Date(Date.parse(`${today}T12:00:00Z`) - 7 * DAY_MS).toISOString().slice(0, 10);
  return [...others].reverse().find((h) => h.day <= weekAgo) ?? others[0];
}

export interface AvatarChange {
  text: string;
  tone: "up" | "new" | "info";
}

/** Ce qui a changé depuis l'instantané de comparaison, en mots simples. */
export function changesSince(a: LiveAvatar, base: AvatarSnapshot | null, recentVoices: { source: string; count: number }[]): AvatarChange[] {
  const out: AvatarChange[] = [];
  const recentTotal = recentVoices.reduce((n, v) => n + v.count, 0);
  if (recentTotal) out.push({ tone: "info", text: `${recentTotal} nouvelle${recentTotal > 1 ? "s" : ""} voix de parents dans les 14 derniers jours (${recentVoices.map((v) => `${v.source} : ${v.count}`).join(" ; ")}).` });
  if (!base) {
    out.push({ tone: "info", text: "Premier calcul de l'avatar vivant : les changements apparaîtront dès le prochain recalcul (chaque matin)." });
    return out;
  }
  const since = new Date(`${base.day}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", timeZone: "UTC" });
  if (a.voices !== base.voices) out.push({ tone: "info", text: `${a.voices - base.voices > 0 ? "+" : ""}${a.voices - base.voices} voix depuis le ${since} (${a.voices} en tout).` });
  if (a.girls !== base.girls) out.push({ tone: "info", text: `${a.girls - base.girls > 0 ? "+" : ""}${a.girls - base.girls} fille${Math.abs(a.girls - base.girls) > 1 ? "s" : ""} inscrite${Math.abs(a.girls - base.girls) > 1 ? "s" : ""} depuis le ${since}.` });
  if (base.topCity && a.cities[0] && a.cities[0].label !== base.topCity) out.push({ tone: "new", text: `${a.cities[0].label} devient notre première ville (avant : ${base.topCity}).` });
  const ranked = (counts: Record<string, number>, group: ThemeGroup) =>
    AVATAR_THEMES.filter((t) => t.group === group).map((t) => t.id).sort((x, y) => (counts[y] ?? 0) - (counts[x] ?? 0));
  for (const group of ["fille", "frein"] as ThemeGroup[]) {
    const before = ranked(base.counts, group).slice(0, 3);
    const now = ranked(Object.fromEntries(a.themes.map((t) => [t.id, t.mentions])), group).slice(0, 3);
    for (const id of now) if (!before.includes(id) && (a.themes.find((t) => t.id === id)?.mentions ?? 0) > 0) out.push({ tone: "new", text: `« ${themeOf(id)!.label} » entre dans le top 3 des ${group === "fille" ? "douleurs et désirs" : "freins"}.` });
  }
  const ups = a.themes
    .map((t) => ({ t, d: t.mentions - (base.counts[t.id] ?? 0) }))
    .filter((x) => x.d > 0)
    .sort((x, y) => y.d - x.d)
    .slice(0, 4);
  for (const { t, d } of ups) out.push({ tone: "up", text: `« ${t.label} » : +${d} mention${d > 1 ? "s" : ""} (${t.mentions} en tout).` });
  if (out.length === (recentTotal ? 1 : 0)) out.push({ tone: "info", text: `Rien n'a bougé depuis le ${since}.` });
  return out;
}

/* ── Ce que les agents et les scripts lisent ──────────────────────────── */

/** L'avatar de secours (docs/marketing/avatar-client.md, 16 déc. 2026), tant qu'il y a trop peu de voix. */
export const MIN_VOICES = 10;

export interface AvatarBrief {
  who: string;
  where: string;
  pains: string[];
  desires: string[];
  objections: string[];
  words: string[];
  /** Les douleurs à viser dans les scripts (les plus nommées d'abord), avec un mot des parents. */
  targets: { id: string; label: string; text: string; mot: string | null }[];
  /** Chaque thème, pour qu'un script dise ce qu'il vise. */
  themes: { id: string; label: string; vise: string; mentions: number; motsDesParents: string[] }[];
  regle: string;
  majLe: string | null;
  source: "vivant" | "fiche";
}

export const TARGET_RULE =
  "Chaque script vise UNE douleur ou UN désir de l'avatar : écris « Vise : <nom du thème> » au début de « angle » et reprends les mots des parents (« motsDesParents ») plutôt que les nôtres.";

/** L'avatar résumé pour les agents (Scénariste, veille, pubs, contacts) : les mots des parents d'abord. */
export function avatarBrief(a: LiveAvatar | null, fallback: { who: string; where: string; pains: readonly string[]; desires: readonly string[]; objections: readonly string[]; words: readonly string[] }): AvatarBrief {
  if (!a || a.voices < MIN_VOICES) {
    const targets = fallback.pains.map((p) => {
      const t = targetOf(p);
      return { id: t?.id ?? "progres", label: t?.label ?? "Le progrès", text: p, mot: null };
    });
    return { who: fallback.who, where: fallback.where, pains: [...fallback.pains], desires: [...fallback.desires], objections: [...fallback.objections], words: [...fallback.words], targets, themes: [], regle: TARGET_RULE, majLe: a?.computedAt ?? null, source: "fiche" };
  }
  const withQuote = (t: ThemeStat, base: string, side: Side) => {
    const q = t.quotes.find((x) => x.side === side) ?? t.quotes[0];
    return q ? `${base} (« ${q.text} »)` : base;
  };
  const fille = a.themes.filter((t) => t.group === "fille" && t.mentions > 0);
  const attente = a.themes.filter((t) => t.group === "attente" && t.mentions > 0);
  const freins = a.themes.filter((t) => t.group === "frein" && (t.mentions > 0 || t.irritantParents > 0));
  const words = [...new Set(a.themes.flatMap((t) => t.quotes.filter((q) => q.text.length <= 110).map((q) => q.text)))].slice(0, 14);
  return {
    who: a.who,
    where: a.where,
    pains: [...fille].sort((x, y) => y.painMentions - x.painMentions).slice(0, 5).map((t) => withQuote(t, t.pain!, "douleur")),
    desires: [...fille.slice(0, 3).map((t) => withQuote(t, t.desire!, "desir")), ...attente.slice(0, 3).map((t) => withQuote(t, t.desire!, "desir"))],
    objections: freins.slice(0, 5).map((t) => `${t.label.toLowerCase()} (répondre : ${t.reply})`),
    words: words.length ? words : [...fallback.words],
    targets: [...fille]
      .sort((x, y) => y.painMentions - x.painMentions)
      .slice(0, 5)
      .map((t) => ({ id: t.id, label: t.label, text: t.pain!, mot: (t.quotes.find((q) => q.side === "douleur") ?? t.quotes[0])?.text ?? null })),
    themes: a.themes
      .filter((t) => t.mentions > 0)
      .map((t) => ({ id: t.id, label: t.label, vise: t.group === "frein" ? `Lever le frein : ${t.label.toLowerCase()}` : t.pain ? `${t.pain} → ${t.desire}` : t.desire!, mentions: t.mentions, motsDesParents: t.quotes.map((q) => q.text) })),
    regle: TARGET_RULE,
    majLe: a.computedAt,
    source: "vivant"
  };
}

/** Le thème que vise un texte (script, crochet, pub) : celui qui a le plus de mots-clés, les douleurs d'abord. */
export function targetOf(text: string | null | undefined, explicit?: string | null): AvatarTheme | null {
  const named = String(explicit ?? text ?? "").match(/Vise\s*:\s*([^\n.;(]+)/i)?.[1];
  if (named) {
    const n = normText(named);
    const t = AVATAR_THEMES.find((x) => n.includes(normText(x.label)) || n.includes(x.id));
    if (t) return t;
  }
  const s = String(text ?? "");
  if (!s.trim()) return null;
  const order: ThemeGroup[] = ["fille", "frein", "attente"];
  let best: { t: AvatarTheme; n: number; g: number } | null = null;
  for (const t of AVATAR_THEMES) {
    const n = themeHits(t, s);
    if (!n) continue;
    const g = order.indexOf(t.group);
    if (!best || n > best.n || (n === best.n && g < best.g)) best = { t, n, g };
  }
  return best?.t ?? null;
}

export interface CoverageItem {
  title: string;
  text: string;
  when?: string | null;
  kind: string;
}

export interface Coverage {
  total: number;
  targeted: number;
  byTheme: { id: string; label: string; group: ThemeGroup; mentions: number; content: number }[];
  /** Les thèmes les plus nommés par les parents sans aucun contenu prévu. */
  gaps: { id: string; label: string; mentions: number }[];
}

/** Ce que le contenu prévu vise, comparé à ce que les parents disent le plus. */
export function coverage(items: CoverageItem[], a: LiveAvatar): Coverage {
  const counts = new Map<string, number>();
  let targeted = 0;
  for (const it of items) {
    const t = targetOf(it.text);
    if (!t) continue;
    targeted++;
    counts.set(t.id, (counts.get(t.id) ?? 0) + 1);
  }
  const byTheme = a.themes.map((t) => ({ id: t.id, label: t.label, group: t.group, mentions: t.mentions, content: counts.get(t.id) ?? 0 }));
  const gaps = byTheme.filter((t) => t.group !== "attente" && t.mentions > 0 && t.content === 0).sort((x, y) => y.mentions - x.mentions).slice(0, 5).map(({ id, label, mentions }) => ({ id, label, mentions }));
  return { total: items.length, targeted, byTheme, gaps };
}

/** Chaque pilier du calendrier 90 jours (content-plan-90.ts) et les thèmes de l'avatar qu'il sert. */
export const PILLAR_THEMES: Record<string, string[]> = {
  "avant-apres": ["progres", "preuve", "technique"],
  educatif: ["technique", "jeu", "maison"],
  coulisses: ["serieux", "coachs", "filles"],
  histoires: ["confiance", "plaisir", "mental"],
  invitation: ["distance", "prix", "club", "tard"]
};

/* ── Le récit en Markdown (section des chiffres vivants) ─────────────── */

export function avatarMarkdown(a: LiveAvatar): string {
  const d = new Date(a.computedAt).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Toronto" });
  const lines = [`## 7. Les chiffres vivants (recalculés le ${d})`, "", `> ${a.who}`, ""];
  for (const f of a.facts) lines.push(`- **${f.label}** : ${f.value} _(${f.source})_`);
  lines.push("", "**Ce que les parents nomment le plus** (voix, dont les 30 derniers jours) :", "");
  for (const t of a.themes.filter((x) => x.mentions > 0).slice(0, 10)) {
    lines.push(`- **${t.label}** (${GROUP_LABEL[t.group].toLowerCase()}) : ${t.mentions} voix, ${t.recent} récentes${t.quotes[0] ? ` : « ${t.quotes[0].text} »` : ""}`);
  }
  lines.push("", "_Tenu à jour chaque matin par le site (avatar-repo.ts, cron reseaux) ; la page /admin/acquisition/avatar montre tout, avec la source de chaque info._");
  return lines.join("\n");
}
