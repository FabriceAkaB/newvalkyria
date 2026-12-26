"use client";

import "./pay-of-year.css";

import Link from "next/link";
import { useMemo, useState } from "react";

import { Amount, cash, monthName } from "@/components/pay-ui";
import { safeFetch } from "@/lib/admin-post";
import { dollars } from "@/lib/launch-calculator";
import { coverYear, fillForYear, payOfYear, seasonResults, seasonsOfYear, setYearPay, simulationsFor, storeYearPay, yearHypothesis, type YearUnit } from "@/lib/pay-by-year";
import { activeOf, type PayStore } from "@/lib/pay-store";
import { computeSalary, programsOf, type SalaryInput } from "@/lib/salary-season";
import { seasonTitle } from "@/lib/season-title";

const FILLS = [0.7, 0.8, 1];
const UNIT: Record<YearUnit, string> = { net: "net", brut: "brut" };
const short = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("fr-CA", { month: "short", timeZone: "UTC" });

/** Le résumé des deux saisons d'une année et la paie de JP du 1er janvier au 31 décembre (JP, 26 déc. 2026). Même calcul que Ma paie. */
export function PayOfYear({ input, year }: { input: SalaryInput & { store: PayStore }; year: number }) {
  const [store, setStore] = useState(input.store);
  const saved = useMemo(() => coverYear(input, activeOf(store).plan, year), [input, store, year]);
  const [fill, setFill] = useState(0.7);
  const sims = useMemo(() => simulationsFor(input, year), [input, year]);
  const [all, setAll] = useState(false);
  const [unit, setUnit] = useState<YearUnit>(activeOf(input.store).plan.mode === "brut" ? "brut" : "net");
  /** Montant écrit, pas encore gardé ; null = le plan tel quel. `empty` : JP efface la case pour en écrire un autre. */
  const [asked, setAsked] = useState<number | null>(null);
  const [empty, setEmpty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const h = useMemo(() => yearHypothesis(input, fill, all), [input, fill, all]);
  const before = useMemo(() => computeSalary(input, saved, h), [input, saved, h]);
  const target = useMemo(() => (asked === null ? { plan: saved, problem: null } : setYearPay(saved, before.ctx, year, asked, unit)), [asked, saved, before, year, unit]);
  const view = useMemo(() => (target.plan === saved ? before : computeSalary(input, target.plan, h)), [input, target, saved, before, h]);
  const pay = useMemo(() => payOfYear(view, target.plan, year), [view, target, year]);
  const seasons = seasonResults(view, year);
  const need = useMemo(() => (pay.missingNet >= 100 ? fillForYear(input, target.plan, year, all) : null), [pay.missingNet, input, target, year, all]);

  const want = asked ?? pay.want[unit];
  const can = pay.can[unit];
  const short$ = Math.max(0, pay.want[unit] - can);
  const ok = !pay.auto && short$ < 100;
  // Toujours les deux : sans les paris, et avec.
  const other = useMemo(() => (sims.length ? payOfYear(computeSalary(input, target.plan, yearHypothesis(input, fill, !all)), target.plan, year).can : null), [sims.length, input, target, fill, all, year]);
  const missing = useMemo(() => {
    const extra = new Set(all ? sims.map((x) => x.id) : []);
    const own = input.packs.filter((x) => seasonsOfYear(year).includes(x.season));
    const used = own.flatMap((x) => { const on = new Set(programsOf(x).filter((y) => y.counted || extra.has(y.id)).map((y) => y.id)); return x.list.filter((y) => on.has(y.id)); });
    return used.filter((x) => x.results.provisional).length;
  }, [all, sims, input, year]);
  const top = Math.max(1, ...pay.months.map((m) => Math.max(m.wantCents, m.canCents)));
  const spill = `${year + 1}-01`;
  const winter = seasons[1];
  const total = (f: (s: (typeof seasons)[number]) => number) => seasons.reduce((n, x) => n + f(x), 0);

  async function keep() {
    const next = storeYearPay(store, target.plan, view.ctx);
    if (!next) return setMsg({ ok: false, text: "Ma paie a déjà 12 plans : enlèves-en un d'abord." });
    setBusy(true);
    setMsg(null);
    const res = await safeFetch("/api/admin/lancement-salaire", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "save", store: next }) });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg({ ok: false, text: json.error ?? "Pas enregistré. Réessaie." });
    setStore({ ...next, rev: json.rev });
    setAsked(null);
    setMsg({ ok: true, text: `Gardé. Ta paie de ${year} est dans Ma paie.` });
  }

  return (
    <>
      <section className="mda-card py" aria-labelledby="py-seasons">
        <h2 className="mda-h2" id="py-seasons">Tes deux saisons, en résumé</h2>
        <div className="py-controls">
          <div role="group" aria-label="Places remplies">
            <span>Places remplies</span>
            <div className="py-seg">{FILLS.map((f) => <button key={f} type="button" aria-pressed={fill === f} onClick={() => setFill(f)}>{Math.round(f * 100)} %</button>)}</div>
          </div>
          {sims.length ? <label className="py-check"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Compter aussi les {sims.length} projets encore en simulation</label> : null}
        </div>
        <div className="py-scroll">
          <table className="py-table">
            <thead><tr><th scope="col"><span className="sr-only">Ligne</span></th>{seasons.map((x) => <th scope="col" key={x.season}>{seasonTitle(x.season)}</th>)}<th scope="col">Les deux</th></tr></thead>
            <tbody>
              {([["Ce qui rentre", (x) => x.inCents], ["Terrains", (x) => -x.fieldCents], ["Coachs", (x) => -x.coachCents], ["Autres coûts et taxes", (x) => -x.otherCents]] as [string, (x: (typeof seasons)[number]) => number][]).map(([label, f]) => (
                <tr key={label}><th scope="row">{label}</th>{seasons.map((x) => <td key={x.season}>{x.source === "vide" ? "—" : dollars(f(x))}</td>)}<td>{dollars(total(f))}</td></tr>
              ))}
              <tr className="py-total"><th scope="row">Reste avant ta paie</th>{seasons.map((x) => <td key={x.season} data-bad={x.leftCents < 0 || undefined}>{x.source === "vide" ? "—" : dollars(x.leftCents)}</td>)}<td data-bad={total((x) => x.leftCents) < 0 || undefined}>{dollars(total((x) => x.leftCents))}</td></tr>
            </tbody>
          </table>
        </div>
        {seasons.filter((x) => x.source !== "lancement").map((x) => <p key={x.season} className="mda-muted">{seasonTitle(x.season)} : {x.source === "vide" ? "aucun chiffre encore. Ajoute ses programmes." : x.source === "ecrit" ? "les chiffres que tu as écrits dans Ma paie." : `estimation, reprise de ${x.from}. Tes vrais programmes la remplacent dès que leurs coûts sont remplis.`}</p>)}
        {missing ? <p style={{ color: "var(--adm-warn)" }}>Attention : il manque encore des coûts dans {missing} programme{missing > 1 ? "s" : ""}. Le vrai résultat sera plus bas.</p> : null}
        <p className="mda-muted">Les factures d&apos;avant ne sont pas dans ce tableau, mais le calcul de ta paie les enlève. Un programme dont les coûts manquent n&apos;est pas compté.</p>
      </section>

      <section className="mda-card py" id="paie" aria-labelledby="py-pay">
        <header>
          <h2 className="mda-h2" id="py-pay">Ta paie de {year}</h2>
          <p className="mda-muted">Du 1er janvier au 31 décembre {year}.</p>
        </header>
        <div className="py-ask">
          <Amount label={`Ce que tu veux pour ${year}`} value={empty || (pay.auto && asked === null) ? null : asked ?? Math.round(want / 100) * 100} placeholder="Ex. 60 000" onChange={(c) => (setMsg(null), setAsked(c), setEmpty(c === null))} />
          <div className="py-seg" role="group" aria-label="Net ou brut">
            {(["net", "brut"] as const).map((u) => <button key={u} type="button" aria-pressed={unit === u} onClick={() => (setUnit(u), setAsked(null), setEmpty(false), setMsg(null))}>{u === "net" ? "Net, dans tes poches" : "Brut, avant impôts"}</button>)}
          </div>
        </div>
        {target.problem ? <p role="alert" style={{ color: "var(--adm-bad)" }}>{target.problem}</p> : (
          <div className="py-answer" data-ok={ok || pay.auto || undefined} aria-live="polite">
            <p className="py-verdict">{pay.auto ? `Le plus possible : ${dollars(can)} ${UNIT[unit]}.` : ok ? `Oui, tu peux te payer ${dollars(can)} ${UNIT[unit]}.` : can > 0 ? `Tu peux te payer ${dollars(can)} ${UNIT[unit]}, pas ${dollars(pay.want[unit])}.` : `Pour l'instant, l'académie ne peut pas te payer en ${year}.`}</p>
            {!pay.auto ? <span className="py-bar" role="img" aria-label={`${dollars(can)} possibles sur ${dollars(pay.want[unit])}`}><i style={{ width: `${pay.want[unit] ? Math.min(100, (can / pay.want[unit]) * 100) : 0}%` }} /></span> : null}
            {!ok && !pay.auto ? <p>Il manque {dollars(short$)}. {need !== null ? (need > fill ? `Il faudrait remplir tes programmes à ${Math.round(need * 100)} %.` : "") : `Même avec ${all ? "tous tes projets pleins" : "tes programmes pleins"}, il manque de l'argent : il faut plus de places, un meilleur prix ou moins de coûts.`}</p> : null}
          </div>
        )}
        {other ? <p>{all ? "Sans" : "Et si"} tes {sims.length} projets en simulation{all ? "" : " ouvrent aussi"} : <b>{dollars(other[unit])} {UNIT[unit]}</b> possibles.</p> : null}
        <dl className="py-facts">
          <div><dt>Dans tes poches</dt><dd>{dollars(pay.can.net)}</dd></div>
          <div><dt>Salaire brut</dt><dd>{dollars(pay.can.brut)}</dd></div>
          <div><dt>Coût pour l&apos;académie</dt><dd>{dollars(pay.sheet?.costCents ?? 0)}</dd></div>
          <div><dt>En banque le 31 décembre</dt><dd style={pay.bankCents !== null && pay.bankCents < 0 ? { color: "var(--adm-bad)" } : undefined}>{pay.bankCents === null ? "—" : dollars(pay.bankCents)}</dd></div>
        </dl>
        <div>
          <h3>Mois par mois, en net</h3>
          <ol className="py-months">
            {pay.months.map((m) => (
              <li key={m.month} title={`${monthName(m.month)} : ${cash(m.canCents)} possible, ${cash(m.wantCents)} voulu`}>
                <span className="py-col" aria-hidden><i data-want style={{ height: `${(m.wantCents / top) * 100}%` }} /><i style={{ height: `${(m.canCents / top) * 100}%` }} /></span>
                <b>{m.canCents ? Math.round(m.canCents / 100).toLocaleString("fr-CA") : "0"}</b>
                <span>{short(m.month)}</span>
              </li>
            ))}
          </ol>
          <p className="py-key"><span><i /> Possible</span><span><i data-want /> Voulu</span></p>
        </div>
        <ul className="py-who">
          {[...new Set(pay.months.map((m) => m.season))].map((x) => {
            const mine = pay.months.filter((m) => m.season === x);
            return <li key={x ?? "rien"}><b>{monthName(mine[0].month, false)}{mine.length > 1 ? ` à ${monthName(mine.at(-1)!.month, false)}` : ""}</b> : {x ? `payé par ${seasonTitle(x)}` : "aucune paie. La prochaine saison te paie 3 mois après l'ouverture de ses ventes"}.</li>;
          })}
          {winter && winter.window.to >= spill ? <li>{seasonTitle(winter.season)} paie aussi de janvier à {monthName(winter.window.to)} : cet argent compte dans ta paie de {year + 1}.</li> : null}
        </ul>
        {pay.sheet?.estimated ? <p className="mda-muted">Les impôts de {year} ne sont pas encore publiés : estimation avec les derniers connus.</p> : null}
        <div className="sy-row">
          {asked !== null && !target.problem ? <button type="button" className="admin-btn-primary" disabled={busy} onClick={keep}>{busy ? "J'enregistre…" : `Garder ${dollars(want)} ${UNIT[unit]} pour ${year}`}</button> : null}
          <Link className="admin-btn-ghost" href="/admin/lancement/salaire">Ouvrir Ma paie</Link>
        </div>
        <p role="status" aria-live="polite" style={{ color: msg?.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>{msg?.text}</p>
        {asked !== null && !activeOf(store).id.startsWith("annees") ? <p className="mda-muted">Ton plan « {activeOf(store).name} » reste gardé. Une copie, « Mon plan par année », prend sa place dans Ma paie.</p> : null}
      </section>
    </>
  );
}
