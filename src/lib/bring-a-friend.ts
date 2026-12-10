/** « Amène ton amie » (stratégie avant-après, section 7, JP 10 déc. 2026) : pendant une semaine, chaque joueuse peut
 *  amener une amie essayer gratuitement dans SON groupe. Tout part de ce qui existe : le lien de parrainage de la
 *  famille (`/inscription/essai?ref=CODE`, coche « Parrainage »), la fille à l'essai rattachée à son activité, les
 *  points Valkyria (barème « points_bareme » : amieEssai, amieInscrite). Une édition = période + pratiques ouvertes +
 *  places d'amies par groupe (jamais plus que les places libres) + annonce aux familles, préparée ici et envoyée
 *  seulement après la validation de JP (un courriel par famille, Christine en copie). Aux familles des amies : un
 *  merci seulement, jamais d'offre ni de prix par courriel ; l'offre se fait de vive voix. Fichier PUR (testé). */

import { BRING_A_FRIEND } from "@/lib/content-plan-90";

export const FRIEND_KEY = "amene_ton_amie";
export const DEFAULT_MAX_PER_GROUP = 4;

export interface FriendEdition {
  n: number;
  label: string;
  /** Le jour où l'annonce part aux familles (8 h). */
  announce: string;
  from: string;
  to: string;
  /** Places d'amies par groupe (4 par défaut), toujours ramené aux places libres du groupe. */
  maxPerGroup: number;
  /** Pratiques fermées à la main par JP (par défaut, toutes les pratiques de filles avec de la place). */
  closedIds: string[];
  /** Validation de JP : l'annonce est programmée seulement à ce moment. */
  validatedAt: string | null;
  validatedBy: string | null;
  scheduled: number;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export const DEFAULT_EDITIONS: FriendEdition[] = BRING_A_FRIEND.map((e) => ({
  n: e.n,
  label: e.label,
  announce: e.announce,
  from: e.from,
  to: e.to,
  maxPerGroup: DEFAULT_MAX_PER_GROUP,
  closedIds: [],
  validatedAt: null,
  validatedBy: null,
  scheduled: 0
}));

/** Lit les éditions enregistrées ; une valeur invalide reprend celle par défaut. */
export function normalizeEditions(raw: unknown): FriendEdition[] {
  let list: unknown = raw;
  if (typeof raw === "string") {
    try {
      list = JSON.parse(raw);
    } catch {
      list = null;
    }
  }
  const saved = Array.isArray(list) ? (list as Record<string, unknown>[]) : [];
  return DEFAULT_EDITIONS.map((d) => {
    const r = saved.find((x) => Number(x?.n) === d.n) ?? {};
    const date = (k: "announce" | "from" | "to") => (typeof r[k] === "string" && ISO.test(r[k] as string) ? (r[k] as string) : d[k]);
    const from = date("from");
    const to = date("to") >= from ? date("to") : d.to;
    const announce = date("announce") <= from ? date("announce") : d.announce;
    const max = Number(r.maxPerGroup);
    return {
      ...d,
      announce,
      from,
      to,
      maxPerGroup: Number.isInteger(max) && max >= 1 && max <= 10 ? max : d.maxPerGroup,
      closedIds: Array.isArray(r.closedIds) ? (r.closedIds as unknown[]).filter((x): x is string => typeof x === "string").slice(0, 200) : [],
      validatedAt: typeof r.validatedAt === "string" ? r.validatedAt : null,
      validatedBy: typeof r.validatedBy === "string" ? r.validatedBy : null,
      scheduled: Number.isInteger(Number(r.scheduled)) ? Number(r.scheduled) : 0
    };
  });
}

/** Places d'amies dans un groupe : jamais plus que `maxPerGroup`, ni que les places libres (`max_places` moins les
 *  inscrites). Capacité inconnue (pratique d'équipe sans plage) = 0 tant que JP ne l'a pas vérifiée. */
export function friendPlaces(input: { maxPerGroup: number; maxPlaces: number | null; registered: number }): { places: number; known: boolean } {
  if (input.maxPlaces === null) return { places: 0, known: false };
  return { places: Math.max(0, Math.min(input.maxPerGroup, input.maxPlaces - input.registered)), known: true };
}

export type EditionPhase = "a-preparer" | "validee" | "en-cours" | "terminee";

export function editionPhase(e: FriendEdition, today: string): EditionPhase {
  if (today > e.to) return "terminee";
  if (today >= e.from) return "en-cours";
  return e.validatedAt ? "validee" : "a-preparer";
}

const FR_MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const frLong = (iso: string) => {
  const [, m, d] = iso.split("-").map(Number);
  return `${d === 1 ? "1er" : d} ${FR_MONTHS[m - 1]}`;
};
export const frPeriod = (from: string, to: string) => `du ${frLong(from).replace(/ \S+$/, from.slice(5, 7) === to.slice(5, 7) ? "" : ` ${FR_MONTHS[Number(from.slice(5, 7)) - 1]}`)} au ${frLong(to)}`;

const joinNames = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} et ${names.at(-1)}` : (names[0] ?? "votre fille"));

/** L'annonce à une famille inscrite (jamais à une famille d'essai). Aucun prix : l'essai de l'amie est gratuit. */
export function announcementEmail(input: { edition: FriendEdition; parentFirstName: string; girls: string[]; inviteUrl: string; points: { essai: number; inscrite: number } }): { subject: string; text: string; html: string } {
  const e = input.edition;
  const names = joinNames(input.girls);
  const subject = `Amène ton amie : ${frPeriod(e.from, e.to)}, ${names} peut amener une amie`;
  const lines = [
    `Bonjour${input.parentFirstName ? ` ${input.parentFirstName}` : ""},`,
    "",
    `${frPeriod(e.from, e.to).replace(/^d/, "D")}, c'est la semaine « Amène ton amie » chez New Valkyria : ${names} peut amener une amie essayer gratuitement une pratique, dans son groupe, avec elle.`,
    "",
    "Comment faire :",
    `1. Partagez ce lien avec les parents de son amie : ${input.inviteUrl}`,
    "2. La famille réserve l'essai en 2 minutes (le lien nous dit que c'est grâce à vous).",
    "3. Son amie est accueillie par son prénom, et on filme ses premiers gestes : elle repart avec un souvenir et sa vidéo « semaine 0 ».",
    "",
    `Pour ${names} : ${input.points.essai} points Valkyria quand son amie vient essayer, et ${input.points.inscrite} de plus si elle s'inscrit.`,
    "",
    `Les places sont limitées : au plus ${e.maxPerGroup} amies par groupe, selon les places libres. Premières réservées, premières servies.`,
    "",
    "Merci de faire grandir l'équipe avec nous !"
  ];
  const text = lines.join("\n");
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = text
    .split("\n\n")
    .map((p) => `<p>${esc(p).replace(/\n/g, "<br>").replace(esc(input.inviteUrl), `<a href="${esc(input.inviteUrl)}">${esc(input.inviteUrl)}</a>`)}</p>`)
    .join("");
  return { subject, text, html };
}

/** Les points d'une amie : à l'essai, puis à l'inscription. La note sert de clé : jamais deux fois. */
export const friendPointsNote = (n: number, friendFirstName: string, step: "essai" | "inscrite") =>
  `Amène ton amie n°${n} : ${friendFirstName.trim() || "son amie"} ${step === "essai" ? "est venue essayer" : "s'est inscrite"}`;
