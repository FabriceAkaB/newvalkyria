"use client";

import { Amount, monthName, percent, Percent } from "@/components/pay-ui";
import { dollars } from "@/lib/launch-calculator";
import { DEFAULT_MORTGAGE, MORTGAGE_SOURCES, mortgageGaps, mortgageHorizons, RATE_NOTE, safeMonths, type MortgageProfile } from "@/lib/mortgage";
import type { PayRow } from "@/lib/pay-plan";
import { sum } from "@/lib/payroll-tax";

/** Capacité hypothécaire tirée du plan possible. Le revenu gagné et le revenu prévu restent toujours séparés. */
export function PayMortgage({ profile: m, rows, onChange }: { profile: MortgageProfile; rows: PayRow[]; onChange: (m: MortgageProfile) => void }) {
  const list = mortgageHorizons(m, rows.map((r) => ({ month: r.month, grossCents: r.line.grossCents, dividendCents: r.dividendCents })));
  const gaps = mortgageGaps(m);
  const need = safeMonths(m);
  const paid = rows.filter((r) => r.state === "verse");
  return (
    <div className="pp">
      <section className="mda-card pp">
        <h2>Ta capacité, si ta paie possible se réalise</h2>
        <p>
          Revenu vraiment gagné et prouvé : <b>{dollars(sum(paid, (r) => r.line.grossCents))}</b> en {paid.length} mois. Tout le reste ci-dessous est prévu, donc aucune banque ne peut encore le compter.
        </p>
        {gaps.length ? <p>Il manque {gaps.length > 1 ? `${gaps.slice(0, -1).join(", ")} et ${gaps.at(-1)}` : gaps[0]}. {m.debtsCents === null ? "Tes dettes comptent pour 0 $ : le chiffre est peut-être trop haut. " : ""}{m.downCents === null ? "La mise de fonds minimale de la loi est utilisée." : ""}</p> : null}
        {list.length ? (
          <div className="pp-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">Depuis ta première paie</th>
                  <th scope="col">Revenu brut par année</th>
                  <th scope="col">Prêt estimé</th>
                  <th scope="col">Prix du bien</th>
                  <th scope="col">Paiement par mois</th>
                  <th scope="col">Délai prudent</th>
                </tr>
              </thead>
              <tbody>
                {list.map((x) => (
                  <tr key={x.months}>
                    <th scope="row">
                      {x.months} mois
                      <small>{monthName(x.month)}</small>
                    </th>
                    <td>{x.incomeCents === null ? "—" : dollars(x.incomeCents)}</td>
                    <td>{x.result ? dollars(x.result.loanCents) : "—"}</td>
                    <td>
                      <b>{x.result ? dollars(x.result.priceCents) : "—"}</b>
                      {x.result?.limit === "mise" ? <small>limité par ta mise de fonds</small> : null}
                    </td>
                    <td>{x.result ? dollars(x.result.paymentCents) : "—"}</td>
                    <td>{x.incomeCents === null ? "plan trop court" : x.enough === null ? "règle inconnue" : x.enough ? "respecté" : `pas encore (${need} mois)`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>Ton plan ne contient aucune paie possible pour l&apos;instant.</p>
        )}
        <p className="sb-note">Revenu : la moyenne des derniers mois de paie (12 au plus), ramenée à une année. Une banque demande souvent deux ans d&apos;avis de cotisation à un propriétaire d&apos;entreprise et peut compter moins. Ceci n&apos;est pas une préapprobation.</p>
      </section>

      <HomeInputs profile={m} onChange={onChange} years={[]} />
    </div>
  );
}

/** Les chiffres de JP et les règles de sa banque : les mêmes pour la fiche par année et pour l'hypothèque. */
export function HomeInputs({ profile: m, onChange, years }: { profile: MortgageProfile; onChange: (m: MortgageProfile) => void; years: number[] }) {
  const up = (x: Partial<MortgageProfile>) => onChange({ ...m, ...x });
  const need = safeMonths(m);
  const before = String((years[0] ?? 2027) - 1);
  return (
    <>
      <section className="mda-card pp" id="maison-chiffres">
        <h2>Tes chiffres pour la maison</h2>
        <div className="pp-grid">
          <Percent label="Taux d'intérêt" value={m.rate} max={25} onChange={(rate) => rate !== null && up({ rate })} hint={m.rate === DEFAULT_MORTGAGE.rate ? RATE_NOTE : undefined} />
          <Amount label="Ta mise de fonds" value={m.downCents} placeholder="Le minimum" onChange={(downCents) => up({ downCents })} />
          <Amount label="Tes dettes, par mois" value={m.debtsCents} placeholder="Auto, cartes, prêts" onChange={(debtsCents) => up({ debtsCents })} />
          <label className="sb-field">
            <span>Durée du prêt</span>
            <select className="admin-input" value={m.years} onChange={(e) => up({ years: Number(e.target.value) })}>
              {[...new Set([10, 15, 20, 25, 30, m.years])].sort((a, b) => a - b).map((y) => (
                <option key={y} value={y}>
                  {y} ans
                </option>
              ))}
            </select>
          </label>
          <Percent label="Taxes, en % du prix par année" value={m.taxRate} max={5} onChange={(x) => x !== null && up({ taxRate: x })} hint={m.taxRate === DEFAULT_MORTGAGE.taxRate ? "Hypothèse : regarde la fiche du bien." : undefined} />
          <Amount label="Chauffage, par mois" value={m.heatingCents} onChange={(c) => up({ heatingCents: c ?? 0 })} />
          <Amount label="Frais de condo, par mois" value={m.condoCents || null} placeholder="0" onChange={(c) => up({ condoCents: c ?? 0 })} />
          <Amount label="Revenu d'un coemprunteur, par année" value={m.partnerCents || null} placeholder="0" onChange={(c) => up({ partnerCents: c ?? 0 })} />
          <Amount
            label={`Ton revenu déclaré en ${before}`}
            value={m.declared[before] ?? null}
            placeholder="Ligne 15000"
            onChange={(c) => {
              const declared = { ...m.declared };
              if (c === null) delete declared[before];
              else declared[before] = c;
              up({ declared });
            }}
          />
        </div>
        <label className="pp-text">
          <input type="checkbox" checked={m.firstHome} onChange={(e) => up({ firstHome: e.target.checked })} /> C&apos;est ma première maison, ou une maison neuve (30 ans permis avec moins de 20 % de mise de fonds)
        </label>
        <label className="pp-text">
          <input type="checkbox" checked={m.countDividends} onChange={(e) => up({ countDividends: e.target.checked })} /> La banque compte mes dividendes
        </label>
      </section>

      <details className="mda-card py-rules">
        <summary>Les règles utilisées</summary>
        <div className="pp">
          <ul className="sb-lines">
            <li>
              <span>Mise de fonds minimale : 5 % des premiers 500 000 $, 10 % du reste, 20 % à partir de 1,5 M$. Le bien doit être habité par toi : un immeuble à louer demande plus.</span>
            </li>
            <li>
              <span>Sous 20 % de mise de fonds, une prime d&apos;assurance de 2,8 % à 4 % s&apos;ajoute au prêt.</span>
            </li>
            <li>
              <span>La banque teste ton budget à {percent(Math.max(m.floorRate, m.rate + m.addRate), 2)}, pas à {percent(m.rate, 2)}.</span>
            </li>
            <li>
              <span>Il faut aussi un pointage de crédit d&apos;au moins 600 et la preuve d&apos;où vient ta mise de fonds.</span>
            </li>
          </ul>
          <div className="pp-grid">
            <Percent label="Logement, part du revenu (ABD)" value={m.gds} max={60} onChange={(x) => x !== null && up({ gds: x })} />
            <Percent label="Logement et dettes (ATD)" value={m.tds} max={70} onChange={(x) => x !== null && up({ tds: x })} />
            <Percent label="Taux de test minimum" value={m.floorRate} max={20} onChange={(x) => x !== null && up({ floorRate: x })} />
            <Percent label="Points ajoutés au taux" value={m.addRate} max={10} onChange={(x) => x !== null && up({ addRate: x })} />
            <label className="sb-field">
              <span>Banque et source de la règle</span>
              <input className="admin-input" style={{ minHeight: 44 }} maxLength={80} value={m.lender} placeholder="Ex. conseiller, date de l'appel" onChange={(e) => up({ lender: e.target.value })} />
            </label>
            <label className="sb-field">
              <span>Mois de paie exigés</span>
              <select className="admin-input" value={m.bankMonths ?? ""} onChange={(e) => up({ bankMonths: e.target.value ? Number(e.target.value) : null })}>
                <option value="">Pas encore confirmé</option>
                {[1, 2, 3, 6, 12, 24, 36].map((x) => (
                  <option key={x} value={x}>
                    {x} mois
                  </option>
                ))}
              </select>
              <small>{need === null ? "Demande-le à ta banque." : `Ton délai prudent : le double, ${need} mois.`}</small>
            </label>
          </div>
          <p className="sb-note">
            Règles lues le 25 décembre 2026 :{" "}
            {MORTGAGE_SOURCES.map((s, i) => (
              <span key={s.url}>
                {i ? " ; " : ""}
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.label}
                </a>
              </span>
            ))}
            . Une estimation, jamais une préapprobation : seule la banque décide.
          </p>
        </div>
      </details>
    </>
  );
}
