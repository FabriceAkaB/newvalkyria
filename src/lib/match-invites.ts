/** Invitation directe d'un club pour une plage de match (JP, 8 déc. 2026). Règles pures, testées (match-invites.test.ts).
 *
 *  - La plage est offerte à UN club à la fois, dans l'ordre choisi par JP.
 *  - Sans paiement : relance à 24 h, à 2 jours et à 4 jours ; au 5e jour, un mot courtois (« on l'offre à une autre
 *    équipe ») et la plage passe au club suivant.
 *  - La liste finie, le cycle recommence avec les mêmes clubs (sauf ceux qui ont refusé), tant que personne n'a payé et
 *    que le match est à plus de 3 jours.
 *  - Ton : celui d'Alex Hormozi ($100M Leads) : personnel et précis, ce que leurs joueuses y gagnent, un seul geste à faire
 *    (l'équipe est reconnue, le match est coché), une vraie échéance dite franchement, et un « non » facile. */

export const REMINDER_HOURS = [24, 48, 96] as const;
export const EXPIRE_HOURS = 120;
/** On n'offre plus une plage quand le match est à moins de 3 jours : JP décide. */
export const STOP_DAYS_BEFORE = 3;
/** Les courriels partent le jour seulement (heure de Montréal). */
export const SEND_FROM_HOUR = 8;
export const SEND_UNTIL_HOUR = 20;

export type InviteStatus = "en-attente" | "envoyee" | "payee" | "expiree" | "refusee" | "annulee";
export type InviteMessageKind = "invitation" | "relance-1" | "relance-2" | "relance-3" | "liberee";

export const STATUS_LABEL: Record<InviteStatus, string> = {
  "en-attente": "Dans la file",
  envoyee: "Invitation en cours",
  payee: "A payé",
  expiree: "Pas de réponse",
  refusee: "A refusé",
  annulee: "Annulée"
};

export interface InviteRow {
  id: string;
  slot_id: string;
  org_key: string;
  org_name: string;
  contact_name: string | null;
  contact_email: string;
  position: number;
  round: number;
  status: InviteStatus;
  sent_at: string | null;
  expires_at: string | null;
  reminders_sent: number;
  messages?: { kind: InviteMessageKind; at: string; ok: boolean }[];
}

const HOUR = 3600 * 1000;

/** Heure de Montréal (0-23) d'un instant. */
export function torontoHour(now: Date): number {
  return Number(new Intl.DateTimeFormat("en-CA", { hour: "numeric", hourCycle: "h23", timeZone: "America/Toronto" }).format(now));
}

export const isDaytime = (now: Date) => {
  const h = torontoHour(now);
  return h >= SEND_FROM_HOUR && h < SEND_UNTIL_HOUR;
};

/** Le dernier moment pour offrir la plage : 3 jours avant le match (midi, heure de Montréal ≈ 17 h UTC). */
export function lastOfferAt(slotDate: string): Date {
  const d = new Date(`${slotDate.slice(0, 10)}T17:00:00Z`);
  return new Date(d.getTime() - STOP_DAYS_BEFORE * 24 * HOUR);
}

/** Fin de la réservation d'un club : 5 jours après l'invitation, jamais après le dernier moment d'offre. */
export function expiryFor(sentAt: Date, slotDate: string): Date {
  const five = new Date(sentAt.getTime() + EXPIRE_HOURS * HOUR);
  const last = lastOfferAt(slotDate);
  return five < last ? five : last;
}

/** On peut encore offrir la plage (assez de temps avant le match pour qu'un club s'organise). */
export const canStillOffer = (slotDate: string, now: Date) => now < lastOfferAt(slotDate);

/** Ce qu'il faut faire maintenant pour une invitation en cours : une relance, l'expiration, ou rien. */
export function nextStep(inv: Pick<InviteRow, "status" | "sent_at" | "expires_at" | "reminders_sent">, now: Date): InviteMessageKind | "expire" | null {
  if (inv.status !== "envoyee" || !inv.sent_at) return null;
  const sent = new Date(inv.sent_at).getTime();
  const expires = inv.expires_at ? new Date(inv.expires_at).getTime() : sent + EXPIRE_HOURS * HOUR;
  if (now.getTime() >= expires) return "expire";
  const n = inv.reminders_sent;
  if (n >= REMINDER_HOURS.length) return null;
  const due = sent + REMINDER_HOURS[n] * HOUR;
  // Une relance qui tomberait après l'échéance (match proche) est sautée.
  if (due >= expires) return null;
  return now.getTime() >= due ? (`relance-${n + 1}` as InviteMessageKind) : null;
}

/** Le prochain club de la file (plus petite position, puis la plus ancienne ronde). */
export function nextInQueue<T extends Pick<InviteRow, "status" | "position" | "round">>(rows: T[]): T | null {
  return rows.filter((r) => r.status === "en-attente").sort((a, b) => a.round - b.round || a.position - b.position)[0] ?? null;
}

/** Nouvelle ronde : les clubs de la ronde finie qui n'ont pas répondu (jamais ceux qui ont refusé), dans le même ordre. */
export function nextRound<T extends Pick<InviteRow, "status" | "position" | "round" | "org_key">>(rows: T[]): T[] {
  const last = Math.max(0, ...rows.map((r) => r.round));
  const refused = new Set(rows.filter((r) => r.status === "refusee" || r.status === "annulee").map((r) => r.org_key));
  const seen = new Set<string>();
  return rows
    .filter((r) => r.round === last && r.status === "expiree" && !refused.has(r.org_key))
    .sort((a, b) => a.position - b.position)
    .filter((r) => (seen.has(r.org_key) ? false : (seen.add(r.org_key), true)));
}

/* ── Les messages ─────────────────────────────────────────────────── */

export interface InviteSlot {
  date: string;
  start: string;
  end: string;
  /** Notre équipe, telle qu'écrite sur la plage (« New Valkyria — Équipe 2015 avancé (filles) »). */
  ourTeam: string | null;
  location: string | null;
  format: string | null;
}

export interface InviteContext {
  contactName: string | null;
  orgName: string;
  teamLabel: string | null;
  slots: InviteSlot[];
  totalCents: number;
  balanceCents: number;
  payUrl: string;
  /** Fin de la réservation (ISO). */
  expiresAt: string;
  round: number;
  /** Matchs déjà joués contre nous (payés, passés). */
  played: number;
  lastPlayed: string | null;
  /** Faux : le club est seulement noté au carnet, sans fiche (il la remplit en une minute avant de payer). */
  registered?: boolean;
}

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

export function dayFr(iso: string, withYear = false): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  const n = d.getUTCDate();
  return `${DAYS[d.getUTCDay()]} ${n === 1 ? "1er" : n} ${MONTHS[d.getUTCMonth()]}${withYear ? ` ${d.getUTCFullYear()}` : ""}`;
}

/** Jour d'un instant, à l'heure de Montréal (« vendredi 11 décembre »). */
export function instantDayFr(iso: string): string {
  const ymd = new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  return dayFr(ymd);
}

export const hourFr = (t: string) => {
  const [h, m] = t.slice(0, 5).split(":").map(Number);
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
};

const money = (c: number) => `${(c / 100).toLocaleString("fr-CA", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })} $`;

/** « New Valkyria — Équipe 2015 avancé (filles) » → « notre Équipe 2015 avancé (filles) ». */
export function ourTeamFr(t: string | null): string {
  const s = String(t ?? "").replace(/^\s*new\s*valkyria\s*[—–-]\s*/i, "").trim();
  return s ? `notre ${s}` : "une de nos équipes";
}

const firstName = (n: string | null) => {
  const f = String(n ?? "").trim().split(/\s+/)[0] ?? "";
  return f && !/^(coach|m\.|mme|monsieur|madame)$/i.test(f) ? f.charAt(0).toUpperCase() + f.slice(1) : "";
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Le sujet de l'invitation ; les relances répondent dans le même fil (« Re: … »). */
export function inviteSubject(ctx: InviteContext): string {
  const f = firstName(ctx.contactName);
  const d = dayFr(ctx.slots[0].date);
  const who = f ? `${f}, ` : "";
  if (ctx.round > 1) return `${who}la plage du ${d} est encore libre`;
  if (ctx.played > 0) return `${who}on remet ça le ${d} ?`;
  return `${who}un match contre New Valkyria le ${d} ?`;
}

export function inviteMessage(kind: InviteMessageKind, ctx: InviteContext): { subject: string; text: string; html: string } {
  const f = firstName(ctx.contactName);
  const hello = f ? `Bonjour ${f},` : "Bonjour,";
  const first = ctx.slots[0];
  const d = dayFr(first.date);
  const deadline = instantDayFr(ctx.expiresAt);
  const two = ctx.slots.length > 1;
  const lines = ctx.slots.map((s) => `${hourFr(s.start)} à ${hourFr(s.end)} : contre ${ourTeamFr(s.ourTeam)}`);
  const where = first.location ? `Lieu : ${first.location}` : "";
  const fmt = first.format ? `Format : ${first.format}. ` : "";
  const price = `${fmt}Prix : ${money(ctx.totalCents)}${two ? ` pour les ${ctx.slots.length} matchs` : ""}, payé en ligne${ctx.balanceCents ? ` (puis ${money(ctx.balanceCents)} le jour du match)` : ""}.`;
  const cta = two ? `Réserver mes ${ctx.slots.length} matchs` : "Réserver ce match";
  const easy = ctx.registered === false ? "Le match est déjà coché : décrivez votre équipe en une minute, puis payez en ligne." : "Votre équipe est déjà enregistrée et le match est coché : il ne reste qu'à payer, deux minutes.";
  const no = "Pas cette fois ? Répondez simplement « pas cette fois », sans problème : je vous garde en tête pour la prochaine date.";
  const minutes = ctx.slots.reduce((t, s) => {
    const [a, b] = [s.start, s.end].map((x) => Number(x.slice(0, 2)) * 60 + Number(x.slice(3, 5)));
    return t + Math.max(0, b - a);
  }, 0);
  const duration = minutes >= 60 ? `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60}` : ""}` : `${minutes} minutes`;
  const block = [`${dayFr(first.date, true)}`, ...lines.map((l) => `- ${l}`), where, price].filter(Boolean);

  let subject = inviteSubject(ctx);
  let paras: string[];
  let showBlock = true;
  let button = true;
  if (kind === "invitation") {
    const opening =
      ctx.round > 1
        ? `Je vous avais proposé cette plage il y a quelques jours. Elle est encore libre et, avant de l'offrir aux autres équipes, je vous la repropose en premier.`
        : ctx.played > 0
          ? `Merci encore pour ${ctx.played > 1 ? `vos ${ctx.played} matchs contre nous` : `le match du ${ctx.lastPlayed ? dayFr(ctx.lastPlayed) : "mois dernier"}`}. Avant d'offrir cette plage à notre réseau, je vous la propose en premier.`
          : `Nous cherchons des équipes de votre calibre pour des matchs amicaux, et ${ctx.teamLabel ? `votre équipe (${ctx.teamLabel})` : "la vôtre"} est en tête de notre liste pour cette date.`;
    paras = [hello, opening, "__BLOCK__", easy, `Elle vous est réservée jusqu'au ${deadline}. Ensuite, elle passe à l'équipe suivante sur notre liste.`, "__BUTTON__", no];
  } else if (kind === "relance-1") {
    subject = `Re: ${subject}`;
    paras = [hello, `Petit suivi sur le match du ${d} à ${hourFr(first.start)} : la plage vous est toujours réservée. Un clic et c'est réglé.`, "__BUTTON__", no];
    showBlock = false;
  } else if (kind === "relance-2") {
    subject = `Re: ${subject}`;
    paras = [
      hello,
      `Je reviens vers vous pour le ${d}. Pour vos joueuses, c'est ${duration} de vrai match contre une équipe de leur âge, plutôt qu'une pratique de plus.${ctx.played > 0 ? " Et vous connaissez déjà la route !" : ""}`,
      "__BLOCK__",
      `La plage vous est réservée jusqu'au ${deadline}.`,
      "__BUTTON__",
      no
    ];
  } else if (kind === "relance-3") {
    subject = `Re: ${subject}`;
    paras = [
      hello,
      `Dernier rappel : le ${deadline}, la plage du ${d} passe à l'équipe suivante sur notre liste. Si vous la voulez, c'est le moment.`,
      "__BUTTON__",
      "Sinon, aucun souci : je vous écrirai pour la prochaine date."
    ];
    showBlock = false;
  } else {
    subject = `Re: ${subject}`;
    paras = [
      hello,
      `Pas de souci ! Sans nouvelles de votre part, nous offrons la plage du ${d} à une autre équipe.`,
      "Vous restez sur notre liste : je vous écris dès qu'une nouvelle date s'ouvre pour votre catégorie."
    ];
    showBlock = false;
    button = false;
  }
  paras.push("L'équipe New Valkyria");

  const text = paras
    .filter((p) => (p === "__BLOCK__" ? showBlock : p === "__BUTTON__" ? button : true))
    .map((p) => (p === "__BLOCK__" ? block.join("\n") : p === "__BUTTON__" ? `${cta} : ${ctx.payUrl}` : p))
    .join("\n\n");
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1d1730;line-height:1.6;max-width:620px">${paras
    .filter((p) => (p === "__BLOCK__" ? showBlock : p === "__BUTTON__" ? button : true))
    .map((p) =>
      p === "__BLOCK__"
        ? `<p style="background:#f5f2fa;border-radius:10px;padding:12px 16px"><strong>${esc(block[0])}</strong><br>${block.slice(1).map(esc).join("<br>")}</p>`
        : p === "__BUTTON__"
          ? `<p><a href="${ctx.payUrl}" style="display:inline-block;background:#5b2a86;color:#fff;text-decoration:none;padding:13px 24px;border-radius:10px;font-weight:bold">${esc(cta)}</a></p><p style="font-size:13px;color:#666;margin-top:-6px">Ou copiez ce lien : <a href="${ctx.payUrl}">${ctx.payUrl}</a></p>`
          : `<p>${esc(p)}</p>`
    )
    .join("")}</div>`;
  return { subject, text, html };
}
