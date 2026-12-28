"use client";

import "./plan-maitre-ete-2027.css";
import "./plan-maitre-annee.css";

import Link from "next/link";
import { useMemo, useState } from "react";

import { AgePyramid } from "@/components/age-pyramid";
import { FieldDensityGrid } from "@/components/field-density-card";
import { Badge, CommonWeek, PersoSection, SplitView, WinterView, YearPay, type YearState } from "@/components/plan-maitre-annee";
import type { PlanMaitreProps } from "@/components/plan-maitre-ete-2027";
import { Tabs } from "@/components/plan-maitre-parts";
import type { AgeCounts } from "@/lib/age-pyramid";
import { summerPersoFields, type YearInput } from "@/lib/plan-maitre-annee";
import { applyApprovedSummer, computeProgram, computeTotals, fmtCAD, fmtPct, INDOOR_RATES, keptPrice, SCOPE_ORDER, taxesOf, type FillKey, type IndoorRateKey, type ProgramDef, type ScopeKey, type TaxChoice } from "@/lib/plan-maitre-ete-2027";
import type { ShareKey } from "@/lib/plan-maitre-hiver-2027";
import { planTemplates, type PlanTemplate } from "@/lib/plan-maitre-modeles";
import { summerFields } from "@/lib/venue-dimensions";

export interface PlanSimProps { programs: ProgramDef[]; charges: PlanMaitreProps["charges"]; catchUp: PlanMaitreProps["catchUp"]; taxMode: TaxChoice; ages: AgeCounts | null; winterFirst: boolean }

/** La simulation complète de l'Été 2027 et de l'Hiver 2027-2028, dans le simulateur. */
export function PlanMaitreSimulation({ programs: sheets, charges, catchUp, taxMode, ages, winterFirst, onPick = null, payOnly = false }: PlanSimProps & { onPick?: ((t: PlanTemplate) => void) | null; payOnly?: boolean }) {
  const [view, setView] = useState<"hiver" | "ete" | "annee">(winterFirst ? "hiver" : "ete");
  const [fillKey, setFillKey] = useState<FillKey>("85");
  const [rate, setRate] = useState<IndoorRateKey>("publie");
  const [scope, setScope] = useState<ScopeKey>("all");
  const [keepReserve, setKeepReserve] = useState(false);
  const [summerOn, setSummerOn] = useState(true);
  const [share, setShare] = useState<ShareKey>("capacity");
  const [oppFee, setOppFee] = useState("250");
  const [off, setOff] = useState<string[]>([]);
  const fill = Number(fillKey) / 100;
  const programs = useMemo(() => applyApprovedSummer(sheets, rate).map((p) => keptPrice(p, taxMode, false)), [sheets, rate, taxMode]);
  const rowsAt = (x: number) => programs.filter((p) => SCOPE_ORDER.indexOf(p.group) <= SCOPE_ORDER.indexOf(scope)).map((p) => computeProgram(p, "18x1.25", x, 0.3, false));
  const state: YearState = { keepReserve, setKeepReserve, summerOn, setSummerOn, share, setShare, oppFee, setOppFee, off, setOff };
  const input: YearInput = {
    summerAt: (x) => {
      const l = rowsAt(x);
      const s = l.reduce((n, r) => n + r.netRev, 0);
      const fx = (charges ?? []).reduce((n, c) => n + (c.share ? c.share * s : (c.amount ?? 0)), 0) + taxesOf(l, false).cardFee;
      const t = computeTotals(l, true, false, fx, catchUp?.total ?? 0);
      return { revenue: t.netRev, cost: t.totalCost, profit: t.contribution, available: t.availableForSalary };
    },
    winterFixed: (charges ?? []).reduce((n, c) => n + c.winter, 0),
    winterShare: (charges ?? []).reduce((n, c) => n + (c.share ?? 0), 0),
    share, oppFee: Number(oppFee), keepReserve, withSummerPerso: summerOn, summerRate: rate, summerTax: taxMode, off
  };
  const rows = rowsAt(fill);
  const t = computeTotals(rows, true, false);
  const templates = useMemo(() => planTemplates(), []);
  const fills = [{ value: "70" as const, label: "70 %" }, { value: "85" as const, label: "Objectif 85 %" }, { value: "100" as const, label: "Complet 100 %" }];
  if (payOnly) return (
    <div className="pm" style={{ margin: "32px 0" }}>
      <YearPay input={input} state={state} chargesRead={charges !== null} />
      <Tabs label="Places remplies" value={fillKey} onChange={setFillKey} options={fills} />
      <SplitView input={input} fill={fill} />
      <PersoSection input={input} state={state} fill={fill} extras={[]} />
    </div>
  );
  return (
    <div className="pm" id="simulation-plan">
      <header>
        <h1>Simulation du Plan maître 2027</h1>
        <p>L&apos;Été 2027 et l&apos;Hiver 2027-2028 au complet, New Valkyria et tes activités perso séparées. <Link href="/admin/lancement/plan-maitre">Ouvrir le Plan maître</Link></p>
      </header>
      {onPick ? <details className="pm-card">
        <summary>Partir d&apos;un programme du Plan maître dans le formulaire</summary>
        {["Été 2027", "Hiver 2027-2028"].map((s) => (
          <div key={s} className="pa-pick">
            <h3>{s}</h3>
            <div>{templates.filter((x) => x.season === s).map((x) => <button key={x.id} type="button" className="admin-btn-ghost" onClick={() => onPick(x)}><Badge side={x.side} /> {x.name.replace(/^Perso · /, "")}</button>)}</div>
          </div>
        ))}
        <p className="pm-soft">Le formulaire se remplit avec les chiffres du plan. Rien n&apos;est enregistré avant que tu gardes la fiche. Les charges de 16 % des éducateurs sont dans « Autres coûts ».</p>
      </details> : <p className="pm-soft"><Link href="/admin/lancement/simulation">Ouvre une nouvelle simulation</Link> pour partir d&apos;un programme du Plan maître.</p>}
      <Tabs label="Saison simulée" value={view} onChange={setView} options={[{ value: "hiver", label: "Hiver 2027-2028" }, { value: "ete", label: "Été 2027" }, { value: "annee", label: "Année complète" }]} />
      {view === "hiver" ? <>
        <WinterView input={input} state={state} fillKey={fillKey} setFillKey={setFillKey} ages={ages} chargesRead={charges !== null} />
        <YearPay input={input} state={state} chargesRead={charges !== null} />
      </> : null}
      {view === "ete" ? <>
        <section>
          <h2><Badge side="nv" /> New Valkyria · Été 2027</h2>
          <div className="pm-two">
            <Tabs label="Places remplies" value={fillKey} onChange={setFillKey} options={fills} />
            <Tabs label="Tarif du terrain intérieur d'été" value={rate} onChange={setRate} options={INDOOR_RATES} />
            <Tabs label="Programmes activés" value={scope} onChange={setScope} options={[{ value: "core", label: "De base" }, { value: "clinics", label: "+ Cliniques" }, { value: "expansion", label: "+ LSL et Montréal" }, { value: "all", label: "Complet + Camp" }]} />
          </div>
          <div className="pm-table"><table>
            <thead><tr><th scope="col">Programme</th><th scope="col" className="num">Prix</th><th scope="col" className="num">Places</th><th scope="col" className="num">Revenus</th><th scope="col" className="num">Coûts</th><th scope="col" className="num">Reste</th><th scope="col" className="num">Marge</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.def.id}><th scope="row">{r.def.name}<small>{r.def.formatNote}</small></th><td className="num">{fmtCAD(r.def.price)}</td><td className="num">{r.players} / {r.def.cap}</td><td className="num">{fmtCAD(r.netRev)}</td><td className="num">{fmtCAD(r.totalCost)}</td><td className="num">{fmtCAD(r.profit)}</td><td className="num" data-tone={r.margin >= 0.5 ? "good" : "warn"}>{fmtPct(r.margin)}</td></tr>)}</tbody>
            <tfoot><tr><th scope="row">Total New Valkyria</th><td /><td className="num">{t.players} / {t.cap}</td><td className="num">{fmtCAD(t.netRev)}</td><td className="num">{fmtCAD(t.totalCost)}</td><td className="num">{fmtCAD(t.contribution)}</td><td className="num">{fmtPct(t.margin)}</td></tr></tfoot>
          </table></div>
        </section>
        <PersoSection input={input} state={state} fill={fill} extras={[]} />
        <CommonWeek summerOn={summerOn} />
        <section><h2>Terrains, dimensions et occupation</h2><FieldDensityGrid groups={[...summerFields(rows), ...(summerOn ? summerPersoFields(fill) : [])]} /></section>
        <section><h2>Effectifs et pyramide d&apos;âges</h2><AgePyramid now={ages} fill={fill} summary /></section>
        <YearPay input={input} state={state} chargesRead={charges !== null} />
      </> : null}
      {view === "annee" ? <>
        <YearPay input={input} state={state} chargesRead={charges !== null} />
        <Tabs label="Places remplies" value={fillKey} onChange={setFillKey} options={fills} />
        <SplitView input={input} fill={fill} />
        <PersoSection input={input} state={state} fill={fill} extras={[]} />
        <CommonWeek summerOn={summerOn} initial="A" />
      </> : null}
    </div>
  );
}
