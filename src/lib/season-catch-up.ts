/** Rattrapage de la dernière saison (JP, 21 déc. 2026 : « que tu aies aussi dans le calcul l'argent à rattraper de la
 *  dernière saison ») : ce que la saison d'avant laisse à payer, enlevé du résultat de la prochaine dans « Prochaine saison ».
 *
 *  Jamais le solde calculé par le site (il ne connaît pas tous les virements) : seulement les factures notées « à payer »,
 *  les salaires, le bonus, les versements des familles à venir, le solde en banque écrit par JP et la liste « Argent à
 *  rattraper » du Mandalart. Un montant inconnu reste `null` et se nomme. Règles pures, testées. */

export type CatchUpKind = "facture" | "salaire" | "bonus" | "note" | "entree";
export interface CatchUpLine {
  key: string;
  kind: CatchUpKind;
  label: string;
  /** null = pas encore décidé ou inconnu. */
  cents: number | null;
  due: string | null;
  estimate: boolean;
  detail: string;
}
export interface CatchUpFacts {
  seasonLabel: string;
  endsOn: string | null;
  today: string;
  lines: CatchUpLine[];
  /** Solde écrit par JP (indicateur « solde_bancaire ») et sa date. */
  bank: { cents: number; on: string } | null;
}
export interface CatchUpChoice {
  /** Compté dans cette saison ? Une seule saison le porte, sinon on le paierait deux fois. */
  count: boolean;
  /** Lignes que JP ne veut pas compter (ex. facture déjà payée, pas encore cochée dans les finances). */
  skip: string[];
}
export interface CatchUpMoney {
  owedCents: number;
  incomingCents: number;
  bankCents: number;
  /** À enlever du résultat de la prochaine saison ; jamais négatif. */
  totalCents: number;
  /** Ce qui resterait si la saison d'avant finit en avance : montré, jamais ajouté au résultat. */
  surplusCents: number;
  missing: string[];
}

export const NO_CATCH_UP: CatchUpMoney = { owedCents: 0, incomingCents: 0, bankCents: 0, totalCents: 0, surplusCents: 0, missing: [] };
/** Au-delà, le solde en banque est à remettre à jour. */
export const BANK_FRESH_DAYS = 30;

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
export const bankIsFresh = (f: Pick<CatchUpFacts, "bank" | "today">) => f.bank !== null && daysBetween(f.bank.on, f.today) <= BANK_FRESH_DAYS;
export const isLate = (l: Pick<CatchUpLine, "kind" | "due">, today: string) => l.kind === "facture" && l.due !== null && l.due < today;

/** `facts` null = la lecture a échoué : jamais un zéro, un montant manquant. */
export function catchUpMoney(facts: CatchUpFacts | null, choice: CatchUpChoice): CatchUpMoney {
  if (!choice.count) return NO_CATCH_UP;
  if (!facts) return { ...NO_CATCH_UP, missing: ["Rattrapage de la dernière saison"] };
  const counted = facts.lines.filter((l) => !choice.skip.includes(l.key));
  const sum = (list: CatchUpLine[]) => list.reduce((s, l) => s + (l.cents ?? 0), 0);
  const owedCents = sum(counted.filter((l) => l.kind !== "entree"));
  const incomingCents = sum(counted.filter((l) => l.kind === "entree"));
  const bankCents = facts.bank?.cents ?? 0;
  const net = owedCents - incomingCents - bankCents;
  return {
    owedCents,
    incomingCents,
    bankCents,
    totalCents: Math.max(0, net),
    surplusCents: Math.max(0, -net),
    missing: [...counted.filter((l) => l.cents === null).map((l) => l.label), ...(bankIsFresh(facts) ? [] : ["Solde en banque à jour"])]
  };
}

/** Salaires des coachs jusqu'à la fin de la saison : le coût moyen d'une activité faite récemment × les activités qui
 *  restent au calendrier. null sans historique. */
export function payToCome(recentPayCents: number, recentActivities: number, remainingActivities: number): number | null {
  if (remainingActivities <= 0) return 0;
  if (recentActivities <= 0 || recentPayCents <= 0) return null;
  return Math.round((recentPayCents / recentActivities) * remainingActivities);
}

/** La saison d'avant : la dernière qui finit avant le début de la nouvelle ; à défaut, la saison en cours. */
export function previousSeason<T extends { id: string; endsOn: string | null; active: boolean }>(list: T[], ownId: string, startsOn: string | null): T | null {
  const others = list.filter((s) => s.id !== ownId && s.id !== "demo");
  const before = others.filter((s) => s.endsOn && (!startsOn || s.endsOn <= startsOn)).sort((a, b) => b.endsOn!.localeCompare(a.endsOn!));
  return before[0] ?? others.find((s) => s.active) ?? null;
}
