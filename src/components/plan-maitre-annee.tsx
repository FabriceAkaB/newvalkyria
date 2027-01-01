"use client";

import "./plan-maitre-annee.css";

import Link from "next/link";
import { useState } from "react";

import { AgePyramid } from "@/components/age-pyramid";
import { FieldDensityGrid } from "@/components/field-density-card";
import { Bars, Kpi, Lines, Note, OpenRow, Switch, Tabs } from "@/components/plan-maitre-parts";
import type { AgeCounts } from "@/lib/age-pyramid";
import { calendarHref, offOf, prelimSummary, prelimWeek, type WeekKey } from "@/lib/calendrier-preliminaire";
import { clock, DAYS, NET_MARK, peakCoaches, summerPerso, winterWeek, yearAt, yearTable, type Slot, type YearInput } from "@/lib/plan-maitre-annee";
import { fillForGoal, persoAt, type PersoPlan, type PersoYear } from "@/lib/perso-plan";
import { fmtCAD, fmtPct, type FillKey } from "@/lib/plan-maitre-ete-2027";
import { MAX_COACHES, NET_SHARE, sideTotals, winterBudget, winterFields, winterPlan, winterRows, type ShareKey, type Side, type WinterRow } from "@/lib/plan-maitre-hiver-2027";
import { WINTER_CLUBS, WINTER_FEARS, WINTER_OFFERS, WINTER_RETENTION, WINTER_RULES, WINTER_STEPS } from "@/lib/plan-maitre-contenu";
import { TRIP_FRAME } from "@/lib/trip-plan";

export const Badge = ({ side }: { side: Side }) => <span className="pa-badge" data-side={side}>{side === "nv" ? "NV" : "Perso"}</span>;
export function Grid({ cols, rows }: { cols: string[]; rows: string[][] }) {
  return (
    <div className="pm-table"><table>
      <thead><tr>{cols.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r[0]}><th scope="row">{r[0]}</th>{r.slice(1).map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
    </table></div>
  );
}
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

export interface YearState { keepReserve: boolean; setKeepReserve: (v: boolean) => void; summerOn: boolean; setSummerOn: (v: boolean) => void; planOn: boolean; setPlanOn: (v: boolean) => void; share: ShareKey; setShare: (v: ShareKey) => void; oppFee: string; setOppFee: (v: string) => void; off: string[]; setOff: (v: string[]) => void }

export function YearPay({ input, state, chargesRead }: { input: YearInput; state: YearState; chargesRead: boolean }) {
  const cols = yearTable(input);
  const goal = cols[0].goal;
  const need = fillForGoal(cols, goal);
  const plan = input.persoPlan ?? null;
  const written = (fill: number) => plan?.written.find((w) => Math.abs(w.fill - fill) < 0.001);
  const line = (label: string, get: (c: (typeof cols)[number]) => number, side?: Side) => (
    <tr key={label}><th scope="row">{side ? <><Badge side={side} /> </> : null}{label}</th>{cols.map((c) => <td key={c.fill} className="num">{fmtCAD(get(c))}</td>)}</tr>
  );
  return (
    <section id="paie-annuelle">
      <h2>Ton année au complet : New Valkyria et JP Coach</h2>
      <p>Été 2027 et Hiver 2027-2028 ensemble, à trois remplissages. Ton objectif : {fmtCAD(goal)} avant impôt.</p>
      {!plan ? <Note title="Plan 300K pas lu" tone="warn">Tes camps, ton labo et tes semi-privés ne sont pas comptés dans ce total. Recharge la page.</Note> : null}
      {!chargesRead ? <Note title="Frais fixes pas lus" tone="warn">Ces montants sont trop hauts tant que tes charges ne sont pas lues.</Note> : null}
      <div className="pm-two">
        <Switch on={state.keepReserve} onChange={state.setKeepReserve}>Garder la réserve de 20 % dans New Valkyria</Switch>
        {plan ? <Switch on={state.planOn} onChange={state.setPlanOn}>Compter tout le plan JP Coach (camps, labo, mercredi, semi-privés, hiver)</Switch> : null}
        {!plan || !state.planOn ? <Switch on={state.summerOn} onChange={state.setSummerOn}>Compter les Garçons du jeudi dans tes activités perso</Switch> : null}
      </div>
      <div className="pa-cols">
        {cols.map((c) => (
          <div key={c.fill} className="pm-card pa-col">
            <span>{Math.round(c.fill * 100)} % des places</span>
            <strong>{fmtCAD(c.gross)}</strong>
            <small>brut · environ {fmtCAD(c.net)} net</small>
            <small><Badge side="nv" /> {fmtCAD(c.nv)}</small>
            <small><Badge side="perso" /> {fmtCAD(c.perso)}</small>
            <span className="pm-track" aria-hidden><i style={{ width: `${Math.min(100, c.goalShare * 100)}%` }} /></span>
            <small>{Math.round(c.goalShare * 100)} % de ton objectif de {fmtCAD(goal)}</small>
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
          {cols[0].coach ? line("JP Coach, plan 300K (été et ajout d'hiver)", (c) => c.coach?.net ?? 0, "perso") : line("Été 2027 · Garçons du jeudi", (c) => c.summerPerso, "perso")}
          {line("Hiver déjà prévu (mardi et samedi)", (c) => c.winter.persoGross, "perso")}
          {line("Total Activités Perso JP, brut", (c) => c.perso, "perso")}
          {line("Total Activités Perso JP, net estimé", (c) => c.persoNet, "perso")}
        </tbody>
        <tfoot>
          {line("Total annuel brut", (c) => c.gross)}
          {line("Total annuel net estimé (72 %)", (c) => c.net)}
          {line("Net prudent (60 %)", (c) => c.cautious)}
          {line(`Manque pour ${fmtCAD(goal)} brut`, (c) => c.goalGap)}
          {line(`Manque pour le repère de ${fmtCAD(NET_MARK)} net`, (c) => c.netGap)}
          {cols[0].coach && cols.every((c) => written(c.fill)) ? line("Écrit dans ton plan 300K", (c) => { const w = written(c.fill)!; return w.nv + w.perso + w.winter; }) : null}
        </tfoot>
      </table></div>
      <p className="pm-soft">{state.keepReserve ? `La réserve de 20 % reste dans New Valkyria (${fmtCAD(cols[1].reserve)} à 85 %). Sans réserve, le total brut serait de ${fmtCAD(cols[1].beforeReserve)} à 85 %. ` : "La réserve de 20 % n'est pas enlevée. "}Net estimé à {Math.round(NET_SHARE * 100)} % du brut, à valider avec ton comptable. L&apos;Hiver 2026-2027 en cours et le Printemps 2027 ne sont pas comptés ici.</p>
      {cols[0].coach ? <p className="pm-soft">L&apos;écart avec ton plan écrit vient de New Valkyria : ici, tes vraies charges, ton rattrapage et tes réglages sont relus. Le côté JP Coach est celui de ton plan.</p> : null}
      <p className="pm-soft">Pour y arriver : <Link href="/admin/moi/suivi/mois">ton année mois par mois</Link>, <Link href="/admin/moi/lancement/portes">les cibles de ventes</Link>, <Link href="/admin/moi/habitudes">tes habitudes</Link>.</p>
      {cols[2].goalGap > 0 ? <Note title="Lecture franche" tone="warn">Sur une année complète, le brut est de {fmtCAD(cols[0].gross)} à 70 %, {fmtCAD(cols[1].gross)} à 85 % et {fmtCAD(cols[2].gross)} à 100 %. Même à 100 %, il manque {fmtCAD(cols[2].goalGap)} pour {fmtCAD(goal)} brut par an. Remplir à 100 % plutôt qu&apos;à 85 % ajoute {fmtCAD(cols[2].gross - cols[1].gross)}.</Note>
        : need !== null ? <Note title="Ce qu'il faut pour ton objectif">{need <= cols[0].fill ? `Ton objectif de ${fmtCAD(goal)} est atteint dès ${fmtPct(cols[0].fill)} des places.` : `Il faut remplir environ ${Math.ceil(need * 100)} % des places, New Valkyria et JP Coach ensemble. À 85 %, ${cols[1].goalGap > 0 ? `il manque ${fmtCAD(cols[1].goalGap)}` : "c'est déjà atteint"}.`}</Note> : null}
    </section>
  );
}

/** Ce que le plan enlève une seule fois pour toutes les offres de JP Coach. */
const coachCosts = (k: PersoYear) => [{ label: "Trouver les familles (pub, partenaires, évaluateur)", amount: -k.acquisition }, { label: "Coordonnateur et outils", amount: -k.coordination }, { label: "Imprévus (5 %)", amount: -k.buffer }];

/** Les offres de JP Coach, une par une, puis ce qui te reste. */
function CoachPlan({ plan, year: k, fill }: { plan: PersoPlan; year: PersoYear; fill: number }) {
  const detailed = k.rows.some((r) => r.left !== null);
  return (
    <div id="jp-coach" className="pa-group">
      <h3>JP Coach · plan 300K, été et ajout d&apos;hiver</h3>
      {(["ete", "hiver"] as const).map((s) => (
        <div key={s} className="pm-table"><table>
          <thead><tr><th scope="col">{s === "ete" ? "Été 2027" : "Hiver 2027-2028, en plus"}</th><th scope="col" className="num">Prix</th><th scope="col" className="num">Vendu</th><th scope="col" className="num">Ventes</th>{detailed ? <th scope="col" className="num">Reste après coûts et rabais</th> : null}</tr></thead>
          <tbody>{k.rows.filter((r) => r.season === s).map((r) => <tr key={r.key}><th scope="row">{r.name}<small>{r.format}</small></th><td className="num">{fmtCAD(r.priceCents / 100)}</td><td className="num">{r.sold} / {r.cap}{r.unit === "semaine" ? " sem." : ""}</td><td className="num">{fmtCAD(r.sales)}</td>{detailed ? <td className="num">{r.left === null ? "—" : fmtCAD(r.left)}</td> : null}</tr>)}</tbody>
        </table></div>
      ))}
      <div className="pm-card"><Lines lines={[{ label: `Ventes à ${Math.round(fill * 100)} %`, amount: k.sales }, { label: "Terrains, coachs, trousses, carte et rabais aux familles", amount: -k.direct }, ...coachCosts(k)]} total={{ label: "Il te reste, avant impôt", amount: k.net }} /></div>
      <p className="pm-soft">{detailed ? "Le reste des offres d'hiver est arrondi dans ton plan : le total juste est celui du bas." : "Ton plan donne le reste de chaque offre à 85 % seulement."} Aucun de ces lieux n&apos;est confirmé. Objectif du plan : {fmtCAD(plan.goal)}.</p>
    </div>
  );
}

export function SplitView({ input, fill }: { input: YearInput; fill: number }) {
  const c = yearTable(input).find((x) => Math.abs(x.fill - fill) < 0.001) ?? yearTable(input)[1];
  const nvRev = c.summer.revenue + c.winter.nvT.revenue;
  const nvCost = c.summer.cost + c.winter.nvT.cost;
  const nvProfit = c.summer.profit + c.winter.nvT.profit;
  const p = sideTotals([...c.winter.perso, ...c.summerRows]);
  const k = c.coach;
  const pv = { revenue: p.revenue + (k?.sales ?? 0), cost: p.cost + (k?.direct ?? 0), profit: p.profit + (k?.left ?? 0) };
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
          { label: input.keepReserve ? "Réserve de 20 %" : `Réserve de 20 % pas enlevée (${fmtCAD(Math.max(0, c.nv * 0.2))})`, amount: -c.reserve }
        ], c.nv)}
        {card("perso", "Activités Perso JP (hors New Valkyria)", pv.revenue, pv.cost, pv.profit, k ? coachCosts(k) : [{ label: "Frais fixes New Valkyria", amount: 0 }], c.perso)}
      </div>
      <p className="pm-soft">Marge New Valkyria : {fmtPct(nvRev ? nvProfit / nvRev : 0)} (cible de 50 % ou plus). Marque perso et commandites comptées : 0 $.</p>
    </section>
  );
}

export function PersoSection({ input, state, fill, extras }: { input: YearInput; state: YearState; fill: number; extras: { id: string; name: string; price: number; capacity: number }[] }) {
  const winter = winterPlan({ fill, off: input.off }).perso;
  const summer = summerPerso(fill, { rate: input.summerRate, taxMode: input.summerTax });
  const st = sideTotals(summer);
  const k = input.persoPlan && (input.withPersoPlan ?? true) ? persoAt(input.persoPlan, fill) : null;
  const old = sideTotals(!k && (input.withSummerPerso ?? true) ? [...winter, ...summer] : winter);
  const pay = (k?.net ?? 0) + Math.max(0, old.profit);
  const t = { revenue: old.revenue + (k?.sales ?? 0), cost: old.cost + (k ? k.sales - k.net : 0) };
  const margin = t.revenue ? pay / t.revenue : 0;
  return (
    <section id="perso" className="pa-perso">
      <h2><Badge side="perso" /> Activités Perso JP (hors New Valkyria)</h2>
      <p>Ce que tes activités à toi te rapportent, l&apos;été et l&apos;hiver. Aucun frais fixe de New Valkyria ici, et rien de ceci n&apos;entre dans la marge de l&apos;académie.</p>
      <div className="pm-kpis">
        <Kpi href="#perso" value={fmtCAD(t.revenue)} label="Revenus perso" sub={`À ${Math.round(fill * 100)} %`} />
        <Kpi href="#perso" value={fmtCAD(t.cost)} label="Coûts perso" sub={k ? "Terrains, coachs, pub, coordonnateur et imprévus" : `Location ${fmtCAD(old.venue)} · coachs ${fmtCAD(old.coach)}`} />
        <Kpi href="#perso" value={fmtCAD(pay)} label="Ta paie perso brute" sub={`Marge ${fmtPct(margin)}`} tone={k ? undefined : tone(margin)} />
        <Kpi href="#perso" value={fmtCAD(pay * NET_SHARE)} label="Ta paie perso nette estimée" sub="Environ 72 % du brut" />
      </div>
      {k ? <CoachPlan plan={input.persoPlan!} year={k} fill={fill} /> : <>
      <h3>Été 2027 · Garçons du jeudi</h3>
      <Switch on={state.summerOn} onChange={state.setSummerOn}>Compter les Garçons Été dans ta paie ({fmtCAD(st.profit)} brut à {Math.round(fill * 100)} %)</Switch>
      {state.summerOn ? <>
        <Rows rows={summer} label="Activité perso d'été" />
        <p className="pm-soft">4 équipes de 12 : 2015, 2016, 2017 et 2018. Jeudi soir, 2 blocs de 24 dos à dos. 3 coachs par bloc (35 / 25 / 25 $/h, plancher 25 $/h + 16 % de charges). Le terrain suit le sélecteur de tarif d&apos;été (110 $/h par défaut) et le site reste à confirmer. Aucun privé ni semi-privé l&apos;été.</p>
      </> : <p>Garçons Été retirés de la simulation.</p>}
      </>}
      <h3>Hiver 2027-2028, déjà prévu</h3>
      {winter.length ? <Rows rows={winter} label="Activité perso" /> : <p>Aucune activité perso d&apos;hiver activée.</p>}
      {extras.length ? <p className="pm-soft">Dans ton simulateur, pas comptés ici : {extras.map((x, i) => <span key={x.id}>{i ? ", " : ""}<Link href={`/admin/lancement/simulation?scenario=${encodeURIComponent(x.id)}`}>{x.name}</Link> ({fmtCAD(x.price)}, {x.capacity} places)</span>)}.</p> : null}
    </section>
  );
}

export function WeekGrid({ slots }: { slots: Slot[] }) {
  return (
    <div className="pa-week">
      {DAYS.map((d, i) => {
        // Deux sites qui font la même chose à la même heure : une seule carte.
        const twins = new Map<string, Slot & { n: number }>();
        for (const s of slots.filter((x) => x.day === i)) { const key = [s.start, s.end, s.side, s.title].join("|"); const t = twins.get(key); twins.set(key, t ? { ...t, place: `${t.place} et ${s.place}`, coaches: t.coaches + s.coaches, jp: t.jp || s.jp, n: t.n + 1 } : { ...s, n: 1 }); }
        const mine = [...twins.values()].sort((a, b) => a.start - b.start);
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
  );
}

/** Le calendrier vit dans sa propre section : ici, seulement son résultat et le lien qui garde tes réglages. */
export function CalendarLink({ week = "ete", off = [], fill = "85", plan = null }: { plan?: PersoPlan | null; week?: WeekKey; off?: string[]; fill?: FillKey }) {
  const s = prelimSummary(prelimWeek(week, off, plan));
  return (
    <div id="calendrier-commun" className="pm-card pa-link">
      <div>
        <h3>Calendrier préliminaire</h3>
        <p className="pm-soft">{s.clashes.length} conflit{s.clashes.length > 1 ? "s" : ""} · {s.nv} plages NV et {s.perso} plages Perso · {s.places.length} terrains · au plus {s.onSite?.maxCoaches ?? 0} coachs sur un même terrain</p>
      </div>
      <Link className="admin-btn-primary" href={calendarHref(week, off, fill)}>Voir le calendrier</Link>
    </div>
  );
}

export type BudgetLine = { label: string; how?: string; amount: number | null };
export interface SummerBudget { revenue: number; lines: BudgetLine[]; fixed: BudgetLine[]; available: number }

/** Toutes les lignes de budget des deux saisons, chaque volet à part. */
export function YearBudgets({ input, fill, summer, winterFixed }: { input: YearInput; fill: number; summer: SummerBudget; winterFixed: BudgetLine[] }) {
  const c = yearAt(fill, input);
  const w = c.winter;
  const b = winterBudget([...w.nv, ...w.perso]);
  const neg = (l: BudgetLine[]) => l.map((x) => ({ ...x, amount: x.amount === null ? null : -x.amount }));
  const reserve = (p: { available: number; reserve: number }) => ({ label: input.keepReserve ? "Réserve de 20 %" : `Réserve de 20 % pas enlevée (${fmtCAD(Math.max(0, p.available * 0.2))})`, amount: p.reserve });
  const card = (side: Side, title: string, revenue: number, lines: BudgetLine[], total: number, href: string) => (
    <div className="pm-card pa-side" data-side={side}>
      <h3><Badge side={side} /> {title}</h3>
      <Lines lines={[{ label: "Revenus", amount: revenue }, ...neg(lines)]} total={{ label: "Ta paie brute", amount: total }} />
      <p><Link href={href}>Voir le détail</Link></p>
    </div>
  );
  const boys = c.summerRows[0];
  const share = input.winterShare * w.nvT.revenue;
  const fixedW = [...winterFixed, ...(share ? [{ label: "Frais en pourcentage des ventes", amount: share }] : [])];
  return (
    <section id="budgets">
      <h2>Tous les budgets · Été et Hiver</h2>
      <p>Chaque ligne, à {Math.round(fill * 100)} % des places. <Link href="/admin/lancement/saison#charges">Modifier les frais fixes</Link></p>
      <div className="pm-two">
        {card("nv", "New Valkyria · Été 2027", summer.revenue, [...summer.lines, ...summer.fixed, reserve(c.summerPay)], c.summerPay.gross, "/admin/lancement/plan-maitre/ete#s3")}
        {card("nv", "New Valkyria · Hiver 2027-2028", w.nvT.revenue, [...b.nv, ...fixedW, reserve(w.pay)], w.pay.gross, "/admin/lancement/plan-maitre/hiver#h3")}
        {c.coach ? card("perso", "JP Coach · plan 300K, été et ajout d'hiver", c.coach.sales, [{ label: "Terrains, coachs, trousses, carte et rabais aux familles", amount: c.coach.direct }, ...coachCosts(c.coach).map((l) => ({ ...l, amount: -l.amount }))], c.coach.net, "#jp-coach") : boys ? card("perso", "Activités Perso JP · Été 2027", boys.revenue, [{ label: "Terrain 7v7 intérieur", how: "45 h au tarif d'été choisi", amount: boys.venue }, { label: "Coachs, salaires + 16 %", how: "3 par bloc", amount: boys.coach }, { label: "Trousses et autres", amount: boys.other }, { label: "Frais de carte", amount: boys.stripe }], c.summerPerso, "/admin/lancement/plan-maitre/ete#perso") : <div className="pm-card pa-side" data-side="perso"><h3><Badge side="perso" /> Activités Perso JP · Été 2027</h3><p>Garçons Été retirés.</p></div>}
        {card("perso", "Activités Perso JP · Hiver déjà prévu", w.persoT.revenue, b.perso, w.persoGross, "/admin/lancement/plan-maitre/hiver#h3")}
      </div>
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
  const at = (x: number) => winterPlan({ fill: x, share: state.share, oppFee: Number(state.oppFee), fixed: input.winterFixed, fixedShare: input.winterShare, keepReserve: state.keepReserve, off: state.off });
  const w = at(fill);
  const all = winterRows({ fill });
  const matches = w.nv.find((r) => r.id === "terrebonne");
  const b = winterBudget([...w.nv, ...w.perso]);
  const peak = peakCoaches(winterWeek("B"));
  return (
    <>
      <section id="h1">
        <h2><Badge side="nv" /> New Valkyria · Hiver 2027-2028</h2>
        <div className="pm-two">
          <Tabs label="Places remplies" value={fillKey} onChange={setFillKey} options={FILL_OPTIONS} />
          <Tabs label="Partage des formules" value={state.share} onChange={state.setShare} options={[{ value: "capacity", label: "Formule 2 selon sa capacité" }, { value: "split", label: "Moitié-moitié" }]} />
          <Tabs label="Prix d'un match visiteur" value={state.oppFee} onChange={state.setOppFee} options={["150", "200", "250", "300"].map((v) => ({ value: v, label: `${v} $` }))} />
          <Switch on={state.keepReserve} onChange={state.setKeepReserve}>Garder la réserve de 20 %</Switch>
        </div>
        <details className="pm-card">
          <summary>Programmes activés dans la simulation ({all.length - state.off.length} sur {all.length})</summary>
          <div className="pm-fields">{all.map((r) => <label key={r.id} className="pm-check"><input type="checkbox" checked={!state.off.includes(r.id)} onChange={(e) => state.setOff(e.target.checked ? state.off.filter((x) => x !== r.id) : [...state.off, r.id])} /><span><Badge side={r.side} /> {r.name}</span></label>)}</div>
        </details>
        {!chargesRead ? <Note title="Frais fixes pas lus" tone="warn">Le résultat est trop haut. Recharge la page.</Note> : null}
        <div className="pm-kpis">
          <Kpi href="#h2" value={fmtCAD(w.nvT.revenue)} label="Revenus, avant taxes" sub="Programmes filles seulement" />
          <Kpi href="#h2" value={fmtPct(w.nvT.margin)} label="Marge New Valkyria" sub={w.nvT.margin >= 0.5 ? "Ta cible de 50 % est atteinte" : "Sous ta cible de 50 %"} tone={tone(w.nvT.margin)} />
          <Kpi href="#h3" value={fmtCAD(Math.max(0, w.pay.available * 0.2))} label="Réserve de 20 %" sub={`${state.keepReserve ? "Enlevée de" : "Pas enlevée de"} ${fmtCAD(w.pay.available)} après frais fixes`} />
          <Kpi href="#h3" value={fmtCAD(w.pay.gross)} label="Ta paie versée par New Valkyria, l'hiver" sub={`Environ ${fmtCAD(w.pay.net)} net`} tone={w.pay.gross > 0 ? "good" : "bad"} />
        </div>
        <Bars rows={[...w.nv].sort((a, c) => c.profit - a.profit).map((r) => ({ id: r.id, label: r.name, value: r.profit, meta: `${fmtPct(r.margin)} · ${r.enrolled}/${r.cap}` }))} />
        <div className="pm-table"><table>
          <thead><tr><th scope="col">Les 3 scénarios</th><th scope="col" className="num">Revenus NV</th><th scope="col" className="num">Marge NV</th><th scope="col" className="num">Frais fixes</th><th scope="col" className="num">Paie NV brute</th><th scope="col" className="num">Perso déjà prévu, brut</th><th scope="col" className="num">Net estimé</th></tr></thead>
          <tbody>{[0.7, 0.85, 1].map((x) => { const s = at(x); return <tr key={x}><th scope="row">{Math.round(x * 100)} %</th><td className="num">{fmtCAD(s.nvT.revenue)}</td><td className="num" data-tone={tone(s.nvT.margin)}>{fmtPct(s.nvT.margin)}</td><td className="num">{fmtCAD(s.fixed)}</td><td className="num">{fmtCAD(s.pay.gross)}</td><td className="num">{fmtCAD(s.persoGross)}</td><td className="num">{fmtCAD(s.pay.net + s.persoNet)}</td></tr>; })}</tbody>
        </table></div>
      </section>
      <section id="h2">
        <h2>Programmes filles</h2>
        {w.nv.length ? <Rows rows={w.nv} label="Programme" /> : <p>Aucun programme activé.</p>}
        <p className="pm-soft">12 filles maximum par gymnase. Formule 1 à 660 $, sous le plafond de 675 $. La ligue interne 5v5 futsal du samedi de jour est incluse dans les deux formules.</p>
      </section>
      <section id="h-recoit">
        <h2>Quand la famille achète, elle reçoit quoi ?</h2>
        <div className="pm-two">{WINTER_OFFERS.map((o) => <div key={o.title} className="pm-card pm-list"><h3>{o.title}</h3><ul>{o.items.map((x) => <li key={x}>{x}</li>)}</ul></div>)}</div>
      </section>
      <section id="h-matchs">
        <h2>Matchs Élite et ligue interne 5v5 futsal</h2>
        <div className="pm-two">
          <div className="pm-card pm-list"><h3>Élite · Terrebonne, dimanche 16 h 30–19 h 00</h3><ul>
            <li>1 h 30 de pratique ensemble, puis 1 h de match en convocation 10 et 10.</li>
            <li>5 dates « Équipes de loin » : 1 h de match, 30 min de pause, 1 h de match.</li>
            {matches ? <li>Familles {fmtCAD(matches.revenue - matches.visitors)} · équipes visiteuses {fmtCAD(matches.visitors)} · reste {fmtCAD(matches.profit)} ({fmtPct(matches.margin)}).</li> : null}
          </ul></div>
          <div className="pm-card pm-list"><h3>Ligue interne 5v5 futsal · Chambéry, samedi 12 h–16 h</h3><ul>
            <li>6 sorties × 2 matchs = 12 matchs, pour ne pas déplacer les parents pour un seul match.</li>
            <li>Incluse dans les deux formules de Pré-académie : elle n&apos;est plus vendue à part.</li>
            <li>Coûts répartis dans les formules : gymnase 840 $, encadrement 696 $, arbitres et autres 800 $.</li>
          </ul></div>
        </div>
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
        {w.perso.length ? <Rows rows={w.perso} label="Activité perso d'hiver" /> : <p>Aucune activité perso activée.</p>}
        <p>Ta paie de ces activités : {fmtCAD(w.persoGross)} brut, environ {fmtCAD(w.persoNet)} net.{input.persoPlan ? " L'ajout d'hiver du plan 300K (dimanches, Camp des Fêtes, relâche) est compté plus bas, dans ton année au complet." : ""}</p>
      </section>
      <section id="h5">
        <h2>Maximum de coachs sur place</h2>
        <p>Le nombre de coachs présents en même temps sur un même terrain. Un coach de plus seulement si le ratio le justifie.</p>
        <div className="pm-table"><table>
          <thead><tr><th scope="col">Programme</th><th scope="col">Surface</th><th scope="col">Joueurs au plus</th><th scope="col">Coachs sur place</th><th scope="col" className="num">Maximum</th></tr></thead>
          <tbody>{MAX_COACHES.map((c) => <tr key={c.program}><th scope="row"><Badge side={c.side} /> {c.program}</th><td>{c.surface}</td><td>{c.players}</td><td>{c.coaches}</td><td className="num">{c.max}</td></tr>)}</tbody>
        </table></div>
        <p className="pm-soft">Tous lieux confondus, la semaine B demande au plus {peak.count} coachs en même temps ({DAYS[peak.day].toLowerCase()} {clock(peak.at)}).</p>
        <div className="pm-card pm-list"><h3>Règles d&apos;horaire et d&apos;encadrement</h3><ul>{WINTER_RULES.map((x) => <li key={x}>{x}</li>)}</ul></div>
      </section>
      <CalendarLink week="A" off={offOf({ summerOn: state.summerOn, planOn: state.planOn, off: state.off })} plan={input.persoPlan} fill={fillKey} />
      <section id="h6">
        <h2>Terrains, dimensions et occupation</h2>
        <Tabs label="Places remplies" value={fillKey} onChange={setFillKey} options={FILL_OPTIONS} />
        <FieldDensityGrid groups={winterFields([...w.nv, ...w.perso], fill)} />
      </section>
      <section id="h7">
        <h2>Effectifs et pyramide d&apos;âges</h2>
        <AgePyramid now={ages} fill={fill} summary />
      </section>
      <section id="h8">
        <h2>Craintes des familles et réponses du plan</h2>
        <Grid cols={["Crainte", "Ce que disent les familles", "Réponse", "Ce qu'on a corrigé"]} rows={WINTER_FEARS} />
      </section>
      <section id="h9">
        <h2>Calendrier des clubs</h2>
        <Grid cols={["Groupe", "Jour retenu", "Pourquoi", "À vérifier"]} rows={WINTER_CLUBS} />
        <p><Link href="/admin/lancement/horaire?saison=Hiver%202027-2028&vue=clubs">Ouvrir la grille des clubs</Link></p>
      </section>
      <section id="h10">
        <h2>Rétention de l&apos;hiver vers l&apos;été</h2>
        <div className="pm-two">{WINTER_RETENTION.map(([t, d]) => <div key={t} className="pm-card pm-list"><h3>{t}</h3><p>{d}</p></div>)}</div>
      </section>
      <section id="h11">
        <h2>Plan d&apos;action de l&apos;hiver</h2>
        <ol className="pm-steps">{WINTER_STEPS.map(([t, d]) => <li key={t}><strong>{t}</strong><p>{d}</p></li>)}</ol>
      </section>
      <TripSummary />
    </>
  );
}
