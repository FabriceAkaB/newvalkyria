/** Le budget à négocier et le vrai salaire (JP, 23 déc. 2026 : « c'est combien de budget pour telle affaire ? », « si je
 *  peux me verser 100 000, je peux vraiment me verser 100 000 »). Règles pures, testées. */

import type { LaunchMoney, LaunchPost, SectionKey } from "@/lib/season-launch";

/* ── Les chapitres ───────────────────────────────────────── */

export type ChapterKey = "clients" | "experience" | "programmes" | "coachs" | "voyage" | "marketing" | "materiel" | "charges" | "budget" | "salaire" | "rapport";
/** Regroupés par ce qui va ensemble (JP, 23 déc. 2026). */
export type ChapterGroup = "Les gens" | "Remplir et financer" | "L'argent";
export const CHAPTER_GROUPS: ChapterGroup[] = ["Les gens", "Remplir et financer", "L'argent"];
export const CHAPTERS: { key: ChapterKey; group: ChapterGroup; title: string; question: string; sections: SectionKey[] }[] = [
  { key: "clients", group: "Les gens", title: "Clients", question: "Est-ce qu'on a réglé ce qui les dérange, et qui revient ?", sections: ["clients"] },
  { key: "experience", group: "Les gens", title: "Expérience client", question: "Qu'est-ce que chacun va vivre de mieux cette saison ?", sections: ["vecu"] },
  { key: "programmes", group: "Les gens", title: "Programmes", question: "Quoi, où, quand, à quel prix, avec combien de coachs ?", sections: ["projets"] },
  { key: "coachs", group: "Les gens", title: "Coachs", question: "Qui, à quelle paie, et comment on les garde ?", sections: ["coachs"] },
  { key: "marketing", group: "Remplir et financer", title: "Marketing", question: "Combien en pub, et quel contenu, à quel moment ?", sections: ["acquisition"] },
  { key: "voyage", group: "Remplir et financer", title: "Commanditaires et voyage", question: "Est-ce qu'on prend soin d'eux, et comment on paie la France ?", sections: ["voyage"] },
  { key: "materiel", group: "L'argent", title: "Matériel et trousse", question: "Qu'est-ce qu'on achète, et qu'est-ce que chacune reçoit ?", sections: ["trousse", "chandail", "livraison", "experience", "materiel"] },
  { key: "charges", group: "L'argent", title: "Charges", question: "Comptable, assurance, abonnements : combien en tout ?", sections: ["charges", "rattrapage"] },
  { key: "budget", group: "L'argent", title: "Budget à négocier", question: "Jusqu'où tu peux aller pour chaque dépense ?", sections: ["budget"] },
  { key: "salaire", group: "L'argent", title: "Ton salaire et la banque", question: "Combien par mois, sans jamais vider la compagnie ?", sections: ["salaire"] },
  { key: "rapport", group: "L'argent", title: "Rapport et lancement", question: "Combien tu peux vraiment te verser ?", sections: ["argent"] }
];
export const chapterOf = (s: SectionKey): ChapterKey => CHAPTERS.find((c) => c.sections.includes(s))?.key ?? "rapport";

/* ── Les plafonds ────────────────────────────────────────── */

/** Ce que JP note en négociant : son maximum, et si le prix est confirmé par écrit. */
export interface Deal {
  capCents: number | null;
  /** Date où le prix a été confirmé par écrit ; null = encore un prix espéré. */
  confirmedOn: string | null;
  note: string;
}
export type Deals = Record<string, Deal>;

export function normalizeDeals(raw: unknown): Deals {
  const out: Deals = {};
  for (const [k, v] of Object.entries((raw && typeof raw === "object" ? raw : {}) as Record<string, any>).slice(0, 80)) {
    if (!v || typeof v !== "object") continue;
    out[k.slice(0, 80)] = {
      capCents: typeof v.capCents === "number" && Number.isFinite(v.capCents) && v.capCents >= 0 ? Math.min(Math.round(v.capCents), 1_000_000_000) : null,
      confirmedOn: typeof v.confirmedOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.confirmedOn) ? v.confirmedOn : null,
      note: typeof v.note === "string" ? v.note.slice(0, 300) : ""
    };
  }
  return out;
}

export interface Envelope {
  key: string;
  label: string;
  section: SectionKey;
  plannedCents: number;
  /** Maximum proposé pour que le salaire et la réserve tiennent. */
  ceilingCents: number;
  /** Maximum choisi par JP, sinon celui proposé. */
  capCents: number;
  chosen: boolean;
  /** Ce qui reste sous le maximum (négatif = trop cher). */
  roomCents: number;
  confirmedOn: string | null;
  missing: number;
}

/** Combien toutes les dépenses peuvent coûter pour que JP touche le salaire voulu, la réserve pleine. */
export const spendable = (m: Pick<LaunchMoney, "revenueCents" | "taxOutCents" | "jpSalaryCents" | "reserveCents"> & { catchUp: { totalCents: number } }) =>
  Math.max(0, m.revenueCents - m.taxOutCents - m.jpSalaryCents - m.catchUp.totalCents - (m.reserveCents ?? 0));

/** Le plus qu'on demande de couper en négociant : au-delà, c'est une question de places ou de prix, pas de négociation. */
export const MAX_CUT = 0.15;

/** Une enveloppe par poste. Si tout tient, le plafond proposé est le montant prévu : jamais une permission de dépenser
 *  plus. Si ça dépasse, chaque poste baisse dans la même proportion, au plus de 15 %,
 *  sauf ceux dont le prix est déjà confirmé ; `gapCents` = ce que la négociation ne réglera pas. */
export function envelopes(m: Pick<LaunchMoney, "posts" | "revenueCents" | "costCents" | "taxOutCents" | "jpSalaryCents" | "reserveCents"> & { catchUp: { totalCents: number } }, deals: Deals): { rows: Envelope[]; spendableCents: number; overCents: number; saveCents: number; gapCents: number } {
  const posts: LaunchPost[] = m.posts.filter((p) => p.cents > 0 || p.missing.length);
  const total = spendable(m);
  // Frais de carte sur les ventes et les taxes : dans les coûts, dans aucun poste.
  const loose = m.costCents - m.posts.reduce((s, p) => s + p.cents, 0);
  const locked = posts.filter((p) => deals[p.key]?.confirmedOn).reduce((s, p) => s + p.cents, 0) + loose;
  const free = posts.filter((p) => !deals[p.key]?.confirmedOn).reduce((s, p) => s + p.cents, 0);
  const ratio = free ? Math.min(1, Math.max(1 - MAX_CUT, (total - locked) / free)) : 1;
  const rows = posts.map((p): Envelope => {
    const d = deals[p.key];
    const ceilingCents = d?.confirmedOn ? p.cents : Math.floor(p.cents * ratio);
    const capCents = d?.capCents ?? ceilingCents;
    return { key: p.key, label: p.label, section: p.section, plannedCents: p.cents, ceilingCents, capCents, chosen: d?.capCents !== null && d?.capCents !== undefined, roomCents: capCents - p.cents, confirmedOn: d?.confirmedOn ?? null, missing: p.missing.length };
  });
  const over = Math.max(0, m.costCents - total);
  const save = rows.reduce((s, r) => s + r.plannedCents - r.ceilingCents, 0);
  return { rows: rows.sort((a, b) => b.plannedCents - a.plannedCents), spendableCents: total, overCents: over, saveCents: save, gapCents: Math.max(0, over - save) };
}

/* ── Les terrains : un cher et un moins cher se compensent ── */

export interface SiteCost {
  id: string;
  name: string;
  location: string;
  hours: number;
  hourlyCents: number;
  /** Heures de terrain × taux, ou le contrat. */
  cents: number;
  contract: boolean;
}
export interface SiteRow extends SiteCost {
  /** Jusqu'où aller à l'heure ici si les autres terrains ne bougent pas ; null = contrat ou aucune heure. */
  maxHourlyCents: number | null;
}

export function siteBudget(sites: SiteCost[], capCents: number): { rows: SiteRow[]; totalCents: number; hours: number; averageCents: number | null; targetHourlyCents: number | null } {
  const totalCents = sites.reduce((s, x) => s + x.cents, 0);
  const hours = sites.reduce((s, x) => s + x.hours, 0);
  return {
    totalCents,
    hours,
    averageCents: hours ? Math.round(totalCents / hours) : null,
    targetHourlyCents: hours ? Math.floor(capCents / hours) : null,
    rows: sites.map((x) => ({ ...x, maxHourlyCents: x.contract || !x.hours ? null : Math.max(0, Math.floor((capCents - (totalCents - x.cents)) / x.hours)) }))
  };
}

/* ── Le vrai salaire ─────────────────────────────────────── */

export interface FillPoint {
  signups: number;
  /** Ce qui reste après le salaire voulu. */
  leftCents: number;
}

/** Ce que la saison laisse à JP pour un nombre d'inscriptions : droite entre deux remplissages (les coûts fixes ne
 *  bougent pas). Jamais négatif. `null` quand les points ne suffisent pas. */
export function payAt(points: FillPoint[], wantCents: number, signups: number): number | null {
  const line = lineOf(points);
  return line ? Math.max(0, Math.round(line.at(signups) + wantCents)) : null;
}

function lineOf(points: FillPoint[]): { at: (n: number) => number; perSignup: number; zero: number } | null {
  const s = [...points].sort((a, b) => a.signups - b.signups);
  const [a, b] = [s[0], s[s.length - 1]];
  if (!a || !b || b.signups <= a.signups) return null;
  const perSignup = (b.leftCents - a.leftCents) / (b.signups - a.signups);
  return { at: (n) => a.leftCents + perSignup * (n - a.signups), perSignup, zero: a.leftCents - perSignup * a.signups };
}

/** Inscriptions qu'il faut pour que ce montant soit vraiment là, la réserve gardée ; null = jamais. */
export function signupsFor(points: FillPoint[], wantCents: number, payCents: number, reserveCents = 0): number | null {
  const line = lineOf(points);
  if (!line || line.perSignup <= 0) return null;
  return Math.max(0, Math.ceil((payCents - wantCents + reserveCents - line.zero) / line.perSignup - 1e-9));
}

export interface PayTruth {
  /** Sûr, seulement si, pas encore : jamais « sûr » tant qu'un montant manque. */
  verdict: "sur" | "si" | "non";
  wantCents: number;
  needed: number | null;
  /** Ne rien perdre, sans salaire. */
  breakEven: number | null;
  /** Inscrites déjà promises par les sondages : sûres + la moitié des peut-être. */
  counted: number;
  /** Places encore à remplir. */
  free: number;
  toFind: number | null;
  payTodayCents: number | null;
  /** Toutes les places remplies. */
  payFullCents: number | null;
  reachable: boolean;
  reasons: string[];
}

export function payTruth(i: { points: FillPoint[]; wantCents: number; reserveCents: number | null; capacity: number; sure: number; probable: number; missing: number; unconfirmed: number }): PayTruth {
  const needed = signupsFor(i.points, i.wantCents, i.wantCents, i.reserveCents ?? 0);
  const counted = i.sure + Math.floor(i.probable / 2);
  const reasons: string[] = [];
  const reachable = needed !== null && needed <= i.capacity;
  if (needed === null) reasons.push("Avec ces prix et ces coûts, chaque inscription de plus ne rapporte rien.");
  else if (!reachable) reasons.push(`Il faudrait ${needed} inscriptions, et tu as ${i.capacity} places : il faut plus de places, un meilleur prix ou moins de dépenses.`);
  else if (counted < needed) reasons.push(`Il faut ${needed} inscriptions ; les sondages en montrent ${counted} sur lesquelles compter.`);
  if (i.missing) reasons.push(`${i.missing} montant${i.missing > 1 ? "s manquent" : " manque"} encore.`);
  if (i.unconfirmed) reasons.push(`${i.unconfirmed} grosse${i.unconfirmed > 1 ? "s dépenses n'ont" : " dépense n'a"} pas encore de prix écrit.`);
  if (i.reserveCents === null) reasons.push("La réserve à garder dans la compagnie n'est pas choisie.");
  return {
    verdict: !reachable ? "non" : reasons.length ? "si" : "sur",
    wantCents: i.wantCents,
    needed,
    breakEven: signupsFor(i.points, i.wantCents, 0),
    counted,
    free: Math.max(0, i.capacity - counted),
    toFind: needed === null ? null : Math.max(0, needed - counted),
    payTodayCents: payAt(i.points, i.wantCents, counted),
    payFullCents: payAt(i.points, i.wantCents, i.capacity),
    reachable,
    reasons
  };
}

/* ── Marketing : qui il reste à trouver, et quoi faire quand ── */

/** Ce qu'une inscription de plus laisse : le plus qu'on puisse payer en pub pour une famille sans y perdre. */
export const perSignupCents = (points: FillPoint[]) => lineOf(points)?.perSignup ?? null;

export interface MarketingStep {
  key: string;
  title: string;
  from: string;
  to: string;
  paid: string;
  organic: string;
  /** Part du budget de pub. */
  share: number;
}
const shift = (iso: string, days: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** Le plan de pub et de contenu, calé sur l'ouverture des inscriptions et le début de la saison. */
export function marketingPlan(opensOn: string | null, startsOn: string | null): MarketingStep[] {
  if (!opensOn || !startsOn || opensOn >= startsOn) return [];
  const days = Math.round((Date.parse(startsOn) - Date.parse(opensOn)) / 86_400_000);
  const late = shift(startsOn, -Math.min(30, Math.floor(days / 3)));
  return [
    { key: "avant", title: "Chauffer", from: shift(opensOn, -28), to: shift(opensOn, -1), share: 0.15, paid: "Seulement les vidéos qui ont déjà bien marché sans payer, dans tes villes.", organic: "Avant-après, coulisses, et la date d'ouverture annoncée d'abord aux familles actuelles." },
    { key: "ouverture", title: "Ouvrir", from: opensOn, to: shift(opensOn, 13), share: 0.35, paid: "Pub vers « Trouver son groupe », une ville à la fois.", organic: "Le prix des membres, les places qui restent, les filles qui invitent une amie." },
    { key: "remplir", title: "Remplir", from: shift(opensOn, 14), to: shift(late, -1), share: 0.3, paid: "Recibler ceux qui ont vu la page ou fait un essai.", organic: "Une histoire de fille par semaine, avec l'accord de sa famille." },
    { key: "dernier", title: "Dernières places", from: late, to: startsOn, share: 0.2, paid: "Seulement les villes pas pleines ; couper une ville dès qu'elle est pleine.", organic: "Les vraies places qui restent, groupe par groupe." }
  ];
}

/* ── Le salaire sur un an ─────────────────────────────────── */

/** Ce que JP veut se payer sur un an, ce que cette saison en paie, et ce que les autres saisons doivent couvrir. */
export function yearPay(yearCents: number, seasonPayCents: number): { perMonthCents: number; seasonCents: number; pct: number; otherCents: number } {
  const seasonCents = Math.min(Math.max(0, seasonPayCents), yearCents);
  return { perMonthCents: Math.round(yearCents / 12), seasonCents, pct: yearCents ? Math.round((seasonCents / yearCents) * 100) : 0, otherCents: yearCents - seasonCents };
}

/* ── L'état d'une section sur le tableau de bord ─────────── */

export type ChapterState = "complete" | "revoir" | "encours" | "vide";
export const CHAPTER_STATE: Record<ChapterState, string> = { complete: "Complétée", revoir: "Complétée, à revoir", encours: "En cours", vide: "À remplir" };
/** « Complétée » = JP l'a dit pour chacune de ses parties ; « à revoir » = il l'a dit, mais un point manque encore. */
export function chapterState(sections: SectionKey[], validated: Partial<Record<SectionKey, string>>, gates: { section: SectionKey; ok: boolean; label: string }[]): ChapterState {
  const mine = gates.filter((g) => sections.includes(g.section) && !g.label.startsWith("Chaque section"));
  const done = sections.filter((s) => validated[s]).length;
  if (done === sections.length) return mine.every((g) => g.ok) ? "complete" : "revoir";
  return done || mine.some((g) => g.ok) ? "encours" : "vide";
}
