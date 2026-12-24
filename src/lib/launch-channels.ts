/** D'où viendront les filles de la saison (JP, 23 déc. 2026 : « mes canaux d'acquisition cette saison… à la fin, évaluer
 *  qui aura ramené quoi »). Un objectif et un coût par canal, puis les vraies inscriptions. Règles pures, testées. */

import type { ChannelIconId } from "@/components/channel-icon";
import type { AcquisitionSource } from "@/lib/acquisition-core";
import { DEFAULT_TERMS, shareOf } from "@/lib/club-partners";

export type ChannelId = ChannelIconId;
/** `network` : les réseaux sociaux se séparent d'après la réponse à « Sur quel réseau ? ». */
export const CHANNELS: { id: ChannelId; label: string; how: string; href: string; sources: AcquisitionSource[]; network?: RegExp }[] = [
  { id: "membres", label: "Nos familles qui reviennent", how: "Prix des membres et 4 versements, ouverts à elles d'abord.", href: "/admin/lancement/saison#clients", sources: [] },
  { id: "parrainage", label: "Référence d'une cliente", how: "Son lien personnel ; rabais ou box de Noël pour chacune.", href: "/admin/relances/amene-ton-amie", sources: ["parrainage"] },
  { id: "academies", label: "Académies partenaires", how: "Elles proposent notre programme filles et gardent une commission.", href: "/admin/matchs/partenaires", sources: ["club_partenaire"] },
  { id: "employes", label: "Référence d'un employé", how: "Une commission sur la facture, payée avec sa paie.", href: "/admin/lancement/saison#coachs", sources: [] },
  { id: "instagram", label: "Instagram", how: "Avant-après, gestes, coulisses ; lien vers Trouver son groupe.", href: "/admin/contenu/tableau", sources: ["reseaux"], network: /insta/i },
  { id: "facebook", label: "Facebook", how: "Les parents y sont : histoires de filles et groupes de quartier.", href: "/admin/contenu/tableau", sources: ["reseaux"], network: /face/i },
  { id: "tiktok", label: "TikTok, YouTube et autres", how: "Les mêmes vidéos, republiées.", href: "/admin/contenu/tableau", sources: ["reseaux"] },
  { id: "pubs", label: "Pubs payées", how: "Seulement les vidéos qui marchent déjà, une fois le pixel installé.", href: "/admin/contenu/agents/pubs", sources: ["publicite"] },
  { id: "google", label: "Google", how: "Fiche Google, pages par ville et avis.", href: "/admin/acquisition", sources: ["google"] },
  { id: "courrier", label: "Courrier", how: "Une lettre à celles qui ont dit oui à la poste.", href: "/admin/relances/lettres", sources: ["courrier"] },
  { id: "camps", label: "Camps de jour", how: "À la fin du camp, une invitation à l'essai.", href: "/admin/camps", sources: ["camp"] },
  { id: "specialises", label: "Programmes spécialisés", how: "Solo, semi-privé et sport-études mènent au groupe.", href: "/admin/promesses", sources: ["programme_specialise"] },
  { id: "evenements", label: "Écoles et journées Valkyria", how: "Parascolaire et journées découverte.", href: "/admin/parascolaire", sources: ["journee_valkyria", "parascolaire"] },
  { id: "autres", label: "Recommandation et bouche-à-oreille", how: "Quelqu'un parle de nous, sans lien.", href: "/admin/acquisition", sources: ["bouche_a_oreille", "autre"] }
];
/** Un réseau pas nommé (« Autre réseau ») va avec TikTok et les autres. */
export function channelOf(source: string | null, detail: string | null): ChannelId | null {
  const mine = CHANNELS.filter((c) => source !== null && (c.sources as string[]).includes(source));
  return (mine.find((c) => c.network?.test(detail ?? "")) ?? mine.find((c) => !c.network))?.id ?? null;
}
const SOCIAL: ChannelId[] = ["instagram", "facebook", "tiktok"];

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
  // Avant le 23 déc. 2026, les réseaux ne faisaient qu'un canal.
  if (typeof r.goals?.contenu === "number" && goals.instagram === undefined) goals.instagram = Math.min(5000, Math.max(0, Math.round(r.goals.contenu)));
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
  detail: string | null;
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
  const cost: Partial<Record<ChannelId, number>> = { academies: c.academies, employes: c.employes, pubs: i.adsCents, parrainage: i.referralCents };
  const fresh = i.facts.filter((f) => !f.returning);
  const countOf = (id: ChannelId) => fresh.filter((f) => channelOf(f.source, f.detail) === id).length;
  // Le contenu se fait une fois pour tous les réseaux : son coût se partage selon ce que chacun amène (ou vise).
  const weight = (id: ChannelId) => countOf(id) || p.goals[id] || 0;
  const social = SOCIAL.reduce((s, id) => s + weight(id), 0);
  for (const id of SOCIAL) cost[id] = Math.round(i.contentCents * (social ? weight(id) / social : 1 / SOCIAL.length));
  const rows = CHANNELS.map((ch): ChannelRow => {
    const goal = p.goals[ch.id] ?? null;
    const actual = ch.id === "membres" ? i.facts.length - fresh.length : ch.id === "employes" ? p.referrals.length : countOf(ch.id);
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
