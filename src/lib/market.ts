/** Marché potentiel (JP, 26 déc. 2026) : combien de filles jouent dans les clubs des Laurentides, à quel âge, et dans quelles équipes on a
 *  déjà une joueuse. Relevé unique du 26 déc. 2026 sur Spordle : **ne pas le refaire ni
 *  l'étendre**, leurs conditions interdisent d'extraire leurs données, même à la main (lu le 26 déc. 2026). **Jamais le nom d'un enfant qui n'est pas chez nous** : seulement des
 *  nombres. Pur, testé. */

export const AGES = ["U9", "U10", "U11", "U12"] as const;
export type Age = (typeof AGES)[number];
export interface MarketTeam {
  club: string;
  age: Age;
  name: string;
  size: number;
  /** Nos joueuses dans cette équipe (identifiants à nous). */
  ours: string[];
}
export interface Market {
  readOn: string;
  /** Année du relevé : U10 en 2026 = nées en 2016. */
  year: number;
  source: string;
  teams: MarketTeam[];
  /** Filles différentes, chacune une seule fois, par club et par âge. */
  girls: Record<string, Partial<Record<Age, number>>>;
}
const count = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < 5000 ? (v as number) : 0);
const isAge = (v: unknown): v is Age => AGES.includes(v as Age);
export function readMarket(raw: any): Market | null {
  if (!raw || !/^20\d{2}-\d{2}-\d{2}$/.test(raw.readOn) || !Array.isArray(raw.teams)) return null;
  const teams: MarketTeam[] = raw.teams.flatMap((t: any) => (typeof t?.club === "string" && isAge(t.age) ? [{ club: t.club, age: t.age, name: String(t.name ?? "").slice(0, 60), size: count(t.size), ours: (Array.isArray(t.ours) ? t.ours : []).filter((x: unknown) => typeof x === "string") }] : []));
  const girls: Market["girls"] = {};
  for (const [club, by] of Object.entries((raw.girls ?? {}) as Record<string, any>)) girls[club] = Object.fromEntries(AGES.flatMap((a) => (count(by?.[a]) ? [[a, count(by[a])]] : [])));
  return { readOn: raw.readOn, year: count(raw.year) || Number(raw.readOn.slice(0, 4)), source: String(raw.source ?? ""), teams, girls };
}

export interface OurGirl {
  id: string;
  name: string;
  /** Inscrite cette saison ; sinon déjà venue, essai ou contact. */
  enrolled: boolean;
}
export interface TeamLead extends MarketTeam {
  enrolled: OurGirl[];
  known: OurGirl[];
  /** Coéquipières qui ne sont pas encore passées chez nous. */
  left: number;
}
export interface MarketView {
  total: number;
  enrolled: number;
  ages: { age: Age; born: number; total: number; enrolled: number }[];
  clubs: { club: string; total: number; enrolled: number; by: Partial<Record<Age, number>> }[];
  /** Équipes où une de nos inscrites peut inviter ses coéquipières, le plus de filles à inviter d'abord. */
  invite: TeamLead[];
  /** Équipes où on connaît seulement des filles pas inscrites. */
  revive: TeamLead[];
}
export function marketView(m: Market, girls: OurGirl[]): MarketView {
  const by = new Map(girls.map((g) => [g.id, g]));
  const leads: TeamLead[] = m.teams.map((t) => {
    const mine = t.ours.flatMap((id) => by.get(id) ?? []);
    return { ...t, enrolled: mine.filter((g) => g.enrolled), known: mine.filter((g) => !g.enrolled), left: Math.max(0, t.size - mine.length) };
  });
  const uniq = (list: TeamLead[]) => new Set(list.flatMap((t) => t.enrolled.map((g) => g.id))).size;
  const sum = (o: Partial<Record<Age, number>>) => AGES.reduce((n, a) => n + (o[a] ?? 0), 0);
  // Une fille dans deux équipes compte une fois, à son âge le plus jeune.
  const seen = new Set<string>();
  const perAge = new Map<Age, number>();
  for (const a of AGES) for (const t of leads.filter((x) => x.age === a)) for (const g of t.enrolled) if (!seen.has(g.id)) (seen.add(g.id), perAge.set(a, (perAge.get(a) ?? 0) + 1));
  return {
    total: Object.values(m.girls).reduce((n, o) => n + sum(o), 0),
    enrolled: seen.size,
    ages: AGES.map((age) => ({ age, born: m.year - Number(age.slice(1)), total: Object.values(m.girls).reduce((n, o) => n + (o[age] ?? 0), 0), enrolled: perAge.get(age) ?? 0 })),
    clubs: Object.entries(m.girls).map(([club, o]) => ({ club, total: sum(o), enrolled: uniq(leads.filter((t) => t.club === club)), by: o })).sort((a, b) => b.total - a.total),
    invite: leads.filter((t) => t.enrolled.length && t.left).sort((a, b) => b.left - a.left || b.enrolled.length - a.enrolled.length),
    revive: leads.filter((t) => !t.enrolled.length && t.known.length).sort((a, b) => b.known.length - a.known.length)
  };
}
/** Le texto à copier pour la famille d'une de nos joueuses. Aucun nom d'une autre enfant, aucun prix. */
export const inviteText = (girl: string, left: number) => `Bonjour ! ${girl.split(" ")[0]} joue avec ${left} coéquipière${left > 1 ? "s" : ""} dans son équipe de club. Y a-t-il une ou deux amies qui aimeraient venir essayer une pratique avec elle, gratuitement ? Répondez-moi avec leur prénom si leurs parents sont d'accord, et je vous donne la date. Merci !`;
