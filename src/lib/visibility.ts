/** Notre visibilité (JP, 24 déc. 2026) : sur quels mots les parents nous trouvent, à quel rang, et où on se situe face aux
 *  clubs et académies de la région sur les réseaux. Des relevés datés, jamais une estimation : pas lu = « — ». Fichier PUR. */

export type Network = "instagram" | "facebook" | "youtube" | "tiktok";
export const NETWORK_LABEL: Record<Network, string> = { instagram: "Instagram", facebook: "Facebook", youtube: "YouTube", tiktok: "TikTok" };
export const NETWORKS: Network[] = ["instagram", "facebook", "tiktok", "youtube"];

export interface Keyword {
  q: string;
  /** Google le propose quand un parent commence à taper (relevé du 24 déc. 2026) : une vraie recherche. */
  typed: boolean;
  /** Notre page qui doit sortir. */
  page: string;
  /** Ce que ça nous rapporterait d'y être, et pourquoi. */
  worth: "fort" | "moyen" | "faible";
  why: string;
  /** Dans les 10 recherches « filles » qu'on suit d'abord. */
  top?: true;
  /** Pas une bataille à mener : le parent cherche son club de ville. */
  todo: string;
}
const V = "/soccer-filles/";
export const KEYWORDS: Keyword[] = [
  { q: "soccer pour filles laurentides", worth: "fort", why: "Exactement notre offre, dans notre région.", top: true, typed: false, page: `${V}laurentides`, todo: "Garder la place : avis Google et nouvelles de la saison." },
  { q: "soccer pour filles lanaudière", worth: "fort", why: "Exactement notre offre, dans la région voisine.", top: true, typed: false, page: `${V}lanaudiere`, todo: "Garder la place." },
  { q: "soccer pour filles sainte-thérèse", worth: "fort", why: "Notre gymnase de la semaine.", top: true, typed: false, page: `${V}sainte-therese`, todo: "Garder la place." },
  { q: "soccer fille blainville", worth: "fort", why: "Grande ville, à côté de nos gymnases.", top: true, typed: false, page: `${V}blainville`, todo: "Garder la place." },
  { q: "soccer fille terrebonne", worth: "fort", why: "Google le propose aux parents, et on y joue.", top: true, typed: true, page: `${V}terrebonne`, todo: "Un lien vers nous sur le site du Complexe sportif Terrebonne, qui est 1er." },
  { q: "soccer pour filles joliette", worth: "fort", why: "Personne n'y offre une école juste pour les filles.", top: true, typed: false, page: `${V}joliette`, todo: "Nouvelle page : la laisser monter, puis un lien d'une académie de Joliette." },
  { q: "soccer fille saint-jérôme", worth: "fort", why: "Grande ville, voisine de Prévost.", top: true, typed: false, page: `${V}saint-jerome`, todo: "Une mention dans un répertoire de Saint-Jérôme." },
  { q: "soccer fille mascouche", worth: "moyen", why: "À quelques minutes de Terrebonne.", typed: false, page: `${V}mascouche`, todo: "Nouvelle page : la laisser monter." },
  { q: "soccer fille saint-eustache", worth: "moyen", why: "Bonne ville, un peu plus loin de Sainte-Thérèse.", typed: false, page: `${V}saint-eustache`, todo: "Nouvelle page : la laisser monter." },
  { q: "soccer fille repentigny", worth: "fort", why: "Grande ville, près de Terrebonne.", top: true, typed: false, page: `${V}repentigny`, todo: "Nouvelle page : Google doit la découvrir." },
  { q: "soccer fille mirabel", worth: "moyen", why: "Ville étendue, entre nos deux gymnases.", typed: false, page: `${V}mirabel`, todo: "Nouvelle page : Google doit la découvrir." },
  { q: "soccer pour filles", worth: "moyen", why: "Très cherché, mais Google montre surtout Montréal quand on ne nomme pas de ville.", top: true, typed: true, page: "/soccer-filles", todo: "Avis Google et liens d'autres sites : c'est l'autorité qui décide ici." },
  { q: "camp de soccer pour filles", worth: "fort", why: "Nos camps d'été 2027, juste entre filles : peu de monde le fait.", top: true, typed: false, page: "/camp-soccer-filles", todo: "Page en ligne. Y mettre les dates et les prix dès que tu les décides : c'est ce qui la fera monter." },
  { q: "école de soccer pour filles", worth: "fort", why: "C'est mot pour mot ce qu'on est.", typed: false, page: "/soccer-filles", todo: "Le 1er est un concurrent de Montréal. Il nous faut des avis Google et des liens d'autres sites." },
  { q: "soccer féminin rive-nord", worth: "moyen", why: "Le parent cherche souvent un club ou une ligue.", typed: false, page: "/academie-soccer-rive-nord", todo: "Nouvelle page : la laisser monter." },
  { q: "soccer pour fille laval", worth: "moyen", why: "Google le propose, Laval est grande et voisine de Rosemère. On n'y a pas de gymnase.", typed: true, page: `${V}laval`, todo: "Nouvelle page : elle dit franchement qu'on est de l'autre côté du pont." },
  { q: "foot pour fille", worth: "faible", why: "Google montre des souliers et du football américain : pas nos parents.", typed: true, page: "/soccer-filles", todo: "Laisser tomber." },
  { q: "soccer joliette inscription", worth: "moyen", why: "Vraie recherche, mais le parent veut souvent son club de ville.", typed: true, page: `${V}joliette`, todo: "Le club local est 1er : viser d'abord les filles." },
  { q: "cours de soccer joliette", worth: "fort", why: "Un parent qui veut des cours, pas un club : notre client.", typed: true, page: `${V}joliette`, todo: "Page enrichie. Un premier groupe à Joliette ferait toute la différence." },
  { q: "soccer intérieur joliette", worth: "fort", why: "L'hiver, on est à l'intérieur : notre client.", typed: true, page: `${V}joliette`, todo: "Un premier groupe à Joliette ferait toute la différence." },
  { q: "soccer blainville hiver", worth: "fort", why: "Vraie recherche, l'hiver, à côté de chez nous.", typed: true, page: `${V}blainville`, todo: "Valider la fiche Google : la carte sort avant les sites." },
  { q: "soccer terrebonne inscription", worth: "fort", why: "Vraie recherche, là où on joue.", typed: true, page: `${V}terrebonne`, todo: "Valider la fiche Google : la carte sort avant les sites." },
  { q: "soccer laurentides hiver", worth: "moyen", why: "Vraie recherche, mais souvent pour l'horaire de la ligue.", typed: true, page: "/blogue/soccer-hiver-filles-laurentides", todo: "Article refait avec les dates de 2027 : à relire chaque automne." },
  { q: "camp de soccer laurentides", worth: "fort", why: "La recherche de février à mai : nos camps d'été.", typed: true, page: "/camp-soccer-filles", todo: "Page en ligne. Y mettre les dates et les prix dès que tu les décides." },
  { q: "académie de soccer rive-nord", worth: "fort", why: "Le parent prêt à payer pour mieux qu'un club.", typed: false, page: "/academie-soccer-rive-nord", todo: "Nouvelle page : la laisser monter, puis des avis Google." }
];

export interface RankReading {
  on: string;
  q: string;
  /** Rang parmi les sites de la 1re page (un site compte une fois) ; null = absents de la 1re page. */
  position: number | null;
  /** Les sites de la 1re page, dans l'ordre. */
  sites: string[];
}
export interface SocialReading {
  on: string;
  account: string;
  network: Network;
  followers: number;
  /** Combien de publications le compte a en tout. */
  posts?: number;
}
/** Le rapport de la semaine, écrit par l'agent d'après les relevés : où on en est, quoi faire sur chaque réseau. */
export interface WeeklyReport {
  on: string;
  summary: string;
  networks: { network: Network; situation: string; actions: string[] }[];
  google: string[];
  /** Pistes tirées de nos décisions : quoi changer (sur le site ou ailleurs), quoi arrêter, et le chiffre qui le dit. */
  pistes?: string[];
}
export const US = "New Valkyria";
/** Ceux à qui un parent d'ici nous compare. Adresses lues sur leur propre site. */
export const ACCOUNTS: { name: string; where: string; links: Partial<Record<Network, string>> }[] = [
  { name: US, where: "100 % filles", links: { instagram: "new_valkyria", tiktok: "newvalkyria", youtube: "academie_newvalkyria", facebook: "61578578825876" } },
  { name: "Footie Elite", where: "École, grand Montréal", links: { instagram: "footie.elite", tiktok: "footie.elite" } },
  { name: "A.S. Blainville", where: "Club, Blainville", links: { instagram: "asblainville", facebook: "asblainville", tiktok: "asblainville" } },
  { name: "Revolution FC", where: "Club, Laurentides", links: { instagram: "revolution__fc" } },
  { name: "Union Lanaudière Sud", where: "Club, Repentigny", links: { instagram: "socceruls", facebook: "SoccerULS" } },
  { name: "Ambassadeurs", where: "Club, Saint-Jérôme", links: { instagram: "ambassadeurssj", facebook: "ClubdeSoccerLesAmbassadeurs" } },
  { name: "FC Boréal", where: "Club, Prévost", links: { instagram: "fcboreal.ca", facebook: "fcboreal.ca" } },
  { name: "Lanaudière-Nord", where: "Club, Joliette", links: { facebook: "cslanaunord" } },
  { name: "ASL pro Soccer", where: "Académie, Blainville", links: { instagram: "soccer.academy.aslpro" } }
];

/* ── Google ────────────────────────────────────────────── */

export interface KeywordRow extends Keyword {
  position: number | null;
  on: string | null;
  /** Places gagnées (+) ou perdues (−) depuis le relevé d'avant ; null = premier relevé. Entrer en 1re page compte aussi. */
  move: number | "entre" | "sorti" | null;
  ahead: string[];
}
export function keywordRows(readings: RankReading[]): KeywordRow[] {
  return KEYWORDS.map((k) => {
    const mine = readings.filter((r) => r.q === k.q).sort((a, b) => b.on.localeCompare(a.on));
    const [now, before] = mine;
    const move: KeywordRow["move"] = !now || !before ? null : now.position === null ? (before.position === null ? 0 : "sorti") : before.position === null ? "entre" : before.position - now.position;
    return { ...k, position: now?.position ?? null, on: now?.on ?? null, move, ahead: now ? now.sites.slice(0, now.position === null ? 3 : Math.min(3, now.position - 1)) : [] };
  });
}
export function rankSummary(rows: KeywordRow[]) {
  const read = rows.filter((r) => r.on);
  return { read: read.length, first: read.filter((r) => r.position === 1).length, top3: read.filter((r) => r.position !== null && r.position <= 3).length, page1: read.filter((r) => r.position !== null).length, on: read.map((r) => r.on!).sort().at(-1) ?? null };
}
/** Absents de la 1re page, le plus payant d'abord : est-ce que ça vaut la peine d'y être ? */
export function missingRows(rows: KeywordRow[]): KeywordRow[] {
  const w = { fort: 0, moyen: 1, faible: 2 };
  return rows.filter((r) => r.on && r.position === null).sort((a, b) => w[a.worth] - w[b.worth] || Number(b.typed) - Number(a.typed));
}
/** Combien de personnes de plus depuis le relevé d'avant ; null = un seul relevé. */
export function growth(network: Network, account: string, readings: SocialReading[]): number | null {
  const mine = readings.filter((r) => r.network === network && r.account === account).sort((a, b) => b.on.localeCompare(a.on));
  return mine.length > 1 ? mine[0].followers - mine[1].followers : null;
}
/** Où pousser d'abord : les parents le tapent, on est absents ou loin ; puis ce qui est à deux doigts du podium. */
export function nextBattles(rows: KeywordRow[], n = 3): KeywordRow[] {
  const score = (r: KeywordRow) => (r.position !== null && r.position >= 2 && r.position <= 5 ? 2 : 0) + (r.typed ? 1 : 0) + (r.position === null ? 0 : 0.5);
  return rows.filter((r) => r.on && r.position !== 1).sort((a, b) => score(b) - score(a) || (a.position ?? 99) - (b.position ?? 99)).slice(0, n);
}

/* ── Réseaux ───────────────────────────────────────────── */

export interface Standing {
  network: Network;
  ours: number | null;
  rank: number | null;
  of: number;
  /** Moyenne des autres. */
  average: number | null;
  /** Celui du milieu : la moyenne est tirée par le plus gros. */
  median: number | null;
  /** Le prochain à dépasser. */
  next: { name: string; followers: number } | null;
  table: { name: string; where: string; followers: number; posts: number | null }[];
  on: string | null;
}
export function standing(network: Network, readings: SocialReading[]): Standing {
  const last = new Map<string, SocialReading>();
  for (const r of readings) if (r.network === network && (last.get(r.account)?.on ?? "") <= r.on) last.set(r.account, r);
  const table = [...last.values()].map((r) => ({ name: r.account, where: ACCOUNTS.find((a) => a.name === r.account)?.where ?? "", followers: r.followers, posts: r.posts ?? null })).sort((a, b) => b.followers - a.followers);
  const ours = table.find((t) => t.name === US)?.followers ?? null;
  const others = table.filter((t) => t.name !== US).map((t) => t.followers);
  // Un seul voisin lu ne fait pas un classement.
  const enough = others.length >= 2;
  const mid = [...others].sort((a, b) => a - b);
  const above = ours === null ? [] : table.filter((t) => t.name !== US && t.followers > ours);
  return {
    network,
    ours,
    rank: enough && ours !== null ? above.length + 1 : null,
    of: table.length,
    average: enough ? Math.round(others.reduce((a, b) => a + b, 0) / others.length) : null,
    median: enough ? (mid.length % 2 ? mid[(mid.length - 1) / 2] : Math.round((mid[mid.length / 2 - 1] + mid[mid.length / 2]) / 2)) : null,
    next: enough && above.length ? { name: above.at(-1)!.name, followers: above.at(-1)!.followers } : null,
    table,
    on: [...last.values()].map((r) => r.on).sort().at(-1) ?? null
  };
}

/** Un relevé envoyé par l'agent ou tapé dans l'admin : ce qui n'est pas reconnu est refusé, avec la raison. */
export function normalizeReport(raw: unknown, today: string): { ranks: RankReading[]; social: SocialReading[]; report: WeeklyReport | null; errors: string[] } {
  const r = (raw && typeof raw === "object" ? raw : {}) as { ranks?: unknown; social?: unknown; report?: any };
  const errors: string[] = [];
  const list = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);
  const ranks = list(r.ranks).flatMap((x): RankReading[] => {
    const k = KEYWORDS.find((y) => y.q === x?.q);
    const position = x?.position === null ? null : Number(x?.position);
    if (!k || (position !== null && !(Number.isInteger(position) && position >= 1 && position <= 20))) return errors.push(`Mot-clé refusé : ${String(x?.q)}`), [];
    return [{ on: today, q: k.q, position, sites: Array.isArray(x.sites) ? x.sites.map((s) => String(s).slice(0, 60)).slice(0, 10) : [] }];
  });
  const social = list(r.social).flatMap((x): SocialReading[] => {
    const followers = Number(x?.followers);
    if (!ACCOUNTS.some((a) => a.name === x?.account) || !NETWORKS.includes(x?.network as Network) || !Number.isInteger(followers) || followers < 0) return errors.push(`Compte refusé : ${String(x?.account)} (${String(x?.network)})`), [];
    const posts = Number(x?.posts);
    return [{ on: today, account: String(x.account), network: x.network as Network, followers, ...(Number.isInteger(posts) && posts >= 0 && x?.posts != null ? { posts } : {}) }];
  });
  const words = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
  const lines = (v: unknown) => (Array.isArray(v) ? v.map((x) => words(x, 300)).filter(Boolean).slice(0, 5) : []);
  const report: WeeklyReport | null = words(r.report?.summary, 900)
    ? { on: today, summary: words(r.report.summary, 900), networks: list(r.report.networks).filter((n) => NETWORKS.includes(n?.network as Network)).map((n) => ({ network: n.network as Network, situation: words(n.situation, 400), actions: lines(n.actions) })), google: lines(r.report.google), pistes: lines(r.report.pistes) }
    : null;
  return { ranks, social, report, errors };
}
/** Un relevé par jour et par mot (ou compte) : refaire le même jour remplace. */
export function mergeReadings<T extends { on: string }>(old: T[], fresh: T[], key: (x: T) => string, max = 1500): T[] {
  const ks = new Set(fresh.map((x) => `${x.on}|${key(x)}`));
  return [...old.filter((x) => !ks.has(`${x.on}|${key(x)}`)), ...fresh].sort((a, b) => a.on.localeCompare(b.on)).slice(-max);
}
