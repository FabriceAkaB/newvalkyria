/** Le labo des formats (JP, 10 déc. 2026, docs/marketing/labo-formats-30-jours.md) : du 14 déc. 2026 au 10 janv. 2027,
 *  10 formats × 3 reels d'essai Instagram (montrés seulement aux non-abonnés), puis un verdict par format le 13 janv.
 *  Tout se tourne la semaine du 14 déc. (pas de pratique du 21 déc. au 3 janv.). Jamais plus de 2 reels d'essai par
 *  jour au total : le labo prend la place d'un reel d'essai du calendrier 90 jours. Aucune fille de face, jamais de
 *  garçons ; seul JP montre son visage. Chaque reel attend le clic de JP et la case d'autorisation photo. Fichier PUR. */

import type { Family, Funnel } from "@/lib/content-plan-90";

export const LABO_SERIES = "labo-formats";
/** Les reels du labo passent par la file des agents du contenu (approbation de JP, publicateur). */
export const LABO_AGENT = "labo";
export const LABO_FROM = "2026-12-14";
export const LABO_TO = "2027-01-10";
/** 72 h après le dernier essai du 10 janv. */
export const LABO_VERDICTS = "2027-01-13";
export const LABO_CTA = "Commente ROUTINE";
/** Instagram peut bloquer les reels d'essai plus de 24 h au-delà de sa limite (non publiée) : 2 par jour au plus. */
export const MAX_TRIAL_REELS_PER_DAY = 2;
/** On lit chaque essai 72 h après sa publication, jamais avant. */
export const LABO_READ_HOURS = 72;

export type LaboFormatId = "F1" | "F2" | "F3" | "F4" | "F5" | "F6" | "F7" | "F8" | "F9" | "F10";

export interface LaboFormat {
  /** F1 à F10, puis V1, V2… pour les concepts de la vigie internationale. */
  id: string;
  name: string;
  what: string;
  why: string;
  /** Qui tourne : Will aux pratiques des 14 et 17 déc., ou JP face caméra le 14 déc. */
  shotBy: "Will" | "JP";
  shootOn: string;
  family: Family;
  funnel: Funnel;
  /** « Elles progressent » ou « elles adorent ça » (stratégie, section 13). */
  proof?: "progres" | "plaisir";
  /** Un crochet différent pour chacun des 3 essais. */
  hooks: [string, string, string];
}

export const LABO_FORMATS: LaboFormat[] = [
  { id: "F1", name: "Le compteur", what: "Avant en haut, après en bas, le chiffre de touches qui monte à l'écran (pieds et ballon).", why: "Notre preuve unique, chiffrée.", shotBy: "Will", shootOn: "2026-12-14", family: "demonstratif", funnel: "haut", proof: "progres", hooks: ["Ses touches en 30 secondes, avant. Regarde maintenant.", "Le même geste, le même angle. Seul le chiffre a changé.", "On a compté ses touches. Deux fois."] },
  { id: "F2", name: "Un détail en 20 secondes", what: "JP face caméra : « Le détail qui change tout dans … », puis le geste au pied.", why: "Prouvé par les plus gros comptes de la niche.", shotBy: "JP", shootOn: "2026-12-14", family: "educatif", funnel: "haut", hooks: ["Le détail qui change tout dans le premier contact.", "Un seul détail, et ta fille garde le ballon.", "Ce détail-là, presque personne ne l'enseigne aux filles."] },
  { id: "F3", name: "Le geste du lundi", what: "Un geste, 3 étapes, « à faire 5 minutes ce soir dans le salon ».", why: "Un rendez-vous fixe, utile au parent.", shotBy: "Will", shootOn: "2026-12-14", family: "educatif", funnel: "haut", hooks: ["Le geste du lundi : 3 étapes, 5 minutes ce soir.", "À faire ce soir dans le salon : un geste, 3 étapes.", "5 minutes, un ballon, un geste. On commence ?"] },
  { id: "F4", name: "Le défi 30 secondes", what: "Une fille fait le geste 30 s, compteur à l'écran : « Ta fille peut-elle battre ce chiffre ? »", why: "Les parents commentent et partagent.", shotBy: "Will", shootOn: "2026-12-14", family: "demonstratif", funnel: "haut", proof: "progres", hooks: ["Ta fille peut-elle battre ce chiffre en 30 secondes ?", "30 secondes. Combien de touches pour ta fille ?", "Le défi de la semaine : bats son chiffre."] },
  { id: "F5", name: "Avant 14 ans", what: "JP : « 3 choses que ta fille doit maîtriser avant 14 ans », avec les plans pieds et ballon.", why: "Une liste qu'on enregistre.", shotBy: "JP", shootOn: "2026-12-14", family: "educatif", funnel: "haut", hooks: ["3 choses que ta fille doit maîtriser avant 14 ans.", "Avant 14 ans, elle doit savoir faire ça.", "Si ta fille a moins de 14 ans, enregistre cette vidéo."] },
  { id: "F6", name: "La pratique en 30 secondes", what: "Le déroulé d'une vraie pratique en accéléré, son du gymnase, sous-titres du thème.", why: "Les coulisses, et le sérieux de la méthode.", shotBy: "Will", shootOn: "2026-12-17", family: "coulisses", funnel: "haut", hooks: ["Une vraie pratique de filles, en accéléré.", "90 minutes de pratique, en 30 secondes.", "Voici ce qu'elles font vraiment pendant une pratique."] },
  { id: "F7", name: "Le chiffre de la semaine", what: "Un vrai chiffre (le plaisir noté par les filles à la borne, la part qui a compris le thème) et les images qui le montrent.", why: "Des données que personne d'autre n'a.", shotBy: "Will", shootOn: "2026-12-17", family: "preuve", funnel: "haut", proof: "plaisir", hooks: ["Nos filles notent chaque pratique. Voici leur note.", "Le chiffre de la semaine, dit par nos joueuses.", "On a demandé aux filles si elles aiment ça. Voici la réponse."] },
  { id: "F8", name: "L'erreur de parent", what: "JP : « Arrête de dire à ta fille de … », puis ce qu'on fait à la place.", why: "Le contre-pied attire l'attention.", shotBy: "JP", shootOn: "2026-12-14", family: "educatif", funnel: "haut", hooks: ["Arrête de dire à ta fille de « botter fort ».", "La phrase que les parents disent, et qui la bloque.", "Parent de joueuse : évite cette erreur."] },
  { id: "F9", name: "Le tournoi de fin de pratique", what: "Célébrations de dos, cris, pointage : « elles adorent ça ».", why: "La preuve du plaisir.", shotBy: "Will", shootOn: "2026-12-17", family: "histoires", funnel: "haut", proof: "plaisir", hooks: ["La fin de chaque pratique, c'est ça.", "Elles attendent ce moment toute la semaine.", "Le tournoi de fin de pratique : écoute le son."] },
  { id: "F10", name: "La minuterie", what: "JP met une minuterie de 10 minutes : la routine maison en temps réel, accélérée.", why: "Mène tout droit à /routine-maison.", shotBy: "JP", shootOn: "2026-12-14", family: "educatif", funnel: "haut", hooks: ["10 minutes, une minuterie, la routine maison.", "Mets une minuterie de 10 minutes. On commence.", "La routine de 10 minutes qu'on donne à nos joueuses."] }
];

export const laboFormat = (id: string | null | undefined) => LABO_FORMATS.find((f) => f.id === id) ?? null;

/** Le calendrier des 30 essais (tableau semaine par semaine du document) : 7, 8, 8 et 7 reels, 2 au plus par jour,
 *  le premier le mardi 15 déc. (la matière du 14 doit être montée). */
export const LABO_SCHEDULE: [string, LaboFormatId[]][] = [
  ["2026-12-15", ["F2"]],
  ["2026-12-16", ["F10"]],
  ["2026-12-17", ["F3"]],
  ["2026-12-18", ["F1"]],
  ["2026-12-19", ["F4", "F6"]],
  ["2026-12-20", ["F9"]],
  ["2026-12-21", ["F5", "F1"]],
  ["2026-12-22", ["F7"]],
  ["2026-12-23", ["F2"]],
  ["2026-12-24", ["F8"]],
  ["2026-12-25", ["F3"]],
  ["2026-12-26", ["F4"]],
  ["2026-12-27", ["F10"]],
  ["2026-12-28", ["F6", "F1"]],
  ["2026-12-29", ["F9"]],
  ["2026-12-30", ["F2"]],
  ["2026-12-31", ["F5"]],
  ["2027-01-01", ["F3"]],
  ["2027-01-02", ["F7"]],
  ["2027-01-03", ["F8"]],
  ["2027-01-04", ["F4"]],
  ["2027-01-05", ["F10"]],
  ["2027-01-06", ["F6"]],
  ["2027-01-07", ["F9"]],
  ["2027-01-08", ["F5"]],
  ["2027-01-09", ["F7"]],
  ["2027-01-10", ["F8"]]
];

export interface LaboTrial {
  date: string;
  format: LaboFormat;
  /** 1, 2 ou 3. */
  trial: number;
  hook: string;
  title: string;
}

export function laboTrials(): LaboTrial[] {
  const seen = new Map<string, number>();
  const out: LaboTrial[] = [];
  for (const [date, ids] of LABO_SCHEDULE)
    for (const id of ids) {
      const trial = (seen.get(id) ?? 0) + 1;
      seen.set(id, trial);
      const format = laboFormat(id)!;
      out.push({ date, format, trial, hook: format.hooks[trial - 1], title: `Labo des formats ${id} · ${format.name} (essai ${trial} sur 3)` });
    }
  return out;
}

/** Combien de reels d'essai du labo un jour donné (pour laisser la place : 2 au plus au total). */
export function laboTrialsOn(date: string): number {
  return LABO_SCHEDULE.find(([d]) => d === date)?.[1].length ?? 0;
}

/* ── Les verdicts (13 janv.) ───────────────────────────────────────────── */

export interface TrialMetrics {
  views: number | null;
  /** % de la vidéo regardée en moyenne. */
  retention: number | null;
  shares: number | null;
  saves: number | null;
}

export type LaboVerdict = "gagnant" | "a-retravailler" | "abandonne" | "en-cours";

export interface FormatResult {
  format: LaboFormat;
  /** Essais déjà lus à 72 h, sur 3. */
  read: number;
  retention: number | null;
  sharesPer1000: number | null;
  views: number | null;
  above: { retention: boolean | null; sharesPer1000: boolean | null; views: boolean | null };
  verdict: LaboVerdict;
}

const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const nums = (xs: (number | null)[]) => xs.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
const per1000 = (m: TrialMetrics) => (m.views && m.views > 0 && m.shares !== null && m.saves !== null ? ((m.shares + m.saves) / m.views) * 1000 : null);

/** Médiane des 3 essais de chaque format contre la médiane de tous les essais du labo. Gagnant = au-dessus sur au
 *  moins 2 des 3 mesures, dont la rétention ; à retravailler = au-dessus sur au moins une ; abandonné = en dessous
 *  partout. Un format pas encore lu 3 fois reste « en cours ». Aucun chiffre inventé : une mesure absente reste null. */
export function laboVerdicts(trials: { format: string; metrics: TrialMetrics | null }[], formats: LaboFormat[] = LABO_FORMATS): { results: FormatResult[]; lab: { retention: number | null; sharesPer1000: number | null; views: number | null; read: number } } {
  const read = trials.filter((t) => t.metrics);
  const lab = {
    retention: median(nums(read.map((t) => t.metrics!.retention))),
    sharesPer1000: median(nums(read.map((t) => per1000(t.metrics!)))),
    views: median(nums(read.map((t) => t.metrics!.views))),
    read: read.length
  };
  const cmp = (v: number | null, ref: number | null) => (v === null || ref === null ? null : v > ref);
  const results = formats.map((format) => {
    const mine = read.filter((t) => t.format === format.id).map((t) => t.metrics!);
    const retention = median(nums(mine.map((m) => m.retention)));
    const sharesPer1000 = median(nums(mine.map(per1000)));
    const views = median(nums(mine.map((m) => m.views)));
    const above = { retention: cmp(retention, lab.retention), sharesPer1000: cmp(sharesPer1000, lab.sharesPer1000), views: cmp(views, lab.views) };
    const ups = [above.retention, above.sharesPer1000, above.views].filter((x) => x === true).length;
    const verdict: LaboVerdict = mine.length < 3 || above.retention === null ? "en-cours" : ups >= 2 && above.retention ? "gagnant" : ups >= 1 ? "a-retravailler" : "abandonne";
    return { format, read: mine.length, retention, sharesPer1000, views, above, verdict };
  });
  const order: Record<LaboVerdict, number> = { gagnant: 0, "a-retravailler": 1, "en-cours": 2, abandonne: 3 };
  results.sort((a, b) => order[a.verdict] - order[b.verdict] || (b.retention ?? -1) - (a.retention ?? -1));
  return { results, lab };
}

export const VERDICT_LABEL: Record<LaboVerdict, string> = { gagnant: "Gagnant", "a-retravailler": "À retravailler", abandonne: "Abandonné", "en-cours": "En cours" };

/** Les mesures d'une publication lue 72 h après sa sortie (relevé gardé tel quel, `marketing_posts.metrics_72h`). */
export function snapshotDue(postedAt: string | null | undefined, now: Date): boolean {
  if (!postedAt) return false;
  return now.getTime() - Date.parse(postedAt) >= LABO_READ_HOURS * 3_600_000;
}
