import type { PlanMaitreProps } from "@/components/plan-maitre-ete-2027";
import { chargeForSeason, isPercent } from "@/lib/season-launch";
import type { LaunchView } from "@/lib/season-launch-repo";

/** Les charges et le rattrapage du lancement, tels que le Plan maître les compte. */
export function planCharges(launch: LaunchView | null): Pick<PlanMaitreProps, "charges" | "catchUp"> {
  // Les vrais montants viennent du lancement : jamais écrits dans le code.
  const months = launch?.data.months ?? 0;
  const charges = launch
    ? launch.data.charges.filter((c) => !isPercent(c.every) || c.every === "ventes").map((c) => ({ label: c.label, note: c.note, winter: c.cents === null ? 0 : ((c.every === "mois" ? c.cents : c.every === "an" ? c.cents / 12 : 0) * (12 - months)) / 100, share: c.every === "ventes" ? (c.cents ?? 0) / 10_000 : null, amount: c.cents === null ? null : c.every === "ventes" ? 0 : (chargeForSeason(c, months, { ventes: 0, coachs: 0, jp: 0 }) ?? 0) / 100 }))
    : null;
  const skip = new Set(launch?.data.catchUp.skip ?? []);
  const catchUp = launch?.catchUp ? { total: launch.money.catchUp.totalCents / 100, lines: launch.catchUp.lines.filter((l) => !skip.has(l.key)).map((l) => ({ label: l.label, detail: l.detail, due: l.due, incoming: l.kind === "entree", amount: l.cents === null ? null : l.cents / 100 })) } : null;

  return { charges, catchUp };
}
