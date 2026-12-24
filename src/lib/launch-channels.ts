/** D'où viendront les filles de la saison (JP, 23 déc. 2026 : « mes canaux d'acquisition cette saison… à la fin, évaluer
 *  qui aura ramené quoi »). Un objectif et un coût par canal, puis les vraies inscriptions. Règles pures, testées. */

import type { AcquisitionSource } from "@/lib/acquisition-core";
import { DEFAULT_TERMS, shareOf } from "@/lib/club-partners";

export type ChannelId = "membres" | "parrainage" | "academies" | "employes" | "contenu" | "pubs" | "google" | "evenements" | "autres";
export const CHANNELS: { id: ChannelId; label: string; how: string; href: string; sources: AcquisitionSource[] }[] = [
  { id: "membres", label: "Nos familles qui reviennent", how: "Prix des membres et 4 versements, ouverts à elles d'abord.", href: "/admin/lancement/saison#clients", sources: [] },
  { id: "parrainage", label: "Une famille amène une amie", how: "Son lien personnel ; rabais ou box de Noël pour chacune.", href: "/admin/relances/amene-ton-amie", sources: ["parrainage"] },
  { id: "academies", label: "Autres académies privées", how: "Elles proposent notre programme filles à leurs familles et gardent une commission.", href: "/admin/matchs/partenaires", sources: ["club_partenaire"] },
  { id: "employes", label: "Nos employés réfèrent", how: "Une commission sur la facture de chaque nouvelle fille, payée avec leur paie.", href: "/admin/lancement/saison#coachs", sources: [] },
  { id: "contenu", label: "Contenu organique", how: "Avant-après, gestes, coulisses ; lien vers Trouver son groupe.", href: "/admin/contenu/tableau", sources: ["reseaux"] },
  { id: "pubs", label: "Pubs payées", how: "Seulement les vidéos qui marchent déjà ; à relier au pixel avant de payer.", href: "/admin/contenu/agents/pubs", sources: ["publicite"] },
  { id: "google", label: "Recherche Google", how: "Fiche Google, pages par ville et avis.", href: "/admin/acquisition", sources: ["google"] },
  { id: "evenements", label: "Écoles, camps et journées", how: "Parascolaire, Journée Valkyria, camps : une invitation à l'essai à la fin.", href: "/admin/parascolaire", sources: ["journee_valkyria", "parascolaire", "camp"] },
  { id: "autres", label: "Bouche-à-oreille et autre", how: "Ce qui arrive sans lien : demander « comment nous avez-vous connus ? ».", href: "/admin/acquisition", sources: ["bouche_a_oreille", "autre"] }
];

export interface EmployeeReferral {
  id: string;
  coach: string;
  girl: string;
  invoiceCents: number;
  on: string | null;
  paid: boolean;
}
export interface ChannelPlan {
  goals: Partial<Record<ChannelId, number>>;
  /** Commission d'un employé, sur la facture payée par la nouvelle fille. */
  employeeRate: number;
  referrals: EmployeeReferral[];
}
export const DEFAULT_CHANNELS: ChannelPlan = { goals: {}, employeeRate: 0.3, referrals: [] };

export function normalizeChannels(raw: unknown): ChannelPlan {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const goals: ChannelPlan["goals"] = {};
  for (const c of CHANNELS) {
    const n = r.goals?.[c.id];
    if (typeof n === "number" && Number.isFinite(n) && n >= 0) goals[c.id] = Math.min(5000, Math.round(n));
  }
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  return {
    goals,
    employeeRate: typeof r.employeeRate === "number" && r.employeeRate >= 0 && r.employeeRate <= 1 ? r.employeeRate : DEFAULT_CHANNELS.employeeRate,
    referrals: (Array.isArray(r.referrals) ? r.referrals : [])
      .filter((x: unknown) => x && typeof x === "object")
      .slice(0, 300)
      .map((x: any, i: number) => ({ id: text(x.id, 40) || `r${i}`, coach: text(x.coach, 80), girl: text(x.girl, 120), invoiceCents: typeof x.invoiceCents === "number" && x.invoiceCents >= 0 ? Math.min(Math.round(x.invoiceCents), 10_000_000) : 0, on: typeof x.on === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.on) ? x.on : null, paid: x.paid === true }))
  };
}

/** Ce qu'une fille de plus laisse dans un programme : son prix, moins la carte et sa trousse (terrain et coachs déjà payés). */
export const programMargin = (priceCents: number, kitCents: number, cardRate: number) => Math.round(priceCents * (1 - cardRate)) - kitCents;

export const referralCommission = (invoiceCents: number, rate: number) => Math.round(invoiceCents * rate);

/** Commissions à prévoir : l'objectif au prix habituel, ou les vraies références quand elles dépassent l'objectif. */
export function commissionCents(p: ChannelPlan, priceCents: number): { academies: number; employes: number; total: number } {
  const academies = (p.goals.academies ?? 0) * shareOf(priceCents, DEFAULT_TERMS.rateFirst, DEFAULT_TERMS.capCents);
  const real = p.referrals.reduce((s, x) => s + referralCommission(x.invoiceCents, p.employeeRate), 0);
  const employes = Math.max(real, (p.goals.employes ?? 0) * referralCommission(priceCents, p.employeeRate));
  return { academies, employes, total: academies + employes };
}

/** Ce que JP a vraiment eu : inscriptions payées de la saison, par source répondue ; `returning` = déjà payée avant. */
export interface ChannelFact {
  source: string | null;
  returning: boolean;
}
export type Verdict = "tot" | "marche" | "moyen" | "non";
export const VERDICTS: Record<Verdict, string> = { tot: "Trop tôt", marche: "À refaire en plus gros", moyen: "À ajuster", non: "À arrêter" };
export interface ChannelRow {
  id: ChannelId;
  label: string;
  how: string;
  href: string;
  goal: number | null;
  actual: number;
  costCents: number;
  /** Coût d'une inscription : le vrai quand il y en a, sinon celui de l'objectif. */
  eachCents: number | null;
  /** Ce qu'une inscription de ce canal laisse, son coût enlevé. */
  leavesCents: number | null;
  verdict: Verdict;
}

export function channelRows(p: ChannelPlan, i: { priceCents: number; perSignupCents: number | null; adsCents: number; contentCents: number; referralCents: number; facts: ChannelFact[]; ended: boolean }): { rows: ChannelRow[]; goal: number; actual: number; unknown: number } {
  const c = commissionCents(p, i.priceCents);
  const cost: Partial<Record<ChannelId, number>> = { academies: c.academies, employes: c.employes, pubs: i.adsCents, contenu: i.contentCents, parrainage: i.referralCents };
  const fresh = i.facts.filter((f) => !f.returning);
  const rows = CHANNELS.map((ch): ChannelRow => {
    const goal = p.goals[ch.id] ?? null;
    const actual = ch.id === "membres" ? i.facts.length - fresh.length : ch.id === "employes" ? p.referrals.length : fresh.filter((f) => f.source && (ch.sources as string[]).includes(f.source)).length;
    const costCents = cost[ch.id] ?? 0;
    const n = actual || goal || 0;
    // Une commission se connaît d'avance, même sans objectif.
    const unit = ch.id === "academies" ? shareOf(i.priceCents, DEFAULT_TERMS.rateFirst, DEFAULT_TERMS.capCents) : ch.id === "employes" ? referralCommission(i.priceCents, p.employeeRate) : null;
    const eachCents = unit ?? (costCents && n ? Math.round(costCents / n) : costCents ? null : 0);
    const leavesCents = i.perSignupCents === null || eachCents === null ? null : Math.round(i.perSignupCents) - eachCents;
    const verdict: Verdict = !i.ended || !goal ? "tot" : actual >= goal && (leavesCents ?? 0) > 0 ? "marche" : actual >= goal / 2 && (leavesCents ?? 0) > 0 ? "moyen" : "non";
    return { id: ch.id, label: ch.label, how: ch.how, href: ch.href, goal, actual, costCents, eachCents, leavesCents, verdict };
  });
  return { rows, goal: rows.reduce((s, r) => s + (r.goal ?? 0), 0), actual: i.facts.length, unknown: fresh.filter((f) => !f.source).length };
}
