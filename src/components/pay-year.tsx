"use client";

import { cash, percent } from "@/components/pay-ui";
import { HomeInputs } from "@/components/pay-mortgage";
import { dollars } from "@/lib/launch-calculator";
import { bankYears, estimateMortgage, homeCost, type MortgageProfile } from "@/lib/mortgage";
import { yearSheets, type PayEvaluation, type YearSheet } from "@/lib/pay-plan";

/** Une fiche par année civile : ce que JP reçoit, ce qu'il paie en impôts, et à côté ce qu'une banque pourrait lui prêter
 *  avec ce revenu-là (JP, 25 déc. 2026). */

const PRICES = [250, 300, 350, 400, 450, 500, 600, 700, 800, 1000].map((k) => k * 100_000);
const short = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("fr-CA", { month: "long", timeZone: "UTC" });

export function PayYears({ evaluation, profile, otherIncomeCents, companyTax, onProfile, onPlan }: { evaluation: PayEvaluation; profile: MortgageProfile; otherIncomeCents: number; companyTax: number | null; onProfile: (m: MortgageProfile) => void; onPlan: () => void }) {
  const sheets = yearSheets(evaluation);
  const banks = bankYears(profile, sheets, otherIncomeCents);
  if (!sheets.length || sheets.every((s) => !s.grossCents && !s.dividendCents)) {
    return (
      <div className="mda-card pp">
        <h2>Aucune paie dans ce plan</h2>
        <p>
          Écris d&apos;abord ce que tu veux te payer.{" "}
          <button type="button" className="pr-link" onClick={onPlan}>
            Ouvrir mon plan
          </button>
        </p>
      </div>
    );
  }
  return (
    <div className="pp">
      {sheets.map((s, i) => (
        <section key={s.year} className="py" aria-label={`Année ${s.year}`}>
          <Sheet s={s} companyTax={companyTax} />
          <Loan year={s.year} income={banks[i].incomeCents} average={banks[i].averageCents} previous={banks[i].previousCents} m={profile} />
        </section>
      ))}

      <section className="mda-card pp">
        <h2>Pour un bien de combien ?</h2>
        <p>Ce que chaque prix te demande, et si ton revenu de l&apos;année passe les règles des banques.</p>
        <div className="pp-table">
          <table>
            <thead>
              <tr>
                <th scope="col">Prix</th>
                <th scope="col">Mise de fonds</th>
                <th scope="col">Prêt</th>
                <th scope="col">Par mois, tout compris</th>
                <th scope="col">Revenu brut exigé</th>
                {sheets.map((s) => (
                  <th key={s.year} scope="col">
                    Avec {s.year}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PRICES.map((price) => {
                const h = homeCost(profile, price);
                return (
                  <tr key={price}>
                    <th scope="row">{dollars(price)}</th>
                    <td>{h ? dollars(h.downCents) : <span data-bad>trop petite</span>}</td>
                    <td>{h ? dollars(h.loanCents) : "—"}</td>
                    <td>{h ? dollars(h.monthlyCents) : "—"}</td>
                    <td>{h ? dollars(h.neededCents) : "—"}</td>
                    {banks.map((b) => {
                      const ok = h !== null && h.neededCents <= b.incomeCents + profile.partnerCents;
                      return (
                        <td key={b.year}>
                          <b className={ok ? "py-ok" : "py-no"}>{ok ? "Oui" : "Non"}</b>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="sb-note">« Par mois » : le paiement, les taxes et le chauffage. Il faut aussi de l&apos;argent comptant pour le notaire, l&apos;inspection, les droits de mutation et la taxe sur la prime d&apos;assurance.</p>
      </section>

      <HomeInputs profile={profile} onChange={onProfile} years={sheets.map((s) => s.year)} />
    </div>
  );
}

function Sheet({ s, companyTax }: { s: YearSheet; companyTax: number | null }) {
  const row = (label: string, value: number, kind?: "total" | "main") => (
    <div data-kind={kind}>
      <dt>{label}</dt>
      <dd>{cash(value)}</dd>
    </div>
  );
  return (
    <article className="mda-card">
      <header>
        <h2>{s.year}</h2>
        <p>
          {s.paidMonths ? `${s.paidMonths} mois payés, de ${short(s.first!)} à ${short(s.last!)}` : "Aucun mois payé"}
          {s.estimated ? ". Barème d'impôt pas encore publié : estimation" : ""}
        </p>
      </header>
      <dl>
        {row("Salaire brut", s.grossCents)}
        {row("Dividendes", s.dividendCents)}
        {row("Tu reçois, avant impôts", s.receivedCents, "total")}
        {row("Impôt du Québec", -s.quebecCents)}
        {row("Impôt fédéral", -s.federalCents)}
        {row("Régime de rentes (RRQ)", -s.rrqCents)}
        {row("Assurance parentale (RQAP)", -s.rqapCents)}
        {s.eiCents ? row("Assurance-emploi", -s.eiCents) : null}
        {s.healthCents ? row("Santé, sur tes dividendes", -s.healthCents) : null}
        {row("Impôts et cotisations", -s.taxCents, "total")}
        {row("Dans tes poches", s.netCents, "main")}
      </dl>
      <ul>
        <li>
          <span>Par mois payé</span>
          <b>{s.paidMonths ? dollars(Math.round(s.netCents / s.paidMonths)) : "—"}</b>
        </li>
        <li>
          <span>Part en impôts et cotisations</span>
          <b>{s.receivedCents ? percent(s.taxCents / s.receivedCents, 1) : "—"}</b>
        </li>
        <li>
          <span>{s.balanceCents > 0 ? "À payer au printemps" : "Remboursé au printemps"}</span>
          <b>{dollars(Math.abs(s.balanceCents))}</b>
        </li>
        <li>
          <span>Coût pour l&apos;académie</span>
          <b>{dollars(s.costCents)}</b>
        </li>
      </ul>
      {s.dividendCents && companyTax === null ? <p className="sb-note">L&apos;impôt de la compagnie sur ce dividende n&apos;est pas compté : choisis son taux dans Mon plan, Dividendes.</p> : null}
    </article>
  );
}

function Loan({ year, income, average, previous, m }: { year: number; income: number; average: number | null; previous: number | null; m: MortgageProfile }) {
  const r = estimateMortgage(m, income);
  const usual = average === null ? null : estimateMortgage(m, average);
  return (
    <article className="mda-card">
      <header>
        <h2>Ce que tu pourrais emprunter</h2>
        <p>Avec ton revenu de {year}, s&apos;il est vraiment gagné et déclaré</p>
      </header>
      {r ? (
        <>
          <p className="py-big">
            <strong>{dollars(r.priceCents)}</strong>
            <span>prix du bien, au maximum</span>
          </p>
          <dl>
            <div>
              <dt>Revenu compté</dt>
              <dd>{dollars(income + m.partnerCents)}</dd>
            </div>
            <div data-kind="total">
              <dt>Prêt</dt>
              <dd>{dollars(r.loanCents)}</dd>
            </div>
            <div>
              <dt>Mise de fonds{m.downCents === null ? " minimale" : ""}</dt>
              <dd>{dollars(r.downCents)}</dd>
            </div>
            {r.premiumCents ? (
              <div>
                <dt>Assurance prêt, comprise dans le prêt</dt>
                <dd>{dollars(r.premiumCents)}</dd>
              </div>
            ) : null}
            <div>
              <dt>Paiement par mois, sur {r.years} ans</dt>
              <dd>{dollars(r.paymentCents)}</dd>
            </div>
            <div>
              <dt>Avec taxes et chauffage</dt>
              <dd>{dollars(r.monthlyCents)}</dd>
            </div>
          </dl>
          {r.limit === "mise" ? <p className="sb-note">C&apos;est ta mise de fonds qui limite, pas ton revenu.</p> : null}
        </>
      ) : (
        <p>Avec {dollars(income + m.partnerCents)} de revenu, aucun prêt ne passe les règles.</p>
      )}
      <div className="py-rule">
        <h3>La règle habituelle : deux ans de revenus</h3>
        {average === null ? (
          <p>
            Il manque ton revenu de {year - 1}. La plupart des banques veulent deux ans d&apos;avis de cotisation d&apos;un propriétaire d&apos;entreprise : avec {year} seulement, c&apos;est plus difficile.
          </p>
        ) : (
          <p>
            {income < (previous ?? 0) ? `Ton revenu baisse : la banque peut prendre l'année la plus basse, ${dollars(average)}.` : `Moyenne de ${year - 1} et ${year} : ${dollars(average)}.`} {usual ? <>Bien de <b>{dollars(usual.priceCents)}</b> au plus, prêt de <b>{dollars(usual.loanCents)}</b>.</> : "Aucun prêt ne passe."}
          </p>
        )}
        <p className="sb-note">Utilisable au printemps {year + 1}, avec ton avis de cotisation de {year}.</p>
      </div>
    </article>
  );
}
