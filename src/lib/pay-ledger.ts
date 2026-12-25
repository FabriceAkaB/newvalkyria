/** Registre des versements de paie (JP, 24 déc. 2026 : « un clic, quand j'ai déjà fait les virements, je marque payé »).
 *  Un clic par éducateur et par paie. Le site ne verse jamais d'argent : JP fait le virement, puis le note ici.
 *
 *  Le terrain et l'heure de rapport d'une même séance peuvent tomber dans deux paies (rapport fini en retard = paie
 *  suivante) : chaque versement garde donc la liste exacte de ce qu'il couvre. Marquer le terrain payé ne fait jamais
 *  disparaître une heure de rapport encore à venir. Règles pures, testées.
 *
 *  Plus tard, le suivi des dépôts pourra cocher tout seul : il ajoutera un versement avec `source` « depot ». */

import type { PayLine } from "@/lib/coach-pay";
import { DEFAULT_PAY_SCHEDULE, nextPayPeriod, type PaySchedule } from "@/lib/pay-periods";

export interface Payment {
  id: string;
  coachId: string;
  /** La paie versée (vendredi). */
  payDate: string;
  /** Jour du virement, et moment où il a été noté. */
  paidOn: string;
  at: string;
  cents: number;
  hours: number;
  /** Assignations dont le terrain est couvert. */
  field: string[];
  /** Assignations dont le montant ajouté par JP est couvert : un bonus peut se verser après la séance. */
  extra: string[];
  /** Assignations dont l'heure de rapport est couverte. */
  report: string[];
  source: "manuel" | "depot";
}
export interface Ledger {
  payments: Payment[];
}

const ids = (x: unknown) => (Array.isArray(x) ? [...new Set(x.filter((v): v is string => typeof v === "string" && v.length > 0))] : []);
const isDay = (x: unknown): x is string => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x);

export function normalizeLedger(raw: unknown): Ledger {
  const list = (raw && typeof raw === "object" ? (raw as { payments?: unknown }).payments : null) ?? [];
  return {
    payments: (Array.isArray(list) ? list : [])
      .filter((p) => p && typeof p.id === "string" && typeof p.coachId === "string" && isDay(p.payDate))
      .map((p) => ({
        id: p.id,
        coachId: p.coachId,
        payDate: p.payDate,
        paidOn: isDay(p.paidOn) ? p.paidOn : p.payDate,
        at: typeof p.at === "string" ? p.at : `${p.payDate}T12:00:00.000Z`,
        cents: Math.round(Number(p.cents) || 0),
        hours: Number(p.hours) || 0,
        field: ids(p.field),
        extra: ids(p.extra),
        report: ids(p.report),
        source: p.source === "depot" ? "depot" : "manuel"
      }))
  };
}

/** Séance → la paie où elle a été versée, terrain et heure de rapport à part. */
export interface LedgerIndex {
  field: Map<string, string>;
  extra: Map<string, string>;
  report: Map<string, string>;
}
export const ledgerIndex = (l: Ledger): LedgerIndex => {
  const of = (part: "field" | "extra" | "report") => new Map(l.payments.flatMap((p) => p[part].map((id) => [id, p.payDate] as const)));
  return { field: of("field"), extra: of("extra"), report: of("report") };
};

/** Séance cochée à la main avant le registre : tout était payé d'un coup, l'heure de rapport comprise. */
export const isReportHourPaid = (i: LedgerIndex, assignmentId: string, assignmentPaid: boolean) => i.report.has(assignmentId) || (assignmentPaid && !i.field.has(assignmentId));

/** Ce qu'un clic couvre : tout ce qui est compté et pas encore versé dans cette paie. Une présence ou un rapport en
 *  attente n'est jamais couvert. */
export function linesToPay(lines: PayLine[], payDate: string): PayLine[] {
  // Un ajout de JP se verse avec sa séance : tant que la présence n'est pas confirmée, il attend avec elle.
  const waiting = new Set(lines.filter((l) => l.part === "terrain" && l.state === "retenu").map((l) => l.assignmentId));
  return lines.filter((l) => l.payDate === payDate && l.state === "compte" && !l.paid && l.cents > 0 && l.assignmentId && !(l.part === "ajout" && waiting.has(l.assignmentId)));
}

const sumC = (ls: PayLine[]) => ls.reduce((s, l) => s + l.cents, 0);
const sumH = (ls: PayLine[]) => Math.round(ls.reduce((s, l) => s + l.hours, 0) * 100) / 100;

export function makePayment(input: { id: string; coachId: string; payDate: string; paidOn: string; at: string; lines: PayLine[] }): Payment | null {
  const due = linesToPay(input.lines, input.payDate);
  if (!due.length) return null;
  const of = (f: (l: PayLine) => boolean) => [...new Set(due.filter(f).map((l) => l.assignmentId!))];
  return { id: input.id, coachId: input.coachId, payDate: input.payDate, paidOn: input.paidOn, at: input.at, cents: sumC(due), hours: sumH(due), field: of((l) => l.part === "terrain"), extra: of((l) => l.part === "ajout"), report: of((l) => l.part === "rapport"), source: "manuel" };
}

export interface PayRow {
  coachId: string;
  name: string;
  dueCents: number;
  dueHours: number;
  /** En attente dans cette paie (présence ou rapport à faire) : pas dans le montant à virer. */
  heldCents: number;
  /** Déjà versé pour cette paie. */
  paidCents: number;
  payment: Payment | null;
  /** Le calcul du site a changé depuis le versement (ex. un ajout après coup) ; 0 = pareil. */
  changedCents: number;
}
export interface PayRun {
  payDate: string;
  from: string;
  to: string;
  current: boolean;
  rows: PayRow[];
  dueCents: number;
}

/** Les paies à régler : la prochaine, celles d'avant qui ont encore un montant dû, et les 2 dernières notées versées. */
export function payRuns(coaches: { coachId: string; name: string; lines: PayLine[] }[], ledger: Ledger, today: string, s: PaySchedule = DEFAULT_PAY_SCHEDULE): PayRun[] {
  const current = nextPayPeriod(today, s);
  const dates = new Set<string>([current.payDate]);
  for (const c of coaches) for (const d of new Set(c.lines.map((l) => l.payDate))) if (d && d < current.payDate && linesToPay(c.lines, d).length) dates.add(d);
  for (const d of [...new Set(ledger.payments.map((p) => p.payDate))].sort().slice(-2)) dates.add(d);
  return [...dates]
    .sort((a, b) => b.localeCompare(a))
    .map((payDate) => {
      const p = nextPayPeriod(payDate, s);
      const rows = coaches
        .map((c): PayRow => {
          const due = linesToPay(c.lines, payDate);
          const mine = ledger.payments.filter((x) => x.coachId === c.coachId && x.payDate === payDate).sort((a, b) => a.at.localeCompare(b.at));
          const covered = c.lines.filter((l) => l.assignmentId && mine.some((x) => (l.part === "rapport" ? x.report : l.part === "ajout" ? x.extra : x.field).includes(l.assignmentId!)));
          const legacy = c.lines.filter((l) => l.payDate === payDate && l.paid && !covered.includes(l));
          const noted = mine.reduce((t, x) => t + x.cents, 0);
          return {
            coachId: c.coachId,
            name: c.name,
            dueCents: sumC(due),
            dueHours: sumH(due),
            heldCents: sumC(c.lines.filter((l) => l.payDate === payDate && l.state === "retenu" && !l.paid)),
            paidCents: noted + sumC(legacy),
            payment: mine.at(-1) ?? null,
            changedCents: mine.length ? sumC(covered) - noted : 0
          };
        })
        .filter((r) => r.dueCents || r.heldCents || r.paidCents)
        .sort((a, b) => b.dueCents - a.dueCents || a.name.localeCompare(b.name, "fr"));
      return { payDate, from: p.from, to: p.to, current: payDate === current.payDate, rows, dueCents: rows.reduce((t, r) => t + r.dueCents, 0) };
    })
    .filter((r) => r.current || r.rows.length);
}

/** Versé depuis un moment donné : l'argent mis de côté baisse d'autant. */
export const paidSince = (l: Ledger, at: string) => l.payments.filter((p) => Date.parse(p.at) > Date.parse(at)).reduce((s, p) => s + p.cents, 0);
