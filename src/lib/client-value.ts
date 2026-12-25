/** La valeur à vie de nos clientes (JP, 24 déc. 2026) : ce que chaque famille a vraiment payé depuis le début, et ce que
 *  vaut une fille selon l'âge où elle est entrée. Fichier PUR, testé. L'argent d'un tournoi va à l'organisateur : il n'est
 *  pas compté. C'est la valeur à ce jour, pas une prédiction. */

export interface Paid {
  date: string;
  cents: number;
  /** Saison ou programme payé ; « boutique » ne compte que pour la famille. */
  what: string;
  email: string;
  parent: string;
  child: string;
  birthYear: number | null;
}
export interface ChildValue {
  key: string;
  name: string;
  birthYear: number | null;
  entryAge: number | null;
  since: string;
  cents: number;
  /** Combien de saisons ou programmes différents. */
  buys: number;
}
export interface FamilyValue {
  email: string;
  parent: string;
  cents: number;
  since: string;
  children: string[];
  buys: number;
}
export interface AgeGroup {
  age: number;
  girls: number;
  avgCents: number;
  /** Part de celles qui ont repris un 2e programme. */
  againPct: number;
}
export interface ClientValue {
  families: FamilyValue[];
  avgCents: number | null;
  medianCents: number | null;
  avgChildCents: number | null;
  /** Sur 100 enfants, combien ont payé plus d'un programme. */
  againPct: number | null;
  ages: AgeGroup[];
  unknownAge: number;
  since: string | null;
}
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
const mean = (x: number[]) => (x.length ? Math.round(x.reduce((a, b) => a + b, 0) / x.length) : 0);

export function clientValue(list: Paid[]): ClientValue {
  const fam = new Map<string, FamilyValue & { set: Set<string>; kids: Set<string> }>();
  const kids = new Map<string, ChildValue & { set: Set<string> }>();
  for (const p of [...list].filter((x) => x.cents > 0).sort((a, b) => a.date.localeCompare(b.date))) {
    const email = p.email.trim().toLowerCase();
    if (email) {
      const f = fam.get(email) ?? { email, parent: p.parent.trim(), cents: 0, since: p.date, children: [], buys: 0, set: new Set<string>(), kids: new Set<string>() };
      f.cents += p.cents;
      f.set.add(p.what);
      f.parent ||= p.parent.trim();
      const k = plain(p.child);
      if (k && !f.kids.has(k)) {
        f.kids.add(k);
        f.children.push(p.child.trim());
      }
      fam.set(email, f);
    }
    // Un enfant se reconnaît par son nom : ses deux parents ont pu payer avec deux courriels.
    const key = plain(p.child);
    if (!key || p.what === "boutique") continue;
    const c = kids.get(key) ?? { key, name: p.child.trim(), birthYear: p.birthYear, entryAge: null, since: p.date, cents: 0, buys: 0, set: new Set<string>() };
    c.cents += p.cents;
    c.birthYear ??= p.birthYear;
    c.set.add(p.what);
    kids.set(key, c);
  }
  const families = [...fam.values()].map(({ set, kids: _k, ...f }) => (void _k, { ...f, buys: set.size })).sort((a, b) => b.cents - a.cents);
  const children = [...kids.values()].map(({ set, ...c }) => ({ ...c, buys: set.size, entryAge: c.birthYear ? Number(c.since.slice(0, 4)) - c.birthYear : null }));
  const totals = families.map((f) => f.cents).sort((a, b) => a - b);
  const ages = [...new Set(children.map((c) => c.entryAge).filter((a): a is number => a !== null && a >= 3 && a <= 20))].sort((a, b) => a - b).map((age) => {
    const x = children.filter((c) => c.entryAge === age);
    return { age, girls: x.length, avgCents: mean(x.map((c) => c.cents)), againPct: Math.round((x.filter((c) => c.buys > 1).length / x.length) * 100) };
  });
  return {
    families,
    avgCents: totals.length ? mean(totals) : null,
    medianCents: totals.length ? (totals.length % 2 ? totals[(totals.length - 1) / 2] : Math.round((totals[totals.length / 2 - 1] + totals[totals.length / 2]) / 2)) : null,
    avgChildCents: children.length ? mean(children.map((c) => c.cents)) : null,
    againPct: children.length ? Math.round((children.filter((c) => c.buys > 1).length / children.length) * 100) : null,
    ages,
    unknownAge: children.filter((c) => c.entryAge === null).length,
    since: families.length ? families.map((f) => f.since).sort()[0] : null
  };
}

/* ── L'accueil en un coup d'œil ────────────────────────── */

export const PERIODS = [
  { id: 7, label: "7 jours" },
  { id: 28, label: "28 jours" },
  { id: 90, label: "90 jours" }
] as const;
/** Un chiffre par jour, du plus vieux au plus récent. */
export type Daily = number[];
export interface Glance {
  days: string[];
  newGirls: Daily;
  trials: Daily;
  trialsDone: Daily;
  closed: Daily;
  partners: Daily;
  visits: (number | null)[];
  /** Vidéos regardées par les parents dans l'espace client. */
  videos: Daily;
  /** Seulement pour JP. */
  money: Daily | null;
}
/** Cette période, celle d'avant (pointillé) et l'écart. Avant inconnu = pas de comparaison. */
export function compare(series: (number | null)[], n: number): { now: number[]; before: number[] | null; total: number; previous: number | null; pct: number | null } {
  const now = series.slice(-n);
  const old = series.slice(-2 * n, -n);
  const known = old.length === n && old.every((x) => x !== null);
  const sum = (x: (number | null)[]) => x.reduce<number>((s, v) => s + (v ?? 0), 0);
  const total = sum(now);
  const previous = known ? sum(old) : null;
  return { now: now.map((x) => x ?? 0), before: known ? old.map((x) => x!) : null, total, previous, pct: previous ? Math.round(((total - previous) / previous) * 100) : null };
}
