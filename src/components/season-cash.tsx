"use client";

import { useState } from "react";

import { dollars } from "@/lib/launch-calculator";
import { SEASON_FILLS, type SeasonFill } from "@/lib/season-budget";
import type { LaunchMoney } from "@/lib/season-launch";

/** L'argent de la saison en une seule lecture (JP, 22 déc. 2026 : « l'argent qui va rentrer, mon salaire, ce qui reste
 *  dans la boîte, ça doit être très très clair ») : ce qui rentre, moins ce que ça coûte, moins son salaire = ce qui reste.
 *  Les projets en développement ont leur propre colonne : jamais mêlés au résultat sûr. */

const minus = (c: number) => (c ? `−${dollars(c)}` : dollars(0));
/** Ce que la saison peut verser à JP au maximum, sans rien laisser dans la compagnie. */
const canPay = (m: LaunchMoney) => Math.max(0, m.leftCents + m.jpSalaryCents);

export function SeasonCash({ base, dev, devNames, fill, byFill, signups, devSignups, busy, onSettings }: {
  base: LaunchMoney;
  dev: LaunchMoney | null;
  devNames: string[];
  fill: SeasonFill;
  byFill: { key: SeasonFill; label: string; leftCents: number; devLeftCents: number | null }[];
  signups: number;
  devSignups: number | null;
  busy: boolean;
  onSettings: (x: { jpSalaryCents?: number; fill?: SeasonFill }) => void;
}) {
  const [salary, setSalary] = useState(String(base.jpSalaryCents / 100).replace(".", ","));
  const typed = Math.round(Number(salary.replace(/[\s $]/g, "").replace(",", ".")) * 100);
  const changed = Number.isFinite(typed) && typed >= 0 && typed !== base.jpSalaryCents;
  const cols = dev ? [base, dev] : [base];
  const row = (label: string, f: (m: LaunchMoney) => string, note = "") => (
    <tr>
      <th scope="row">
        {label}
        {note ? <small>{note}</small> : null}
      </th>
      {cols.map((m, i) => (
        <td key={i}>{f(m)}</td>
      ))}
    </tr>
  );
  const short = base.leftCents < 0;
  const full = SEASON_FILLS.find((f) => f.key === fill)!.rate;
  const aim = byFill.find((f) => f.key === "method");
  const aimPay = aim ? Math.max(0, aim.leftCents + base.jpSalaryCents) : null;
  const names = devNames.map((n) => n.match(/\(([^)]+)\)/)?.[1]?.trim() ?? n);
  return (
    <section className="mda-card sc" id="argent-clair">
      <style>{CSS}</style>
      <h2 className="mda-h2">L&apos;argent de la saison</h2>
      <table>
        {dev ? (
          <thead>
            <tr>
              <td />
              <th scope="col">Programmes prévus</th>
              <th scope="col">Avec les projets en développement</th>
            </tr>
          </thead>
        ) : null}
        <tbody>
          {row("Ce qui rentre", (m) => dollars(m.revenueCents), devSignups !== null && dev ? `${signups} inscriptions, ou ${devSignups} avec les projets` : `${signups} inscriptions`)}
          {row("Ce que la saison coûte", (m) => minus(m.costCents), "terrains, coachs, trousses, livraison, pub")}
          {row("Ton salaire", (m) => minus(m.jpSalaryCents))}
          {base.catchUp.totalCents ? row("À rattraper de la dernière saison", (m) => minus(m.catchUp.totalCents)) : null}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">
              Ce qui reste dans la boîte
              <small>avant impôts{base.missing.length ? `, ${base.missing.length} montants encore à trouver` : ""}</small>
            </th>
            {cols.map((m, i) => (
              <td key={i} data-neg={m.leftCents < 0 || undefined}>{dollars(m.leftCents)}</td>
            ))}
          </tr>
        </tfoot>
      </table>
      <p className="sc-say">
        {short
          ? `Avec ${Math.round(full * 100)} % des places remplies, la saison peut te verser ${dollars(canPay(base))} au maximum, pas ${dollars(base.jpSalaryCents)}. Il manque ${dollars(-base.leftCents)}.`
          : `Avec ${Math.round(full * 100)} % des places remplies, ton salaire de ${dollars(base.jpSalaryCents)} est payé et la compagnie garde ${dollars(base.leftCents)}.`}
        {fill === "full" && aimPay !== null && aimPay < base.jpSalaryCents ? ` À 80 %, elle peut te verser ${dollars(aimPay)} au maximum.` : ""}
        {dev ? ` ${names.join(" et ")} : ${dev.leftCents >= base.leftCents ? `${dollars(dev.leftCents - base.leftCents)} de plus si ça marche.` : `${dollars(base.leftCents - dev.leftCents)} de moins, même rempli.`}` : ""}
      </p>
      <div className="sc-set">
        <label className="sl-f">
          <span>Ton salaire pour la saison</span>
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
      </div>
      <div className="sc-fills">
        <h3>Et si c&apos;est moins rempli ?</h3>
        <ul>
          {byFill.map((f) => (
            <li key={f.key} aria-current={f.key === fill || undefined}>
              <span>{f.label}</span>
              <b data-neg={f.leftCents < 0 || undefined}>{dollars(f.leftCents)}</b>
              {f.devLeftCents !== null ? <b data-neg={f.devLeftCents < 0 || undefined}>{dollars(f.devLeftCents)}</b> : null}
            </li>
          ))}
        </ul>
        <small>Ce qui reste dans la boîte, ton salaire déjà payé.</small>
      </div>
    </section>
  );
}

const CSS = `
.admin-shell .sc { display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .sc h2 { margin: 0; }
.admin-shell .sc table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.admin-shell .sc th { text-align: left; font-weight: 500; padding: 10px 0; }
.admin-shell .sc th small { display: block; color: var(--adm-text-3); font-weight: 400; }
.admin-shell .sc td { text-align: right; padding: 10px 0 10px 12px; white-space: nowrap; vertical-align: top; font-weight: 600; }
.admin-shell .sc thead th { text-align: right; font-size: 0.8rem; color: var(--adm-text-2); padding: 0 0 6px 12px; vertical-align: bottom; }
.admin-shell .sc tbody tr, .admin-shell .sc tfoot tr { border-top: 1px solid var(--adm-line); }
.admin-shell .sc tfoot th { font-weight: 700; }
.admin-shell .sc tfoot td { font-size: 1.35rem; font-weight: 700; color: var(--adm-good); }
.admin-shell .sc [data-neg] { color: var(--adm-bad) !important; }
.admin-shell .sc-say { margin: 0; }
.admin-shell .sc-set { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); }
.admin-shell .sc-in { display: flex; align-items: center; gap: 8px; }
.admin-shell .sc-fills h3 { margin: 0 0 4px; font-size: 0.95rem; }
.admin-shell .sc-fills ul { list-style: none; margin: 0 0 6px; padding: 0; }
.admin-shell .sc-fills li { display: grid; grid-template-columns: minmax(0, 1fr) repeat(2, minmax(84px, auto)); gap: 12px; padding: 8px 0; border-top: 1px solid var(--adm-line); font-variant-numeric: tabular-nums; }
.admin-shell .sc-fills li b { text-align: right; }
.admin-shell .sc-fills li[aria-current] span { font-weight: 700; }
@media (max-width: 560px) { .admin-shell .sc td { font-size: 0.9rem; } .admin-shell .sc tfoot td { font-size: 1.05rem; } }
`;
