"use client";

import { useState } from "react";

import { Amount, cash, day, monthName, MonthSelect, Percent } from "@/components/pay-ui";
import { groupRows, type PaidMonth, type PayRow, type PayYear, type Step } from "@/lib/pay-plan";
import { sum } from "@/lib/payroll-tax";
import type { SalaryPlan } from "@/lib/salary-18";
import { parametersFor } from "@/lib/tax-parameters";

/** Les impôts de chaque année, les retenues de chaque période et les hypothèses que JP peut changer. */
export function PayTaxes({ years, rows, step, plan, onPlan }: { years: PayYear[]; rows: PayRow[]; step: Step; plan: SalaryPlan; onPlan: (p: SalaryPlan) => void }) {
  const { p } = parametersFor(years[0]?.year ?? 2027);
  const profile = (x: Partial<SalaryPlan["profile"]>) => onPlan({ ...plan, profile: { ...plan.profile, ...x } });
  const lines: [string, (y: PayYear) => number, boolean?][] = [
    ["Salaire brut", (y) => y.grossCents],
    ["Dividendes, avant impôt", (y) => y.dividendCents],
    ["Impôt fédéral", (y) => -y.tax.federalCents],
    ["Impôt du Québec", (y) => -y.tax.quebecCents],
    ["Régime de rentes (RRQ)", (y) => -y.tax.rrqCents],
    ["RRQ, deuxième partie", (y) => -y.tax.rrq2Cents],
    ["Assurance parentale (RQAP)", (y) => -y.tax.rqapCents],
    ["Assurance-emploi", (y) => -y.tax.eiCents],
    ["Santé, sur dividendes et autres revenus", (y) => -y.tax.healthCents],
    ["Net après impôt final", (y) => y.netCents, true],
    ["Retenu sur tes paies", (y) => y.withheldCents],
    ["Charges payées par l'académie", (y) => y.employerCents]
  ];
  const bars = groupRows(rows, step);
  return (
    <div className="pp">
      <section className="mda-card pp">
        <h2>Année par année</h2>
        <div className="pp-table">
          <table>
            <thead>
              <tr>
                <th scope="col">Montant</th>
                {years.map((y) => (
                  <th key={y.year} scope="col">
                    {y.year}
                    {y.estimated ? " (estimation)" : ""}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lines.filter(([, f]) => years.some((y) => f(y))).map(([label, f, bold]) => (
                <tr key={label}>
                  <th scope="row">{bold ? <b>{label}</b> : label}</th>
                  {years.map((y) => (
                    <td key={y.year}>{bold ? <b>{cash(f(y))}</b> : cash(f(y))}</td>
                  ))}
                </tr>
              ))}
              <tr>
                <th scope="row">Au printemps suivant</th>
                {years.map((y) => (
                  <td key={y.year}>
                    <b>{cash(Math.abs(y.balanceCents))}</b>
                    <small>{y.balanceCents > 0 ? "à payer" : "remboursé"}</small>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <p className="sb-note">Une année où tu te paies seulement une partie des mois : chaque paie est retenue comme si tu gagnais ce montant toute l&apos;année. L&apos;impôt te rend la différence au printemps ; ce n&apos;est pas un dépôt de paie.</p>
      </section>

      <section className="mda-card pp">
        <h2>Retenues, période par période</h2>
        <div className="pp-table">
          <table>
            <thead>
              <tr>
                {["Période", "Brut", "Fédéral", "Québec", "RRQ", "RQAP", ...(plan.profile.insurable ? ["AE"] : []), "Déposé", "Charges académie"].map((x) => (
                  <th key={x} scope="col">
                    {x}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bars.map((b) => {
                const t = (f: (r: PayRow) => number) => cash(sum(b.rows, f));
                return (
                  <tr key={b.key}>
                    <th scope="row">{b.label}</th>
                    <td>{cash(b.grossCents)}</td>
                    <td>{t((r) => r.line.federalCents)}</td>
                    <td>{t((r) => r.line.quebecCents)}</td>
                    <td>{t((r) => r.line.rrqCents + r.line.rrq2Cents)}</td>
                    <td>{t((r) => r.line.rqapCents)}</td>
                    {plan.profile.insurable ? <td>{t((r) => r.line.eiCents)}</td> : null}
                    <td>
                      <b>{cash(b.depositCents)}</b>
                    </td>
                    <td>{cash(b.employerCents)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mda-card pp">
        <h2>Ce que le calcul suppose</h2>
        <div className="pp-grid">
          <Amount label="Tes autres revenus, par année" value={plan.profile.otherIncomeCents || null} placeholder="0" onChange={(c) => profile({ otherIncomeCents: c ?? 0 })} />
          <Amount label="Tes déductions, par année (REER…)" value={plan.profile.deductionsCents || null} placeholder="0" onChange={(c) => profile({ deductionsCents: c ?? 0 })} />
          <label className="sb-field">
            <span>Sorte de dividende</span>
            <select className="admin-input" value={plan.profile.dividendKind} onChange={(e) => profile({ dividendKind: e.target.value === "determine" ? "determine" : "ordinaire" })}>
              <option value="ordinaire">Ordinaire (petite entreprise)</option>
              <option value="determine">Déterminé (taux général)</option>
            </select>
          </label>
          <Percent label="Prime CNESST sur ta paie" value={plan.profile.cnesstRate || null} max={20} onChange={(x) => profile({ cnesstRate: x ?? 0 })} />
        </div>
        <label className="pp-text">
          <input type="checkbox" checked={plan.profile.insurable} onChange={(e) => profile({ insurable: e.target.checked })} /> Je paie l&apos;assurance-emploi (non si tu contrôles plus de 40 % des votes de la compagnie)
        </label>
        <ul className="sb-lines">
          <li>
            <span>Tu habites au Québec toute l&apos;année, avec les crédits de base seulement.</span>
          </li>
          <li>
            <span>Une paie par mois. L&apos;assurance médicaments publique et l&apos;impôt minimum ne sont pas comptés.</span>
          </li>
          {p.carried.map((x) => (
            <li key={x}>
              <span>À confirmer : {x}</span>
            </li>
          ))}
        </ul>
        <p className="sb-note">
          Barème {p.version}. Sources :{" "}
          {p.sources.map((s, i) => (
            <span key={s.url}>
              {i ? " ; " : ""}
              <a href={s.url} target="_blank" rel="noreferrer">
                {s.label}
              </a>
            </span>
          ))}
          . {p.checkedOn ? "Une paie de test donne les mêmes retenues, au cent près, dans les deux calculateurs officiels (" : "Avant une vraie paie, compare avec les calculateurs officiels ("}<a href="https://www.canada.ca/fr/agence-revenu/services/services-electroniques/services-numeriques-entreprises/calculateur-direct-retenues-paie.html" target="_blank" rel="noreferrer">CDRP</a> et <a href="https://www.revenuquebec.ca/fr/services-en-ligne/outils/webras-calculer-les-retenues-a-la-source/" target="_blank" rel="noreferrer">WebRAS</a>). Ton comptable doit quand même valider ta situation.
        </p>
      </section>
    </div>
  );
}

/** Les paies vraiment versées, notées par JP. Le site ne verse rien : il se souvient, avec la preuve. */
export function PaidPays({ list, months, today, busy, onSend }: { list: PaidMonth[]; months: string[]; today: string; busy: boolean; onSend: (body: unknown, done: string) => Promise<string | null> }) {
  const empty = () => ({ id: crypto.randomUUID(), month: today.slice(0, 7), paidOn: today, grossCents: null as number | null, netCents: null as number | null, proof: "" });
  const [x, setX] = useState<ReturnType<typeof empty> | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [away, setAway] = useState<{ id: string; reason: string } | null>(null);
  const choices = [...new Set([...months, today.slice(0, 7), ...list.map((p) => p.month)])].filter((m) => m <= today.slice(0, 7)).sort();
  return (
    <section className="mda-card pp">
      <h2>Paies vraiment versées</h2>
      <p>Note une paie seulement quand l&apos;argent est dans ton compte. Elle remplace la prévision de ce mois dans tous tes scénarios, et le mois ne se change plus.</p>
      {list.length ? (
        <ul className="sb-lines">
          {list.map((p) => (
            <li key={p.id} style={{ flexWrap: "wrap" }}>
              <span>
                {monthName(p.month)}
                <small style={{ display: "block" }}>
                  Versée le {day(p.paidOn)}. Preuve : {p.proof}
                </small>
              </span>
              <span style={{ textAlign: "right" }}>
                <b>{cash(p.netCents)}</b> déposé
                <small style={{ display: "block" }}>{cash(p.grossCents)} brut</small>
                {away?.id === p.id ? null : (
                  <button type="button" className="pr-link" onClick={() => setAway({ id: p.id, reason: "" })}>
                    Corriger
                  </button>
                )}
              </span>
              {away?.id === p.id ? (
                <form className="pp-row" style={{ flexBasis: "100%" }} onSubmit={async (e) => {
                  e.preventDefault();
                  const bad = await onSend({ action: "paid-remove", id: p.id, reason: away.reason }, "Paie retirée. Note la bonne à la place.");
                  if (bad) setProblem(bad);
                  else setAway(null);
                }}>
                  <input className="admin-input" style={{ flex: "1 1 240px", minHeight: 44 }} aria-label="Pourquoi la retirer" placeholder="Pourquoi la retirer ?" value={away.reason} onChange={(e) => setAway({ ...away, reason: e.target.value })} />
                  <button className="admin-btn-primary" disabled={busy || away.reason.trim().length < 3}>
                    Retirer cette paie
                  </button>
                  <button type="button" className="admin-btn-ghost" onClick={() => setAway(null)}>
                    Garder
                  </button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p>Aucune paie versée pour l&apos;instant.</p>
      )}
      {x ? (
        <form className="pp" onSubmit={async (e) => {
          e.preventDefault();
          setProblem(null);
          if (x.grossCents === null || x.netCents === null) return setProblem("Écris le brut et le net déposé.");
          const bad = await onSend({ action: "paid-add", payment: x }, "Paie notée.");
          if (bad) setProblem(bad);
          else setX(null);
        }}>
          <div className="pp-grid">
            <MonthSelect label="Paie du mois de" value={x.month} months={choices} onChange={(month) => setX({ ...x, month })} />
            <label className="sb-field">
              <span>Déposée le</span>
              <input className="admin-input" type="date" max={today} value={x.paidOn} onChange={(e) => setX({ ...x, paidOn: e.target.value })} />
            </label>
            <Amount label="Salaire brut" value={x.grossCents} onChange={(grossCents) => setX({ ...x, grossCents })} />
            <Amount label="Net déposé" value={x.netCents} onChange={(netCents) => setX({ ...x, netCents })} />
          </div>
          <label className="sb-field">
            <span>Preuve : numéro du talon ou du virement</span>
            <input className="admin-input" style={{ minHeight: 44 }} maxLength={200} value={x.proof} onChange={(e) => setX({ ...x, proof: e.target.value })} />
          </label>
          <div className="pp-row">
            <button className="admin-btn-primary" disabled={busy}>
              Noter cette paie
            </button>
            <button type="button" className="admin-btn-ghost" onClick={() => setX(null)}>
              Annuler
            </button>
          </div>
        </form>
      ) : (
        <div>
          <button type="button" className="admin-btn-ghost" onClick={() => (setProblem(null), setX(empty()))}>
            Noter une paie versée
          </button>
        </div>
      )}
      {problem ? (
        <p data-bad role="alert">
          {problem}
        </p>
      ) : null}
      <p className="sb-note">Ce registre n&apos;est pas un bulletin de paie. Pour la banque, il faut les talons officiels, les dépôts, les T4 et Relevé 1, puis tes avis de cotisation.</p>
    </section>
  );
}
