/** Bonus des coachs (JP, 20 déc. 2026 : « doit être absolument implémenté ») : à la fin de chaque pratique, les filles
 *  disent sur la borne quel coach les a aidées ou encouragées. Chaque fille aidée à une pratique = 1 fois. À la fin de
 *  la saison, le nombre de fois donne un palier (100, 300, 1000) et le palier donne un montant, connu d'avance de tous.
 *  Règles pures, testées : aucun montant n'est inventé (palier sans montant = « à fixer »). */

export interface BonusTier {
  /** Nombre de fois où une fille a dit que ce coach l'a aidée. */
  helps: number;
  /** Montant du palier ; null = JP ne l'a pas encore fixé. */
  cents: number | null;
}

export interface BonusPaid {
  cents: number;
  at: string;
}

export interface BonusSettings {
  tiers: BonusTier[];
  /** Bonus déjà versés : saison → coach → montant et date (noté par JP, le site ne verse rien). */
  paid: Record<string, Record<string, BonusPaid>>;
}

/** La question est posée sur la borne depuis ce jour : rien ne peut être compté avant. */
export const BONUS_FROM = "2026-11-20";
export const DEFAULT_TIERS: BonusTier[] = [
  { helps: 100, cents: null },
  { helps: 300, cents: null },
  { helps: 1000, cents: null }
];

export const BONUS_RULES = [
  "À la fin de chaque pratique, chaque fille répond sur la borne : « Ta coach t'a-t-elle aidée ou encouragée ? », puis laquelle.",
  "Chaque fille qui nomme un coach à une pratique compte pour 1 fois. La même fille à deux pratiques compte 2 fois.",
  "Seules les pratiques où le coach était vraiment sur le terrain comptent. Une fille peut nommer plusieurs coachs : chacun reçoit sa fois.",
  "Le bonus est celui du plus haut palier atteint à la fin de la saison (les paliers ne s'additionnent pas).",
  "Il s'ajoute au salaire, dans la paie qui suit la fin de la saison, avec les retenues habituelles. C'est la même règle pour tous."
];

export function normalizeBonusSettings(raw: unknown): BonusSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const tiers = (Array.isArray(r.tiers) ? r.tiers : [])
    .map((t: any) => ({
      helps: Math.round(Number(t?.helps)),
      cents: typeof t?.cents === "number" && Number.isFinite(t.cents) && t.cents >= 0 ? Math.round(t.cents) : null
    }))
    .filter((t: BonusTier) => Number.isFinite(t.helps) && t.helps > 0)
    .sort((a: BonusTier, b: BonusTier) => a.helps - b.helps)
    .filter((t: BonusTier, i: number, xs: BonusTier[]) => !i || xs[i - 1].helps !== t.helps);
  const paid: BonusSettings["paid"] = {};
  for (const [season, byCoach] of Object.entries((r.paid ?? {}) as Record<string, any>)) {
    for (const [coach, p] of Object.entries((byCoach ?? {}) as Record<string, any>)) {
      if (typeof p?.cents === "number" && p.cents >= 0) (paid[season] ??= {})[coach] = { cents: Math.round(p.cents), at: String(p.at ?? "") };
    }
  }
  return { tiers: tiers.length ? tiers : DEFAULT_TIERS, paid };
}

/** Un palier plus haut doit valoir au moins autant que celui d'avant : sinon le barème ferait perdre de l'argent. */
export function tierProblem(tiers: BonusTier[]): string | null {
  const s = [...tiers].sort((a, b) => a.helps - b.helps);
  if (!s.length) return "Il faut au moins un palier.";
  if (new Set(s.map((t) => t.helps)).size !== s.length) return "Deux paliers ont le même nombre de fois.";
  let last = 0;
  for (const t of s) {
    if (t.cents === null) continue;
    if (t.cents < last) return `Le palier de ${t.helps} fois vaut moins qu'un palier plus bas.`;
    last = t.cents;
  }
  return null;
}

export interface BonusProgress {
  reached: BonusTier | null;
  next: BonusTier | null;
  toNext: number;
  /** 0 = aucun palier atteint ; null = palier atteint, montant pas encore fixé. */
  cents: number | null;
  /** Avancement vers le prochain palier, de 0 à 100. */
  pct: number;
}

export function bonusProgress(count: number, tiers: BonusTier[]): BonusProgress {
  const s = [...tiers].sort((a, b) => a.helps - b.helps);
  const reached = [...s].reverse().find((t) => count >= t.helps) ?? null;
  const next = s.find((t) => count < t.helps) ?? null;
  return {
    reached,
    next,
    toNext: next ? next.helps - count : 0,
    cents: reached ? reached.cents : 0,
    pct: next ? Math.floor((count / next.helps) * 100) : 100
  };
}

const days = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

/** « À ce rythme » : le compte d'aujourd'hui étiré jusqu'à la fin de la saison. Null avant 14 jours de réponses. */
export function projectHelps(count: number, from: string, today: string, endsOn: string): number | null {
  if (today >= endsOn) return count;
  const done = days(from, today) + 1;
  if (done < 14) return null;
  return Math.round((count * (days(from, endsOn) + 1)) / done);
}

export interface BonusBlock {
  date: string;
  label: string;
  coaches: { id: string }[];
  rows: { registrationId: string; name: string; coachHelpers: string[] }[];
}

export interface HelpedGirl {
  id: string;
  name: string;
  count: number;
  dates: string[];
}

/** Qui a aidé qui : coach → filles, avec le nombre de fois et les dates. Un coach nommé sans être sur le terrain ne compte pas. */
export function helpedByCoach(blocks: BonusBlock[], eligible: Set<string>): Map<string, HelpedGirl[]> {
  const acc = new Map<string, Map<string, HelpedGirl>>([...eligible].map((id) => [id, new Map()]));
  for (const b of blocks) {
    const field = new Set(b.coaches.map((c) => c.id));
    for (const r of b.rows) {
      for (const coach of new Set(r.coachHelpers)) {
        const girls = acc.get(coach);
        if (!girls || !field.has(coach)) continue;
        const g = girls.get(r.registrationId) ?? { id: r.registrationId, name: r.name, count: 0, dates: [] };
        g.count += 1;
        g.dates.push(b.date);
        girls.set(r.registrationId, g);
      }
    }
  }
  return new Map([...acc].map(([id, girls]) => [id, [...girls.values()].map((g) => ({ ...g, dates: g.dates.sort() })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "fr"))]));
}

export interface CoachBonus {
  coachId: string;
  name: string;
  count: number;
  girls: HelpedGirl[];
  /** Pratiques sondées où il était sur le terrain. */
  practices: number;
  /** Point d'étape : « 2026-12 » → 34 fois. */
  months: { month: string; count: number }[];
  progress: BonusProgress;
  projected: number | null;
  projectedProgress: BonusProgress | null;
  paid: BonusPaid | null;
}

export function computeBonuses(input: { blocks: BonusBlock[]; coaches: { id: string; name: string }[]; settings: BonusSettings; seasonId: string; from: string; today: string; endsOn: string }): CoachBonus[] {
  const { blocks, coaches, settings } = input;
  const helped = helpedByCoach(blocks, new Set(coaches.map((c) => c.id)));
  return coaches
    .map((c) => {
      const girls = helped.get(c.id) ?? [];
      const count = girls.reduce((s, g) => s + g.count, 0);
      const byMonth = new Map<string, number>();
      for (const g of girls) for (const d of g.dates) byMonth.set(d.slice(0, 7), (byMonth.get(d.slice(0, 7)) ?? 0) + 1);
      const projected = projectHelps(count, input.from, input.today, input.endsOn);
      return {
        coachId: c.id,
        name: c.name,
        count,
        girls,
        practices: blocks.filter((b) => b.coaches.some((x) => x.id === c.id)).length,
        months: [...byMonth].map(([month, n]) => ({ month, count: n })).sort((a, b) => a.month.localeCompare(b.month)),
        progress: bonusProgress(count, settings.tiers),
        projected,
        projectedProgress: projected === null ? null : bonusProgress(projected, settings.tiers),
        paid: settings.paid[input.seasonId]?.[c.id] ?? null
      };
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "fr"));
}

/** Pour les finances : ce qui est déjà gagné, ce que ça coûterait au rythme actuel, et le maximum possible. Les montants
 *  pas encore fixés rendent le total inconnu (null), jamais faux. */
export function bonusCost(list: CoachBonus[], tiers: BonusTier[]): { earned: number | null; projected: number | null; max: number | null } {
  const sum = (xs: (number | null)[]) => (xs.some((x) => x === null) ? null : (xs as number[]).reduce((s, x) => s + x, 0));
  const open = list.filter((c) => !c.paid);
  const top = [...tiers].sort((a, b) => b.helps - a.helps)[0];
  return {
    earned: sum(open.map((c) => c.progress.cents)),
    projected: sum(open.map((c) => (c.projectedProgress ? c.projectedProgress.cents : null))),
    max: top?.cents == null ? null : top.cents * open.length
  };
}
