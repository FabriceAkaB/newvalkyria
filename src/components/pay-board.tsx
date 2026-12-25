"use client";

import { Check, CircleAlert, Download, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { BankNote } from "@/components/bank-note";
import { PayBars, PayLines, Split, type PaySeries } from "@/components/pay-charts";
import { Dates, HypothesisCard, Season } from "@/components/pay-money";
import { PayMortgage } from "@/components/pay-mortgage";
import { MonthDetail, PayPlanner } from "@/components/pay-planner";
import { PaidPays, PayTaxes } from "@/components/pay-taxes";
import { PayYears } from "@/components/pay-year";
import { Amount, cash, monthName, MonthSelect, show } from "@/components/pay-ui";
import { safeFetch } from "@/lib/admin-post";
import { dollars } from "@/lib/launch-calculator";
import { addMonths } from "@/lib/launch-cash";
import { mortgageHorizons, safeMonths } from "@/lib/mortgage";
import { groupRows, moneySplit, netFor, reachedOn, summarize, type PayRow, type Step } from "@/lib/pay-plan";
import { activeOf, MAX_SCENARIOS, type PayStore } from "@/lib/pay-store";
import { sum } from "@/lib/payroll-tax";
import { defaultStart, type Hypothesis, type SalaryPlan } from "@/lib/salary-18";
import { computeSalary, neededFill, type SalaryInput } from "@/lib/salary-season";

type Tab = "apercu" | "annees" | "plan" | "impots" | "maison" | "argent" | "versees";
const TABS: [Tab, string][] = [["apercu", "Aperçu"], ["annees", "Par année"], ["plan", "Mon plan"], ["impots", "Impôts"], ["maison", "Hypothèque"], ["argent", "L'argent de l'académie"], ["versees", "Paies versées"]];
const STEPS: [Step, string][] = [["mois", "Mois"], ["trimestre", "Trimestre"], ["annee", "Année"]];
type Basis = "plan" | "possible";
interface Prefs {
  step: Step;
  basis: Basis;
  /** Nombre de mois montrés ; 0 = tout le plan ; -1 = de tel mois à tel mois. */
  span: number;
  from: string;
  to: string;
}
const PREFS: Prefs = { step: "mois", basis: "plan", span: 0, from: "", to: "" };
const PREF_KEY = "nv-ma-paie";

/** Ma rémunération (cahier de JP, 25 déc. 2026). Tout l'écran lit un seul calcul (`computeSalary`) : cartes, graphiques,
 *  tableau, export et hypothèque ne peuvent pas se contredire. Une prévision n'est jamais montrée comme de l'argent versé. */
export function PayBoard({ input }: { input: SalaryInput & { store: PayStore } }) {
  const router = useRouter();
  const [store, setStore] = useState<PayStore>(input.store);
  const [past, setPast] = useState<PayStore[]>([]);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error" | "conflict">("idle");
  const [msg, setMsg] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("apercu");
  const [prefs, setPrefs] = useState<Prefs>(PREFS);
  const [other, setOther] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const dirty = useRef(false);
  const rev = useRef(input.store.rev);
  const touched = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1);
      if (h === "dividendes") setTab("plan");
      else if (h === "banque") setTab("argent");
      else if (TABS.some(([k]) => k === h)) setTab(h as Tab);
    };
    read();
    window.addEventListener("hashchange", read);
    try {
      const p = JSON.parse(localStorage.getItem(PREF_KEY) ?? "null");
      if (p && typeof p === "object") setPrefs({ step: STEPS.some(([k]) => k === p.step) ? p.step : "mois", basis: p.basis === "possible" ? "possible" : "plan", span: Number.isInteger(p.span) ? p.span : 0, from: String(p.from ?? ""), to: String(p.to ?? "") });
    } catch {
      /* mémoire de l'appareil bloquée : les filtres de départ suffisent */
    }
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const filter = (p: Partial<Prefs>) =>
    setPrefs((x) => {
      const next = { ...x, ...p };
      try {
        localStorage.setItem(PREF_KEY, JSON.stringify(next));
      } catch {
        /* rien à garder */
      }
      return next;
    });
  const go = (t: Tab) => {
    setTab(t);
    history.replaceState(null, "", `#${t}`);
  };

  const change = (next: PayStore) => {
    // Une suite de touches compte pour un seul retour en arrière.
    const now = Date.now();
    if (now - touched.current > 1200) setPast((l) => [...l.slice(-29), store]);
    touched.current = now;
    dirty.current = true;
    setMsg(null);
    setStore(next);
  };
  const undo = () => {
    const last = past[past.length - 1];
    if (!last) return;
    touched.current = 0;
    dirty.current = true;
    setPast(past.slice(0, -1));
    setStore(last);
  };
  const scenario = activeOf(store);
  const plan = scenario.plan;
  const setPlan = (p: SalaryPlan) => change({ ...store, scenarios: store.scenarios.map((s) => (s.id === scenario.id ? { ...s, plan: p } : s)) });
  const up = (p: Partial<SalaryPlan>) => setPlan({ ...plan, ...p });
  const hypo = (p: Partial<Hypothesis>) => up({ hypo: { ...plan.hypo, ...p } });

  const post = async (body: unknown) => {
    const res = await safeFetch("/api/admin/lancement-salaire", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(json.error ?? "Pas enregistré : réessaie dans un moment."), { status: res.status });
    return json;
  };
  // Chaque changement s'enregistre tout seul, une seconde après le dernier, l'un après l'autre.
  useEffect(() => {
    if (!dirty.current || state === "conflict") return;
    const t = setTimeout(() => {
      queue.current = queue.current.then(async () => {
        setState("saving");
        try {
          const r = await post({ action: "save", store: { ...store, rev: rev.current } });
          rev.current = r.rev;
          dirty.current = false;
          setState("saved");
        } catch (e) {
          setState((e as { status?: number }).status === 409 ? "conflict" : "error");
          setMsg(e instanceof Error ? e.message : "Pas enregistré.");
        }
      });
    }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- un changement d'état d'enregistrement ne relance pas l'envoi
  }, [store]);

  const h = plan.hypo.on ? plan.hypo : null;
  const view = useMemo(() => computeSalary(input, plan, h), [input, plan, h]);
  // En hypothèse, le lancement tel quel reste à côté pour comparer.
  const real = useMemo(() => (h ? computeSalary(input, plan, null) : view), [input, plan, h, view]);
  const need = useMemo(() => (real.missingCents ? neededFill(input, plan) : null), [real.missingCents, input, plan]);
  const versus = useMemo(() => {
    const s = store.scenarios.find((x) => x.id === other && x.id !== store.active);
    return s ? { name: s.name, view: computeSalary(input, s.plan, s.plan.hypo.on ? s.plan.hypo : null) } : null;
  }, [other, store, input]);

  const { ctx } = view;
  const all = ctx.months;
  // La période montrée, toujours à l'intérieur du plan.
  const span = prefs.span === -1 && all.includes(prefs.from) && all.includes(prefs.to) && prefs.from <= prefs.to ? { from: prefs.from, to: prefs.to } : { from: all[0], to: prefs.span > 0 && prefs.span < all.length ? all[prefs.span - 1] : all[all.length - 1] };
  const inside = (m: string) => m >= span.from && m <= span.to;
  const shown = all.filter(inside);
  const evaluation = prefs.basis === "plan" ? view.want : view.can;
  const rows = evaluation.rows.filter((r) => inside(r.month));
  const s = summarize(rows);
  const goal = view.goalCents === null ? null : Math.round((view.goalCents * shown.length) / all.length);
  const net = (list: PayRow[]) => sum(list, (r) => netFor(plan.mode, r));
  const paidRows = view.can.rows.filter((r) => r.state === "verse" && inside(r.month));
  const paidNet = sum(paidRows, (r) => r.depositCents);
  const possible = net(view.can.rows.filter((r) => inside(r.month)));
  const wanted = net(view.want.rows.filter((r) => inside(r.month)));
  const whole = shown.length === all.length;
  const auto = plan.mode === "auto";

  const bars = groupRows(rows, prefs.step);
  const canBars = groupRows(view.can.rows.filter((r) => inside(r.month)), prefs.step);
  const running = (list: number[]) => list.map(((t) => (v: number) => (t += v))(0));
  const perMonth = goal === null ? 0 : goal / Math.max(1, shown.length);
  const lastPaid = canBars.reduce((k, b, i) => (b.rows.some((r) => r.state === "verse") ? i : k), -1);
  const paidRun = running(canBars.map((b) => sum(b.rows, (r) => (r.state === "verse" ? r.depositCents : 0))));
  const otherRun = versus ? running(canBars.map((b) => net(versus.view.can.rows.filter((r) => b.rows.some((x) => x.month === r.month))))) : [];
  const series: PaySeries[] = [
    { key: "possible", label: "Prévu, selon l'argent de l'académie", values: running(canBars.map((b) => net(b.rows))) },
    ...(lastPaid >= 0 ? [{ key: "reel" as const, label: "Vraiment versé", values: paidRun.map((v, i) => (i <= lastPaid ? v : null)) }] : []),
    ...(goal !== null ? [{ key: "objectif" as const, label: "Objectif", values: running(canBars.map((b) => Math.round(perMonth * b.rows.length))) }] : []),
    ...(versus ? [{ key: "autre" as const, label: versus.name, values: otherRun }] : [])
  ];
  const next = view.want.rows.find((r) => r.state !== "verse" && r.state !== "non-verse" && r.line.grossCents + r.dividendCents > 0);
  const left = view.goalCents === null ? null : Math.max(0, view.goalCents - sum(view.can.rows, (r) => (r.state === "verse" ? netFor(plan.mode, r) : 0)));
  const open_ = view.want.rows.filter((r) => r.state !== "verse" && r.state !== "non-verse").length;
  const reached = view.goalCents === null ? null : reachedOn(view.can.rows, plan.mode, view.goalCents);
  const lastPay = [...rows].reverse().find((r) => r.line.grossCents > 0);
  const years = evaluation.years.filter((y) => rows.some((r) => r.year === y.year));
  const estimated = years.filter((y) => y.estimated).map((y) => y.year);
  const homes = mortgageHorizons(store.mortgage, view.can.rows.map((r) => ({ month: r.month, grossCents: r.line.grossCents, dividendCents: r.dividendCents })));
  const home = homes.filter((x) => x.incomeCents !== null).at(-1);

  // Le lancement reçoit toujours le plan réel, en brut, jamais une hypothèse.
  const ready = real.result.blocks.filter((b) => b.season.source === "lancement");
  const same = ready.length > 0 && ready.every((b) => input.packs.find((p) => p.season === b.season.label)?.settings.jpSalaryCents === b.payCents);
  const [busy, setBusy] = useState(false);
  const act = async (body: unknown, done: string): Promise<string | null> => {
    setBusy(true);
    try {
      await post(body);
      setMsg(done);
      router.refresh();
      return null;
    } catch (e) {
      const text = e instanceof Error ? e.message : "Erreur";
      setMsg(text);
      return text;
    } finally {
      setBusy(false);
    }
  };
  const duplicate = () => {
    if (store.scenarios.length >= MAX_SCENARIOS) return setMsg(`${MAX_SCENARIOS} scénarios au plus : supprimes-en un d'abord.`);
    const id = `s${Date.now().toString(36)}`;
    change({ ...store, active: id, scenarios: [...store.scenarios, { id, name: `${scenario.name} (copie)`.slice(0, 60), plan }] });
    setOther(scenario.id);
  };
  const exportCsv = () => {
    const n = (c: number) => (c / 100).toFixed(2).replace(".", ",");
    const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const head = ["Mois", "État", "Salaire brut", "Impôt fédéral retenu", "Impôt du Québec retenu", "RRQ", "RQAP", "Assurance-emploi", "Net déposé", "Net après impôt final", "Dividende brut", "Impôt sur le dividende", "Net total", "Charges de l'employeur", "Impôt de la compagnie", "Coût pour l'académie"];
    const body = rows.map((r) => [cell(monthName(r.month)), cell(r.state === "verse" ? "Versé" : "Prévu, non payé"), ...[r.line.grossCents, r.line.federalCents, r.line.quebecCents, r.line.rrqCents + r.line.rrq2Cents, r.line.rqapCents, r.line.eiCents, r.depositCents, r.salaryNetCents, r.dividendCents, r.dividendTaxCents, r.netCents, r.line.employer.totalCents, r.companyTaxCents, r.costCents].map(n)].join(";"));
    const text = [cell("SIMULATION : non payé, non utilisable comme preuve de revenu"), cell(`Scénario ${scenario.name} ; ${prefs.basis === "plan" ? "ce que JP veut" : "ce que l'académie peut payer"} ; fait le ${input.today} ; barème ${evaluation.years[0]?.version ?? ""}`), "", head.map(cell).join(";"), ...body].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff", text], { type: "text/csv;charset=utf-8" }));
    a.download = `simulation-paie-${span.from}-${span.to}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const passes = view.missingCents === 0;
  const verdict = auto ? null : (
    <div className="mda-card pr-verdict" data-ok={passes}>
      {passes ? <Check size={18} aria-hidden /> : <CircleAlert size={18} aria-hidden />}
      <p>
        {passes ? (
          <>
            <b>L&apos;académie peut payer tout ton plan.</b> Terrains, coachs et autres coûts sont déjà sortis.
          </>
        ) : (
          <>
            <b>
              L&apos;académie peut te laisser {dollars(net(view.can.rows))} net sur {dollars(net(view.want.rows))}.
            </b>{" "}
            Il manque {dollars(view.missingCents)} avant impôts.{" "}
            {need && !h ? (need.fill !== null ? `Il faudrait remplir tes programmes à ${Math.round(need.fill * 100)} %.` : need.missingAtFullCents < 100_000 ? "Il faudrait remplir tous tes programmes à 100 %." : `Même avec tous tes programmes pleins, il manquerait ${dollars(need.missingAtFullCents)}.`) : null}{" "}
            {input.bank.on && input.bank.cents ? null : "Le calcul part de 0 $ en banque : note ton vrai solde."}
          </>
        )}{" "}
        {tab === "argent" ? null : (
          <button type="button" className="pr-link" onClick={() => go("argent")}>
            Voir d&apos;où vient l&apos;argent
          </button>
        )}
      </p>
    </div>
  );

  return (
    <div className="sb">
      <style>{CSS}</style>
      <header className="pr-head">
        <div>
          <h1 className="mda-h1">
            Ma rémunération <span className="pr-badge">{paidRows.length ? "Réel et prévu" : "Simulation"}</span>
          </h1>
          <p>
            De {monthName(all[0])} à {monthName(all[all.length - 1])}, {all.length} mois. {paidRows.length ? `${paidRows.length} paie${paidRows.length > 1 ? "s" : ""} versée${paidRows.length > 1 ? "s" : ""}, le reste est prévu.` : "Rien n'est encore versé."}
          </p>
        </div>
        <div className="pr-actions">
          <label className="pr-pick">
            <span>Scénario</span>
            <select className="admin-input" value={store.active} onChange={(e) => change({ ...store, active: e.target.value })}>
              {store.scenarios.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="admin-btn-primary" onClick={() => go("plan")}>
            Modifier le plan
          </button>
          <details className="pr-menu">
            <summary aria-label="Exporter">
              <Download size={16} aria-hidden /> Exporter
            </summary>
            <div>
              <button type="button" onClick={exportCsv}>
                Tableau (Excel)
              </button>
              <a href={`/admin/lancement/salaire/rapport?de=${span.from}&a=${span.to}`}>Rapport à imprimer ou en PDF</a>
            </div>
          </details>
        </div>
      </header>

      <nav className="pr-tabs" aria-label="Sections de Ma paie">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" aria-current={tab === k ? "page" : undefined} onClick={() => go(k)}>
            {label}
          </button>
        ))}
      </nav>

      <div className="pr-status" role="status" data-bad={state === "error" || state === "conflict" || undefined}>
        <span>{msg ?? (state === "saving" ? "Enregistrement…" : state === "saved" ? "Plan enregistré." : "Chaque changement s'enregistre tout seul.")}</span>
        {state === "conflict" ? (
          <button type="button" className="admin-btn-ghost" onClick={() => window.location.reload()}>
            Recharger
          </button>
        ) : past.length ? (
          <button type="button" className="admin-btn-ghost" onClick={undo}>
            <Undo2 size={15} aria-hidden /> Annuler le dernier changement
          </button>
        ) : null}
      </div>

      {tab === "apercu" || tab === "impots" ? (
        <div className="pr-filters">
          <div className="sb-mode" role="group" aria-label="Période montrée">
            {[3, 6, 12, 18, 24].filter((n) => n < all.length).map((n) => (
              <button key={n} type="button" aria-pressed={prefs.span === n} onClick={() => filter({ span: n })}>
                {n} mois
              </button>
            ))}
            <button type="button" aria-pressed={whole && prefs.span !== -1} onClick={() => filter({ span: 0 })}>
              Tout ({all.length} mois)
            </button>
            <button type="button" aria-pressed={prefs.span === -1} onClick={() => filter({ span: -1, from: span.from, to: span.to })}>
              Choisir
            </button>
          </div>
          <div className="sb-mode" role="group" aria-label="Regrouper par">
            {STEPS.map(([k, label]) => (
              <button key={k} type="button" aria-pressed={prefs.step === k} onClick={() => filter({ step: k })}>
                {label}
              </button>
            ))}
          </div>
          {auto ? null : (
            <div className="sb-mode" role="group" aria-label="Chiffres montrés">
              <button type="button" aria-pressed={prefs.basis === "plan"} onClick={() => filter({ basis: "plan" })}>
                Ce que je veux
              </button>
              <button type="button" aria-pressed={prefs.basis === "possible"} onClick={() => filter({ basis: "possible" })}>
                Ce qui est possible
              </button>
            </div>
          )}
          {prefs.span === -1 ? (
            <div className="pr-range">
              <MonthSelect label="De" value={span.from} months={all} onChange={(m) => filter({ from: m, to: m > span.to ? m : span.to })} />
              <MonthSelect label="À" value={span.to} months={all.filter((m) => m >= span.from)} onChange={(m) => filter({ from: span.from, to: m })} />
            </div>
          ) : null}
        </div>
      ) : null}

      {h ? (
        <p className="pr-note">
          <CircleAlert size={16} aria-hidden /> Mode hypothèse : ces chiffres supposent d&apos;autres remplissages que ton lancement.{" "}
          <button type="button" className="pr-link" onClick={() => hypo({ on: false })}>
            Revenir à mon lancement
          </button>
        </p>
      ) : null}

      {tab === "apercu" ? (
        <>
          {verdict}
          <section className="pr-cards" aria-label="Les quatre chiffres importants">
            <article className="mda-card">
              <h2>Objectif net</h2>
              <strong>{goal === null ? "—" : dollars(goal)}</strong>
              {goal === null ? (
                <p>
                  Pas encore écrit.{" "}
                  <button type="button" className="pr-link" onClick={() => go("plan")}>
                    L&apos;écrire
                  </button>
                </p>
              ) : (
                <>
                  <div className="pr-bar" role="img" aria-label={`${goal ? Math.round((possible / goal) * 100) : 0} % de l'objectif est possible`}>
                    <i style={{ width: `${goal ? Math.min(100, (possible / goal) * 100) : 0}%` }} />
                  </div>
                  <dl>
                    <Line label="Dans ton plan" value={wanted} />
                    <Line label="Possible aujourd'hui" value={possible} />
                    <Line label={possible >= goal ? "En plus" : "Il manque"} value={Math.abs(goal - possible)} bad={possible < goal} />
                    <Line label="Vraiment versé" value={paidNet} />
                  </dl>
                </>
              )}
            </article>
            <article className="mda-card">
              <h2>Salaire brut</h2>
              <strong>{dollars(s.grossCents)}</strong>
              <dl>
                <Line label="Moyenne par mois" value={s.months ? Math.round(s.grossCents / s.months) : 0} />
                <Line label={lastPay ? `Dernière paie, ${monthName(lastPay.month, false)}` : "Dernière paie"} value={lastPay?.line.grossCents ?? 0} />
                <Line label="Dividendes, avant impôt" value={s.dividendCents} />
              </dl>
            </article>
            <article className="mda-card">
              <h2>Dans tes poches</h2>
              <strong>{dollars(s.netCents)}</strong>
              <dl>
                <Line label="Déposé sur tes paies" value={s.depositCents} />
                <Line label="Dividendes, après impôt" value={sum(rows, (r) => r.dividendCents - r.dividendTaxCents)} />
                <Line label={s.salaryNetCents >= s.depositCents ? "Rendu par l'impôt" : "À payer à l'impôt"} value={Math.abs(s.salaryNetCents - s.depositCents)} />
              </dl>
            </article>
            <article className="mda-card">
              <h2>Coût pour New Valkyria</h2>
              <strong>{dollars(s.costCents)}</strong>
              <dl>
                <Line label="Sort du compte" value={s.cashCents} />
                <Line label="Dont charges d'employeur" value={s.employerCents} />
                {plan.companyTax === null && s.dividendCents ? <div><dt>Impôt de la compagnie</dt><dd>à confirmer</dd></div> : <Line label="Impôt de la compagnie" value={s.companyTaxCents} />}
              </dl>
            </article>
          </section>

          <section className="pr-main">
            <div className="mda-card">
              <div className="pr-title">
                <h2>Ton net, accumulé</h2>
                {store.scenarios.length > 1 ? (
                  <select className="admin-input" aria-label="Comparer avec un autre scénario" value={versus ? other : ""} onChange={(e) => setOther(e.target.value)}>
                    <option value="">Comparer avec…</option>
                    {store.scenarios.filter((x) => x.id !== store.active).map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                ) : null}
              </div>
              <PayLines labels={canBars.map((b) => b.label)} series={series} />
            </div>
            <aside className="mda-card">
              <h2>Pour y arriver</h2>
              <dl>
                <div>
                  <dt>Reste à atteindre</dt>
                  <dd>{left === null ? "—" : dollars(left)}</dd>
                </div>
                <div>
                  <dt>Net par mois nécessaire</dt>
                  <dd>{left === null || !open_ ? "—" : cash(Math.ceil(left / open_))}</dd>
                </div>
                <div>
                  <dt>Objectif atteint</dt>
                  <dd>{reached ? monthName(reached) : view.goalCents === null ? "—" : "pas avec les chiffres d'aujourd'hui"}</dd>
                </div>
                <div>
                  <dt>Prochaine paie voulue</dt>
                  <dd>{next ? monthName(next.month) : "aucune"}</dd>
                </div>
                {next ? (
                  <div>
                    <dt>Brut, puis déposé</dt>
                    <dd>
                      {cash(next.line.grossCents)}
                      <small>{cash(next.depositCents)} déposé</small>
                    </dd>
                  </div>
                ) : null}
              </dl>
            </aside>
          </section>

          <section className="pr-second">
            <div className="mda-card">
              <h2>Brut et net</h2>
              <PayBars bars={bars} onOpen={(b) => (b.rows.length === 1 ? setOpen(b.rows[0].month) : filter({ span: -1, from: b.rows[0].month, to: b.rows.at(-1)!.month, step: "mois" }))} />
            </div>
            <div className="mda-card">
              <h2>Où va chaque 100 $ dépensé</h2>
              <Split parts={whole ? moneySplit(evaluation) : splitOf(rows)} total={s.costCents} />
            </div>
            <div className="mda-card">
              <h2>Impôts par année</h2>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Année</th>
                    <th scope="col">Brut</th>
                    <th scope="col">Impôts et cotisations</th>
                    <th scope="col">Net</th>
                  </tr>
                </thead>
                <tbody>
                  {years.map((y) => (
                    <tr key={y.year}>
                      <th scope="row">
                        {y.year}
                        {y.estimated ? <small>estimation</small> : null}
                      </th>
                      <td>{dollars(y.grossCents + y.dividendCents)}</td>
                      <td>{dollars(y.grossCents + y.dividendCents - y.netCents)}</td>
                      <td>
                        <b>{dollars(y.netCents)}</b>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button type="button" className="pr-link" onClick={() => go("impots")}>
                Voir le détail des impôts
              </button>
            </div>
            <div className="mda-card">
              <h2>Maison : ta capacité estimée</h2>
              {home?.result ? (
                <p className="pr-home">
                  <b>{dollars(home.result.priceCents)}</b>
                  <small>
                    après {home.months} mois de paie, si ton plan possible se réalise. Une estimation, pas une réponse de banque.
                  </small>
                </p>
              ) : (
                <p>{"Avec ces chiffres, aucun prêt ne passe les règles."}</p>
              )}
              <p className="sb-note">
                {safeMonths(store.mortgage) === null ? "Délai exigé par ta banque : pas encore connu." : `Ta banque demande ${store.mortgage.bankMonths} mois ; ton délai prudent est de ${safeMonths(store.mortgage)} mois.`} Revenu vraiment gagné jusqu&apos;ici : {dollars(sum(view.can.rows, (r) => (r.state === "verse" ? r.line.grossCents : 0)))}.
              </p>
              <button type="button" className="pr-link" onClick={() => go("annees")}>
                Voir ma fiche par année
              </button>
            </div>
          </section>
          {estimated.length ? <p className="sb-note">Les barèmes de {estimated.join(" et ")} ne sont pas publiés : ces années utilisent ceux de 2027. Les vrais montants vont bouger un peu.</p> : null}
        </>
      ) : null}

      {tab === "annees" ? (
        <>
          {auto ? null : (
            <div className="sb-mode" role="group" aria-label="Chiffres montrés">
              <button type="button" aria-pressed={prefs.basis === "plan"} onClick={() => filter({ basis: "plan" })}>
                Ce que je veux
              </button>
              <button type="button" aria-pressed={prefs.basis === "possible"} onClick={() => filter({ basis: "possible" })}>
                Ce qui est possible
              </button>
            </div>
          )}
          {verdict}
          <PayYears evaluation={evaluation} profile={store.mortgage} otherIncomeCents={plan.profile.otherIncomeCents} companyTax={plan.companyTax} onProfile={(mortgage) => change({ ...store, mortgage })} onPlan={() => go("plan")} />
        </>
      ) : null}

      {tab === "plan" ? <PayPlanner plan={plan} view={view} scenario={scenario} count={store.scenarios.length} today={input.today} onPlan={setPlan} onName={(name) => change({ ...store, scenarios: store.scenarios.map((x) => (x.id === scenario.id ? { ...x, name } : x)) })} onDuplicate={duplicate} onDelete={() => {
        const rest = store.scenarios.filter((x) => x.id !== scenario.id);
        change({ ...store, active: rest[0].id, scenarios: rest });
      }} onOpen={setOpen} /> : null}

      {tab === "impots" ? <PayTaxes years={years} rows={rows} step={prefs.step} plan={plan} onPlan={setPlan} /> : null}

      {tab === "maison" ? <PayMortgage profile={store.mortgage} rows={view.can.rows} onChange={(mortgage) => change({ ...store, mortgage })} /> : null}

      {tab === "versees" ? <PaidPays list={input.paid ?? []} months={all} today={input.today} busy={busy} onSend={act} /> : null}

      {tab === "argent" ? (
        <>
          {verdict}
          <div className="mda-card pr-want">
            <BankNote bank={input.bank.on ? { cents: input.bank.cents, on: input.bank.on } : null} />
            <Amount label="À toujours garder dans la compagnie" value={plan.reserveCents} placeholder={show(input.reserveCents ?? 0)} onChange={(c) => up({ reserveCents: c })} />
            <div>
              <p>
                À la fin du plan, il reste <b>{dollars(view.result.leftCents)}</b> dans la compagnie.
              </p>
              {view.result.hole ? (
                <p data-bad>
                  Même sans te payer, il manque {dollars(view.result.hole.cents)} en banque en {monthName(view.result.hole.month)}.
                </p>
              ) : null}
            </div>
          </div>
          <div className="sb-mode" role="group" aria-label="Quels chiffres utiliser">
            <button type="button" aria-pressed={!h} onClick={() => hypo({ on: false })}>
              Mon lancement
            </button>
            <button type="button" aria-pressed={Boolean(h)} onClick={() => hypo({ on: true })}>
              Mode hypothèse
            </button>
          </div>
          {h ? <HypothesisCard input={input} h={h} real={real.result.totalCents} now={view.result.totalCents} onChange={hypo} /> : null}
          <p>
            <b>Ta règle :</b> une saison te paie seulement 3 mois après l&apos;ouverture de ses ventes. Terrains, coachs et autres coûts sortent d&apos;abord. Montants en salaire brut.
          </p>
          {view.result.blocks.map((b, i) => (
            <Season key={b.season.label} b={b} dates={b.season.source === "cours" ? null :
              <Dates key={`${b.season.opensOn}${b.season.startsOn}${b.season.endsOn}`} b={b} min={i ? addMonths(view.result.blocks[i - 1].window.from, 1) : (plan.start ?? defaultStart(input.today))} last={i === view.result.blocks.length - 1} plan={plan} onPlan={up} onSave={(d) => act({ action: "dates", season: b.season.label, ...d }, "Dates enregistrées dans ton lancement.")} />
            } onNumbers={(n) => {
              const seasons = { ...plan.seasons };
              if (n) seasons[b.season.label] = n;
              else delete seasons[b.season.label];
              up({ seasons });
            }} />
          ))}
          {ready.length ? (
            <div className="sb-foot">
              <button type="button" className="admin-btn-primary" disabled={busy || same} onClick={() => act({ action: "apply", seasons: ready.map((b) => ({ season: b.season.label, cents: b.payCents })) }, "C'est mis dans ton lancement.")}>
                {same ? "Déjà dans ton lancement" : `Mettre ${ready.map((b) => `${dollars(b.payCents)} dans ${b.season.label}`).join(" et ")}`}
              </button>
            </div>
          ) : null}
        </>
      ) : null}

      <p className="sb-note">
        Simulation : rien n&apos;est payé, et ces chiffres ne sont pas une preuve de revenu. Ils supposent une compagnie incorporée ; ton comptable doit confirmer les taux avant une vraie paie. Le scénario choisi sert aussi dans <a href="/admin/revenus/responsable#ma-paie">Responsable financier</a> et <a href="/admin/revenus/dossier">Dossier financier</a>.
      </p>
      {open ? <MonthDetail month={open} view={view} plan={plan} onPlan={setPlan} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

/** Une période plus courte que le plan : l'impôt du mois vient des lignes elles-mêmes. */
function splitOf(rows: PayRow[]) {
  const s = summarize(rows);
  const tax = sum(rows, (r) => r.line.grossCents - r.salaryNetCents + r.dividendTaxCents);
  return [
    { key: "net", label: "Dans tes poches", cents: s.netCents },
    { key: "impots", label: "Impôts et cotisations", cents: tax },
    { key: "employeur", label: "Charges payées par l'académie", cents: s.employerCents },
    { key: "compagnie", label: "Impôt de la compagnie", cents: s.companyTaxCents }
  ].filter((x) => x.cents > 0);
}
function Line({ label, value, bad }: { label: string; value: number; bad?: boolean }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd data-bad={bad || undefined}>{dollars(value)}</dd>
    </div>
  );
}

const CSS = `
.admin-shell .sb { display: grid; gap: 20px; grid-template-columns: minmax(0, 1fr); color: var(--adm-text-2); font-variant-numeric: tabular-nums; }
.admin-shell .sb p { margin: 0; }
.admin-shell .sb .mda-card { margin: 0; }
.admin-shell .sb a { color: var(--adm-accent); }
.admin-shell .sb small { font-size: 0.8rem; color: var(--adm-text-3); }
.admin-shell .sb b { font-weight: 600; color: var(--adm-text); }
.admin-shell .sb [data-bad] { color: var(--adm-bad); }
.admin-shell .sb-note { font-size: 0.82rem; color: var(--adm-text-3); }
.admin-shell .sb-want { display: grid; gap: 16px; grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: start; }
.admin-shell .sb-field { display: grid; gap: 6px; font-size: 0.88rem; font-weight: 500; color: var(--adm-text-2); min-width: 0; }
.admin-shell .sb-input { position: relative; display: block; }
.admin-shell .sb-input .admin-input { width: 100%; min-height: 44px; padding-right: 28px; }
.admin-shell .sb-input small { position: absolute; right: 12px; top: 50%; transform: translateY(-50%); pointer-events: none; }
.admin-shell .sb-period { display: grid; gap: 14px; grid-template-columns: repeat(3, minmax(0, 1fr)) auto auto; align-items: end; }
.admin-shell .sb-period h2 { grid-column: 1 / -1; }
.admin-shell .sb .sb-period h2, .admin-shell .sb .sb-runs h2 { margin: 0; font-size: 1.05rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .sb-field select.admin-input, .admin-shell .sb-field input[type="date"] { width: 100%; min-height: 44px; }
.admin-shell .sb-lines li > span::first-letter { text-transform: uppercase; }
.admin-shell .sb-verdict { grid-column: 1 / -1; display: flex; gap: 10px; padding-top: 14px; border-top: 1px solid var(--adm-line); }
.admin-shell .sb-verdict svg { flex: none; margin-top: 3px; }
.admin-shell .sb-verdict[data-ok="true"] svg { color: var(--adm-good); }
.admin-shell .sb-verdict[data-ok="false"] svg { color: var(--adm-bad); }
.admin-shell .sb-mode { display: inline-flex; flex-wrap: wrap; justify-self: start; padding: 3px; gap: 2px; border-radius: 10px; background: var(--adm-surface-3); }
.admin-shell .sb-mode button { min-width: 60px; padding: 0 14px; border: 0; border-radius: 8px; background: transparent; color: var(--adm-text-2); font: inherit; font-size: 0.9rem; cursor: pointer; }
.admin-shell .sb-mode button[aria-pressed="true"] { background: var(--adm-surface); color: var(--adm-accent); font-weight: 600; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12); }
.admin-shell .sb-hypo { display: grid; gap: 12px; border-color: var(--adm-accent); }
.admin-shell .sb-hypo .sb-lines li { align-items: center; }
.admin-shell .sb-hypo .sb-lines small { display: block; }
.admin-shell .sb-hypo .sb-lines select { width: 210px; min-height: 44px; flex: none; }
.admin-shell .sb-div { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .sb .sb-hypo h2, .admin-shell .sb .sb-div h2 { margin: 0; font-size: 1.05rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .sb-season[open] > summary { padding-bottom: 14px; }
.admin-shell .sb-season > summary h2::after { content: ""; display: inline-block; width: 7px; height: 7px; margin-left: 10px; border-right: 2px solid var(--adm-accent); border-bottom: 2px solid var(--adm-accent); transform: translateY(-3px) rotate(45deg); }
.admin-shell .sb-season[open] > summary h2::after { transform: translateY(1px) rotate(225deg); }
.admin-shell .sb-season > summary { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 24px; }
.admin-shell .sb-season h2 { margin: 0; font-size: 1.15rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .sb .sb-season > summary { display: flex; width: 100%; align-items: center; color: inherit; font-weight: 400; }
.admin-shell .sb-season > summary p { display: grid; text-align: right; }
.admin-shell .sb-season > summary p b { font-size: 1.35rem; }
.admin-shell .sb-two { display: grid; gap: 20px 36px; grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr); align-items: start; }
.admin-shell .sb-two > div { display: grid; gap: 12px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .sb-lines { list-style: none; margin: 0; padding: 0; font-size: 0.9rem; }
.admin-shell .sb-lines li { display: flex; justify-content: space-between; gap: 12px; padding: 9px 0; border-bottom: 1px solid var(--adm-line); }
.admin-shell .sb-lines li:last-child { border: 0; }
.admin-shell .sb-lines li[data-total] { font-weight: 600; color: var(--adm-text); }
.admin-shell .sb-lines b { white-space: nowrap; }
.admin-shell .sb-lines b[data-bad] { color: var(--adm-bad); }
.admin-shell .sb-quick { display: flex; flex-wrap: wrap; gap: 8px; }
.admin-shell .sb button { min-height: 44px; }
.admin-shell .sb table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
.admin-shell .sb th, .admin-shell .sb td { padding: 7px 6px; text-align: right; font-weight: 400; color: var(--adm-text); border-bottom: 1px solid var(--adm-line); white-space: nowrap; }
.admin-shell .sb td[data-bad] { color: var(--adm-bad); }
.admin-shell .sb thead th { font-size: 0.78rem; color: var(--adm-text-3); }
.admin-shell .sb th:first-child { text-align: left; padding-left: 0; white-space: normal; }
.admin-shell .sb th small, .admin-shell .sb td > small { display: block; }
.admin-shell .sb td .sb-field { width: 118px; margin-left: auto; }
.admin-shell .sb summary { min-height: 44px; display: inline-flex; align-items: center; color: var(--adm-accent); font-weight: 500; cursor: pointer; }
.admin-shell .sb-nums { display: grid; gap: 12px; grid-template-columns: repeat(2, minmax(0, 1fr)); margin-bottom: 12px; }
.admin-shell .sb-foot { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; font-size: 0.88rem; }
.admin-shell .sb td button.pr-link, .admin-shell .sb .pr-link { min-height: 0; padding: 0; border: 0; background: none; color: var(--adm-accent); font: inherit; font-weight: 500; cursor: pointer; text-align: left; }
.admin-shell .sb .pr-link:hover { text-decoration: underline; }
.admin-shell .pr-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 16px 24px; }
.admin-shell .pr-head .mda-h1 { margin: 0 0 4px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.admin-shell .pr-badge { padding: 4px 10px; border-radius: 999px; font-size: 0.78rem; font-weight: 600; line-height: 1.3; letter-spacing: 0; background: var(--adm-accent-soft); color: var(--adm-accent); }
.admin-shell .pr-actions { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; }
.admin-shell .pr-pick { display: grid; gap: 4px; font-size: 0.78rem; color: var(--adm-text-3); }
.admin-shell .pr-pick select { min-height: 44px; max-width: 220px; }
.admin-shell .pr-menu { position: relative; }
.admin-shell .sb .pr-menu > summary { gap: 8px; padding: 0 14px; border: 1px solid var(--adm-border); border-radius: 8px; color: var(--adm-text); background: var(--adm-surface); font-size: 0.9rem; list-style: none; }
.admin-shell .pr-menu > summary::-webkit-details-marker { display: none; }
.admin-shell .pr-menu > div { position: absolute; right: 0; top: calc(100% + 6px); z-index: 5; display: grid; min-width: 250px; padding: 6px; border: 1px solid var(--adm-border); border-radius: 10px; background: var(--adm-surface); box-shadow: 0 8px 24px rgba(0, 0, 0, 0.14); }
.admin-shell .sb .pr-menu > div > * { display: flex; align-items: center; min-height: 44px; padding: 0 12px; border: 0; border-radius: 7px; background: none; color: var(--adm-text); font: inherit; font-size: 0.9rem; text-align: left; cursor: pointer; }
.admin-shell .sb .pr-menu > div > *:hover { background: var(--adm-surface-3); }
.admin-shell .pr-tabs { display: flex; gap: 4px; overflow-x: auto; border-bottom: 1px solid var(--adm-line); scrollbar-width: none; }
.admin-shell .pr-tabs button { flex: none; padding: 0 12px; border: 0; border-bottom: 2px solid transparent; margin-bottom: -1px; background: none; color: var(--adm-text-2); font: inherit; font-size: 0.92rem; cursor: pointer; }
.admin-shell .pr-tabs button[aria-current] { color: var(--adm-accent); border-color: var(--adm-accent); font-weight: 600; }
.admin-shell .pr-status { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; min-height: 44px; margin: -8px 0; font-size: 0.85rem; color: var(--adm-text-3); }
.admin-shell .sb .pr-status button { display: inline-flex; align-items: center; gap: 8px; }
.admin-shell .pr-filters { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.admin-shell .sb .pr-filters .sb-mode button { min-width: 0; padding: 0 11px; min-height: 40px; font-size: 0.86rem; }
.admin-shell .pr-range { display: flex; gap: 10px; flex-basis: 100%; }
.admin-shell .pr-range .sb-field { width: 200px; }
.admin-shell .sb .pr-note { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 0.9rem; color: var(--adm-text); }
.admin-shell .pr-verdict { display: flex; gap: 10px; }
.admin-shell .pr-verdict svg { flex: none; margin-top: 3px; color: var(--adm-bad); }
.admin-shell .pr-verdict[data-ok="true"] svg { color: var(--adm-good); }
.admin-shell .pr-cards { display: grid; gap: 14px; grid-template-columns: repeat(4, minmax(0, 1fr)); }
.admin-shell .pr-cards article { display: grid; gap: 10px; align-content: start; }
.admin-shell .sb .pr-cards h2, .admin-shell .sb .pr-main h2, .admin-shell .sb .pr-second h2, .admin-shell .sb .pp h2 { margin: 0; font-size: 1rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .sb .pr-cards h2 { font-size: 0.88rem; font-weight: 500; color: var(--adm-text-2); }
.admin-shell .pr-cards strong { font-size: 1.7rem; line-height: 1.1; font-weight: 600; letter-spacing: -0.02em; color: var(--adm-text); }
.admin-shell .pr-cards p { font-size: 0.86rem; }
.admin-shell .sb dl { display: grid; margin: 0; font-size: 0.86rem; }
.admin-shell .sb dl > div { display: flex; justify-content: space-between; gap: 10px; padding: 6px 0; border-top: 1px solid var(--adm-line); }
.admin-shell .sb dl > div:first-child { border-top: 0; }
.admin-shell .sb dt { color: var(--adm-text-2); }
.admin-shell .sb dd { margin: 0; text-align: right; font-weight: 500; color: var(--adm-text); }
.admin-shell .pr-cards dd { white-space: nowrap; }
.admin-shell .sb dd[data-bad], .admin-shell .sb p[data-bad] { color: var(--adm-bad); }
.admin-shell .sb dd small { display: block; font-weight: 400; }
.admin-shell .pr-bar { height: 8px; border-radius: 999px; background: var(--adm-surface-3); overflow: hidden; }
.admin-shell .pr-bar i { display: block; height: 100%; border-radius: 999px; background: var(--adm-accent); }
.admin-shell .pr-main { display: grid; gap: 14px; grid-template-columns: minmax(0, 2.4fr) minmax(0, 1fr); }
.admin-shell .pr-main > *, .admin-shell .pr-second > * { display: grid; gap: 14px; align-content: start; min-width: 0; }
.admin-shell .pr-second { display: grid; gap: 14px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.admin-shell .pr-title { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; }
.admin-shell .pr-title select { min-height: 40px; max-width: 220px; }
.admin-shell .pr-home { display: grid; gap: 4px; }
.admin-shell .sb .pr-home b { font-size: 1.5rem; }
.admin-shell .pr-want { display: grid; gap: 16px; grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: start; }
.admin-shell .pc { margin: 0; }
.admin-shell .pc-legend { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 0 0 10px; padding: 0; list-style: none; font-size: 0.82rem; color: var(--adm-text-2); }
.admin-shell .pc-legend li::before { content: ""; display: inline-block; width: 16px; height: 0; margin-right: 7px; vertical-align: middle; border-top: 3px solid var(--adm-accent); }
.admin-shell .pc-legend li[data-key="reel"]::before { border-color: var(--adm-text); }
.admin-shell .pc-legend li[data-key="objectif"]::before { border-top: 2px dashed var(--adm-text-2); }
.admin-shell .pc-legend li[data-key="autre"]::before { border-top: 2px dotted var(--adm-text-3); }
.admin-shell .pb .pc-legend li::before { width: 10px; height: 10px; border: 0; border-radius: 3px; background: var(--adm-accent); }
.admin-shell .pb .pc-legend li[data-key="brut"]::before { background: color-mix(in srgb, var(--adm-accent) 32%, var(--adm-surface)); }
.admin-shell .pc-frame { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 10px; }
.admin-shell .pc-axis { display: flex; flex-direction: column; justify-content: space-between; margin: -0.5em 0; font-size: 0.75rem; color: var(--adm-text-3); text-align: right; }
.admin-shell .pc-axis { height: calc(100% + 1em); }
.admin-shell .pc-plot { position: relative; outline-offset: 4px; touch-action: pan-y; }
.admin-shell .pc-plot svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.admin-shell .pc-grid { stroke: var(--adm-line); stroke-width: 1; vector-effect: non-scaling-stroke; }
.admin-shell .pc-area { fill: var(--adm-accent); opacity: 0.08; }
.admin-shell .pc-line { fill: none; stroke: var(--adm-accent); stroke-width: 2.5; vector-effect: non-scaling-stroke; stroke-linejoin: round; stroke-linecap: round; }
.admin-shell .pc-line[data-key="reel"] { stroke: var(--adm-text); }
.admin-shell .pc-line[data-key="objectif"] { stroke: var(--adm-text-2); stroke-width: 1.5; stroke-dasharray: 6 5; }
.admin-shell .pc-line[data-key="autre"] { stroke: var(--adm-text-3); stroke-width: 2; stroke-dasharray: 1 5; }
.admin-shell .pc-rule { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--adm-border); }
.admin-shell .pc-dot { position: absolute; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 999px; background: var(--adm-accent); box-shadow: 0 0 0 2px var(--adm-surface); }
.admin-shell .pc-dot[data-key="reel"] { background: var(--adm-text); }
.admin-shell .pc-dot[data-key="objectif"], .admin-shell .pc-dot[data-key="autre"] { background: var(--adm-text-3); }
.admin-shell .pc-tip { position: absolute; top: 0; z-index: 2; display: grid; gap: 3px; padding: 10px 12px; border-radius: 8px; border: 1px solid var(--adm-line); background: var(--adm-surface); box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12); font-size: 0.8rem; color: var(--adm-text-2); pointer-events: none; width: max-content; max-width: 250px; }
.admin-shell .pc-tip strong { color: var(--adm-text); }
.admin-shell .pc figcaption, .admin-shell .pb-ends { display: flex; justify-content: space-between; margin-top: 8px; font-size: 0.78rem; color: var(--adm-text-3); }
.admin-shell .pc figcaption { padding-left: 46px; }
.admin-shell .sb .pb-read { min-height: 1.6em; margin-bottom: 8px; font-size: 0.85rem; }
.admin-shell .pb-bars { display: flex; align-items: stretch; height: 170px; gap: 2px; border-bottom: 1px solid var(--adm-line); }
.admin-shell .pb-bars button { flex: 1; max-width: 90px; margin: 0 auto; display: flex; align-items: flex-end; justify-content: center; gap: 2px; padding: 0 1px; border: 0; border-radius: 4px 4px 0 0; background: none; cursor: pointer; }
.admin-shell .pb-bars button:hover, .admin-shell .pb-bars button:focus-visible { background: var(--adm-surface-3); }
.admin-shell .pb-bars span { flex: 1; max-width: 22px; border-radius: 4px 4px 0 0; background: var(--adm-accent); }
.admin-shell .pb-bars span[data-key="brut"] { background: color-mix(in srgb, var(--adm-accent) 32%, var(--adm-surface)); }
.admin-shell .ps { display: grid; gap: 11px; margin: 0; padding: 0; list-style: none; font-size: 0.88rem; }
.admin-shell .ps li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; }
.admin-shell .ps i { grid-column: 1 / -1; height: 6px; border-radius: 999px; background: color-mix(in srgb, var(--adm-accent) 40%, var(--adm-surface)); }
.admin-shell .ps i[data-main] { background: var(--adm-accent); }
.admin-shell .py { display: grid; gap: 14px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.admin-shell .py > article { display: grid; gap: 14px; align-content: start; min-width: 0; }
.admin-shell .sb .py header h2 { margin: 0; font-size: 1.25rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .py header p { font-size: 0.86rem; color: var(--adm-text-3); }
.admin-shell .sb .py dl { font-size: 0.92rem; }
.admin-shell .sb .py dl > div { padding: 8px 0; }
.admin-shell .sb .py dd { white-space: nowrap; }
.admin-shell .sb .py [data-kind="total"] > * { font-weight: 600; color: var(--adm-text); }
.admin-shell .sb .py [data-kind="main"] { margin-top: 4px; padding: 12px 14px; border: 0; border-radius: 10px; background: var(--adm-accent-soft); align-items: baseline; }
.admin-shell .sb .py [data-kind="main"] > * { font-weight: 600; color: var(--adm-text); }
.admin-shell .sb .py [data-kind="main"] dd { font-size: 1.35rem; }
.admin-shell .py ul { display: grid; gap: 12px 20px; grid-template-columns: repeat(2, minmax(0, 1fr)); margin: 0; padding: 0; list-style: none; font-size: 0.84rem; }
.admin-shell .py ul li { display: grid; gap: 2px; align-content: start; }
.admin-shell .py ul b { font-size: 1rem; }
.admin-shell .sb .py-big { display: grid; gap: 2px; }
.admin-shell .py-big strong { font-size: 2rem; line-height: 1.1; font-weight: 600; letter-spacing: -0.02em; color: var(--adm-text); }
.admin-shell .py-big span { font-size: 0.88rem; color: var(--adm-text-3); }
.admin-shell .py-rule { display: grid; gap: 6px; padding-top: 14px; border-top: 1px solid var(--adm-line); font-size: 0.9rem; }
.admin-shell .sb .py-rule h3 { margin: 0; font-size: 0.95rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .sb .py-ok { color: var(--adm-good); }
.admin-shell .sb .py-no { color: var(--adm-text-3); font-weight: 500; }
.admin-shell .py-rules[open] > summary { margin-bottom: 12px; }
.admin-shell .pp { display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .pp-grid { display: grid; gap: 14px; grid-template-columns: repeat(4, minmax(0, 1fr)); align-items: start; }
.admin-shell .pp-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.admin-shell .pp-table { overflow-x: auto; }
.admin-shell .pp-table th, .admin-shell .pp-table td { vertical-align: middle; }
.admin-shell .pp-table tr[data-picked] { background: var(--adm-accent-soft); }
.admin-shell .pp-table input[type="checkbox"] { width: 18px; height: 18px; accent-color: var(--adm-accent); }
.admin-shell .pp-check { display: inline-flex; align-items: center; justify-content: center; min-width: 32px; min-height: 44px; cursor: pointer; }
.admin-shell .pp-text { display: flex; align-items: center; gap: 10px; min-height: 44px; font-size: 0.9rem; cursor: pointer; }
.admin-shell .pp-icon { display: inline-flex; align-items: center; justify-content: center; width: 40px; border: 0; border-radius: 8px; background: none; color: var(--adm-text-3); cursor: pointer; }
.admin-shell .pp-icon[aria-pressed="true"] { color: var(--adm-accent); }
.admin-shell .pp-icon:hover { background: var(--adm-surface-3); }
.admin-shell .pp-icon:disabled { opacity: 0.35; cursor: default; }
.admin-shell dialog.pd { width: min(560px, calc(100vw - 24px)); max-height: calc(100dvh - 32px); margin: auto; padding: 22px; border: 1px solid var(--adm-border); border-radius: 14px; background: var(--adm-surface); color: var(--adm-text-2); overflow: auto; }
.admin-shell dialog.pd::backdrop { background: rgba(10, 8, 16, 0.5); }
.admin-shell .pd > div { display: grid; gap: 16px; }
.admin-shell .sb .pd h2 { margin: 0; font-size: 1.2rem; color: var(--adm-text); }
.admin-shell .sb .pd h3 { margin: 0 0 4px; font-size: 0.92rem; font-weight: 600; color: var(--adm-text); }
@media (max-width: 1080px) {
  .admin-shell .pr-cards, .admin-shell .pp-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .admin-shell .pr-main { grid-template-columns: minmax(0, 1fr); }
  .admin-shell .sb-two { grid-template-columns: minmax(0, 1fr); }
  .admin-shell .sb-period { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 640px) {
  .admin-shell .pr-second, .admin-shell .pr-want, .admin-shell .py { grid-template-columns: minmax(0, 1fr); }
  .admin-shell .pr-cards { gap: 10px; }
  .admin-shell .pr-cards strong { font-size: 1.35rem; }
  .admin-shell .pr-cards dl > div { flex-direction: column; gap: 0; }
  .admin-shell .pr-cards dd { text-align: left; }
  .admin-shell .pr-actions, .admin-shell .pr-pick, .admin-shell .pr-pick select { width: 100%; max-width: none; }
  .admin-shell .pr-actions > button { flex: 1; }
  .admin-shell .pr-range .sb-field { width: 50%; }
  .admin-shell .sb-want { grid-template-columns: minmax(0, 1fr); }
  .admin-shell .sb-season > summary p { text-align: left; }
  .admin-shell .sb-hypo .sb-lines select { width: 150px; }
  .admin-shell .sb-mode button { min-width: 48px; padding: 0 10px; }
  .admin-shell .sb table { font-size: 0.82rem; }
  .admin-shell .sb thead th { white-space: normal; }
  .admin-shell .sb th, .admin-shell .sb td { padding: 7px 3px; }
  .admin-shell .sb td .sb-field { width: 74px; }
  .admin-shell .sb td .admin-input { padding: 0 18px 0 8px; }
  .admin-shell .sb td .sb-input small { right: 7px; }
  .admin-shell .sb td > small { white-space: normal; }
  .admin-shell .sb-foot button { white-space: normal; }
}
`;
