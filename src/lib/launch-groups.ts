/** Les groupes de la prochaine saison (JP, 23 déc. 2026 : « un groupe 2016-2017 élite, un 2015-2014, l'objectif c'est
 *  d'avoir 20 ») et les dates clés du lancement. Règles pures, testées. */

import type { GirlStatus } from "@/lib/launch-clients";

export interface SeasonGroup {
  id: string;
  name: string;
  years: number[];
  elite: boolean;
  goal: number;
}
export interface GroupPlan {
  list: SeasonGroup[];
  /** Fille → groupe choisi par JP ; « » = dans aucun. Sinon le groupe se devine. */
  placed: Record<string, string>;
}
export const DEFAULT_GROUPS: GroupPlan = {
  list: [
    { id: "1617-elite", name: "2016-2017 élite", years: [2016, 2017], elite: true, goal: 20 },
    { id: "1415-elite", name: "2014-2015 élite", years: [2014, 2015], elite: true, goal: 20 },
    { id: "1415-academie", name: "2014-2015 académie", years: [2014, 2015], elite: false, goal: 20 },
    { id: "1617-academie", name: "2016-2017 académie", years: [2016, 2017], elite: false, goal: 20 }
  ],
  placed: {}
};

export function normalizeGroups(raw: unknown): GroupPlan {
  const r = (raw && typeof raw === "object" ? raw : null) as Record<string, unknown> | null;
  if (!r || !Array.isArray(r.list)) return DEFAULT_GROUPS;
  const list = (r.list as Record<string, unknown>[])
    .filter((x) => x && typeof x === "object" && typeof x.name === "string")
    .slice(0, 20)
    .map((x, i) => ({
      id: typeof x.id === "string" && x.id ? x.id.slice(0, 40) : `g${i}`,
      name: String(x.name).slice(0, 80),
      years: (Array.isArray(x.years) ? x.years : []).filter((y): y is number => typeof y === "number" && y >= 2005 && y <= 2030).slice(0, 8),
      elite: x.elite === true,
      goal: typeof x.goal === "number" && x.goal >= 0 ? Math.min(200, Math.round(x.goal)) : 20
    }));
  const placed = Object.fromEntries(Object.entries((r.placed ?? {}) as Record<string, unknown>).filter(([, v]) => typeof v === "string").slice(0, 1000).map(([k, v]) => [k.slice(0, 120), String(v).slice(0, 40)]));
  return { list, placed };
}

/** Le groupe choisi par JP, sinon celui de son année et de son niveau de cette saison ; null = à placer. */
export function groupOfGirl(g: Pick<GirlStatus, "key" | "year" | "elite">, plan: GroupPlan): string | null {
  const chosen = plan.placed[g.key];
  if (chosen !== undefined) return plan.list.some((x) => x.id === chosen) ? chosen : null;
  if (!g.year) return null;
  const mine = plan.list.filter((x) => x.years.includes(g.year!));
  return (mine.find((x) => x.elite === g.elite) ?? (mine.length === 1 ? mine[0] : null))?.id ?? null;
}

export interface GroupView {
  group: SeasonGroup | null;
  sure: GirlStatus[];
  probable: GirlStatus[];
  gone: GirlStatus[];
  silent: GirlStatus[];
  /** Filles à trouver pour atteindre l'objectif, les sûres seulement. */
  toFind: number;
}
export function groupViews(girls: GirlStatus[], plan: GroupPlan): GroupView[] {
  const by = new Map<string | null, GirlStatus[]>();
  for (const g of girls) {
    const k = groupOfGirl(g, plan);
    by.set(k, [...(by.get(k) ?? []), g]);
  }
  const view = (group: SeasonGroup | null): GroupView => {
    const list = by.get(group?.id ?? null) ?? [];
    const pick = (b: GirlStatus["bucket"]) => list.filter((g) => g.bucket === b);
    const sure = pick("sure");
    return { group, sure, probable: pick("probable"), gone: pick("non"), silent: pick("sans-reponse"), toFind: group ? Math.max(0, group.goal - sure.length) : 0 };
  };
  return [...plan.list.map(view), ...(by.get(null)?.length ? [view(null)] : [])];
}

/* ── Les dates clés ─────────────────────────────────────────── */

export interface Milestone {
  id: string;
  label: string;
  on: string | null;
  done: boolean;
}
const shift = (iso: string | null, days: number) => (iso ? new Date(Date.parse(`${iso}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10) : null);
const endOfMonth = (iso: string | null) => (iso ? new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), 0)).toISOString().slice(0, 10) : null);

export function defaultMilestones(opensOn: string | null, startsOn: string | null): Milestone[] {
  const m = (id: string, label: string, on: string | null): Milestone => ({ id, label, on, done: false });
  return [
    m("rencontre", "Rencontre avec les familles actuelles : la prochaine saison, les prix, les groupes", shift(opensOn, -12)),
    m("ouverture", "Ouverture pour les familles actuelles", opensOn),
    m("tous", "Ouverture à tout le monde", shift(opensOn, 14)),
    m("quatre", "Dernier jour pour payer en 4 versements", endOfMonth(opensOn)),
    m("rencontre-nouvelles", "Rencontre avec les nouvelles familles", shift(startsOn, -10)),
    m("debut", "Première pratique", startsOn)
  ];
}
export function normalizeMilestones(raw: unknown, fallback: Milestone[]): Milestone[] {
  if (!Array.isArray(raw)) return fallback;
  return raw
    .filter((x) => x && typeof x === "object")
    .slice(0, 40)
    .map((x: Record<string, unknown>, i) => ({ id: typeof x.id === "string" && x.id ? x.id.slice(0, 40) : `d${i}`, label: typeof x.label === "string" ? x.label.slice(0, 200) : "", on: typeof x.on === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.on) ? x.on : null, done: x.done === true }));
}
