import { DEFAULT_MORTGAGE, normalizeMortgage, type MortgageProfile } from "@/lib/mortgage";
import type { PaidMonth } from "@/lib/pay-plan";
import { normalizePlan, type SalaryPlan } from "@/lib/salary-18";

/** Tout ce que Ma paie garde : ses scénarios (un seul compte dans les finances) et le profil hypothécaire. Les paies
 *  vraiment versées vivent à part : un scénario ne peut pas les toucher. Pur, testé. */

export interface PayScenario {
  id: string;
  name: string;
  plan: SalaryPlan;
}
export interface PayStore {
  /** Monte à chaque enregistrement : un appareil en retard est averti au lieu d'écraser. */
  rev: number;
  /** Le scénario lu par le responsable financier et le dossier financier. */
  active: string;
  scenarios: PayScenario[];
  mortgage: MortgageProfile;
}
export const MAX_SCENARIOS = 12;
export const activeOf = (s: PayStore): PayScenario => s.scenarios.find((x) => x.id === s.active) ?? s.scenarios[0];

export function normalizeStore(raw: unknown): PayStore {
  let r: any = raw;
  if (typeof r === "string") {
    try {
      r = JSON.parse(r);
    } catch {
      r = null;
    }
  }
  r = r && typeof r === "object" ? r : {};
  // Avant le 25 déc. 2026, il n'y avait qu'un seul plan, sans scénario.
  if (!Array.isArray(r.scenarios)) return { rev: 0, active: "plan", scenarios: [{ id: "plan", name: "Mon plan", plan: normalizePlan(r) }], mortgage: DEFAULT_MORTGAGE };
  const seen = new Set<string>();
  const scenarios = (r.scenarios as any[]).flatMap((x): PayScenario[] => {
    const id = typeof x?.id === "string" ? x.id.slice(0, 40) : "";
    if (!id || seen.has(id)) return [];
    seen.add(id);
    return [{ id, name: (typeof x.name === "string" && x.name.trim() ? x.name.trim() : "Sans nom").slice(0, 60), plan: normalizePlan(x.plan) }];
  });
  if (!scenarios.length) scenarios.push({ id: "plan", name: "Mon plan", plan: normalizePlan(null) });
  return { rev: Number.isInteger(r.rev) && r.rev >= 0 ? r.rev : 0, active: scenarios.some((x) => x.id === r.active) ? r.active : scenarios[0].id, scenarios: scenarios.slice(0, MAX_SCENARIOS), mortgage: normalizeMortgage(r.mortgage) };
}

/** Une paie versée : date passée, montants crédibles et une preuve. Sinon, la raison du refus. */
export function checkPayment(x: PaidMonth, today: string): string | null {
  if (!/^20\d{2}-(0[1-9]|1[0-2])-\d{2}$/.test(x.paidOn)) return "Écris la date du dépôt.";
  if (x.paidOn > today) return "Cette paie n'est pas encore versée : la date est dans le futur.";
  if (!(x.grossCents > 0) || !(x.netCents > 0)) return "Écris le brut et le net déposé.";
  if (x.netCents > x.grossCents) return "Le net déposé ne peut pas dépasser le brut.";
  if (x.proof.trim().length < 3) return "Écris la preuve : numéro du talon ou du virement.";
  return null;
}
export function normalizePaid(raw: unknown): PaidMonth[] {
  let r: any = raw;
  if (typeof r === "string") {
    try {
      r = JSON.parse(r);
    } catch {
      r = [];
    }
  }
  return (Array.isArray(r) ? r : []).filter((x) => x && typeof x.id === "string" && /^20\d{2}-\d{2}$/.test(x.month) && Number.isInteger(x.grossCents) && Number.isInteger(x.netCents)).map((x) => ({ id: x.id, month: x.month, paidOn: String(x.paidOn ?? ""), grossCents: x.grossCents, netCents: x.netCents, proof: String(x.proof ?? "") }));
}
