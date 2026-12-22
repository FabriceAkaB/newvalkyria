"use client";

import { useState } from "react";

import { dollars } from "@/lib/launch-calculator";
import { SEASON_FILLS, type SeasonFill } from "@/lib/season-budget";
import { per100, splitPay } from "@/lib/season-cash";
import type { LaunchMoney, TaxMode } from "@/lib/season-launch";

/** L'argent de la saison, dit comme JP le demande (22 déc. 2026) : combien je me paye, combien il reste dans la boîte,
 *  combien va aux taxes. Les projets en développement se comptent d'une case, jamais en cachette. */

export function SeasonCash({ base, dev, devNames, fill, byFill, signups, devSignups, taxes, onTaxes, busy, onSettings }: {
  base: LaunchMoney;
  dev: LaunchMoney | null;
  devNames: string[];
  fill: SeasonFill;
  byFill: { key: SeasonFill; label: string; leftCents: number; devLeftCents: number | null }[];
  signups: number;
  devSignups: number | null;
  taxes: TaxMode;
  onTaxes: (t: TaxMode) => void;
  busy: boolean;
  onSettings: (x: { jpSalaryCents?: number; fill?: SeasonFill }) => void;
}) {
  const [withDev, setWithDev] = useState(false);
  const [salary, setSalary] = useState(String(base.jpSalaryCents / 100).replace(".", ","));
  const typed = Math.round(Number(salary.replace(/[\s $]/g, "").replace(",", ".")) * 100);
  const changed = Number.isFinite(typed) && typed >= 0 && typed !== base.jpSalaryCents;
  const m = withDev && dev ? dev : base;
  const want = m.jpSalaryCents;
  const { payCents, leftCents } = splitPay(m.leftCents, want);
  const rate = Math.round(SEASON_FILLS.find((f) => f.key === fill)!.rate * 100);
  const names = devNames.map((n) => n.match(/\(([^)]+)\)/)?.[1]?.trim() ?? n);
  const parts = per100(m);

  return (
    <section className="mda-card sc" id="argent-clair">
      <style>{CSS}</style>
      <div>
        <h2>Tu peux te payer</h2>
        <p className="sc-pay">{dollars(payCents)}</p>
        <p className="sc-sub">
          {dollars(Math.round(payCents / 12))} par mois sur un an, si {rate} % des places sont remplies.
          {payCents < want ? ` Tu visais ${dollars(want)} : il manque ${dollars(want - payCents)}.` : ""}
        </p>
      </div>
      <dl className="sc-two">
        <div>
          <dt>Il reste dans la boîte</dt>
          <dd data-neg={leftCents < 0 || undefined}>{dollars(leftCents)}</dd>
          <small>toi déjà payé, avant impôts</small>
        </div>
        <div>
          <dt>TPS et TVQ à mettre de côté</dt>
          <dd>{dollars(m.taxCents)}</dd>
          <small>{taxes === "ajoutees" ? "payées par les parents en plus du prix, jamais ton argent" : "prises dans tes prix, déjà enlevées ici"}</small>
        </div>
      </dl>

      {parts ? (
        <div>
          <h3>Sur chaque 100 $ qui rentre</h3>
          <div className="sc-bar" aria-hidden>
            {parts.map((x) => (x.dollars > 0 ? <span key={x.key} data-k={x.key} style={{ width: `${x.dollars}%` }} /> : null))}
          </div>
          <ul className="sc-parts">
            {parts.map((x) => (
              <li key={x.key}>
                <i data-k={x.key} aria-hidden /> <b>{x.dollars} $</b> {x.label}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div>
        <h3>Et si c&apos;est moins rempli ?</h3>
        <table>
          <thead>
            <tr>
              <th scope="col">Places remplies</th>
              <th scope="col">Tu te payes</th>
              <th scope="col">Il reste</th>
            </tr>
          </thead>
          <tbody>
            {byFill.map((f) => {
              const s = splitPay(withDev && f.devLeftCents !== null ? f.devLeftCents : f.leftCents, want);
              return (
                <tr key={f.key} aria-current={f.key === fill || undefined}>
                  <th scope="row">{Math.round(SEASON_FILLS.find((x) => x.key === f.key)!.rate * 100)} %</th>
                  <td>{dollars(s.payCents)}</td>
                  <td data-neg={s.leftCents < 0 || undefined}>{dollars(s.leftCents)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {dev ? (
        <label className="sc-check">
          <input type="checkbox" checked={withDev} onChange={(e) => setWithDev(e.target.checked)} />
          <span>
            Compter {names.join(" et ")}
            <small>En développement : {dollars(Math.abs(dev.leftCents - base.leftCents))} de {dev.leftCents >= base.leftCents ? "plus" : "moins"} si ça marche.</small>
          </span>
        </label>
      ) : null}

      <details>
        <summary>Voir le calcul et changer mon salaire</summary>
        <table>
          <tbody>
            {(
              [
                [`Ce qui rentre, avant taxes (${withDev && devSignups !== null ? devSignups : signups} inscriptions)`, m.revenueCents, ""],
                ["Ce que la saison coûte", m.costCents, "−"],
                ...(m.taxOutCents ? [["TPS et TVQ comprises dans tes prix", m.taxOutCents, "−"]] : []),
                ["Ton salaire", want, "−"],
                ...(m.catchUp.totalCents ? [["À rattraper de la dernière saison", m.catchUp.totalCents, "−"]] : [])
              ] as [string, number, string][]
            ).map(([label, cents, sign]) => (
              <tr key={label}>
                <th scope="row">{m.taxOutCents ? label.replace(", avant taxes", "") : label}</th>
                <td>{cents ? sign : ""}{dollars(cents)}</td>
              </tr>
            ))}
            <tr className="sc-total">
              <th scope="row">{m.leftCents < 0 ? "Il manque" : "Il reste"}</th>
              <td data-neg={m.leftCents < 0 || undefined}>{dollars(Math.abs(m.leftCents))}</td>
            </tr>
          </tbody>
        </table>
        <div className="sc-set">
          <label className="sl-f">
            <span>Le salaire que tu vises</span>
            <span className="sc-in">
              <input className="admin-input" inputMode="decimal" value={salary} onChange={(e) => setSalary(e.target.value)} />$
              {changed ? (
                <button type="button" className="admin-btn-primary" disabled={busy} onClick={() => onSettings({ jpSalaryCents: typed })}>
                  Enregistrer
                </button>
              ) : null}
            </span>
          </label>
          <label className="sl-f">
            <span>Places remplies</span>
            <select className="admin-input" value={fill} disabled={busy} onChange={(e) => onSettings({ fill: e.target.value as SeasonFill })}>
              {SEASON_FILLS.map((f) => (
                <option key={f.key} value={f.key}>{f.label}</option>
              ))}
            </select>
          </label>
          <label className="sl-f">
            <span>TPS et TVQ</span>
            <select className="admin-input" value={taxes} onChange={(e) => onTaxes(e.target.value as TaxMode)}>
              <option value="ajoutees">Les parents les paient en plus</option>
              <option value="comprises">Déjà dans mes prix</option>
            </select>
          </label>
        </div>
      </details>
    </section>
  );
}

const CSS = `
.admin-shell .sc { display: grid; gap: 24px; grid-template-columns: minmax(0, 1fr); font-variant-numeric: tabular-nums; }
.admin-shell .sc h2 { margin: 0; font-size: 1rem; font-weight: 600; }
.admin-shell .sc h3 { margin: 0 0 8px; font-size: 0.95rem; font-weight: 600; }
.admin-shell .sc small { display: block; color: var(--adm-text-3); font-weight: 400; }
.admin-shell .sc-pay { margin: 0; font-size: clamp(2.4rem, 9vw, 3.4rem); line-height: 1.15; font-weight: 700; letter-spacing: -0.02em; }
.admin-shell .sc-sub { margin: 4px 0 0; color: var(--adm-text-2); }
.admin-shell .sc-two { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr)); margin: 0; }
.admin-shell .sc-two dd { margin: 0; font-size: 1.5rem; font-weight: 700; }
.admin-shell .sc [data-neg] { color: var(--adm-bad); }
.admin-shell .sc-bar { display: flex; gap: 2px; height: 14px; border-radius: 7px; overflow: hidden; }
.admin-shell .sc [data-k="cout"] { background: var(--adm-text-3); }
.admin-shell .sc [data-k="toi"] { background: var(--adm-accent); }
.admin-shell .sc [data-k="avant"] { background: var(--adm-warn); }
.admin-shell .sc [data-k="taxes"] { background: var(--adm-border); }
.admin-shell .sc [data-k="reste"] { background: var(--adm-good); }
.admin-shell .sc-parts { list-style: none; display: flex; flex-wrap: wrap; gap: 6px 18px; margin: 10px 0 0; padding: 0; }
.admin-shell .sc-parts i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; }
.admin-shell .sc table { width: 100%; border-collapse: collapse; }
.admin-shell .sc th { text-align: left; font-weight: 400; padding: 10px 0; }
.admin-shell .sc thead th { font-size: 0.82rem; color: var(--adm-text-3); padding: 0 0 6px; }
.admin-shell .sc td, .admin-shell .sc thead th + th { text-align: right; }
.admin-shell .sc td { padding: 10px 0 10px 12px; white-space: nowrap; font-weight: 600; }
.admin-shell .sc tbody tr { border-top: 1px solid var(--adm-line); }
.admin-shell .sc tr[aria-current] th, .admin-shell .sc-total th { font-weight: 700; }
.admin-shell .sc-check { display: flex; gap: 12px; align-items: flex-start; cursor: pointer; }
.admin-shell .sc-check input { width: 22px; height: 22px; flex-shrink: 0; margin: 0; }
.admin-shell .sc summary { min-height: 44px; display: flex; align-items: center; cursor: pointer; font-weight: 600; }
.admin-shell .sc-set { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); margin-top: 16px; }
.admin-shell .sc-in { display: flex; align-items: center; gap: 8px; }
`;
