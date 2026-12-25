import Link from "next/link";

import { dollars } from "@/lib/launch-calculator";
import { summarize } from "@/lib/pay-plan";
import { getSalaryInput } from "@/lib/salary-18-repo";
import { computeSalary, neededFill } from "@/lib/salary-season";

const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("fr-CA", { month: "long", year: "numeric", timeZone: "UTC" });

/** La paie de JP vue par le responsable financier : le même calcul que Ma paie, toujours sur le vrai lancement. */
export async function SalaryMoneyCard() {
  const input = await getSalaryInput().catch((e) => (console.error("ma paie", e), null));
  if (!input) return <p className="mda-muted" id="ma-paie">Ta paie ne se lit pas pour l&apos;instant. Recharge la page.</p>;
  const { result: r, dividends, missingCents, can, goalCents } = computeSalary(input, input.plan, null);
  const months = r.blocks.flatMap((b) => b.months);
  const need = missingCents ? neededFill(input, input.plan) : null;
  const firstPay = months.find((m) => m.payCents > 0);
  return (
    <section className="mda-card" id="ma-paie" style={{ scrollMarginTop: 80 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", flexWrap: "wrap" }}>
        <h2 className="mda-h2" style={{ margin: 0 }}>Ta paie, jusqu&apos;en {monthName(months[months.length - 1].month)}</h2>
        <Link href="/admin/lancement/salaire" style={{ color: "var(--adm-accent)", fontWeight: 500 }}>Ouvrir Ma paie</Link>
      </div>
      <div className="admin-stats" style={{ margin: "12px 0" }}>
        {(
          [
            [goalCents === null ? "Net possible, après tes impôts" : `Net possible sur ${dollars(goalCents)}`, dollars(summarize(can.rows).netCents)],
            ["Salaire brut et dividendes", dollars(r.totalCents + dividends.reduce((s, d) => s + d.payCents, 0))],
            ["Il manque, avant impôts", dollars(missingCents)],
            ["Reste dans la compagnie", dollars(r.leftCents)]
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="admin-stat-card">
            <p className="admin-stat-label">{label}</p>
            <p className="admin-stat-value" style={label.startsWith("Il manque") && missingCents ? { color: "var(--adm-bad)" } : undefined}>{value}</p>
          </div>
        ))}
      </div>
      <p style={{ margin: 0, color: "var(--adm-text-2)" }}>
        {firstPay ? `Première paie possible en ${monthName(firstPay.month)}. ` : "Pas encore d'argent pour te payer. "}
        {need ? (need.fill !== null ? `Pour tout ton plan, il faut remplir tes programmes à ${Math.round(need.fill * 100)} %. ` : need.missingAtFullCents < 100_000 ? "Pour tout ton plan, il faut remplir tous tes programmes à 100 %. " : `Même avec tous tes programmes pleins, il manquerait ${dollars(need.missingAtFullCents)}. `) : "Ton plan passe. "}
        {r.hole ? `Attention : il manque ${dollars(r.hole.cents)} en banque en ${monthName(r.hole.month)}, même sans te payer.` : ""}
      </p>
    </section>
  );
}
