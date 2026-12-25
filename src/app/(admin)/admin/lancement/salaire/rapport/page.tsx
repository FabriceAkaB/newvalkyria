import { PrintButton } from "@/components/print-button";
import { requireAdmin } from "@/lib/admin-auth";
import { cash, monthName } from "@/lib/pay-format";
import { bankYears, estimateMortgage } from "@/lib/mortgage";
import { goalOf, summarize, yearSheets } from "@/lib/pay-plan";
import { activeOf } from "@/lib/pay-store";
import { getSalaryInput } from "@/lib/salary-18-repo";
import { computeSalary } from "@/lib/salary-season";
import { parametersFor } from "@/lib/tax-parameters";

export const metadata = { title: "Simulation de paie — Admin", robots: "noindex" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** La simulation à imprimer ou à garder en PDF, pour JP et son comptable. Même calcul que l'écran, au vrai lancement. */
export default async function PayReport({ searchParams }: { searchParams: Promise<{ de?: string; a?: string }> }) {
  await requireAdmin({ roles: ["admin"] });
  const [{ de, a }, input] = await Promise.all([searchParams, getSalaryInput()]);
  const plan = input.plan;
  const view = computeSalary(input, plan, null);
  const all = view.ctx.months;
  const from = de && all.includes(de) ? de : all[0];
  const to = a && all.includes(a) && a >= from ? a : all[all.length - 1];
  const inside = (m: string) => m >= from && m <= to;
  const goal = goalOf(plan, all.length);
  const parts = [
    { title: "Ce que JP veut se verser", e: view.want },
    ...(view.want === view.can ? [] : [{ title: "Ce que l'académie peut payer, d'après son lancement", e: view.can }])
  ];
  const { p } = parametersFor(Number(from.slice(0, 4)));
  return (
    <div className="admin-content">
      <style>{CSS}</style>
      <article className="payr">
        <div className="payr-head">
          <p className="payr-stamp">Simulation. Non payé. Non utilisable comme preuve de revenu.</p>
          <h1>Rémunération prévue, New Valkyria</h1>
          <p>
            De {monthName(from)} à {monthName(to)}. Scénario « {activeOf(input.store).name} », version {input.store.rev}. Fait le {input.today}. {goal === null ? "" : `Objectif net du plan au complet : ${cash(goal)}.`}
          </p>
          <div className="payr-tools">
            <PrintButton />
          </div>
        </div>
        {parts.map(({ title, e }) => {
          const rows = e.rows.filter((r) => inside(r.month));
          const s = summarize(rows);
          const sheets = yearSheets(e);
          const banks = bankYears(input.store.mortgage, sheets, plan.profile.otherIncomeCents);
          const lines: [string, (string | number)[]][] = [
            ["Salaire brut", sheets.map((x) => x.grossCents)],
            ["Dividendes", sheets.map((x) => x.dividendCents)],
            ["Impôt du Québec", sheets.map((x) => x.quebecCents)],
            ["Impôt fédéral", sheets.map((x) => x.federalCents)],
            ["RRQ, RQAP et autres cotisations", sheets.map((x) => x.rrqCents + x.rqapCents + x.eiCents + x.healthCents)],
            ["Dans ses poches", sheets.map((x) => x.netCents)],
            ["Bien au maximum, avec le revenu de l'année (estimation)", banks.map((b) => estimateMortgage(input.store.mortgage, b.incomeCents)?.priceCents ?? "aucun")],
            ["Prêt correspondant", banks.map((b) => estimateMortgage(input.store.mortgage, b.incomeCents)?.loanCents ?? "aucun")]
          ];
          return (
            <section key={title}>
              <h2>{title}</h2>
              <table className="payr-years">
                <thead>
                  <tr>
                    <th scope="col">Par année, plan au complet</th>
                    {sheets.map((x) => (
                      <th key={x.year} scope="col">
                        {x.year}
                        {x.estimated ? " (estimation)" : ""}, {x.paidMonths} mois
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {lines.map(([label, values]) => (
                    <tr key={label}>
                      <th scope="row">{label}</th>
                      {values.map((v, i) => (
                        <td key={sheets[i].year}>{typeof v === "number" ? cash(v) : v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <table>
                <thead>
                  <tr>
                    {["Mois", "État", "Brut", "Impôts retenus", "RRQ et RQAP", "Net déposé", "Net final", "Dividende", "Coût académie"].map((x) => (
                      <th key={x} scope="col">
                        {x}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.month}>
                      <th scope="row">{monthName(r.month)}</th>
                      <td>{r.state === "verse" ? "Versé" : "Prévu"}</td>
                      <td>{cash(r.line.grossCents)}</td>
                      <td>{cash(r.line.federalCents + r.line.quebecCents)}</td>
                      <td>{cash(r.line.rrqCents + r.line.rrq2Cents + r.line.rqapCents + r.line.eiCents)}</td>
                      <td>{cash(r.depositCents)}</td>
                      <td>{cash(r.salaryNetCents)}</td>
                      <td>{cash(r.dividendCents)}</td>
                      <td>{cash(r.costCents)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">Total</th>
                    <td />
                    <td>{cash(s.grossCents)}</td>
                    <td>{cash(rows.reduce((t, r) => t + r.line.federalCents + r.line.quebecCents, 0))}</td>
                    <td>{cash(rows.reduce((t, r) => t + r.line.rrqCents + r.line.rrq2Cents + r.line.rqapCents + r.line.eiCents, 0))}</td>
                    <td>{cash(s.depositCents)}</td>
                    <td>{cash(s.salaryNetCents)}</td>
                    <td>{cash(s.dividendCents)}</td>
                    <td>{cash(s.costCents)}</td>
                  </tr>
                </tfoot>
              </table>
            </section>
          );
        })}
        <section>
          <h2>À savoir</h2>
          <ul>
            <li>Hypothèque : une estimation d&apos;après les règles de la SCHL et du BSIF, jamais une préapprobation. Un propriétaire d&apos;entreprise doit souvent montrer deux ans de revenus.</li>
            <li>Net final : ce qui reste après la déclaration de l&apos;année, pas un dépôt de paie.</li>
            <li>Barème {p.version}. Une année pas encore publiée reprend ce barème, comme estimation.</li>
            {p.carried.map((x) => (
              <li key={x}>À confirmer : {x}.</li>
            ))}
            <li>Le comptable doit valider les retenues avec les calculateurs officiels (CDRP et WebRAS) avant toute vraie paie.</li>
          </ul>
          <p className="payr-stamp">Simulation. Non payé. Non utilisable comme preuve de revenu.</p>
        </section>
      </article>
    </div>
  );
}

const CSS = `
.admin-shell .payr { display: grid; gap: 24px; max-width: 1100px; color: var(--adm-text-2); font-variant-numeric: tabular-nums; }
.admin-shell .payr h1 { margin: 10px 0 6px; font-size: 1.6rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .payr h2 { margin: 0 0 8px; font-size: 1.05rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .payr .payr-head p { margin: 0 0 12px; }
.admin-shell .payr section { overflow-x: auto; }
.admin-shell .payr .payr-stamp { margin: 0; padding: 8px 12px; border: 1px solid var(--adm-bad); border-radius: 8px; color: var(--adm-bad); font-weight: 600; font-size: 0.88rem; }
.admin-shell .payr table { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
.admin-shell .payr th, .admin-shell .payr td { padding: 6px; text-align: right; white-space: nowrap; border-bottom: 1px solid var(--adm-line); color: var(--adm-text); font-weight: 400; }
.admin-shell .payr th:first-child { text-align: left; }
.admin-shell .payr thead th { color: var(--adm-text-3); }
.admin-shell .payr tfoot > tr > * { font-weight: 600; border-bottom: 0; }
.admin-shell .payr .payr-years { max-width: 720px; margin-bottom: 18px; }
.admin-shell .payr ul { margin: 0 0 12px; padding-left: 18px; }
@media print {
  @page { size: letter landscape; margin: 12mm; }
  .admin-sidebar, .admin-hub, .payr-tools { display: none !important; }
  .admin-shell, .admin-shell > *, .admin-shell .admin-content { background: #ffffff !important; margin: 0 !important; padding: 0 !important; max-width: none !important; min-height: 0 !important; }
  .admin-shell .payr tfoot { display: table-row-group; }
  .admin-shell .payr section { overflow: visible; }
  .admin-shell .payr { gap: 14px; }
  .admin-shell .payr table { font-size: 8.5pt; }
  .admin-shell .payr tr { break-inside: avoid; }
}
`;
