/** La page qu'une académie partenaire donne à ses familles (JP, 24 déc. 2026) : /avec/CODE. Les coordonnées d'abord, puis
 *  l'essai avec une vraie date de l'horaire. Fichier PUR (testé) : quelle pratique pour quelle année, ce qu'on garde d'un
 *  formulaire à moitié rempli, l'entonnoir et les courriels. Base : partner-trial-repo.ts. */

import { cityByName, kmBetween } from "@/lib/club-map-core";
import { shareSentence, dollars, type PartnerTerms } from "@/lib/club-partners";
import { isoDay, placeCity } from "@/lib/trial-quiz";
import { dayFr, deFr, hourFr, notForGirlsTrial, whenFr, yearsOf, type TrialActivity } from "@/lib/trial-schedule";

/* ── Les dates d'essai ─────────────────────────────────── */

export type SlotKind = "semaine" | "terrebonne" | "recrues";
export interface PartnerSlot extends TrialActivity {
  kind: SlotKind;
  city: string;
  /** Kilomètres de la ville de l'académie, à vol d'oiseau ; null = inconnu. */
  km: number | null;
  closest: boolean;
}
/** Années acceptées, de la plus grande à la plus jeune. */
export const TRIAL_YEARS = [2012, 2013, 2014, 2015, 2016, 2017, 2018];
/** Le jour de semaine de chaque âge (1 = lundi) : règle de JP. */
const WEEKDAY: { years: number[]; day: number; group: number }[] = [
  { years: [2016, 2017, 2018], day: 3, group: 2016 },
  { years: [2014, 2015], day: 1, group: 2015 }
];
/** On propose deux jours d'avance au moins (l'uniforme se prépare), et jusqu'à 45 jours (Terrebonne revient aux deux semaines). */
export const SOONEST_DAYS = 2;
export const HORIZON_DAYS = 45;
const plus = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** « Équipe 2015 AV et INT » accueille aussi les 2014 ; « Équipe 2016-2017 » les 2018, comme à l'inscription. */
const teamFits = (title: string, year: number) => {
  const ys = yearsOf(title);
  if (!ys.length) return false;
  return year >= Math.min(...ys) - (ys.includes(2015) ? 1 : 0) && year <= Math.max(...ys) + (ys.includes(2017) ? 1 : 0);
};

/** Les pratiques qu'une fille de cette année peut essayer. Jamais un match, un groupe avancé, un solo ni un garçon. */
export function partnerSlots(acts: (TrialActivity & { organization?: string | null })[], year: number, today: string, clubCity: string | null): PartnerSlot[] {
  const from = plus(today, SOONEST_DAYS);
  const until = plus(today, HORIZON_DAYS);
  const rule = WEEKDAY.find((w) => w.years.includes(year));
  const home = cityByName(clubCity ?? "");
  const kindOf = (a: TrialActivity): SlotKind | null => {
    const t = a.title.trim();
    if (year === 2012 || year === 2013) return /privil[eè]ge valkyria/i.test(t) ? "recrues" : null;
    if (!rule) return null;
    if (/^filles\s+20\d\d/i.test(t) && !/avanc|\bAV\b/i.test(t) && isoDay(a.date) === rule.day && yearsOf(t).includes(rule.group)) return "semaine";
    if (/^équipe\s+20\d\d/i.test(t) && isoDay(a.date) >= 6 && /terrebonne/i.test(a.location ?? "") && teamFits(t, year)) return "terrebonne";
    return null;
  };
  const found = acts.flatMap((a): PartnerSlot[] => {
    const kind = a.date >= from && a.date <= until && /pratique/i.test(a.type) && !/match/i.test(a.title) && !notForGirlsTrial(a) ? kindOf(a) : null;
    if (!kind) return [];
    const city = placeCity(a.location) ?? "";
    const there = cityByName(city);
    return [{ id: a.id, date: a.date, start: a.start, end: a.end, title: a.title, type: a.type, location: a.location, kind, city, km: home && there ? Math.round(kmBetween(home, there)) : null, closest: false }];
  });
  found.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  const take = (k: SlotKind, n: number) => found.filter((s) => s.kind === k).slice(0, n);
  const list = [...take("semaine", 3), ...take("terrebonne", 2), ...take("recrues", 4)].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  const kms = [...new Set(list.map((s) => s.km).filter((k): k is number => k !== null))];
  const min = Math.min(...kms);
  return list.map((s) => ({ ...s, closest: kms.length > 1 && s.km === min }));
}
export const placeName = (s: Pick<PartnerSlot, "kind" | "location" | "city">) => (s.kind === "recrues" ? `Club des Recrues, ${s.city}` : s.kind === "terrebonne" ? "Complexe sportif Terrebonne" : [String(s.location ?? "").split(/\s+[–—-]\s+|\s*\(/)[0].split(",")[0].trim(), s.city].filter((x, i, a) => x && a.indexOf(x) === i).join(", "));

/* ── Inviter une amie (JP, 24 déc. 2026) ───────────────── */

export const inviteLink = (site: string, code: string, invite: string) => `${site.replace(/\/$/, "")}/avec/${code}?amie=${invite}`;
export const parseInvite = (raw: unknown): string | null => (/^[a-z0-9]{10}$/.test(String(raw ?? "")) ? String(raw) : null);
/** L'essai d'une amie, tel qu'il est à l'horaire aujourd'hui ; null s'il est passé ou n'est plus une pratique ouverte. */
export function friendSlot(a: (TrialActivity & { organization?: string | null }) | null, today: string): PartnerSlot | null {
  if (!a || a.date <= today || /match/i.test(`${a.type} ${a.title}`) || notForGirlsTrial(a)) return null;
  return { id: a.id, date: a.date, start: a.start, end: a.end, title: a.title, type: a.type, location: a.location, kind: /privil[eè]ge valkyria/i.test(a.title) ? "recrues" : /terrebonne/i.test(a.location ?? "") ? "terrebonne" : "semaine", city: placeCity(a.location) ?? "", km: null, closest: false };
}
/** Deux ans d'écart au plus : au-delà, elles ne joueraient pas dans le même groupe. */
export const friendFits = (year: number | null, friendYear: number | null) => year !== null && friendYear !== null && TRIAL_YEARS.includes(year) && Math.abs(year - friendYear) <= 2;
/** La date de l'amie d'abord, puis les dates de son propre groupe. */
export const withFriend = (slots: PartnerSlot[], friend: PartnerSlot | null, fits: boolean) => (friend && fits ? [friend, ...slots.filter((s) => s.id !== friend.id)] : slots);
/** Ce que le parent envoie à l'autre parent. Aucun prix. */
export const inviteText = (girl: string, s: Pick<TrialActivity, "date" | "start"> | null, url: string) =>
  `${girl || "Ma fille"} essaie New Valkyria, une école de soccer juste pour les filles${s ? `, le ${dayFr(s.date)} à ${hourFr(s.start)}` : ""}. L'essai est gratuit, avec un uniforme complet en cadeau. Ta fille veut venir avec elle ? Réserve ici, elles seront dans le même groupe : ${url}`;

/* ── Ce que la famille répond ──────────────────────────── */

export const PAINS = [
  { id: "confiance", label: "Elle manque de confiance", promise: "On commence par ce qu'elle réussit. Puis on monte d'un cran." },
  { id: "seule", label: "Elle est la seule fille de son équipe", promise: "Ici, il y a seulement des filles. Elle n'est plus la seule." },
  { id: "progres", label: "Elle ne progresse plus", promise: "Chaque pratique commence par du ballon, et une coach lui dit quoi travailler." },
  { id: "ballon", label: "Elle touche peu le ballon", promise: "Du ball mastery à chaque pratique : elle le touche sans arrêt." },
  { id: "defi", label: "Elle a besoin d'un plus gros défi", promise: "On la place avec des filles qui la poussent." },
  { id: "debut", label: "Elle n'a jamais joué", promise: "C'est parfait. On part de ce qu'elle sait faire." }
] as const;
export const EXPERIENCE = ["Elle débute", "Elle joue pour le plaisir", "Elle joue en club", "Elle joue dans un club élite"] as const;
export const UNIFORM_SIZES = ["6-7 ans", "8-9 ans", "10-11 ans", "12-13 ans", "Adulte petit", "Adulte moyen"] as const;

export interface PartnerDraft {
  firstName: string;
  lastName: string;
  dob: string;
  experience: string;
  pains: string[];
  note: string;
  slotId: string;
  /** La date choisie, en mots : l'équipe la lit même si la famille n'a pas fini. */
  slotLabel: string;
  size: string;
}
export const EMPTY_DRAFT: PartnerDraft = { firstName: "", lastName: "", dob: "", experience: "", pains: [], note: "", slotId: "", slotLabel: "", size: "" };
export function normalizeDraft(raw: unknown): PartnerDraft {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const t = (k: string, max: number) => (typeof r[k] === "string" ? (r[k] as string).replace(/\s+/g, " ").trim().slice(0, max) : "");
  const dob = t("dob", 10);
  return {
    firstName: t("firstName", 60),
    lastName: t("lastName", 80),
    dob: /^20\d\d-\d\d-\d\d$/.test(dob) && !Number.isNaN(Date.parse(dob)) ? dob : "",
    experience: (EXPERIENCE as readonly string[]).includes(t("experience", 60)) ? t("experience", 60) : "",
    pains: Array.isArray(r.pains) ? PAINS.map((p) => p.id as string).filter((id) => (r.pains as unknown[]).includes(id)) : [],
    note: t("note", 600),
    slotId: /^[0-9a-f-]{36}$/i.test(t("slotId", 36)) ? t("slotId", 36) : "",
    slotLabel: t("slotLabel", 200),
    size: (UNIFORM_SIZES as readonly string[]).includes(t("size", 20)) ? t("size", 20) : ""
  };
}
export const birthYearOf = (d: Pick<PartnerDraft, "dob">) => (d.dob ? Number(d.dob.slice(0, 4)) : null);
/** Ce qu'il manque pour finir, en mots ; vide = prête. */
export const draftGaps = (d: PartnerDraft): string[] =>
  [!d.firstName && "son prénom", !d.lastName && "son nom", !d.dob && "sa date de naissance", !d.experience && "son expérience", !d.slotId && "la date de l'essai", !d.size && "la taille de l'uniforme"].filter((x): x is string => Boolean(x));
/** Une ligne pour l'équipe : ce que la famille a déjà dit. */
export const draftLine = (d: PartnerDraft) =>
  [[d.firstName, d.lastName].filter(Boolean).join(" "), birthYearOf(d) ? `née en ${birthYearOf(d)}` : "", d.experience, ...d.pains.map((id) => PAINS.find((p) => p.id === id)!.label), d.slotLabel ? `voulait : ${d.slotLabel}` : "", d.size ? `taille ${d.size}` : "", d.note ? `« ${d.note} »` : ""].filter(Boolean).join(" · ");

/** Texto pour une famille qui n'a pas fini. Aucun prix. */
export function unfinishedMessage(parent: string, d: PartnerDraft, club: string, url: string): string {
  const first = parent.trim().split(/\s+/)[0] || "";
  const g = d.firstName || "votre fille";
  return `Bonjour${first ? ` ${first}` : ""} ! C'est New Valkyria, l'école de soccer filles recommandée par ${club}. Vous avez commencé à réserver l'essai gratuit ${deFr(g)}${d.slotLabel ? ` (${d.slotLabel})` : ""}. Est-ce qu'il y a une question qui vous retient ? Je peux finir avec vous par texto, ou vous pouvez le faire ici : ${url}`;
}

/* ── L'entonnoir ───────────────────────────────────────── */

export interface PartnerLead {
  id: string;
  parentName: string;
  email: string;
  phone: string;
  createdAt: string;
  at: string;
  draft: PartnerDraft;
  done: boolean;
}
export interface PartnerFunnel {
  visits: number;
  leads: number;
  trials: number;
  signed: number;
  unfinished: PartnerLead[];
}
const sumSince = (visits: Record<string, unknown>, since: string) => Object.entries(visits).reduce((s, [d, n]) => (d >= since && typeof n === "number" ? s + n : s), 0);
/** Depuis le début de la saison. Une famille une seule fois, même si elle est revenue. */
export function partnerFunnel(visits: unknown, leads: PartnerLead[], girls: { since: string; firstPaidOn: string | null; knownBefore: boolean }[], since: string): PartnerFunnel {
  const mine = leads.filter((l) => l.createdAt.slice(0, 10) >= since);
  const counted = girls.filter((g) => !g.knownBefore);
  const finished = new Set(mine.filter((l) => l.done).map((l) => l.email));
  return {
    visits: sumSince((visits && typeof visits === "object" ? visits : {}) as Record<string, unknown>, since),
    leads: new Set(mine.map((l) => l.email)).size,
    trials: counted.filter((g) => g.since >= since).length,
    signed: counted.filter((g) => g.firstPaidOn && g.firstPaidOn >= since).length,
    unfinished: mine.filter((l) => !l.done && !finished.has(l.email)).sort((a, b) => b.at.localeCompare(a.at))
  };
}

/* ── Les courriels ─────────────────────────────────────── */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const wrap = (paras: string[]) => ({ html: `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1d1730;line-height:1.6;max-width:620px">${paras.map((p) => `<p>${p}</p>`).join("")}</div>`, text: paras.map((p) => p.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')).join("\n\n") });

/** À l'académie : qui vient d'inscrire sa fille à l'essai, et ce qui lui revient. Ni courriel, ni téléphone de la famille. */
export function partnerNoticeEmail(i: { club: string; contact: string; parentName: string; girl: string; birthYear: number | null; activity: TrialActivity | null; terms: PartnerTerms; reward: "argent" | "credit"; page: string }): { subject: string; html: string; text: string } {
  const first = i.contact.trim().split(/\s+/)[0];
  const cap = i.terms.capCents ? `, jusqu'à ${dollars(i.terms.capCents)} par programme` : "";
  return {
    subject: `${i.club} : ${i.girl} vient à un essai gratuit`,
    ...wrap([
      first ? `Bonjour ${esc(first)},` : "Bonjour,",
      `Bonne nouvelle : <b>${esc(i.parentName)}</b> vient d'inscrire sa fille <b>${esc(i.girl)}</b>${i.birthYear ? ` (${i.birthYear})` : ""} à un essai gratuit, par votre page.`,
      i.activity ? `Son essai est prévu le <b>${esc(whenFr(i.activity))}</b>.` : "Nous n'avons pas encore de groupe pour son âge : nous l'appelons pour trouver une solution.",
      `Si elle s'inscrit ensuite, ${esc(i.club)} reçoit <b>${shareSentence(i.terms)}</b>${cap}, ${i.reward === "credit" ? "en crédit chez nous" : "30 jours après le paiement de la famille"}.`,
      `Le nombre de filles et votre part sont toujours à jour ici : <a href="${esc(i.page)}">${esc(i.page)}</a>`,
      "Merci de faire grandir le soccer féminin avec nous.",
      "L'équipe New Valkyria"
    ])
  };
}

/** Le matin de l'essai : l'heure, le lieu, et l'uniforme qui l'attend. */
export function trialTodayEmail(i: { girl: string; parentName: string; activity: TrialActivity }): { subject: string; html: string; text: string } {
  const g = i.girl.trim().split(/\s+/)[0] || "votre fille";
  const first = i.parentName.trim().split(/\s+/)[0];
  return {
    subject: `C'est aujourd'hui : l'essai ${deFr(g)}`,
    ...wrap([
      first ? `Bonjour ${esc(first)},` : "Bonjour,",
      `C'est le grand jour ! On attend ${esc(g)} aujourd'hui, ${esc(whenFr(i.activity))}.`,
      ...(i.activity.location ? [`<b>Lieu :</b> ${esc(i.activity.location)}`] : []),
      `<b>Arrivez 20 minutes avant si possible.</b> Un uniforme complet l'attend, en cadeau : elle le met avant de commencer.`,
      "Un empêchement ? Répondez à ce courriel tout de suite et on trouve une autre date.",
      "À tantôt !",
      "L'équipe New Valkyria"
    ])
  };
}
/** Une seule fois, de 7 h à midi, et jamais à moins d'une heure du début. */
export const todayMailDue = (a: { date: string; start: string } | null, today: string, hour: number, sent: boolean) => Boolean(a) && !sent && a!.date === today && hour >= 7 && hour < 12 && Number(a!.start.slice(0, 2)) > hour + 1;

/** Le bouton à coller sur le site de l'académie. */
export const partnerButton = (url: string) => `<a href="${url}" style="display:inline-block;background:#5b2a86;color:#ffffff;padding:14px 24px;border-radius:10px;font-weight:bold;text-decoration:none">Programme filles : essai gratuit</a>`;
export const slotWhen = (s: TrialActivity) => dayFr(s.date);
