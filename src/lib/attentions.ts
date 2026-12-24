/** Petites attentions (JP, 23 déc. 2026 : « un élastique pour ses cheveux, une bouteille d'eau New Valkyria ») : un
 *  responsable de terrain a un budget pour régler tout de suite un petit problème d'une fille. Règles pures, testées. */

import type { ExperienceLine } from "@/lib/season-launch";

export const ATTENTIONS_KEY = "petites_attentions";
export interface AttentionBudget {
  /** Saison du budget, ex. « Été 2027 ». */
  season: string;
  /** Pour toute la saison ; null = pas encore choisi, rien n'est montré aux coachs. */
  totalCents: number | null;
  /** Sans demander : jusqu'à ce montant à la fois. */
  maxCents: number;
  /** Responsables de terrain qui ont ce droit. */
  coachIds: string[];
  /** Ouvert aux coachs par JP. */
  open: boolean;
}
export const DEFAULT_ATTENTIONS: AttentionBudget = { season: "Été 2027", totalCents: null, maxCents: 2000, coachIds: [], open: false };

export type AttentionStatus = "acceptee" | "demandee" | "refusee" | "remboursee";
export const ATTENTION_STATUS: Record<AttentionStatus, string> = { acceptee: "À rembourser", demandee: "Attend le oui de JP", refusee: "Refusée", remboursee: "Remboursée" };
export interface Attention {
  id: string;
  coachId: string;
  coach: string;
  player: string;
  what: string;
  why: string;
  cents: number;
  status: AttentionStatus;
  at: string;
}

export const ATTENTION_IDEAS = ["Élastiques et barrettes pour jouer sans les cheveux dans les yeux", "Bouteille d'eau New Valkyria quand la sienne est oubliée", "Bas ou gants secs un soir froid", "Une petite carte écrite à la main après une journée difficile", "Une collation pour celle qui n'a pas mangé, après avoir vérifié ses allergies"];

export function readAttentionBudget(raw: unknown): AttentionBudget {
  let v: any = raw;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      v = null;
    }
  }
  if (!v || typeof v !== "object") return DEFAULT_ATTENTIONS;
  const cents = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.min(Math.round(x), 10_000_000) : null);
  const totalCents = cents(v.totalCents);
  return {
    season: typeof v.season === "string" && v.season.trim() ? v.season.trim().slice(0, 40) : DEFAULT_ATTENTIONS.season,
    totalCents,
    maxCents: cents(v.maxCents) ?? DEFAULT_ATTENTIONS.maxCents,
    coachIds: (Array.isArray(v.coachIds) ? v.coachIds : []).filter((x: unknown): x is string => typeof x === "string").slice(0, 60),
    // Sans budget choisi, jamais ouvert : un coach ne voit pas une promesse que JP n'a pas faite.
    open: v.open === true && totalCents !== null
  };
}

const COUNTS: AttentionStatus[] = ["acceptee", "remboursee"];
/** Une demande refusée ou encore en attente ne prend rien dans le budget. */
export function attentionMoney(b: AttentionBudget, list: Pick<Attention, "cents" | "status">[]): { spentCents: number; leftCents: number; toRepayCents: number } {
  const sum = (s: AttentionStatus[]) => list.filter((x) => s.includes(x.status)).reduce((t, x) => t + x.cents, 0);
  const spentCents = sum(COUNTS);
  return { spentCents, leftCents: Math.max(0, (b.totalCents ?? 0) - spentCents), toRepayCents: sum(["acceptee"]) };
}

/** Sous le maximum et dans ce qui reste : acceptée tout de suite. Sinon, JP décide. */
export const attentionStatusFor = (cents: number, b: AttentionBudget, leftCents: number): AttentionStatus => (cents <= b.maxCents && cents <= leftCents ? "acceptee" : "demandee");
export const canSpend = (b: AttentionBudget, coachId: string) => b.open && b.coachIds.includes(coachId);

/** La ligne du lancement : toujours lue ici, jamais recopiée. */
export const ATTENTION_LINE_ID = "attentions";
export const withoutAttentions = (lines: ExperienceLine[]) => lines.filter((x) => x.id !== ATTENTION_LINE_ID);
export const withAttentions = (lines: ExperienceLine[], b: AttentionBudget | null, season: string): ExperienceLine[] =>
  b && b.season === season && b.totalCents !== null ? [...withoutAttentions(lines), { id: ATTENTION_LINE_ID, label: "Petites attentions des responsables de terrain", cents: b.totalCents, estimate: false, url: "", note: "Se change dans le chapitre Coachs", per: "saison" }] : withoutAttentions(lines);
