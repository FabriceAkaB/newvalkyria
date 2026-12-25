"use client";

import { Lock, LockOpen, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Amount, cash, monthName, MonthSelect } from "@/components/pay-ui";
import { dollars } from "@/lib/launch-calculator";
import { addMonths } from "@/lib/launch-cash";
import { askedOf, dividendForGoal, isNet, netFor, setMonths, solveTarget, stateOf, toggleLock, type MonthState, type PayRow, type Rebalance } from "@/lib/pay-plan";
import type { PayScenario } from "@/lib/pay-store";
import { sum } from "@/lib/payroll-tax";
import { monthsOf, type Dividend, type PayMode, type SalaryPlan } from "@/lib/salary-18";
import type { SalaryView } from "@/lib/salary-season";
import { parametersFor } from "@/lib/tax-parameters";

/** Mon plan : l'objectif, puis chaque mois. Rien ne change un autre mois sans que JP le demande. */

const MODES: [PayMode, string, string][] = [
  ["net", "Net dans mes poches", "Ce qui te reste après tous tes impôts, une fois ta déclaration faite."],
  ["paie", "Net déposé sur ma paie", "Le montant du dépôt. L'impôt retenu peut être trop haut ou trop bas : le reste se règle au printemps."],
  ["brut", "Salaire brut", "Avant tes impôts et tes cotisations."],
  ["budget", "Budget de l'académie", "Tout ce que l'académie dépense pour ta paie, charges comprises."],
  ["auto", "Le plus possible", "Le site te donne tout ce que l'académie peut payer, mois après mois. Tes montants sont gardés : ils reviennent quand tu changes de choix."]
];
const STATE: Record<MonthState, string> = { verse: "Versée", "non-verse": "Pas versée", verrouille: "Verrouillé", modifie: "Changé par toi", plan: "Prévu" };
const fixed = (s: MonthState) => s === "verse" || s === "non-verse";

export function PayPlanner({ plan, view, scenario, count, today, onPlan, onName, onDuplicate, onDelete, onOpen }: { plan: SalaryPlan; view: SalaryView; scenario: PayScenario; count: number; today: string; onPlan: (p: SalaryPlan) => void; onName: (n: string) => void; onDuplicate: () => void; onDelete: () => void; onOpen: (month: string) => void }) {
  const { ctx } = view;
  const [picked, setPicked] = useState<string[]>([]);
  const [bulk, setBulk] = useState<number | null>(null);
  const [edited, setEdited] = useState(false);
  const [preview, setPreview] = useState<Rebalance | null>(null);
  const [asking, setAsking] = useState<null | "scenario" | string>(null);
  const [name, setName] = useState(scenario.name);
  const [seen, setSeen] = useState(scenario.id);
  if (seen !== scenario.id) {
    setSeen(scenario.id);
    setName(scenario.name);
    setPreview(null);
    setPicked([]);
  }
  const apply = (p: SalaryPlan) => (setPreview(null), onPlan(p));
  const auto = plan.mode === "auto";
  const n = ctx.months.length;
  const from = ctx.months[0];
  const to = ctx.months[n - 1];
  const asked = askedOf(plan, ctx);
  const goal = view.goalCents;
  const total = sum(view.want.rows, (r) => netFor(plan.mode, r));
  const gap = goal === null ? 0 : goal - total;
  const free = auto ? [] : ctx.months.filter((m) => !fixed(stateOf(plan, ctx, m)) && !plan.locked.includes(m));
  const list = picked.filter((m) => free.includes(m));
  const can = new Map(view.can.rows.map((r) => [r.month, r]));
  const starts = monthsOf(addMonths(today.slice(0, 7), 1), addMonths(today.slice(0, 7), 24));
  // Raccourcir efface les montants des mois retirés : on demande avant.
  const period = (nextFrom: string, nextTo: string, sure = false) => {
    const keep = (m: string) => m >= nextFrom && m <= nextTo;
    const lost = [...new Set([...Object.keys(plan.months), ...Object.keys(plan.dividends)])].filter((m) => ctx.months.includes(m) && !keep(m));
    if (ctx.paid.some((x) => !keep(x.month))) return setAsking("Un mois déjà payé doit rester dans le plan.");
    if (lost.length && !sure) return setAsking(`periode:${nextFrom}:${nextTo}:${lost.length}`);
    setAsking(null);
    const only = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([m]) => !lost.includes(m)));
    apply({ ...plan, from: nextFrom, payTo: nextTo, months: only(plan.months), dividends: only(plan.dividends), locked: plan.locked.filter((m) => !lost.includes(m)) });
  };
  const [, pFrom, pTo, pLost] = asking?.startsWith("periode:") ? asking.split(":") : [];

  return (
    <div className="pp">
      <section className="mda-card pp">
        <h2>Qu&apos;est-ce que tu écris ?</h2>
        <div className="sb-mode" role="group" aria-label="Sorte de montant">
          {MODES.map(([k, label]) => (
            <button key={k} type="button" aria-pressed={plan.mode === k} onClick={() => apply({ ...plan, mode: k })}>
              {label}
            </button>
          ))}
        </div>
        <p>{MODES.find(([k]) => k === plan.mode)![2]}</p>
        <div className="pp-grid">
          {auto ? null : (
            <>
              <Amount label={isNet(plan.mode) ? "Objectif net, au total" : "Objectif net, au total (facultatif)"} value={goal} placeholder="Ex. 144 000" onChange={(c) => apply({ ...plan, goalCents: c })} />
              <Amount label="Montant par mois" value={plan.monthlyCents} placeholder="Ex. 8 000" onChange={(c) => apply({ ...plan, monthlyCents: c, extraCents: 0 })} />
            </>
          )}
          <MonthSelect label="Premier mois" value={from} months={[...new Set([...starts, from])].sort()} onChange={(m) => period(m, addMonths(m, n - 1))} />
          <label className="sb-field">
            <span>Durée</span>
            <select className="admin-input" value={n} onChange={(e) => period(from, addMonths(from, Number(e.target.value) - 1))}>
              {Array.from({ length: 60 }, (_, i) => i + 1).map((x) => (
                <option key={x} value={x}>
                  {x} mois, jusqu&apos;en {monthName(addMonths(from, x - 1))}
                </option>
              ))}
            </select>
          </label>
        </div>
        {asking && asking !== "scenario" ? (
          <div className="pp-row" role="alert">
            {pFrom ? (
              <>
                <p>Ça retire {pLost} mois où tu as écrit un montant.</p>
                <button type="button" className="admin-btn-primary" onClick={() => period(pFrom, pTo, true)}>
                  Retirer ces mois
                </button>
                <button type="button" className="admin-btn-ghost" onClick={() => setAsking(null)}>
                  Garder
                </button>
              </>
            ) : (
              <p data-bad>{asking}</p>
            )}
          </div>
        ) : null}
        {goal !== null && !auto ? (
          <div className="pp">
            <p>
              Ton plan donne <b>{cash(total)}</b> net sur <b>{cash(goal)}</b>. {gap > 0 ? <span data-bad>Il manque {cash(gap)}.</span> : gap < 0 ? `C'est ${cash(-gap)} de plus que ton objectif.` : "C'est exactement ton objectif."}
            </p>
            {gap ? (
              <div className="pp-row">
                <button type="button" className="admin-btn-primary" onClick={() => setPreview(solveTarget(plan, ctx, goal, edited))}>
                  Répartir l&apos;écart sur les autres mois
                </button>
                <label className="pp-text">
                  <input type="checkbox" checked={edited} onChange={(e) => (setEdited(e.target.checked), setPreview(null))} /> Changer aussi les mois que j&apos;ai modifiés
                </label>
              </div>
            ) : null}
            {preview ? (
              preview.problem ? (
                <p data-bad role="alert">
                  {preview.problem}
                </p>
              ) : (
                <div className="mda-card pp" role="region" aria-label="Aperçu avant d'appliquer">
                  <p>
                    <b>
                      {preview.changes.length} mois {preview.changes.length > 1 ? "changeront" : "changera"}
                    </b>
                    {preview.changes.length ? ` : de ${cash(preview.changes[0].before)} à ${cash(preview.changes[0].after)} par mois${preview.changes.at(-1)!.after !== preview.changes[0].after ? `, ${cash(preview.changes.at(-1)!.after)} en ${monthName(preview.changes.at(-1)!.month)}` : ""}. Les mois payés et verrouillés ne bougent pas.` : "."}
                  </p>
                  <div className="pp-row">
                    <button type="button" className="admin-btn-primary" onClick={() => apply(preview.plan)}>
                      Appliquer
                    </button>
                    <button type="button" className="admin-btn-ghost" onClick={() => setPreview(null)}>
                      Laisser comme c&apos;est
                    </button>
                  </div>
                </div>
              )
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="mda-card pp">
        <h2>Mois par mois</h2>
        <div className="pp-row">
          <Amount bare label="Montant pour les mois cochés" value={bulk} placeholder={list.length ? "Montant" : "Coche des mois"} onChange={setBulk} />
          <button type="button" className="admin-btn-primary" disabled={!list.length || bulk === null} onClick={() => apply(setMonths(plan, ctx, list, bulk))}>
            Mettre dans {list.length || "les"} mois
          </button>
          <button type="button" className="admin-btn-ghost" disabled={!list.length} onClick={() => apply(setMonths(plan, ctx, list, null))}>
            Remettre au plan
          </button>
        </div>
        <div className="pp-table">
          <table>
            <thead>
              <tr>
                <th scope="col">
                  <label className="pp-check">
                    <input type="checkbox" aria-label="Cocher tous les mois libres" checked={free.length > 0 && list.length === free.length} onChange={(e) => setPicked(e.target.checked ? free : [])} />
                  </label>
                </th>
                <th scope="col" style={{ textAlign: "left" }}>
                  Mois
                </th>
                <th scope="col">Je veux</th>
                <th scope="col">Brut</th>
                <th scope="col">Déposé</th>
                <th scope="col">Net final</th>
                <th scope="col">Coût académie</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {view.want.rows.map((r, i) => {
                const st = stateOf(plan, ctx, r.month);
                const off = auto || fixed(st) || st === "verrouille";
                const real = can.get(r.month)!;
                const short = real.line.grossCents + real.dividendCents < r.line.grossCents + r.dividendCents;
                return (
                  <tr key={r.month} data-picked={list.includes(r.month) || undefined}>
                    <td>
                      <label className="pp-check">
                        <input type="checkbox" aria-label={`Cocher ${monthName(r.month)}`} disabled={off} checked={list.includes(r.month)} onChange={(e) => setPicked(e.target.checked ? [...list, r.month] : list.filter((m) => m !== r.month))} />
                      </label>
                    </td>
                    <th scope="row" style={{ textAlign: "left" }}>
                      {monthName(r.month)}
                      <small data-bad={st === "non-verse" || undefined}>{STATE[st]}</small>
                    </th>
                    <td>
                      {off ? <b>{st === "verse" ? cash(r.depositCents) : asked[i] === null ? "auto" : cash(asked[i]!)}</b> : <Amount bare label={`Montant voulu, ${monthName(r.month)}`} value={plan.months[r.month] ?? null} placeholder={asked[i] === null ? "auto" : (asked[i]! / 100).toLocaleString("fr-CA")} onChange={(c) => apply(setMonths(plan, ctx, [r.month], c))} />}
                    </td>
                    <td>{cash(r.line.grossCents)}</td>
                    <td>{cash(r.depositCents)}</td>
                    <td>
                      <b>{cash(r.netCents)}</b>
                      {short ? <small data-bad>possible : {dollars(real.netCents)}</small> : null}
                    </td>
                    <td>{dollars(r.costCents)}</td>
                    <td>
                      <button type="button" className="pp-icon" aria-label={`Détail de ${monthName(r.month)}`} title="Détail" onClick={() => onOpen(r.month)}>
                        <SlidersHorizontal size={16} aria-hidden />
                      </button>
                      <button type="button" className="pp-icon" aria-pressed={st === "verrouille"} disabled={auto || fixed(st)} aria-label={`${st === "verrouille" ? "Déverrouiller" : "Verrouiller"} ${monthName(r.month)}`} title={st === "verrouille" ? "Déverrouiller" : "Verrouiller"} onClick={() => apply(toggleLock(plan, ctx, r.month))}>
                        {st === "verrouille" ? <Lock size={16} aria-hidden /> : <LockOpen size={16} aria-hidden />}
                      </button>
                      <button type="button" className="pp-icon" disabled={st !== "modifie"} aria-label={`Remettre ${monthName(r.month)} au plan`} title="Remettre au plan" onClick={() => apply(setMonths(plan, ctx, [r.month], null))}>
                        <RotateCcw size={16} aria-hidden />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="sb-note">Changer un mois laisse les autres montants voulus tels quels. Le brut des autres mois de la même année peut bouger un peu : ton taux d&apos;impôt dépend du total de l&apos;année.</p>
      </section>

      <Dividends list={view.dividends} months={ctx.months} tax={plan.companyTax} auto={auto} goal={goal !== null && gap > 0 ? (m) => dividendForGoal(plan, ctx, m, goal) : null} onTax={(companyTax) => apply({ ...plan, companyTax })} onChange={(month, c) => {
        const dividends = { ...plan.dividends };
        if (c) dividends[month] = c;
        else delete dividends[month];
        apply({ ...plan, dividends });
      }} />

      <section className="mda-card pp">
        <h2>Ce scénario</h2>
        <div className="pp-row">
          <label className="sb-field" style={{ flex: "1 1 220px" }}>
            <span>Nom</span>
            <input className="admin-input" style={{ minHeight: 44 }} maxLength={60} value={name} onChange={(e) => (setName(e.target.value), e.target.value.trim() && onName(e.target.value))} />
          </label>
          <button type="button" className="admin-btn-ghost" style={{ alignSelf: "end" }} onClick={onDuplicate}>
            Faire une copie pour essayer autre chose
          </button>
          {count > 1 ? (
            asking === "scenario" ? (
              <>
                <button type="button" className="admin-btn-primary" style={{ alignSelf: "end" }} onClick={() => (setAsking(null), onDelete())}>
                  Oui, supprimer « {scenario.name} »
                </button>
                <button type="button" className="admin-btn-ghost" style={{ alignSelf: "end" }} onClick={() => setAsking(null)}>
                  Garder
                </button>
              </>
            ) : (
              <button type="button" className="admin-btn-ghost" style={{ alignSelf: "end" }} onClick={() => setAsking("scenario")}>
                Supprimer
              </button>
            )
          ) : null}
        </div>
      </section>
    </div>
  );
}

/** Tout sur un mois : d'où vient chaque dollar, et ce qu'on peut en faire. */
export function MonthDetail({ month, view, plan, onPlan, onClose }: { month: string; view: SalaryView; plan: SalaryPlan; onPlan: (p: SalaryPlan) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const { ctx } = view;
  const i = ctx.months.indexOf(month);
  const r = view.want.rows[i];
  const real = view.can.rows[i];
  if (!r || !real) return null;
  const st = stateOf(plan, ctx, month);
  const now = askedOf(plan, ctx)[i];
  const later = ctx.months.slice(i);
  const { estimated, p } = parametersFor(r.year);
  const upTo = view.want.rows.slice(0, i + 1);
  const goal = view.goalCents === null ? null : Math.round((view.goalCents * (i + 1)) / ctx.months.length);
  const L = ({ label, value, bold }: { label: string; value: number; bold?: boolean }) => (value || bold ? row(label, value, bold) : null);
  return (
    <dialog ref={ref} className="pd" aria-labelledby="pd-title" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div>
        <div className="pr-title">
          <h2 id="pd-title">{monthName(month)}</h2>
          <button type="button" className="pp-icon" aria-label="Fermer" onClick={() => ref.current?.close()}>
            <X size={18} aria-hidden />
          </button>
        </div>
        <p>
          <span className="pr-badge">{STATE[st]}</span> {st === "verse" ? "Une vraie paie, notée avec sa preuve." : "Simulation, rien n'est payé."}
        </p>
        <Part title="Ta paie" r={r} L={L} />
        <div>
          <h3>Ce que l&apos;académie dépense</h3>
          <dl>
            {L({ label: "Salaire brut", value: r.line.grossCents })}
            {L({ label: "RRQ, part de l'académie", value: r.line.employer.rrqCents })}
            {L({ label: "RQAP, part de l'académie", value: r.line.employer.rqapCents })}
            {L({ label: "Assurance-emploi, part de l'académie", value: r.line.employer.eiCents })}
            {L({ label: "Fonds des services de santé", value: r.line.employer.healthCents })}
            {L({ label: "Normes du travail", value: r.line.employer.standardsCents })}
            {L({ label: "CNESST", value: r.line.employer.cnesstCents })}
            {L({ label: "Dividende", value: r.dividendCents })}
            {L({ label: "Impôt de la compagnie sur ce dividende", value: r.companyTaxCents })}
            {L({ label: "Coût total", value: r.costCents, bold: true })}
          </dl>
        </div>
        <div>
          <h3>Depuis le début du plan</h3>
          <dl>
            {row("Net accumulé", sum(upTo, (x) => netFor(plan.mode, x)), true)}
            {goal === null ? null : row("Objectif à cette date", goal)}
            {real.netCents < r.netCents ? row("Net possible ce mois-ci, selon l'argent de l'académie", real.netCents) : null}
          </dl>
        </div>
        <p className="sb-note">
          {estimated ? `Le barème de ${r.year} n'est pas publié : estimation avec celui de ${p.year}.` : `Barème officiel de ${p.year}.`} L&apos;impôt final de l&apos;année est réparti entre les mois selon leur brut.
        </p>
        {fixed(st) || plan.mode === "auto" ? null : (
          <div className="pp-row">
            <button type="button" className="admin-btn-ghost" onClick={() => onPlan(toggleLock(plan, ctx, month))}>
              {st === "verrouille" ? "Déverrouiller" : "Verrouiller ce mois"}
            </button>
            {now === null ? null : (
              <button type="button" className="admin-btn-ghost" onClick={() => onPlan(setMonths(plan, ctx, later, now))}>
                Mettre {cash(now)} à partir de ce mois
              </button>
            )}
            <button type="button" className="admin-btn-ghost" onClick={() => onPlan(setMonths(plan, ctx, [month], 0))}>
              Rien ce mois-ci
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
const row = (label: string, value: number, bold?: boolean) => (
  <div key={label}>
    <dt>{bold ? <b>{label}</b> : label}</dt>
    <dd>{bold ? <b>{cash(value)}</b> : cash(value)}</dd>
  </div>
);
function Part({ title, r, L }: { title: string; r: PayRow; L: (x: { label: string; value: number; bold?: boolean }) => React.ReactNode }) {
  const settled = r.salaryNetCents - r.depositCents;
  return (
    <div>
      <h3>{title}</h3>
      <dl>
        {L({ label: "Salaire brut", value: r.line.grossCents })}
        {L({ label: "Impôt du Québec retenu", value: -r.line.quebecCents })}
        {L({ label: "Impôt fédéral retenu", value: -r.line.federalCents })}
        {L({ label: "RRQ", value: -r.line.rrqCents - r.line.rrq2Cents })}
        {L({ label: "RQAP", value: -r.line.rqapCents })}
        {L({ label: "Assurance-emploi", value: -r.line.eiCents })}
        {L({ label: "Déposé dans ton compte", value: r.depositCents, bold: true })}
        {L({ label: settled >= 0 ? "Remboursement d'impôt prévu" : "Impôt à payer au printemps", value: settled })}
        {L({ label: "Dividende", value: r.dividendCents })}
        {L({ label: "Impôt sur le dividende, à mettre de côté", value: -r.dividendTaxCents })}
        {L({ label: "Dans tes poches, au final", value: r.netCents, bold: true })}
      </dl>
    </div>
  );
}

/** Dividendes : un gros montant d'un coup, avec ce qui reste une fois tous les salaires payés. */
function Dividends({ list, months, tax, auto, goal, onTax, onChange }: { list: Dividend[]; months: string[]; tax: number | null; auto: boolean; goal: ((month: string) => number) | null; onTax: (t: number | null) => void; onChange: (month: string, cents: number | null) => void }) {
  const [other, setOther] = useState("");
  const rest = months.filter((m) => !list.some((d) => d.month === m));
  return (
    <section className="mda-card sb-div" id="dividendes">
      <h2>Dividendes</h2>
      <p>Il se paie avec le profit qui reste après tes salaires, à la fin de l&apos;année ou quand tu veux.{auto ? " En ce moment, le site te donne déjà tout en salaire : écris un montant par mois plus haut pour garder de l'argent pour un dividende." : ""}</p>
      <table>
        <thead>
          <tr>
            <th scope="col">Quand</th>
            <th scope="col">Je veux</th>
            <th scope="col">Je peux prendre</th>
            <th scope="col">Je me verse</th>
          </tr>
        </thead>
        <tbody>
          {list.map((d) => (
            <tr key={d.month}>
              <th scope="row">
                {monthName(d.month)}
                <small>{d.month.endsWith("-12") ? "fin de l'année" : d.month === months[months.length - 1] ? "fin du plan" : "choisi par toi"}</small>
              </th>
              <td>
                <Amount bare label={`Dividende voulu, ${monthName(d.month)}`} value={d.askedCents || null} placeholder="0" onChange={(c) => onChange(d.month, c)} />
              </td>
              <td>{dollars(d.maxCents)}</td>
              <td>
                <b>{dollars(d.payCents)}</b>
                {d.missingCents ? <small data-bad>manque {dollars(d.missingCents)}</small> : null}
                {goal ? (
                  <button type="button" className="pr-link" onClick={() => onChange(d.month, goal(d.month))}>
                    Compléter l&apos;objectif
                  </button>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="sb-nums">
        <label className="sb-field">
          <span>Ajouter un autre mois</span>
          <select className="admin-input" value={other} onChange={(e) => (setOther(""), e.target.value && onChange(e.target.value, 100_000))}>
            <option value="">Choisir…</option>
            {rest.map((m) => (
              <option key={m} value={m}>
                {monthName(m)}
              </option>
            ))}
          </select>
        </label>
        <label className="sb-field">
          <span>Impôt de la compagnie</span>
          <select className="admin-input" value={tax === null ? "" : String(tax)} onChange={(e) => onTax(e.target.value === "" ? null : Number(e.target.value))}>
            <option value="">Pas encore compté</option>
            <option value="0.112">11,2 %</option>
            <option value="0.205">20,5 %</option>
          </select>
        </label>
      </div>
      <p className="sb-note">Un dividende se paie après l&apos;impôt de la compagnie : au Québec en 2027, 11,2 % si tes employés font 5 500 heures payées ou plus dans l&apos;année, 20,5 % à 5 000 heures ou moins, entre les deux sinon. Demande le bon taux à ton comptable{tax === null ? ". Sans lui, les montants ci-dessus sont trop hauts" : ""}.</p>
    </section>
  );
}
