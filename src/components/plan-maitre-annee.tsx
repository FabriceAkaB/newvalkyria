"use client";

import "./plan-maitre-annee.css";

import Link from "next/link";
import { useState } from "react";

import { AgePyramid } from "@/components/age-pyramid";
import { FieldDensityGrid } from "@/components/field-density-card";
import { Bars, Kpi, Lines, Note, OpenRow, Switch, Tabs } from "@/components/plan-maitre-parts";
import type { AgeCounts } from "@/lib/age-pyramid";
import { clashes, clock, DAYS, NET_MARK, peakCoaches, summerPerso, summerWeek, travels, TRAVEL_MIN, winterWeek, YEAR_GOAL, yearTable, type Slot, type YearInput } from "@/lib/plan-maitre-annee";
import { fmtCAD, fmtPct, type FillKey } from "@/lib/plan-maitre-ete-2027";
import { MAX_COACHES, NET_SHARE, sideTotals, winterBudget, winterFields, winterPlan, type ShareKey, type Side, type WinterRow } from "@/lib/plan-maitre-hiver-2027";
import { TRIP_FRAME } from "@/lib/trip-plan";

export const Badge = ({ side }: { side: Side }) => <span className="pa-badge" data-side={side}>{side === "nv" ? "NV" : "Perso"}</span>;
const tone = (m: number) => (m >= 0.5 ? "good" : m >= 0.4 ? "warn" : "bad");
const FILL_OPTIONS: { value: FillKey; label: string }[] = [{ value: "70", label: "70 %" }, { value: "85", label: "Objectif 85 %" }, { value: "100", label: "Complet 100 %" }];

function Rows({ rows, label }: { rows: WinterRow[]; label: string }) {
  const [open, setOpen] = useState<string[]>([]);
  const t = sideTotals(rows);
  const flip = (id: string) => setOpen((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  return (
    <div className="pm-table"><table>
      <thead><tr><th scope="col">{label}</th><th scope="col">Prix</th><th scope="col" className="num">Places</th><th scope="col" className="num">Revenus</th><th scope="col" className="num">Coûts</th><th scope="col" className="num">Reste</th><th scope="col" className="num">Marge</th></tr></thead>
      <tbody>{rows.map((r) => (
        <OpenRow key={r.id} id={`pa-${label}-${r.id}`} open={open.includes(`pa-${label}-${r.id}`)} onToggle={flip} name={r.name} sub={r.format} span={7}
          cells={<><td>{r.price}</td><td className="num">{r.enrolled} / {r.cap}</td><td className="num">{fmtCAD(r.revenue)}</td><td className="num">{fmtCAD(r.cost)}</td><td className="num"><b>{fmtCAD(r.profit)}</b></td><td className="num" data-tone={tone(r.margin)}>{fmtPct(r.margin)}</td></>}>
          <Lines lines={[
            { label: "Revenus des familles", amount: r.revenue - r.visitors },
            ...(r.visitors ? [{ label: "Revenus des équipes visiteuses", amount: r.visitors }] : []),
            { label: "Location", amount: -r.venue }, { label: "Éducateurs, charges comprises", amount: -r.coach },
            { label: "Trousses, arbitres et autres", amount: -r.other }, { label: "Frais de carte", amount: -r.stripe }
          ]} total={{ label: "Reste", amount: r.profit }} />
        </OpenRow>
      ))}</tbody>
      <tfoot><tr><th scope="row">Total</th><td /><td /><td className="num">{fmtCAD(t.revenue)}</td><td className="num">{fmtCAD(t.cost)}</td><td className="num">{fmtCAD(t.profit)}</td><td className="num" data-tone={tone(t.margin)}>{fmtPct(t.margin)}</td></tr></tfoot>
    </table></div>
  );
}

export interface YearState { keepReserve: boolean; setKeepReserve: (v: boolean) => void; summerOn: boolean; setSummerOn: (v: boolean) => void; share: ShareKey; setShare: (v: ShareKey) => void; oppFee: string; setOppFee: (v: string) => void }

export function YearPay({ input, state, chargesRead }: { input: YearInput; state: YearState; chargesRead: boolean }) {
  const cols = yearTable(input);
  const line = (label: string, get: (c: (typeof cols)[number]) => number, side?: Side) => (
    <tr key={label}><th scope="row">{side ? <><Badge side={side} /> </> : null}{label}</th>{cols.map((c) => <td key={c.fill} className="num">{fmtCAD(get(c))}</td>)}</tr>
  );
  return (
    <section id="paie-annuelle">
      <h2>Paie annuelle JP (2 saisons combinées : Été + Hiver)</h2>
      <p>Été 2027 et Hiver 2027-2028 ensemble, à trois remplissages. Ton objectif idéal : {fmtCAD(YEAR_GOAL)} par année. Repère : {fmtCAD(NET_MARK)} net, soit 200 000 $ dans ton compte et 30 000 $ de dépenses perso.</p>
      {!chargesRead ? <Note title="Frais fixes pas lus" tone="warn">Ces montants sont trop hauts tant que tes charges ne sont pas lues.</Note> : null}
      <div className="pm-two">
        <Switch on={state.keepReserve} onChange={state.setKeepReserve}>Garder la réserve de 20 % dans New Valkyria</Switch>
        <Switch on={state.summerOn} onChange={state.setSummerOn}>Ajouter l&apos;option Activités Perso Été (hypothèse)</Switch>
      </div>
      <div className="pa-cols">
        {cols.map((c) => (
          <div key={c.fill} className="pm-card pa-col">
            <span>{Math.round(c.fill * 100)} % des places</span>
            <strong>{fmtCAD(c.gross)}</strong>
            <small>brut · environ {fmtCAD(c.net)} net</small>
            <span className="pm-track" aria-hidden><i style={{ width: `${Math.min(100, c.goalShare * 100)}%` }} /></span>
            <small>{Math.round(c.goalShare * 100)} % de ton objectif de {fmtCAD(YEAR_GOAL)}</small>
          </div>
        ))}
      </div>
      <div className="pm-table"><table>
        <thead><tr><th scope="col">Source</th>{cols.map((c) => <th key={c.fill} scope="col" className="num">{Math.round(c.fill * 100)} %</th>)}</tr></thead>
        <tbody>
          {line("Été 2027, versé par New Valkyria", (c) => c.summerPay.gross, "nv")}
          {line("Hiver 2027-2028, versé par New Valkyria", (c) => c.winter.pay.gross, "nv")}
          {line("Total New Valkyria, brut", (c) => c.nv, "nv")}
          {line("Total New Valkyria, net estimé", (c) => c.nvNet, "nv")}
          {line("Été 2027", (c) => c.summerPerso, "perso")}
          {line("Hiver 2027-2028", (c) => c.winter.persoGross, "perso")}
          {line("Total Activités Perso JP, brut", (c) => c.perso, "perso")}
          {line("Total Activités Perso JP, net estimé", (c) => c.persoNet, "perso")}
        </tbody>
        <tfoot>
          {line("Total annuel brut", (c) => c.gross)}
          {line("Total annuel net estimé", (c) => c.net)}
          {line(`Manque pour ${fmtCAD(YEAR_GOAL)} brut`, (c) => c.goalGap)}
          {line(`Manque pour le repère de ${fmtCAD(NET_MARK)} net`, (c) => c.netGap)}
        </tfoot>
      </table></div>
      <p className="pm-soft">{state.keepReserve ? `La réserve de 20 % reste dans New Valkyria (${fmtCAD(cols[1].reserve)} à 85 %). Sans réserve, le total brut serait de ${fmtCAD(cols[1].beforeReserve)} à 85 %. ` : "La réserve de 20 % n'est pas enlevée. "}Net estimé à {Math.round(NET_SHARE * 100)} % du brut, à valider avec ton comptable. L&apos;Hiver 2026-2027 en cours et le Printemps 2027 ne sont pas comptés ici.</p>
    </section>
  );
}

export function SplitView({ input, fill }: { input: YearInput; fill: number }) {
  const c = yearTable(input).find((x) => Math.abs(x.fill - fill) < 0.001) ?? yearTable(input)[1];
  const nvRev = c.summer.revenue + c.winter.nvT.revenue;
  const nvCost = c.summer.cost + c.winter.nvT.cost;
  const nvProfit = c.summer.profit + c.winter.nvT.profit;
  const p = sideTotals([...c.winter.perso, ...(input.withSummerPerso ? summerPerso(c.fill) : [])]);
  const card = (side: Side, title: string, rev: number, cost: number, profit: number, lines: { label: string; amount: number }[], total: number) => (
    <div className="pm-card pa-side" data-side={side}>
      <h3><Badge side={side} /> {title}</h3>
      <Lines lines={[{ label: "Revenus", amount: rev }, { label: "Coûts directs", amount: -cost }, { label: `Reste des programmes · marge ${fmtPct(rev ? profit / rev : 0)}`, amount: profit }, ...lines]} total={{ label: "Ta paie brute", amount: total }} />
      <small>Environ {fmtCAD(total * NET_SHARE)} net</small>
    </div>
  );
  return (
    <section id="volets">
      <h2>New Valkyria et Activités Perso JP, séparés</h2>
      <p>Les deux saisons à {Math.round(c.fill * 100)} %. Chaque volet a ses revenus, ses coûts et sa marge : elles ne sont jamais mélangées.</p>
      <div className="pm-two">
        {card("nv", "New Valkyria (académie féminine)", nvRev, nvCost, nvProfit, [
          { label: "Frais fixes, rattrapage et frais de carte sur les taxes", amount: -(nvProfit - c.summerPay.available - c.winter.pay.available) },
          { label: "Réserve de 20 %", amount: -c.reserve }
        ], c.nv)}
        {card("perso", "Activités Perso JP (hors New Valkyria)", p.revenue, p.cost, p.profit, [{ label: "Frais fixes New Valkyria", amount: 0 }], c.perso)}
      </div>
      <p className="pm-soft">Marge New Valkyria : {fmtPct(nvRev ? nvProfit / nvRev : 0)} (cible de 50 % ou plus). Marque perso et commandites comptées : 0 $.</p>
    </section>
  );
}

export function PersoSection({ input, state, fill, extras }: { input: YearInput; state: YearState; fill: number; extras: { id: string; name: string; price: number; capacity: number }[] }) {
  const winter = winterPlan({ fill }).perso;
  const summer = summerPerso(fill);
  const st = sideTotals(summer);
  const t = sideTotals(input.withSummerPerso ? [...winter, ...summer] : winter);
  return (
    <section id="perso" className="pa-perso">
      <h2><Badge side="perso" /> Activités Perso JP (hors New Valkyria)</h2>
      <p>Ce que tes activités à toi te rapportent : garçons, privés, semi-privés et cliniques solo. Aucun frais fixe de New Valkyria ici, et rien de ceci n&apos;entre dans la marge de l&apos;académie.</p>
      <div className="pm-kpis">
        <Kpi href="#perso" value={fmtCAD(t.revenue)} label="Revenus perso" sub={`À ${Math.round(fill * 100)} %`} />
        <Kpi href="#perso" value={fmtCAD(t.cost)} label="Coûts perso" sub={`Location ${fmtCAD(t.venue)} · coachs ${fmtCAD(t.coach)}`} />
        <Kpi href="#perso" value={fmtCAD(t.profit)} label="Ta paie perso brute" sub={`Marge ${fmtPct(t.margin)}`} tone={tone(t.margin)} />
        <Kpi href="#perso" value={fmtCAD(Math.max(0, t.profit) * NET_SHARE)} label="Ta paie perso nette estimée" sub="Environ 72 % du brut" />
      </div>
      <h3>Hiver 2027-2028</h3>
      <Rows rows={winter} label="Activité perso" />
      <h3>Option Activités Perso Été</h3>
      <Switch on={state.summerOn} onChange={state.setSummerOn}>Compter l&apos;option d&apos;été dans ta paie ({fmtCAD(st.profit)} brut à {Math.round(fill * 100)} %)</Switch>
      <p className="pm-soft">Hypothèse : le même volume de privés, semi-privé et cliniques solo que l&apos;hiver. Le prix, le lieu et les heures restent à décider. Aucun programme de garçons n&apos;est prévu l&apos;été.</p>
      {state.summerOn ? <Rows rows={summer} label="Option d'été" /> : null}
      {extras.length ? <p className="pm-soft">Dans ton simulateur, pas comptés ici : {extras.map((x, i) => <span key={x.id}>{i ? ", " : ""}<Link href={`/admin/lancement/simulation?scenario=${encodeURIComponent(x.id)}`}>{x.name}</Link> ({fmtCAD(x.price)}, {x.capacity} places)</span>)}.</p> : null}
    </section>
  );
}

export function CommonWeek({ summerOn, initial = "ete" }: { summerOn: boolean; initial?: "ete" | "A" | "B" }) {
  const [view, setView] = useState<"ete" | "A" | "B">(initial);
  const slots: Slot[] = view === "ete" ? summerWeek(summerOn) : winterWeek(view);
  const bad = clashes(slots);
  const trips = travels(slots);
  const peak = peakCoaches(slots);
  return (
    <section id="calendrier-commun">
      <h2>Calendrier commun</h2>
      <p>Une seule semaine pour <Badge side="nv" /> New Valkyria et <Badge side="perso" /> tes activités perso. Les heures en pointillé restent à figer.</p>
      <Tabs label="Semaine type" value={view} onChange={setView} options={[{ value: "ete", label: "Été 2027" }, { value: "A", label: "Hiver · semaine A" }, { value: "B", label: "Hiver · semaine B" }]} />
      <div className="pa-week">
        {DAYS.map((d, i) => {
          const mine = slots.filter((s) => s.day === i).sort((a, b) => a.start - b.start);
          return (
            <div key={d} className="pa-day">
              <h3>{d}</h3>
              {mine.length ? mine.map((s) => (
                <div key={s.id} className="pa-slot" data-side={s.side} data-tentative={s.tentative || undefined}>
                  <span><Badge side={s.side} /> {clock(s.start)}–{clock(s.end)}</span>
                  <strong>{s.title}</strong>
                  <small>{s.place} · {s.coaches} coach{s.coaches > 1 ? "s" : ""}{s.jp ? " · toi" : ""}</small>
                </div>
              )) : <small>Libre</small>}
            </div>
          );
        })}
      </div>
      {bad.length ? <Note title={`${bad.length} conflit(s) d'horaire`} tone="warn">{bad.map((c) => `${DAYS[c.a.day]} : ${c.a.title} et ${c.b.title} (${c.why})`).join(" · ")}</Note>
        : <Note title="Aucun conflit d'horaire">Tu n&apos;es jamais à deux endroits en même temps, aucun terrain n&apos;est pris deux fois, et chaque déplacement a au moins {TRAVEL_MIN} minutes.</Note>}
      {trips.length ? <p className="pm-soft">Tes déplacements : {trips.map((t) => `${DAYS[t.day]} ${t.from} → ${t.to} (${t.gap} min entre les deux)`).join(" · ")}.</p> : null}
      <p className="pm-soft">Pointe de la semaine : {peak.count} coachs en même temps, {DAYS[peak.day].toLowerCase()} à {clock(peak.at)}.{view === "ete" ? " Lac-Saint-Louis et Montréal n'ont pas encore de jour : ils s'ouvrent seulement après les préventes." : ""}</p>
    </section>
  );
}

export function TripSummary() {
  return (
    <section id="voyage-2028">
      <h2>Voyage en France 2028 · Élite 2015–2016</h2>
      <div className="pm-card pm-list"><ul>{TRIP_FRAME.rules.map(([k, v]) => <li key={k}><strong>{k} :</strong> {v}</li>)}</ul><p><Link href="/admin/lancement/voyage">Ouvrir le voyage</Link></p></div>
    </section>
  );
}

export function WinterView({ input, state, fillKey, setFillKey, ages, chargesRead }: { input: YearInput; state: YearState; fillKey: FillKey; setFillKey: (v: FillKey) => void; ages: AgeCounts | null; chargesRead: boolean }) {
  const fill = Number(fillKey) / 100;
  const w = winterPlan({ fill, share: state.share, oppFee: Number(state.oppFee), fixed: input.winterFixed, fixedShare: input.winterShare, keepReserve: state.keepReserve });
  const b = winterBudget([...w.nv, ...w.perso]);
  const peak = peakCoaches(winterWeek("B"));
  return (
    <>
      <section id="h1">
        <h2><Badge side="nv" /> New Valkyria · Hiver 2027-2028</h2>
        <div className="pm-two">
          <Tabs label="Places remplies" value={fillKey} onChange={setFillKey} options={FILL_OPTIONS} />
          <Tabs label="Partage des formules" value={state.share} onChange={state.setShare} options={[{ value: "capacity", label: "Formule 2 selon sa capacité" }, { value: "split", label: "Moitié-moitié" }]} />
          <Tabs label="Prix d'un match visiteur" value={state.oppFee} onChange={state.setOppFee} options={["200", "250", "300"].map((v) => ({ value: v, label: `${v} $` }))} />
          <Switch on={state.keepReserve} onChange={state.setKeepReserve}>Garder la réserve de 20 %</Switch>
        </div>
        {!chargesRead ? <Note title="Frais fixes pas lus" tone="warn">Le résultat est trop haut. Recharge la page.</Note> : null}
        <div className="pm-kpis">
          <Kpi href="#h2" value={fmtCAD(w.nvT.revenue)} label="Revenus, avant taxes" sub="Programmes filles seulement" />
          <Kpi href="#h2" value={fmtPct(w.nvT.margin)} label="Marge New Valkyria" sub={w.nvT.margin >= 0.5 ? "Ta cible de 50 % est atteinte" : "Sous ta cible de 50 %"} tone={tone(w.nvT.margin)} />
          <Kpi href="#h3" value={fmtCAD(w.pay.reserve)} label="Réserve de 20 %" sub={`Sur ${fmtCAD(w.pay.available)} après frais fixes`} />
          <Kpi href="#h3" value={fmtCAD(w.pay.gross)} label="Ta paie versée par New Valkyria" sub={`Environ ${fmtCAD(w.pay.net)} net`} tone={w.pay.gross > 0 ? "good" : "bad"} />
        </div>
        <Bars rows={[...w.nv].sort((a, c) => c.profit - a.profit).map((r) => ({ id: r.id, label: r.name, value: r.profit, meta: `${fmtPct(r.margin)} · ${r.enrolled}/${r.cap}` }))} />
      </section>
      <section id="h2">
        <h2>Programmes filles</h2>
        <Rows rows={w.nv} label="Programme" />
        <p className="pm-soft">12 filles maximum par gymnase. Formule 1 à 660 $, sous le plafond de 675 $. La ligue interne 5v5 futsal du samedi de jour est incluse dans les deux formules.</p>
      </section>
      <section id="h3">
        <h2>Toutes les lignes du budget</h2>
        <div className="pm-two">
          <div className="pm-card pa-side" data-side="nv">
            <h3><Badge side="nv" /> New Valkyria</h3>
            <Lines lines={[{ label: "Revenus", amount: w.nvT.revenue }, ...b.nv.map((l) => ({ ...l, amount: -l.amount })), { label: "Frais fixes de l'hiver", how: "Relus dans tes charges du lancement", amount: -w.fixed }, { label: "Réserve de 20 %", amount: -w.pay.reserve }]} total={{ label: "Ta paie brute", amount: w.pay.gross }} />
          </div>
          <div className="pm-card pa-side" data-side="perso">
            <h3><Badge side="perso" /> Activités Perso JP</h3>
            <Lines lines={[{ label: "Revenus", amount: w.persoT.revenue }, ...b.perso.map((l) => ({ ...l, amount: -l.amount }))]} total={{ label: "Ta paie brute", amount: w.persoGross }} />
          </div>
        </div>
      </section>
      <section id="h4" className="pa-perso">
        <h2><Badge side="perso" /> Activités Perso JP · Hiver</h2>
        <Rows rows={w.perso} label="Activité perso d'hiver" />
        <p>Ta paie perso : {fmtCAD(w.persoGross)} brut, environ {fmtCAD(w.persoNet)} net.</p>
      </section>
      <section id="h5">
        <h2>Maximum de coachs sur place</h2>
        <p>Le nombre de coachs présents en même temps sur un même terrain. Un coach de plus seulement si le ratio le justifie.</p>
        <div className="pm-table"><table>
          <thead><tr><th scope="col">Programme</th><th scope="col">Surface</th><th scope="col">Joueurs au plus</th><th scope="col">Coachs sur place</th><th scope="col" className="num">Maximum</th></tr></thead>
          <tbody>{MAX_COACHES.map((c) => <tr key={c.program}><th scope="row"><Badge side={c.side} /> {c.program}</th><td>{c.surface}</td><td>{c.players}</td><td>{c.coaches}</td><td className="num">{c.max}</td></tr>)}</tbody>
        </table></div>
        <p className="pm-soft">Tous lieux confondus, la semaine B demande au plus {peak.count} coachs en même temps ({DAYS[peak.day].toLowerCase()} {clock(peak.at)}).</p>
      </section>
      <CommonWeek summerOn={state.summerOn} initial="A" />
      <section id="h6">
        <h2>Terrains, dimensions et occupation</h2>
        <Tabs label="Places remplies" value={fillKey} onChange={setFillKey} options={FILL_OPTIONS} />
        <FieldDensityGrid groups={winterFields([...w.nv, ...w.perso], fill)} />
      </section>
      <section id="h7">
        <h2>Effectifs et pyramide d&apos;âges</h2>
        <AgePyramid now={ages} fill={fill} summary />
      </section>
    </>
  );
}
