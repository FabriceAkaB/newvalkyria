/** Talents (JP, 23 déc. 2026) : « les membres que j'ai et les talents que je voudrais recruter ». Une fiche par personne,
 *  ce qui fait d'elle un talent, et où on en est avec elle. Règles pures, testées ; la base est dans talents-repo.ts. */

import type { Stage } from "@/lib/structure-core";

export type Licence = "aucune" | "enfant" | "C" | "B" | "A" | "pro";
export const LICENCES: { key: Licence; label: string }[] = [
  { key: "aucune", label: "Aucune licence" },
  { key: "enfant", label: "Cours pour enfants ou d'initiation" },
  { key: "C", label: "Licence C" },
  { key: "B", label: "Licence B" },
  { key: "A", label: "Licence A" },
  { key: "pro", label: "Licence professionnelle" }
];
export type Played = "non" | "loisir" | "club" | "universite" | "pro-avant" | "pro";
export const PLAYED: { key: Played; label: string }[] = [
  { key: "non", label: "N'a pas joué" },
  { key: "loisir", label: "Loisir" },
  { key: "club", label: "Club compétitif" },
  { key: "universite", label: "Cégep ou université" },
  { key: "pro-avant", label: "Ancienne professionnelle" },
  { key: "pro", label: "Professionnelle en ce moment" }
];
/** Ce qu'une personne peut faire chez nous. */
export const WANTED_ROLES = ["Coach principale", "Assistante", "Animatrice de camp de jour", "Gardiennes de but", "Préparation physique", "Responsable de programme", "Administration", "Vidéo et photo", "Clinique d'un jour"];
export const SEASONS_FREE = ["Printemps", "Été", "Automne", "Hiver", "Soirs de semaine", "Fins de semaine", "Jours de semaine"];

/** Les quatre corps de l'académie (JP, 23 déc. 2026). Le premier choisi range la carte, les autres s'y lisent. */
export type Corps = "dirigeant" | "educateur" | "administratif" | "marketing";
export const CORPS: { key: Corps; label: string; hint: string }[] = [
  { key: "dirigeant", label: "Corps dirigeant", hint: "Décide et guide." },
  { key: "educateur", label: "Corps éducateur", hint: "Sur le terrain avec les filles." },
  { key: "administratif", label: "Corps administratif", hint: "Familles, courriels, inscriptions." },
  { key: "marketing", label: "Corps marketing", hint: "Vidéo, photo et réseaux." }
];

export interface TalentProfile {
  corps: Corps[];
  licence: Licence | null;
  licenceDetail: string;
  played: Played | null;
  clubs: string;
  studies: string;
  /** Une grande expérience dans un domaine précis : ça suffit à en faire un talent. */
  expertise: string;
  years: number | null;
  ages: string;
  strengths: string;
  roles: string[];
  free: string[];
  city: string;
  travels: boolean | null;
  languages: string;
  checkOk: boolean | null;
  instagram: string;
  link: string;
  photoUrl: string;
  photoPath: string;
  /** Regroupe des cartes : « Roses de Montréal », « En attente ». */
  group: string;
  number: string;
  position: string;
  /** À voir en premier : sa carte passe devant. */
  top: boolean;
  /** Moins de 18 ans : on passe par ses parents. */
  minor: boolean;
  /** Le mot de JP : vrai = un talent, même sans licence ni carrière ; faux = en progression ; null = la règle décide. */
  chosen: boolean | null;
  /** « Potentiel étoile » (JP, 24 déc. 2026) : pas encore un talent, mais il voit la personne le devenir. */
  rising: boolean;
}
export const EMPTY_PROFILE: TalentProfile = { corps: [], licence: null, licenceDetail: "", played: null, clubs: "", studies: "", expertise: "", years: null, ages: "", strengths: "", roles: [], free: [], city: "", travels: null, languages: "", checkOk: null, instagram: "", link: "", photoUrl: "", photoPath: "", group: "", number: "", position: "", top: false, minor: false, chosen: null, rising: false };

const url = (v: unknown) => (typeof v === "string" && /^https:\/\/[^\s"'<>]+$/.test(v.trim()) ? v.trim().slice(0, 500) : "");
export function normalizeProfile(raw: unknown): TalentProfile {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const t = (k: string, max: number) => (typeof r[k] === "string" ? (r[k] as string).trim().slice(0, max) : "");
  const list = (k: string, allowed: string[]) => (Array.isArray(r[k]) ? allowed.filter((x) => (r[k] as unknown[]).includes(x)) : []);
  const yes = (k: string) => (typeof r[k] === "boolean" ? (r[k] as boolean) : null);
  return {
    corps: Array.isArray(r.corps) ? [...new Set(r.corps)].filter((x): x is Corps => CORPS.some((c) => c.key === x)) : [],
    licence: LICENCES.find((l) => l.key === r.licence)?.key ?? null,
    licenceDetail: t("licenceDetail", 300),
    played: PLAYED.find((l) => l.key === r.played)?.key ?? null,
    clubs: t("clubs", 600),
    studies: t("studies", 300),
    expertise: t("expertise", 600),
    years: typeof r.years === "number" && r.years >= 0 && r.years <= 60 ? Math.round(r.years) : null,
    ages: t("ages", 120),
    strengths: t("strengths", 800),
    roles: list("roles", WANTED_ROLES),
    free: list("free", SEASONS_FREE),
    city: t("city", 120),
    travels: yes("travels"),
    languages: t("languages", 160),
    checkOk: yes("checkOk"),
    instagram: t("instagram", 200).replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/[/?].*$/, "").replace(/[^\w.]/g, "").slice(0, 40),
    link: url(r.link),
    photoUrl: url(r.photoUrl),
    photoPath: t("photoPath", 200),
    group: t("group", 80),
    number: t("number", 4),
    position: t("position", 80),
    top: r.top === true,
    minor: r.minor === true,
    chosen: yes("chosen"),
    rising: r.rising === true && r.chosen === false
  };
}

/** Ce qui fait un talent, selon JP : licence C ou plus, professionnelle (avant ou maintenant), ou une grande expérience dans
 *  un domaine. Vide = pas (encore) un talent, ou fiche à remplir. */
export function talentReasons(p: TalentProfile): string[] {
  return [
    p.licence && ["C", "B", "A", "pro"].includes(p.licence) ? LICENCES.find((l) => l.key === p.licence)!.label : null,
    p.played === "pro" ? "Joueuse professionnelle" : p.played === "pro-avant" ? "Ancienne professionnelle" : null,
    p.expertise ? "Grande expérience" : null
  ].filter((x): x is string => x !== null);
}
export const isTalent = (p: TalentProfile) => p.chosen ?? talentReasons(p).length > 0;

/** Ce qu'il manque pour savoir qui on a. */
export const profileGaps = (p: TalentProfile): string[] =>
  [(!p.corps.length || p.corps.includes("educateur")) && !p.licence && "licence", (!p.corps.length || p.corps.includes("educateur")) && !p.played && "carrière au soccer", !p.studies && "études", !p.strengths && !p.expertise && "points forts"].filter((x): x is string => Boolean(x));

export interface TalentNote {
  id: string;
  on: string;
  by: string;
  text: string;
}
export function normalizeLog(raw: unknown): TalentNote[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((x) => x && typeof x.text === "string" && x.text.trim()).map((x, i) => ({ id: String(x.id ?? i), on: String(x.on ?? "").slice(0, 10), by: String(x.by ?? "").slice(0, 40), text: String(x.text).slice(0, 1500) }));
}

export interface TalentCard {
  kind: "membre" | "talent";
  /** Clé stable de la carte ; `id` est null pour un membre qui n'a pas encore de fiche. */
  key: string;
  id: string | null;
  coachId: string | null;
  name: string;
  role: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
  profile: TalentProfile;
  /** Lien signé ou adresse publique de la photo. */
  photo: string | null;
  formToken: string | null;
  filledOn: string | null;
  stage: Stage | null;
  since: string | null;
  nextOn: string | null;
  nextStep: string | null;
  log: TalentNote[];
}

/** À relancer d'abord, puis les plus avancées, puis par nom. */
const ORDER: Stage[] = ["contrat", "formation", "antecedents", "entrevue", "candidat", "annonce", "potentiel", "refuse"];
export const isLate = (c: Pick<TalentCard, "nextOn" | "stage">, today: string) => Boolean(c.nextOn && c.nextOn <= today && c.stage !== "refuse" && c.stage !== "contrat");
export const sortTalents = (list: TalentCard[], today: string) =>
  [...list].sort((a, b) => Number(isLate(b, today)) - Number(isLate(a, today)) || ORDER.indexOf(a.stage ?? "potentiel") - ORDER.indexOf(b.stage ?? "potentiel") || Number(b.profile.top) - Number(a.profile.top) || a.name.localeCompare(b.name, "fr"));

export const firstName = (full: string) => full.trim().split(/\s+/)[0] ?? "";

/** Le message à copier avec le lien. Aucun montant : ça se parle de vive voix. */
export function talentMessage(c: Pick<TalentCard, "kind" | "name" | "profile">, link: string): string {
  const hi = `Bonjour ${firstName(c.name)},`;
  if (c.kind === "membre") return `${hi}\n\nPeux-tu remplir ta fiche ? Tes formations, ton parcours, ce que tu aimes faire. Ça nous aide à te confier ce qui te ressemble. Ça prend 5 minutes :\n${link}\n\nMerci !`;
  if (c.profile.played === "pro")
    return `${hi}\n\nJe m'appelle JP, je dirige New Valkyria, une école de soccer pour filles dans les Laurentides. Nos joueuses ont de 8 à 14 ans, et j'aimerais beaucoup qu'elles apprennent avec une joueuse professionnelle comme toi.\n\nÇa peut être une clinique d'un jour ou une pratique de temps en temps, selon ton horaire et ce que ton club permet. Est-ce que ça t'intéresse qu'on s'en parle 10 minutes ?\n\nSi oui, tu peux aussi me dire ce que tu aimerais faire ici :\n${link}\n\nJP, New Valkyria`;
  return `${hi}\n\nMerci de ton intérêt pour New Valkyria ! Pour mieux te connaître avant qu'on se parle, remplis cette petite fiche : tes formations, ton parcours et ce que tu aimerais faire avec nous. Ça prend 5 minutes :\n${link}\n\nÀ bientôt,\nJP, New Valkyria`;
}
/** Combien à chaque étape, pour voir où on en est d'un coup d'œil. */
export const countStages = (list: TalentCard[]) => list.reduce<Partial<Record<Stage, number>>>((m, c) => (c.stage ? { ...m, [c.stage]: (m[c.stage] ?? 0) + 1 } : m), {});
