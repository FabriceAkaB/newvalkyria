"use client";

import "./program-budget.css";

import Link from "next/link";
import { useState } from "react";

import { dollars } from "@/lib/launch-calculator";
import { addBudgets, marginOf, signupsAt, type BudgetKind, type BudgetProgram } from "@/lib/program-budget";
import type { YearSeason } from "@/lib/season-year-repo";

const FILLS = [0.7, 0.8, 1];
const KINDS: [BudgetKind | "tout", string][] = [["soir", "Programmes du soir"], ["camp", "Camps et cliniques de jour"], ["tout", "Tout"]];
/** Un poste acheté pour toute la saison ne se compte pas une 2e fois dans les fiches. */
const replaced = (bulk: YearSeason["bulk"]) => [...(bulk.some((x) => x.key === "trousse" && x.cents) ? ["inclus"] : []), ...(bulk.some((x) => x.key === "pub" && x.cents) ? ["pub"] : []), ...(bulk.some((x) => x.key.startsWith("eq:") && x.cents) ? ["materiel"] : [])];
const pct = (x: number) => `${Math.round(x * 100)} %`;

/** Les budgets de la saison, additionnés d'après les simulations de JP (27 déc. 2026). */
export function ProgramBudget({ season, title, list, bulk, kitCents }: { season: string; title: string; list: BudgetProgram[]; bulk: YearSeason["bulk"]; kitCents: number }) {
  const [kind, setKind] = useState<BudgetKind | "tout">("soir");
  const [fill, setFill] = useState(0.7);
  const [off, setOff] = useState<string[]>([]);
  const shown = list.filter((p) => kind === "tout" || p.kind === kind);
  const on = shown.filter((p) => !off.includes(p.id));
  const rows = addBudgets(on, fill, replaced(bulk));
  const total = rows.reduce((n, r) => n + r.cents, 0);
  const missing = rows.reduce((n, r) => n + r.missing, 0);
  const margins = new Map(shown.map((p) => [p.id, marginOf(p, fill, kitCents)]));
  const signups = on.reduce((n, p) => n + signupsAt(p, fill), 0);
  const sales = on.reduce((n, p) => n + margins.get(p.id)!.salesCents, 0);
  const bulkTotal = bulk.reduce((n, x) => n + (x.cents ?? 0), 0);
  const fiche = (id: string) => `/admin/lancement/simulation?scenario=${id}`;
  return (
    <section className="mda-card pg" id="budgets" aria-labelledby="pg-title">
      <header>
        <h2 className="mda-h2" id="pg-title">Les budgets, {title}</h2>
        <p className="mda-muted">Tout ce que tu as rempli dans tes simulations, additionné.</p>
      </header>
      <div className="pg-top">
        <div className="pg-seg" role="group" aria-label="Quels programmes">{KINDS.map(([k, label]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{label}</button>)}</div>
        <div className="pg-seg" role="group" aria-label="Places remplies">{FILLS.map((f) => <button key={f} type="button" aria-pressed={fill === f} onClick={() => setFill(f)}>{pct(f)}</button>)}</div>
      </div>
      {shown.length ? (
        <>
          <div className="pg-sum">
            <div><span>Budget de ces programmes</span><b>{dollars(total)}</b></div>
            <div><span>Ventes, {signups} inscriptions</span><b>{dollars(sales)}</b></div>
          </div>
          {missing ? <p style={{ color: "var(--adm-warn)" }}>Il manque {missing} montant{missing > 1 ? "s" : ""} de terrain ou de coachs : le vrai budget sera plus haut.</p> : null}
          <div>
            {rows.map((r) => (
              <details key={r.key} className="pg-row">
                <summary><span>{r.label}{r.missing ? <small> {r.missing} à remplir</small> : null}</span><b>{dollars(r.cents)}</b></summary>
                <ul>{r.parts.map((x) => <li key={x.id}><span><Link href={fiche(x.id)}>{x.name}</Link>{x.detail ? <small>{x.detail}</small> : null}</span><b>{x.cents === null ? "—" : dollars(x.cents)}</b></li>)}</ul>
              </details>
            ))}
          </div>
          <div>
            <h3>Programme par programme</h3>
            <p className="mda-muted">Tes règles : 50 % de bénéfice après les charges, et 1 coach pour 6 filles (élite : 3 pour 20){kitCents ? `, trousse comprise pour les programmes du soir (${dollars(kitCents)} par fille, ou le montant de la fiche s'il est plus haut)` : ""}. Décoche un programme pour l&apos;enlever de l&apos;addition.</p>
            <ul className="pg-list">
              {shown.map((p) => {
                const m = margins.get(p.id)!;
                return (
                  <li key={p.id} data-off={off.includes(p.id) || undefined}>
                    <label><input type="checkbox" checked={!off.includes(p.id)} onChange={(e) => setOff(e.target.checked ? off.filter((x) => x !== p.id) : [...off, p.id])} /><span className="sr-only">Compter {p.name}</span></label>
                    <span><Link href={fiche(p.id)}>{p.name}</Link><small>{p.capacity || "?"} places à {p.priceCents ? dollars(p.priceCents) : "prix à fixer"}{p.developing ? ", en simulation" : ""}</small>{m.short ? <small style={{ color: "var(--adm-warn)" }}>{p.coaches?.people} coach{(p.coaches?.people ?? 0) > 1 ? "s" : ""} pour {p.covers} filles, pas {p.capacity} : ajoute un bloc ou des coachs</small> : null}</span>
                    <span className="pg-margin">{m.margin === null ? <small>à remplir</small> : <><b style={{ color: m.ok ? "var(--adm-good)" : m.short ? "var(--adm-warn)" : "var(--adm-bad)" }}>{pct(m.margin)}</b><small>{m.ok ? "respecte 50 %" : m.short ? "coachs manquants" : "sous 50 %"}</small></>}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      ) : <p>Aucun {kind === "camp" ? "camp" : "programme"} rempli pour {title}. <Link href={`/admin/lancement/simulation?saison=${encodeURIComponent(season)}`}>Simuler le premier</Link></p>}
      {bulk.length ? (
        <div>
          <h3>Les achats de toute la saison</h3>
          <p className="mda-muted">Ballons, trousse, livraison et le reste : achetés une fois pour tous les programmes qui comptent dans la saison.</p>
          <ul className="pg-bulk">
            {bulk.map((x) => <li key={x.key}><span>{x.label}{x.missing && x.cents !== null ? <small>{x.missing} prix à trouver</small> : null}</span><b>{x.cents === null ? <small>à remplir</small> : dollars(x.cents)}</b></li>)}
            <li className="pg-total"><span>Total des achats</span><b>{dollars(bulkTotal)}</b></li>
          </ul>
          <p style={{ marginTop: 10 }}><Link href={`/admin/lancement/saison?saison=${encodeURIComponent(season)}#materiel`}>Remplir les ballons et le matériel</Link></p>
        </div>
      ) : null}
    </section>
  );
}

/** Les deux saisons de l'année, poste par poste. */
export function YearBudget({ parts }: { parts: { title: string; href: string; list: BudgetProgram[]; bulk: YearSeason["bulk"] }[] }) {
  const cols = parts.map((p) => ({ ...p, rows: addBudgets(p.list, 0.7, replaced(p.bulk)), buy: p.bulk.reduce((n, x) => n + (x.cents ?? 0), 0) }));
  const keys = [...new Map(cols.flatMap((c) => c.rows).map((r) => [r.key, r.label]))];
  const at = (c: (typeof cols)[number], k: string) => c.rows.find((r) => r.key === k)?.cents ?? 0;
  const line = (label: string, f: (c: (typeof cols)[number]) => number, total = false, empty: (c: (typeof cols)[number]) => boolean = () => false) => <tr key={label} className={total ? "py-total" : undefined}><th scope="row">{label}</th>{cols.map((c) => <td key={c.title}>{empty(c) ? <small>à remplir</small> : dollars(f(c))}</td>)}<td>{dollars(cols.reduce((n, c) => n + f(c), 0))}</td></tr>;
  const missing = cols.reduce((n, c) => n + c.rows.reduce((m, r) => m + r.missing, 0), 0);
  return (
    <section className="mda-card pg" aria-labelledby="yb-title">
      <header>
        <h2 className="mda-h2" id="yb-title">Les budgets de l&apos;année</h2>
        <p className="mda-muted">Tous les programmes que tu as remplis, simulations et camps compris, à 70 % des places.</p>
      </header>
      <div className="py-scroll">
        <table className="py-table">
          <thead><tr><th scope="col"><span className="sr-only">Budget</span></th>{cols.map((c) => <th scope="col" key={c.title}><Link href={`${c.href}#budgets`}>{c.title}</Link></th>)}<th scope="col">L&apos;année</th></tr></thead>
          <tbody>{keys.map(([k, label]) => line(label, (c) => at(c, k), false, (c) => { const r = c.rows.find((x) => x.key === k); return Boolean(r && !r.cents && r.missing); }))}{line("Achats : trousse, ballons, livraison…", (c) => c.buy)}{line("Total", (c) => c.rows.reduce((n, r) => n + r.cents, 0) + c.buy, true)}</tbody>
        </table>
      </div>
      {missing ? <p style={{ color: "var(--adm-warn)" }}>Il manque {missing} montants de terrain ou de coachs : ces totaux vont monter.</p> : null}
    </section>
  );
}
