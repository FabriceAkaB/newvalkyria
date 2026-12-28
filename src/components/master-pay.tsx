"use client";

import Link from "next/link";
import { Check, CircleAlert, Circle } from "lucide-react";
import { useState } from "react";

import { Kpi, Lines, Note, Tabs } from "@/components/plan-maitre-parts";
import { Amount, Percent } from "@/components/pay-ui";
import { safeFetch } from "@/lib/admin-post";
import { loanSteps, MASTER_ID, PAY_GOALS, paceOf, payLadder, payWays, planWith, savedGoal, storeMasterPay, yearGrossFor, type PayGoal } from "@/lib/master-pay";
import { bankYears, estimateMortgage, homeCost, MORTGAGE_SOURCES, type MortgageProfile } from "@/lib/mortgage";
import { coverYear } from "@/lib/pay-by-year";
import { summarize, yearSheets, type PayRow } from "@/lib/pay-plan";
import { activeOf, type PayStore } from "@/lib/pay-store";
import { fmtCAD, pageSalary } from "@/lib/plan-maitre-ete-2027";
import type { Hypothesis } from "@/lib/salary-18";
import { computeSalary, type SalaryInput } from "@/lib/salary-season";
import { seasonTitle } from "@/lib/season-title";

const YEAR = 2027;
const NEXT = YEAR + 1;
const money = (c: number) => fmtCAD(c / 100);
const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("fr-CA", { month: "long", timeZone: "UTC" });
const MONTHS = Array.from({ length: 12 }, (_, i) => `${YEAR}-${String(i + 1).padStart(2, "0")}`);
const LADDER = [400_000, 500_000, 600_000, 800_000, 1_000_000];
const LENDING = [...MORTGAGE_SOURCES, { label: "Gouvernement du Canada : documents demandés", url: "https://www.canada.ca/en/financial-consumer-agency/services/mortgages/preapproval-qualify-mortgage.html" }, { label: "CELIAPP", url: "https://www.canada.ca/en/revenue-agency/services/tax/individuals/topics/first-home-savings-account.html" }, { label: "Régime d'accession à la propriété", url: "https://www.canada.ca/en/revenue-agency/services/tax/individuals/topics/rrsps-related-plans/what-home-buyers-plan.html" }];

type Budget = Parameters<typeof pageSalary>[2];
type Input = SalaryInput & { store: PayStore };

/** Un seul calcul pour la paie et la maison : le moteur de Ma paie, avec le budget du Plan maître et ce que JP vient d'écrire. */
export function useMasterPay(input: Input | null, budgetAt: (fill: number) => Budget, fill: number, hypothesis: Hypothesis) {
  const [store, setStore] = useState(input?.store ?? null);
  const saved = store ? savedGoal(store) : null;
  const [goal, setGoal] = useState<PayGoal>(saved?.goal ?? "net");
  const [cents, setCents] = useState<number | null>(saved?.cents ?? null);
  const [mortgage, setMortgage] = useState<MortgageProfile | null>(input?.store.mortgage ?? null);
  const [companyTax, setCompanyTax] = useState(store ? (activeOf(store).plan.companyTax ?? 0.205) : 0.205);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (!input || !store || !mortgage) return null;

  const base = coverYear(input, activeOf(store).plan, NEXT);
  const plan = cents ? planWith(base, goal, cents, mortgage) : { ...base, mode: "auto" as const, monthlyCents: null };
  const viewAt = (f: number) => {
    const p = pageSalary(input, plan, budgetAt(f), f);
    return computeSalary(input, p.plan, p.hypothesis);
  };
  const view = viewAt(fill);
  // Le même montant chaque mois : ce qu'une saison peut payer, partagé également entre ses mois.
  const flat = pageSalary(input, { ...base, mode: "auto" }, budgetAt(fill), fill);
  const steadyView = cents ? computeSalary(input, flat.plan, flat.hypothesis) : view;
  const steady = steadyView.result.blocks.filter((b) => b.season.source !== "cours" && b.window.from.startsWith(String(YEAR))).map((b) => {
    const nets = steadyView.can.rows.filter((r) => r.month >= b.window.from && r.month <= b.window.to).map((r) => r.netCents);
    return { season: b.season.label, ...b.window, low: Math.min(...nets), high: Math.max(...nets) };
  });
  const of = (rows: PayRow[]) => summarize(rows.filter((r) => r.year === YEAR));
  const can = of(view.can.rows);
  const want = cents ? of(view.want.rows) : null;
  const missingNet = want ? Math.max(0, want.netCents - can.netCents) : 0;
  const netAt = (f: number) => of(viewAt(f).can.rows).netCents;
  // Le plus petit remplissage qui paie toute l'année voulue.
  const needFill = want && missingNet > 100 ? ([0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1].find((f) => f > fill && want.netCents - netAt(f) <= 100) ?? null) : null;
  const lead = planLead(input, plan, hypothesis);
  const profile = plan.profile;
  const gross = cents ? yearGrossFor(goal, cents, profile, mortgage) : Math.round((can.grossCents / Math.max(1, view.can.rows.filter((r) => r.year === YEAR && r.line.grossCents).length)) * 12);
  const pace = gross ? paceOf(gross, profile) : null;
  const kept = activeOf(store);
  // « Gardé » veut dire : le même montant, la même maison et les mêmes programmes que l'écran.
  const changed = kept.id !== MASTER_ID || JSON.stringify([goal === "maison" ? "brut" : goal, plan.monthlyCents, mortgage, hypothesis]) !== JSON.stringify([kept.plan.mode, kept.plan.monthlyCents, store.mortgage, kept.plan.hypo]);

  async function keep() {
    const next = storeMasterPay(store!, { ...plan, payTo: activeOf(store!).plan.payTo, companyTax: activeOf(store!).plan.companyTax }, hypothesis, mortgage!);
    if (!next) return setMsg({ ok: false, text: "Ma paie a déjà 12 plans : enlèves-en un d'abord." });
    setBusy(true);
    setMsg(null);
    const res = await safeFetch("/api/admin/lancement-salaire", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "save", store: next }) });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg({ ok: false, text: json.error ?? "Pas enregistré. Réessaie." });
    setStore({ ...next, rev: json.rev });
    setMsg({ ok: true, text: "Gardé dans Ma paie, sous « Mon plan maître ». Tes autres plans n'ont pas changé." });
  }
  return {
    year: YEAR, input, view, steady, winterSimulated: flat.winterSimulated, can, want, missingNet, needFill, lead, pace, profile, goal, cents, mortgage, companyTax, changed, busy, msg, keep,
    home: pace ? estimateMortgage(mortgage, pace.yearGrossCents) : null,
    setGoal: (g: PayGoal) => {
      // On garde le même niveau de vie en changeant de point de départ.
      setCents(pace && mortgage ? (g === "maison" ? (estimateMortgage(mortgage, pace.yearGrossCents)?.priceCents ?? 40_000_000) : Math.round((g === "net" ? pace.netCents : g === "brut" ? pace.grossCents : pace.outCents) / 10_000) * 10_000) : null);
      setGoal(g);
      setMsg(null);
    },
    setCents: (c: number | null) => (setCents(c), setMsg(null)), setMortgage: (m: MortgageProfile) => (setMortgage(m), setMsg(null)), setCompanyTax
  };
}
/** Le même plan avec les achats du lancement complet, celui que Ma paie lit. */
const planLead = (input: Input, plan: Parameters<typeof computeSalary>[1], h: Hypothesis) => summarize(computeSalary(input, plan, h).can.rows.filter((r) => r.year === YEAR)).netCents;
export type MasterPay = NonNullable<ReturnType<typeof useMasterPay>>;

function Keep({ pay }: { pay: MasterPay }) {
  return (
    <div className="pm-keep">
      <button type="button" className="admin-btn-primary" disabled={pay.busy || !pay.changed} onClick={pay.keep}>{pay.busy ? "J'enregistre…" : pay.changed ? "Garder dans Ma paie" : "Déjà gardé"}</button>
      {pay.msg ? <span role="status" data-tone={pay.msg.ok ? "good" : "bad"}>{pay.msg.text}</span> : null}
    </div>
  );
}

export function PayPanel({ pay }: { pay: MasterPay }) {
  const { can, want, pace, view, goal } = pay;
  const rows = new Map(view.can.rows.map((r) => [r.month, r]));
  const asked = new Map(view.want.rows.map((r) => [r.month, r.netCents]));
  const seasonOf = (m: string) => view.result.blocks.find((b) => b.season.source !== "cours" && m >= b.window.from && m <= b.window.to)?.season.label ?? null;
  const top = Math.max(1, ...MONTHS.map((m) => rows.get(m)?.netCents ?? 0));
  const sheet = yearSheets(view.can).find((s) => s.year === YEAR);
  const ways = pace ? payWays(pace.outCents * 12, pay.companyTax, pay.profile) : [];
  const best = ways.length ? ways.reduce((a, b) => (b.netCents > a.netCents ? b : a)) : null;
  const dividend = view.dividends.find((d) => d.month === `${YEAR}-12`);
  return (
    <>
      <p>Écris ce que tu veux par mois. La page dit ce que tes simulations peuvent payer, et quand : l&apos;été te paie de mai à octobre, l&apos;hiver de novembre à avril.</p>
      <Tabs label="Je pars de" value={goal} onChange={pay.setGoal} options={PAY_GOALS} />
      <div className="pm-fields"><Amount key={goal} label={goal === "maison" ? "Prix de la maison visée" : "Montant par mois"} value={pay.cents} placeholder="Le plus possible" onChange={pay.setCents} /></div>
      {goal === "maison" && pay.cents && !homeCost(pay.mortgage, pay.cents) ? <Note title="Ta mise de fonds est trop petite pour ce prix" tone="warn">Augmente-la dans la section 9, ou vise un prix plus bas.</Note> : null}
      {pace ? (
        <div className="pm-kpis">
          <Kpi href="#paie-mois" value={money(pace.netCents)} label="Dans tes poches, par mois" sub="Après tous tes impôts, sur une année complète" tone="good" />
          <Kpi href="#paie-mois" value={money(pace.grossCents)} label="Salaire avant impôts" sub={`${money(pace.taxCents)} d'impôts et de cotisations`} />
          <Kpi href="#paie-mois" value={money(pace.outCents)} label="Sort du compte de l'académie" sub={`Avec ${money(pace.employerCents)} de charges d'employeur`} tone="warn" />
          <Kpi href="#s9" value={pay.home ? money(pay.home.priceCents) : "—"} label="Maison possible à ce salaire" sub="Une fois ce revenu prouvé" />
        </div>
      ) : null}
      <Note title={want ? (pay.missingNet <= 100 ? `Oui, tes simulations paient ton plan en ${YEAR}` : `En ${YEAR}, il manque ${money(pay.missingNet)} net`) : `En ${YEAR}, tu peux te payer ${money(can.netCents)} net`} tone={pay.missingNet > 100 ? "warn" : undefined}>
        Tu recevrais {money(can.netCents)} net{want ? ` sur les ${money(want.netCents)} voulus` : ""}. Ça sort {money(can.costCents)} du compte.{" "}
        {pay.missingNet > 100 ? (pay.needFill ? `Pour tout payer, il faut remplir tes programmes à ${Math.round(pay.needFill * 100)} %.` : "Même avec tous ces programmes pleins, ça ne suffit pas : vise moins, ou change tes prix et tes coûts.") : ""}
      </Note>
      <h3 id="paie-stable">Le montant stable que tes saisons peuvent payer</h3>
      <div className="pm-two">{pay.steady.map((x) => <div key={x.season} className="pm-card pm-kpi"><strong>{money(x.low)}</strong><span>net par mois, {seasonTitle(x.season)}</span><small>De {monthName(x.from)} à {monthName(x.to)}{x.high - x.low > 10_000 ? `, jusqu'à ${money(x.high)} certains mois` : ""}</small></div>)}</div>
      <p>C&apos;est ce qu&apos;une banque aime : le même montant chaque mois, sans trou. {want ? <button type="button" className="pm-link" onClick={() => pay.setCents(null)}>Prendre ce montant stable</button> : "C'est ce que tu vois en ce moment. Écris un montant plus haut pour en viser un autre."}</p>
      <Keep pay={pay} />

      <h3 id="paie-mois">Mois par mois en {YEAR}</h3>
      <div className="pm-table"><table>
        <thead><tr><th scope="col">Mois</th><th scope="col" className="num">Tu veux, net</th><th scope="col" className="num">Tu reçois, net</th><th scope="col"><span className="sr-only">Barre</span></th><th scope="col" className="num">Avant impôts</th><th scope="col" className="num">Sort du compte</th><th scope="col">Payé par</th></tr></thead>
        <tbody>{MONTHS.map((m) => { const r = rows.get(m); const net = r?.netCents ?? 0; const w = asked.get(m) ?? 0; const by = seasonOf(m); return <tr key={m}><th scope="row">{monthName(m)}</th><td className="num">{want ? money(w) : "—"}</td><td className="num" data-tone={net && net >= w - 100 ? "good" : w ? "warn" : undefined}>{money(net)}</td><td className="pm-month"><span className="pm-track" aria-hidden><i style={{ width: `${(net / top) * 100}%` }} /></span></td><td className="num">{money((r?.line.grossCents ?? 0) + (r?.dividendCents ?? 0))}</td><td className="num">{money(r?.costCents ?? 0)}</td><td>{by ? seasonTitle(by) : "Aucune saison encore"}</td></tr>; })}</tbody>
        <tfoot><tr><th scope="row">Total</th><td className="num">{want ? money(want.netCents) : "—"}</td><td className="num">{money(can.netCents)}</td><td /><td className="num">{money(can.grossCents + can.dividendCents)}</td><td className="num">{money(can.costCents)}</td><td /></tr></tfoot>
      </table></div>
      <div className="pm-two">
        {sheet ? <div className="pm-card pm-list"><h3>Du compte de l&apos;académie à tes poches, en {YEAR}</h3><Lines lines={[
          { label: "Sort du compte", amount: can.costCents / 100 }, { label: "Charges d'employeur", how: "RRQ, RQAP, santé et normes du travail", amount: -can.employerCents / 100 },
          ...(can.companyTaxCents ? [{ label: "Impôt de la compagnie", how: "Sur le profit qui paie le dividende", amount: -can.companyTaxCents / 100 }] : []),
          { label: "Impôt fédéral", amount: -sheet.federalCents / 100 }, { label: "Impôt du Québec", amount: -sheet.quebecCents / 100 },
          { label: "Tes cotisations", how: "RRQ, RQAP, assurance-emploi et santé", amount: -(sheet.rrqCents + sheet.rqapCents + sheet.eiCents + sheet.healthCents) / 100 }
        ]} total={{ label: "Dans tes poches", amount: can.netCents / 100 }} /></div> : null}
        <div className="pm-card pm-list"><h3>À savoir</h3><ul>
          <li>Un mois peut dépasser ce que tu veux : avec moins de mois payés en {YEAR}, ton taux d&apos;impôt est plus bas.</li>
          <li>Ces montants sont avant les 15 % de TPS et TVQ : cet argent ne sert jamais à te payer.</li>
          <li>Avec les achats de ton lancement complet, tu recevrais {money(pay.lead)} net : il compte sa plus grosse trousse et les box de Noël. Une fois ton plan gardé, Ma paie montre ce chiffre-là.</li>
          <li>{pay.winterSimulated ? "Novembre et décembre viennent de l'Hiver 2027-2028 du Lancement de saison (New Valkyria seulement), au même remplissage, avec tes frais fixes connus." : "Novembre et décembre viennent de la saison en cours : ta simulation d'hiver n'a pas assez de chiffres."} Les frais sans montant ne sont pas comptés.</li>
        </ul><p><Link href="/admin/lancement/salaire">Ouvrir Ma paie</Link></p></div>
      </div>

      {best ? <>
        <h3 id="dividendes">Salaire ou dividendes ?</h3>
        <p>Le même {money(pace!.outCents * 12)} qui sort de l&apos;académie en une année, payé de trois façons. Un dividende se paie avec un profit déjà imposé, puis tu paies encore ton impôt dessus.</p>
        <Tabs label="Impôt de la compagnie, à confirmer avec Félix" value={String(pay.companyTax)} onChange={(v) => pay.setCompanyTax(Number(v))} options={[{ value: "0.205", label: "20,5 % (moins de 5 500 heures payées)" }, { value: "0.112", label: "11,2 % (petite entreprise)" }]} />
        <div className="pm-table"><table>
          <thead><tr><th scope="col">Façon</th><th scope="col" className="num">Salaire</th><th scope="col" className="num">Dividende</th><th scope="col" className="num">Impôt de la compagnie</th><th scope="col" className="num">Charges d&apos;employeur</th><th scope="col" className="num">Tes impôts</th><th scope="col" className="num">Dans tes poches</th><th scope="col" className="num">Nouvel espace REER</th></tr></thead>
          <tbody>{ways.map((w) => <tr key={w.key}><th scope="row">{w.label}</th><td className="num">{money(w.salaryCents)}</td><td className="num">{money(w.dividendCents)}</td><td className="num">{money(w.companyTaxCents)}</td><td className="num">{money(w.employerCents)}</td><td className="num">{money(w.taxCents)}</td><td className="num" data-tone={w === best ? "good" : undefined}><b>{money(w.netCents)}</b></td><td className="num">{money(w.rrspCents)}</td></tr>)}</tbody>
        </table></div>
        <Note title={best.key === "salaire" ? "Le salaire gagne" : `« ${best.label} » laisse ${money(best.netCents - ways[0].netCents)} de plus par année`}>
          {best.key === "salaire" ? "Tu gardes plus, et c'est le revenu le plus simple à prouver à une banque." : "Mais pour ta maison, garde surtout un salaire : il se prouve avec un talon et un T4, et lui seul crée de l'espace REER et une rente de la RRQ."} {dividend?.maxCents ? `En décembre ${YEAR}, ton plan laisserait jusqu'à ${money(dividend.maxCents)} de dividende.` : `En décembre ${YEAR}, il ne reste pas de profit pour un dividende : tout va à ton salaire.`} À valider avec ton comptable.
        </Note>
      </> : null}
    </>
  );
}

export function HomePanel({ pay, oldTax }: { pay: MasterPay; oldTax: boolean }) {
  const m = pay.mortgage;
  const up = (x: Partial<MortgageProfile>) => pay.setMortgage({ ...m, ...x });
  const nets = [...LADDER, ...(pay.pace ? [Math.round(pay.pace.netCents / 10_000) * 10_000] : [])];
  const ladder = payLadder(nets, pay.profile, m);
  const mine = pay.pace ? Math.round(pay.pace.netCents / 10_000) * 10_000 : null;
  const sheets = yearSheets(pay.view.can).filter((s) => s.year <= NEXT);
  const banks = bankYears(m, sheets, pay.profile.otherIncomeCents);
  const first = sheets.find((s) => s.grossCents + s.dividendCents > 0)?.year ?? null;
  const steps = loanSteps({ mortgage: m, done: m.file, paidMonths: pay.input.paid?.length ?? 0, firstPayYear: first, oldTax });
  const done = steps.filter((s) => s.state === "fait").length;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const tick = (key: string) => {
    const file = { ...m.file };
    if (file[key]) delete file[key];
    else file[key] = today;
    up({ file });
  };
  return (
    <>
      <p>Combien tu pourrais emprunter selon ton salaire, quand une banque l&apos;acceptera, et quoi préparer. C&apos;est une estimation, jamais une préapprobation.</p>
      <div className="pm-fields">
        <Amount label="Ta mise de fonds" value={m.downCents} placeholder="Le minimum" onChange={(downCents) => up({ downCents })} />
        <Amount label="Tes dettes, par mois" value={m.debtsCents} placeholder="Auto, cartes, prêts" onChange={(debtsCents) => up({ debtsCents })} />
        <Percent label="Taux d'intérêt" value={m.rate} max={25} onChange={(rate) => rate !== null && up({ rate })} />
        <Amount label={`Ton revenu déclaré en ${YEAR - 1}`} value={m.declared[String(YEAR - 1)] ?? null} placeholder="Ligne 15000" onChange={(c) => { const declared = { ...m.declared }; if (c === null) delete declared[String(YEAR - 1)]; else declared[String(YEAR - 1)] = c; up({ declared }); }} />
      </div>
      <label className="pm-check"><input type="checkbox" checked={m.firstHome} onChange={(e) => up({ firstHome: e.target.checked })} /> C&apos;est ma première maison</label>
      {m.debtsCents === null ? <Note title="Il manque tes dettes par mois" tone="warn">Elles comptent pour 0 $ pour l&apos;instant : la vraie maison est peut-être plus petite.</Note> : null}

      <h3 id="maison-salaire">Quel salaire, pour quelle maison</h3>
      <div className="pm-table"><table>
        <thead><tr><th scope="col">Ta paie, net par mois</th><th scope="col" className="num">Avant impôts, par année</th><th scope="col" className="num">Sort du compte, par mois</th><th scope="col" className="num">Maison possible</th><th scope="col" className="num">Prêt</th><th scope="col" className="num">Mise de fonds</th><th scope="col" className="num">Coût par mois</th></tr></thead>
        <tbody>{ladder.map(({ pace, home }) => { const me = mine !== null && Math.abs(pace.netCents - mine) < 100; return <tr key={pace.netCents} data-me={me || undefined}><th scope="row">{money(pace.netCents)}{me ? <small>ton plan</small> : null}</th><td className="num">{money(pace.yearGrossCents)}</td><td className="num">{money(pace.outCents)}</td><td className="num"><b>{home ? money(home.priceCents) : "aucune"}</b></td><td className="num">{home ? money(home.loanCents) : "—"}</td><td className="num">{home ? money(home.downCents) : "—"}</td><td className="num">{home ? money(home.monthlyCents) : "—"}</td></tr>; })}</tbody>
      </table></div>
      <p className="pm-soft">Pour 12 mois à ce salaire. Règles : ton logement prend au plus {Math.round(m.gds * 100)} % de ton revenu avant impôts, et {Math.round(m.tds * 100)} % avec tes dettes, testé à un taux 2 points plus haut que le tien. « Coût par mois » : paiement, taxes et chauffage.</p>

      <h3 id="maison-quand">Quand une banque comptera ce revenu</h3>
      <div className="pm-table"><table>
        <thead><tr><th scope="col">Tu peux demander</th><th scope="col">Avec quelles preuves</th><th scope="col" className="num">Revenu compté</th><th scope="col" className="num">Maison possible</th><th scope="col" className="num">Prêt</th></tr></thead>
        <tbody>{banks.map((b) => { const income = b.averageCents ?? b.incomeCents; const h = income ? estimateMortgage(m, income) : null; return <tr key={b.year}><th scope="row">Printemps {b.year + 1}</th><td>{b.averageCents === null ? `Avis de ${b.year} seulement : plus difficile, il manque ${b.year - 1}` : `Avis de ${b.year - 1} et ${b.year}${b.incomeCents < (b.previousCents ?? 0) ? ", l'année la plus basse compte" : ", en moyenne"}`}</td><td className="num">{money(income)}</td><td className="num"><b>{h ? money(h.priceCents) : "aucune"}</b></td><td className="num">{h ? money(h.loanCents) : "—"}</td></tr>; })}</tbody>
      </table></div>
      <p className="pm-soft">D&apos;après ce que tes simulations peuvent vraiment te payer, pas ce que tu veux. {NEXT} est une estimation : la même année qui se répète.</p>

      <h3 id="dossier-pret">Ton dossier de prêt : {done} sur {steps.length}</h3>
      <ul className="pm-file">{steps.map((x) => { const Icon = x.state === "fait" ? Check : x.state === "bloque" ? CircleAlert : Circle; return <li key={x.key} data-state={x.state}><Icon size={20} aria-hidden /><div><strong>{x.title}</strong><span className="sr-only">{x.state === "fait" ? "Fait" : x.state === "bloque" ? "Bloque ton dossier" : "À faire"}</span><p>{x.why} {x.link ? x.link.href.startsWith("#") ? <a href={x.link.href}>{x.link.label}</a> : <Link href={x.link.href}>{x.link.label}</Link> : null}</p></div>{x.manual ? <button type="button" className="admin-btn-ghost" onClick={() => tick(x.key)}>{x.state === "fait" ? "Pas fait" : "C'est fait"}</button> : null}</li>; })}</ul>
      <Keep pay={pay} />
      <Note title="Ce qui aide le plus ton dossier">Un salaire stable, le même chaque mois, pendant deux années complètes. Une grosse paie d&apos;un coup, un mois sans paie ou un revenu qui baisse nuit : la banque prend souvent l&apos;année la plus basse.</Note>
      <p className="pm-soft">Règles relues le 27 décembre 2026. Aucune page officielle ne dit comment une banque compte les dividendes d&apos;un propriétaire : demande-le à ton courtier. Sources : {LENDING.map((x, i) => <span key={x.url}>{i ? " · " : ""}<a href={x.url} target="_blank" rel="noreferrer">{x.label}</a></span>)}</p>
    </>
  );
}
