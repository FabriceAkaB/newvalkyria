/** Fêter chaque anniversaire (JP, 20 et 21 déc. 2026) : en plus du message du matin, la fille est fêtée à la pratique la
 *  plus proche, avec un gâteau si JP l'a activé, et l'équipe est prévenue quelques jours avant (borne, portail,
 *  Aujourd'hui). Les éducateurs sont fêtés aussi. Règles pures, testées. */

import { nextBirthday } from "@/lib/birthday-messages";

export interface PartySettings {
  /** On offre un gâteau à chaque fille fêtée. */
  cakeOn: boolean;
  /** La commande part toute seule au commerce, 7 jours avant. */
  autoOrder: boolean;
  /** Le parent est prévenu que sa fille sera fêtée à la pratique (et répond s'il y a une allergie). */
  parentNotice: boolean;
  supplierName: string;
  supplierEmail: string;
  /** Prix d'un gâteau ; null = pas encore négocié. */
  unitCents: number | null;
  /** Le type de gâteau de chaque mois (« 01 » → « ballon, flocon de neige ») : le même pour toutes le même mois. */
  kinds: Record<string, string>;
}

export const DEFAULT_PARTY: PartySettings = { cakeOn: false, autoOrder: false, parentNotice: false, supplierName: "", supplierEmail: "", unitCents: null, kinds: {} };
/** La commande et l'avis au parent se font une semaine d'avance ; le rappel surgit sur la borne 3 jours avant. */
export const ORDER_LEAD_DAYS = 7;
export const POPUP_DAYS = 3;
/** Avant cette date, on ne soulignait pas les fêtes aux pratiques : une pratique plus ancienne ne compte pas. */
export const PARTY_START = "2026-12-21";

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

export function normalizeParty(raw: unknown): PartySettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const email = text(r.supplierEmail, 200).toLowerCase();
  const kinds: Record<string, string> = {};
  for (const [m, k] of Object.entries((r.kinds ?? {}) as Record<string, unknown>)) if (/^(0[1-9]|1[0-2])$/.test(m) && text(k, 80)) kinds[m] = text(k, 80);
  const cakeOn = r.cakeOn === true;
  const supplierEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
  return {
    cakeOn,
    // Sans commerce, rien ne peut partir tout seul.
    autoOrder: cakeOn && r.autoOrder === true && Boolean(supplierEmail),
    parentNotice: r.parentNotice === true,
    supplierName: text(r.supplierName, 80),
    supplierEmail,
    unitCents: typeof r.unitCents === "number" && Number.isFinite(r.unitCents) && r.unitCents >= 0 ? Math.round(r.unitCents) : null,
    kinds
  };
}

export const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

export interface PartyPractice {
  id: string;
  date: string;
  start: string;
  label: string;
}

/** À quelle pratique la fêter : la plus proche de sa fête, à 7 jours près (le jour même, sinon après plutôt qu'avant).
 *  Pendant un congé, la première pratique du retour, jusqu'à 4 semaines après. */
export function partyPractice(birthday: string, practices: PartyPractice[]): PartyPractice | null {
  const sorted = practices.filter((p) => p.date >= PARTY_START).sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`));
  const near = sorted
    .map((p) => ({ p, d: daysBetween(birthday, p.date) }))
    .filter((x) => Math.abs(x.d) <= 7)
    .sort((a, b) => Math.abs(a.d) - Math.abs(b.d) || b.d - a.d);
  if (near.length) return near[0].p;
  return sorted.find((p) => daysBetween(birthday, p.date) > 0 && daysBetween(birthday, p.date) <= 28) ?? null;
}

/** La fête à regarder aujourd'hui : la prochaine, ou celle des 4 dernières semaines si la pratique pour la souligner n'est pas passée. */
export function currentBirthday(dob: string, today: string, hasPartyAfter: (birthday: string) => boolean): string {
  const recent = nextBirthday(dob, addDays(today, -28));
  if (recent < today && hasPartyAfter(recent)) return recent;
  return nextBirthday(dob, today);
}

/** L'avis au parent part une semaine avant : le temps de répondre, et une pratique d'avant sa fête reste possible (JP, 26 déc. 2026). */
export const NOTICE_LEAD_DAYS = 7;
/** On prépare la fête au moins 2 jours d'avance : une pratique plus proche n'est plus offerte au choix. */
export const CHOICE_LEAD_DAYS = 2;

/** On commence avec les fêtes de janvier (JP, 26 déc. 2026) : rien n'est écrit aux familles, ni signalé, pour une fête d'avant. */
export const FAMILY_START = "2027-01-01";

export interface BirthdayCheck {
  name: string;
  birthday: string;
  what: "bonne-fete" | "avis";
  error: string | null;
}

/** Ce qui aurait dû partir et n'est pas parti (JP, 26 déc. 2026 : « quelque chose qui vérifie que tout soit parti »).
 *  Bonne fête : dès midi le jour même, puis 14 jours. Avis au parent : 2 jours de retard ou plus, tant que la fête n'est pas passée. */
export function birthdayChecks(
  messages: { name: string; dob: string; paused: boolean; sentYear: number | null; error: string | null }[],
  notices: { name: string; birthday: string; first: string; sent: boolean }[],
  today: string,
  hour: number
): BirthdayCheck[] {
  const out: BirthdayCheck[] = [];
  for (const m of messages) {
    if (m.paused) continue;
    const b = nextBirthday(m.dob, addDays(today, -14));
    if (b < FAMILY_START || b > today || (b === today && hour < 12) || m.sentYear === Number(b.slice(0, 4))) continue;
    out.push({ name: m.name, birthday: b, what: "bonne-fete", error: m.error });
  }
  for (const n of notices) if (!n.sent && n.birthday >= FAMILY_START && n.first > today && daysBetween(today, n.first) <= NOTICE_LEAD_DAYS - 2) out.push({ name: n.name, birthday: n.birthday, what: "avis", error: null });
  return out.sort((a, b) => a.birthday.localeCompare(b.birthday) || a.name.localeCompare(b.name, "fr"));
}

/** Le jour qui compte pour prévenir : sa fête, ou la pratique si elle vient avant (ou si la fête est déjà passée). */
export const firstDay = (birthday: string, partyDate: string, today: string) => (birthday > today && birthday < partyDate ? birthday : partyDate);

/** La réponse du parent pour une année : une pratique précise, ou « pas devant le groupe ». */
export interface PartyChoice {
  year: number;
  answer: "pratique" | "aucune";
  practiceId: string | null;
  /** Allergie ou mot du parent. */
  note: string;
  at: string;
}

export function normalizeChoice(raw: unknown, year: number): PartyChoice | null {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (r.year !== year || (r.answer !== "pratique" && r.answer !== "aucune")) return null;
  const practiceId = typeof r.practiceId === "string" && r.practiceId ? r.practiceId : null;
  if (r.answer === "pratique" && !practiceId) return null;
  return { year, answer: r.answer, practiceId: r.answer === "pratique" ? practiceId : null, note: text(r.note, 300), at: text(r.at, 40) };
}

/** La pratique où on la fête : celle que le parent a choisie, sinon la plus proche. Une pratique choisie puis annulée
 *  revient à la plus proche ; « pas devant le groupe » = aucune. */
export function chosenPractice(birthday: string, practices: PartyPractice[], choice: PartyChoice | null): PartyPractice | null {
  if (choice?.answer === "aucune") return null;
  return practices.find((p) => p.id === choice?.practiceId) ?? partyPractice(birthday, practices);
}

/** Les pratiques offertes au parent : à 10 jours près de sa fête, sinon les premières au retour du congé. */
export function partyOptions(birthday: string, practices: PartyPractice[], today: string): PartyPractice[] {
  const open = practices.filter((p) => p.date >= PARTY_START && daysBetween(today, p.date) >= CHOICE_LEAD_DAYS).sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`));
  const near = open.filter((p) => Math.abs(daysBetween(birthday, p.date)) <= 10);
  const list = near.length ? near : open.filter((p) => daysBetween(birthday, p.date) > 0 && daysBetween(birthday, p.date) <= 28);
  return list.sort((a, b) => Math.abs(daysBetween(birthday, a.date)) - Math.abs(daysBetween(birthday, b.date))).slice(0, 5).sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`));
}

/** « Le jour de sa fête », « 2 jours avant sa fête », « 3 jours après sa fête ». */
export function aroundLabel(birthday: string, date: string): string {
  const d = daysBetween(birthday, date);
  if (d === 0) return "Le jour même de sa fête";
  const n = Math.abs(d);
  return `${n} jour${n > 1 ? "s" : ""} ${d < 0 ? "avant" : "après"} sa fête`;
}

export interface PartyPerson {
  key: string;
  kind: "fille" | "coach";
  /** Prénom + initiale. */
  name: string;
  /** Jour de la fête (cette année ou la prochaine). */
  birthday: string;
  party: PartyPractice | null;
  /** La famille a répondu pour cette fête. */
  confirmed?: boolean;
}

/** « C'est aujourd'hui », « Dans 3 jours », « Demain », « C'était jeudi ». */
export function whenLabel(date: string, today: string): string {
  const d = daysBetween(today, date);
  if (d === 0) return "aujourd'hui";
  if (d === 1) return "demain";
  const weekday = new Date(`${date}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return d > 0 ? `dans ${d} jours, ${weekday}` : `c'était ${weekday}`;
}

export function splitPeople(people: PartyPerson[], today: string): { now: PartyPerson[]; soon: PartyPerson[]; popup: PartyPerson[] } {
  const isNow = (p: PartyPerson) => p.birthday === today || p.party?.date === today;
  const next = (p: PartyPerson) => [p.birthday, p.party?.date].filter((d): d is string => Boolean(d) && d! >= today).sort()[0] ?? p.birthday;
  const sorted = [...people].sort((a, b) => next(a).localeCompare(next(b)) || a.name.localeCompare(b.name, "fr"));
  const now = sorted.filter(isNow);
  const soon = sorted.filter((p) => !isNow(p));
  return { now, soon, popup: [...now, ...soon.filter((p) => daysBetween(today, next(p)) <= POPUP_DAYS)] };
}

export const longDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const wrap = (paras: string[]) => ({
  html: `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1d1730;line-height:1.6;max-width:620px">${paras.map((p) => `<p>${esc(p).replace(/\n/g, "<br>").replace(/https:\/\/[^\s<]+/g, (u) => `<a href="${u}">${u}</a>`)}</p>`).join("")}</div>`,
  text: paras.join("\n\n")
});

/** La commande au commerce : le prénom, l'âge et la date, rien d'autre sur l'enfant. */
export function cakeOrderEmail(s: PartySettings, girls: { firstName: string; age: number | null; on: string }[]): { subject: string; html: string; text: string } {
  const list = [...girls].sort((a, b) => a.on.localeCompare(b.on)).map((g) => {
    const kind = s.kinds[g.on.slice(5, 7)];
    return `• ${g.firstName}${g.age ? `, ${g.age} ans` : ""} : pour le ${longDay(g.on)}${kind ? ` (${kind})` : ""}`;
  });
  return {
    subject: `Commande de ${girls.length} gâteau${girls.length > 1 ? "x" : ""} d'anniversaire, New Valkyria`,
    ...wrap([
      "Bonjour,",
      `Voici notre commande de gâteaux d'anniversaire pour nos joueuses. Le prénom est à écrire sur chaque gâteau, thème ballon de soccer :\n${list.join("\n")}`,
      "Pouvez-vous nous confirmer la commande et l'heure où nous pouvons passer les prendre ?",
      "Merci beaucoup !"
    ])
  };
}

/** Le mot au parent : sa fille sera fêtée à la pratique. */
export function partyNoticeEmail(input: { parentName: string | null; firstName: string; party: PartyPractice; cake: boolean; link: string }): { subject: string; html: string; text: string } {
  const [h, m] = input.party.start.split(":");
  return {
    subject: `L'anniversaire de ${input.firstName} sera souligné à la pratique`,
    ...wrap([
      `Bonjour${input.parentName ? ` ${input.parentName.trim().split(/\s+/)[0]}` : ""},`,
      `L'anniversaire de ${input.firstName} approche ! Toute l'équipe va le souligner avec elle à la pratique du ${longDay(input.party.date)}, à ${Number(h)} h ${m}.`,
      `Est-ce que ça vous convient ? Vous pouvez choisir un autre jour, avant ou après sa fête, en un clic :\n${input.link}`,
      ...(input.cake ? ["Il y aura un petit gâteau. Si elle a une allergie ou s'il y a un aliment à éviter, dites-le-nous sur la même page et on s'adapte."] : []),
      "Sans réponse de votre part, on la fête à cette pratique. Et si vous voulez lui garder la surprise, on ne dit rien !"
    ])
  };
}

/** Bonne fête à un éducateur. */
export function coachBirthdayEmail(firstName: string): { subject: string; html: string; text: string } {
  return {
    subject: `Bonne fête ${firstName} !`,
    ...wrap([
      `Bonne fête ${firstName} !`,
      "Toute l'académie te souhaite une super belle journée. Les filles progressent parce que des gens comme toi se présentent, les encouragent et croient en elles, pratique après pratique.",
      "Merci d'être avec nous. Profite de ta journée, tu la mérites !"
    ])
  };
}

/** Combien de jours d'avance la direction est prévenue de la fête d'un membre de l'équipe (JP, 21 déc. 2026). */
export const TEAM_NOTICE_DAYS = 2;
/** À qui l'annoncer : JP et la gérante, sauf la personne fêtée elle-même. */
export function teamNoticeTo(name: string, jp: string, christine: string): string[] {
  const n = name.toLowerCase();
  return [...(/jean-?paul/.test(n) ? [] : [jp]), ...(/christine/.test(n) ? [] : [christine])];
}
export function teamNoticeEmail(name: string, birthday: string, daysLeft: number): { subject: string; html: string; text: string } {
  const when = daysLeft === 0 ? "aujourd'hui" : daysLeft === 1 ? "demain" : `dans ${daysLeft} jours`;
  return { subject: `La fête de ${name}, c'est ${when}`, ...wrap(["Bonjour,", `C'est la fête de ${name} ${when}, le ${longDay(birthday)}. C'est le moment de prévoir un mot, un gâteau ou une petite attention.`]) };
}
