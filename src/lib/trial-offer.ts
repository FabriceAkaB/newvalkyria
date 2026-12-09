/** Offre d'après l'essai (JP, 9 déc. 2026) : le lendemain de la pratique d'essai, JP envoie lui-même un courriel et un
 *  texto (à copier-coller) avec le lien de paiement personnel (`special_offers`, page `/offre/[token]`) et l'extrait vidéo
 *  de sa fille. Les pratiques déjà passées de la saison sont déduites du prix pour compenser.
 *  Pur, testé (trial-offer.test.ts) ; la base est dans trial-offer-repo.ts. */

import { PROGRAMS, type BirthYear, type ProgramCode, type ProgramDef } from "@/lib/season-2027";

const num = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s) : 0);

/** Pratiques comprises dans un programme (techniques + équipe ; les séances solo ne se déduisent pas). */
export function programPractices(p: Pick<ProgramDef, "tech" | "team">): number {
  return num(p.tech) + num(p.team);
}

const dayMs = (iso: string) => Date.parse(`${iso.slice(0, 10)}T12:00:00Z`);

/** Pratiques déjà passées, estimées par la part de la saison écoulée (arrondi). JP peut corriger le nombre. */
export function practicesPassed(total: number, seasonStart: string | null, seasonEnd: string | null, today: string): number {
  if (!seasonStart || !seasonEnd || total <= 0) return 0;
  const span = dayMs(seasonEnd) - dayMs(seasonStart);
  if (span <= 0) return 0;
  const part = Math.min(1, Math.max(0, (dayMs(today) - dayMs(seasonStart)) / span));
  return Math.round(total * part);
}

/** Prix après déduction des pratiques passées, arrondi au dollar (jamais sous 0, jamais au-dessus du prix). */
export function offerPrice(priceCents: number, total: number, passed: number): number {
  if (total <= 0) return priceCents;
  const p = Math.min(total, Math.max(0, Math.round(passed)));
  const cents = priceCents * (1 - p / total);
  return Math.max(0, Math.min(priceCents, Math.round(cents / 100) * 100));
}

/** Programmes qu'on peut offrir à une fille de cette catégorie (jamais les programmes sur invitation). */
export function offerablePrograms(year: BirthYear | null): ProgramDef[] {
  return Object.values(PROGRAMS)
    .filter((p) => !p.invitation && programPractices(p) > 0 && (!year || p.eligibleYears.includes(year)))
    .sort((a, b) => a.order - b.order);
}

export const isProgramCode = (x: unknown): x is ProgramCode => typeof x === "string" && x in PROGRAMS;

const money = (cents: number) =>
  (cents / 100).toLocaleString("fr-CA", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 }).replace(/ /g, " ") + " $";

const FR_DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const FR_MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** « jeudi 12 décembre » d'après AAAA-MM-JJ. */
export function frLongDay(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return `${FR_DAYS[d.getUTCDay()]} ${d.getUTCDate() === 1 ? "1er" : d.getUTCDate()} ${FR_MONTHS[d.getUTCMonth()]}`;
}

export interface TrialOfferMessageInput {
  parentFirstName: string;
  girlFirstName: string;
  programName: string;
  groupLabel: string;
  regularCents: number;
  offerCents: number;
  passed: number;
  total: number;
  url: string;
  /** Dernier jour pour payer (AAAA-MM-JJ, 23 h 59). */
  deadline: string;
  /** Liens des extraits vidéo de sa fille (déjà signés), s'il y en a. */
  videos: string[];
  /** Mot de l'éducatrice (facultatif). */
  coachNote?: string | null;
}

/** Courriel et texto prêts à copier-coller. Ton direct et chaleureux, porte de sortie facile. */
export function trialOfferMessages(i: TrialOfferMessageInput): { subject: string; email: string; sms: string } {
  const hello = i.parentFirstName ? `Bonjour ${i.parentFirstName},` : "Bonjour,";
  const saved = i.regularCents - i.offerCents;
  const deadline = frLongDay(i.deadline);
  const video =
    i.videos.length === 1
      ? `Voici l'extrait de ${i.girlFirstName} pendant sa pratique : ${i.videos[0]}`
      : i.videos.length > 1
        ? `Voici les extraits de ${i.girlFirstName} pendant sa pratique :\n${i.videos.map((v) => `- ${v}`).join("\n")}`
        : null;
  const deduction =
    saved > 0
      ? `Comme la saison est commencée, on retire les ${i.passed} pratiques déjà passées sur ${i.total} : ${money(i.offerCents)} au lieu de ${money(i.regularCents)} (${money(saved)} de moins).`
      : `Le prix de la saison : ${money(i.offerCents)}.`;

  const email = [
    hello,
    "",
    `Merci d'être venus à l'essai. ${i.girlFirstName} a très bien fait, et on aimerait beaucoup la garder avec nous.`,
    ...(i.coachNote?.trim() ? ["", `Le mot de son éducatrice : « ${i.coachNote.trim()} »`] : []),
    ...(video ? ["", video] : []),
    "",
    `Sa place est prête : ${i.programName}, ${i.groupLabel}.`,
    deduction,
    "",
    `Pour confirmer sa place, c'est ici (paiement en ligne sécurisé) : ${i.url}`,
    `L'offre et la place sont gardées pour ${i.girlFirstName} jusqu'au ${deadline} à 23 h 59.`,
    "",
    "Si ce n'est pas le bon moment, aucun souci : répondez simplement « pas cette fois » et on ne vous relancera pas.",
    "",
    "L'équipe New Valkyria"
  ].join("\n");

  const sms = [
    `${hello} c'est JP de New Valkyria. ${i.girlFirstName} a super bien fait à l'essai !`,
    ...(i.videos[0] ? [`Son extrait vidéo : ${i.videos[0]}`] : []),
    saved > 0
      ? `Sa place est prête et on retire les pratiques déjà passées : ${money(i.offerCents)} au lieu de ${money(i.regularCents)}.`
      : `Sa place est prête : ${money(i.offerCents)}.`,
    `Pour confirmer d'ici ${deadline} : ${i.url}`
  ].join(" ");

  return { subject: `${i.girlFirstName} chez New Valkyria : sa place est prête`, email, sms };
}

/** Relance après l'offre (jour 3, 7 ou 14), courte, avec le même lien. Le jour 14 ferme la boucle sans pression. */
export function trialFollowUpMessages(i: { parentFirstName: string; girlFirstName: string; url: string; day: 3 | 7 | 14; expired: boolean }): { email: string; sms: string } {
  const hello = i.parentFirstName ? `Bonjour ${i.parentFirstName},` : "Bonjour,";
  const g = i.girlFirstName || "votre fille";
  const link = i.url && !i.expired ? i.url : "";
  const body =
    i.day === 3
      ? `Avez-vous eu le temps de regarder la place de ${g} ? ${link ? `Le lien est toujours ici : ${link}` : "Je peux vous renvoyer le lien pour confirmer sa place."}`
      : i.day === 7
        ? `On pense encore à ${g} ! Si vous avez une question (horaire, prix, uniforme), répondez simplement ici, on vous revient vite.${link ? ` Le lien : ${link}` : ""}`
        : `Dernier petit message pour ${g} : si ce n'est pas le bon moment, aucun souci, on garde son nom pour la prochaine saison et on vous écrira à l'ouverture des inscriptions.${link ? ` Sa place est encore ici : ${link}` : ""}`;
  return {
    email: [hello, "", body, "", "L'équipe New Valkyria"].join("\n"),
    sms: `${hello} c'est JP de New Valkyria. ${body}`
  };
}
