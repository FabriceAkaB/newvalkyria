/** Date d'essai (JP, 8 déc. 2026) : on donne à la famille une activité précise (pratique ou match), elle reçoit un
 *  courriel tout de suite, un autre si la date change, et confirme sa présence par un lien personnel. Règles PURES
 *  (textes du courriel, choix proposés, état de l'essai). Accès à la base : trial-schedule-repo.ts. */

export interface TrialActivity {
  id: string;
  date: string; // AAAA-MM-JJ
  start: string; // HH:MM
  end: string | null;
  title: string;
  type: string;
  location: string | null;
}

/** Ce qui a été annoncé à la famille (registrations.trial_notice) : sert à écrire « au lieu du … » au changement. */
export interface TrialNotice {
  activityId: string;
  date: string;
  start: string;
  end: string | null;
  title: string;
  location: string | null;
}

const DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** « 18 h », « 19 h 25 ». */
export const hourFr = (t: string | null | undefined) => {
  const [h, m] = String(t ?? "").split(":").map(Number);
  if (!Number.isFinite(h)) return "";
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
};

/** « mercredi 9 décembre ». */
export const dayFr = (iso: string) => {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate() === 1 ? "1er" : d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};

export const whenFr = (a: { date: string; start: string; end: string | null }) => `${dayFr(a.date)}, ${a.end ? `de ${hourFr(a.start)} à ${hourFr(a.end)}` : `à ${hourFr(a.start)}`}`;

/** « Filles 2016-2017 » → « groupe 2016-2017 » ; un match garde son titre. */
export function groupLabel(a: { title: string; type: string }): string {
  const t = a.title.trim();
  if (/match/i.test(a.type) || /match|c\.\s/i.test(t)) return t;
  const m = t.replace(/^filles\s+/i, "").replace(/^équipe\s+/i, "");
  return `groupe ${m}`;
}

export const isIndoor = (location: string | null) => /gym|futsal|gymnase/i.test(location ?? "");

/** Ce que la famille doit apporter : souliers d'intérieur au gymnase, souliers de soccer ailleurs. */
export const whatToBring = (firstName: string, location: string | null) =>
  isIndoor(location)
    ? `Comme l'activité a lieu au gymnase, ${firstName} doit porter des souliers de sport ou de soccer pour l'intérieur (pas de crampons), une tenue confortable et apporter une bouteille d'eau.`
    : `${firstName} doit porter des souliers de soccer, des protège-tibias, une tenue confortable et apporter une bouteille d'eau.`;

/** Essai venu d'une académie partenaire (JP, 24 déc. 2026) : 20 minutes avant, un uniforme complet l'attend. */
export const giftArrival = (firstName: string, location: string | null) => `<b>Arrivez 20 minutes avant si possible :</b> un uniforme complet attend ${firstName}, en cadeau. Elle le met avant de commencer. Apportez ses souliers de soccer${isIndoor(location) ? " pour l'intérieur (pas de crampons)" : ""}, ses protège-tibias et une bouteille d'eau.`;

export const toNotice = (a: TrialActivity): TrialNotice => ({ activityId: a.id, date: a.date, start: a.start, end: a.end, title: a.title, location: a.location });

/** La famille doit-elle recevoir un nouveau courriel ? (première date, ou autre activité / heure / lieu). */
export function noticeKind(previous: TrialNotice | null, next: TrialActivity): "confirmation" | "changement" | "aucun" {
  if (!previous) return "confirmation";
  const same = previous.activityId === next.id && previous.date === next.date && previous.start === next.start && (previous.location ?? "") === (next.location ?? "");
  return same ? "aucun" : "changement";
}

const firstOf = (name: string) => {
  const f = String(name ?? "").trim().split(/\s+/)[0] ?? "";
  return f ? f[0].toUpperCase() + f.slice(1) : "";
};

/** « de Léa », « d'Aurélie ». */
export const deFr = (name: string) => (/^[aeiouyàâäéèêëîïôöûüh]/i.test(name) ? `d'${name}` : `de ${name}`);

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Le courriel à la famille : confirmation de la date, ou changement (avec l'ancienne date). Bouton « Je confirme sa
 *  présence » vers son lien personnel. */
export function trialEmail(input: { kind: "confirmation" | "changement"; playerFirstName: string; parentName: string; activity: TrialActivity; previous?: TrialNotice | null; confirmUrl: string; gift?: boolean; inviteUrl?: string | null }): { subject: string; html: string; text: string } {
  const g = firstOf(input.playerFirstName) || "votre fille";
  const a = input.activity;
  const hello = firstOf(input.parentName) ? `Bonjour ${firstOf(input.parentName)},` : "Bonjour,";
  const when = whenFr(a);
  const subject = input.kind === "changement" ? `Changement : nouvelle date pour l'essai ${deFr(g)}` : `Essai ${deFr(g)} : ${dayFr(a.date)} à ${hourFr(a.start)}`;
  const paras: string[] = [hello];
  if (input.kind === "changement" && input.previous) {
    paras.push(`La date de l'essai gratuit ${deFr(g)} a changé. Elle est maintenant prévue le <b>${when}</b>, avec notre ${groupLabel(a)} (au lieu du ${whenFr(input.previous)}).`);
  } else {
    paras.push(`Nous vous confirmons l'essai gratuit ${deFr(g)} le <b>${when}</b>, avec notre ${groupLabel(a)}.`);
  }
  if (a.location) paras.push(`<b>Lieu :</b> ${esc(a.location)}.`);
  paras.push(input.gift ? giftArrival(g, a.location) : `Idéalement, arrivez une dizaine de minutes avant le début pour que l'on puisse vous accueillir. ${whatToBring(g, a.location)}`);
  paras.push(`Merci de confirmer la présence ${deFr(g)} en un clic :`);
  const btn = `<p><a href="${input.confirmUrl}" style="display:inline-block;background:#5b2a86;color:#fff;text-decoration:none;padding:13px 24px;border-radius:10px;font-weight:bold">Je confirme sa présence</a></p><p style="font-size:13px;color:#666;margin-top:-6px">Ou copiez ce lien : <a href="${input.confirmUrl}">${input.confirmUrl}</a></p>`;
  const after = [...(input.inviteUrl ? [`Elle a une amie qui aimerait essayer aussi ? Envoyez ce lien à son parent, elles viendront au même essai : ${input.inviteUrl}`] : []), "Un empêchement ? Répondez simplement à ce courriel et nous trouverons une autre date.", "Nous avons hâte de la rencontrer !", "L'équipe New Valkyria"];
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1d1730;line-height:1.6;max-width:620px">${paras.map((p) => `<p>${p}</p>`).join("")}${btn}${after.map((p) => `<p>${p}</p>`).join("")}</div>`;
  const text = [...paras.map((p) => p.replace(/<[^>]+>/g, "")), input.confirmUrl, ...after].join("\n\n");
  return { subject, html, text };
}

/** Années de naissance que vise une activité (« Filles 2016-2017 » → 2016, 2017). */
export const yearsOf = (title: string) => (title.match(/20\d{2}/g) ?? []).map(Number);

/** Activités proposées pour l'essai : celles du groupe de son année d'abord, puis les autres, par date. Les activités
 *  de garçons, privées et hors Académie ne sont jamais proposées (le repo les retire). */
export function suggestActivities<T extends TrialActivity>(acts: T[], birthYear: number | null): (T & { suggested: boolean })[] {
  return acts
    .map((a) => {
      const ys = yearsOf(a.title);
      const suggested = birthYear !== null && ys.length > 0 && (ys.includes(birthYear) || (ys.length === 2 && birthYear >= Math.min(...ys) && birthYear <= Math.max(...ys)));
      return { ...a, suggested };
    })
    .sort((x, y) => Number(y.suggested) - Number(x.suggested) || x.date.localeCompare(y.date) || x.start.localeCompare(y.start));
}

/** Une activité qu'on ne propose jamais pour un essai de fille. */
export const notForGirlsTrial = (a: { title: string; type: string; organization?: string | null }) =>
  Boolean(a.organization) || /garçon|garcon|solo|privée|privee|finition/i.test(`${a.title} ${a.type}`);

export type TrialState = "sans-date" | "a-envoyer" | "envoye" | "confirme";

/** Où en est l'essai pour l'admin : pas de date, date sans courriel, courriel envoyé, présence confirmée. */
export function trialState(r: { trialDate: string | null; noticeAt: string | null; confirmedAt: string | null }): { state: TrialState; label: string } {
  if (!r.trialDate) return { state: "sans-date", label: "Pas encore de date" };
  if (r.confirmedAt) return { state: "confirme", label: "Présence confirmée par la famille" };
  if (r.noticeAt) return { state: "envoye", label: "Courriel envoyé, en attente de confirmation" };
  return { state: "a-envoyer", label: "Date notée, courriel pas encore envoyé" };
}

/** Rappel de la veille de l'essai (automatique, 16 h la veille) : quand, où, quoi apporter, confirmer si pas fait. */
export function trialEveEmail(input: { playerFirstName: string; parentName: string; activity: TrialActivity; confirmUrl: string; confirmed: boolean; gift?: boolean }): { subject: string; html: string; text: string } {
  const g = firstOf(input.playerFirstName) || "votre fille";
  const a = input.activity;
  const hello = firstOf(input.parentName) ? `Bonjour ${firstOf(input.parentName)},` : "Bonjour,";
  const subject = `Demain : l'essai ${deFr(g)} à ${hourFr(a.start)}`;
  const paras: string[] = [hello, `Petit rappel : on attend ${g} demain, le <b>${whenFr(a)}</b>, avec notre ${groupLabel(a)}.`];
  if (a.location) paras.push(`<b>Lieu :</b> ${esc(a.location)}.`);
  paras.push(input.gift ? giftArrival(g, a.location) : `Arrivez une dizaine de minutes avant le début pour que l'on puisse vous accueillir. ${whatToBring(g, a.location)}`);
  const btn = input.confirmed
    ? ""
    : `<p><a href="${input.confirmUrl}" style="display:inline-block;background:#5b2a86;color:#fff;text-decoration:none;padding:13px 24px;border-radius:10px;font-weight:bold">Je confirme sa présence</a></p><p style="font-size:13px;color:#666;margin-top:-6px">Ou copiez ce lien : <a href="${input.confirmUrl}">${input.confirmUrl}</a></p>`;
  const after = ["Un empêchement ? Répondez simplement à ce courriel et nous trouverons une autre date.", "À demain !", "L'équipe New Valkyria"];
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1d1730;line-height:1.6;max-width:620px">${paras.map((p) => `<p>${p}</p>`).join("")}${btn}${after.map((p) => `<p>${p}</p>`).join("")}</div>`;
  const text = [...paras.map((p) => p.replace(/<[^>]+>/g, "")), ...(input.confirmed ? [] : [`Confirmez sa présence : ${input.confirmUrl}`]), ...after].join("\n\n");
  return { subject, html, text };
}

/** Le rappel de la veille part une seule fois, entre 16 h et 20 h la veille, si la famille n'a pas déjà eu un rappel noté. */
export function eveReminderDue(input: { trialDate: string | null; today: string; hour: number; alreadyReminded: boolean; cancelled: boolean }): boolean {
  if (!input.trialDate || input.cancelled || input.alreadyReminded) return false;
  if (input.hour < 16 || input.hour >= 20) return false;
  const tomorrow = new Date(Date.parse(`${input.today}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  return input.trialDate.slice(0, 10) === tomorrow;
}
