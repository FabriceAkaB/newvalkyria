"use client";

import { Check, CircleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { BankNote } from "@/components/bank-note";
import { safeFetch } from "@/lib/admin-post";
import { dollars } from "@/lib/launch-calculator";
import { addMonths } from "@/lib/launch-cash";
import { byYear, defaultStart, monthsOf, payRuns, type Dividend, type Hypothesis, type SalaryBlock, type SalaryPlan, type SalarySeason, type SeasonNumbers } from "@/lib/salary-18";
import { computeSalary, neededFill, programsOf, rateOf, type SalaryInput } from "@/lib/salary-season";

const monthName = (m: string, year = true) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("fr-CA", { month: "long", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).replace(/^1 /, "1er ");
const read = (s: string): number | null => {
  const t = s.replace(/[\s\u00a0\u202f$]/g, "").replace(",", ".");
  return t === "" || !Number.isFinite(Number(t)) || Number(t) < 0 ? null : Math.round(Number(t) * 100);
};
const show = (c: number | null | undefined) => (c === null || c === undefined ? "" : String(c / 100).replace(".", ","));

/** Un montant en dollars ; vide = `null`. Se remet à jour quand la valeur change d'ailleurs (« Rien cette saison »). */
function Amount({ label, value, placeholder, onChange, bare }: { label: string; value: number | null; placeholder?: string; onChange: (c: number | null) => void; bare?: boolean }) {
  const [text, setText] = useState(show(value));
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    if (read(text) !== value) setText(show(value));
  }
  return (
    <label className="sb-field">
      {bare ? null : <span>{label}</span>}
      <span className="sb-input">
        <input className="admin-input" inputMode="decimal" aria-label={bare ? label : undefined} value={text} placeholder={placeholder} onChange={(e) => (setText(e.target.value), onChange(read(e.target.value)))} />
        <small>$</small>
      </span>
    </label>
  );
}

const SOURCE: Record<SalarySeason["source"], (s: SalarySeason) => string> = {
  lancement: () => "Chiffres de ton lancement",
  estimation: (s) => `Estimation : comme ${s.from}`,
  ecrit: () => "Chiffres écrits par toi",
  vide: () => "Pas encore chiffrée",
  cours: () => "L'argent déjà en banque, une fois les factures payées"
};

export function SalaryBoard({ input }: { input: SalaryInput }) {
  const router = useRouter();
  const [plan, setPlan] = useState<SalaryPlan>(input.plan);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = useRef(false);
  const up = (p: Partial<SalaryPlan>) => {
    dirty.current = true;
    setMsg(null);
    setPlan((x) => ({ ...x, ...p }));
  };

  const h = plan.hypo.on ? plan.hypo : null;
  const view = useMemo(() => computeSalary(input, plan, h), [input, plan, h]);
  // En hypothèse, le lancement tel quel reste à côté pour comparer.
  const real = useMemo(() => (h ? computeSalary(input, plan, null) : view), [input, plan, h, view]);
  const need = useMemo(() => (real.missingCents ? neededFill(input, plan) : null), [real.missingCents, input, plan]);
  const r = view.result;
  const months = r.blocks.flatMap((b) => b.months);
  const paying = months.filter((m) => m.payCents > 0);
  const wanted = months.some((m) => m.askedCents || (plan.monthlyCents && m.season !== "Saison en cours"));
  const first = r.blocks.find((b) => b.season.source !== "cours")!;
  const years = byYear(r, view.dividends);
  const hypo = (p: Partial<Hypothesis>) => up({ hypo: { ...plan.hypo, ...p } });

  const post = async (body: unknown) => {
    const res = await safeFetch("/api/admin/lancement-salaire", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error ?? "Pas enregistré : réessaie dans un moment.");
  };
  // Chaque changement s'enregistre tout seul, une seconde après le dernier.
  useEffect(() => {
    if (!dirty.current) return;
    const t = setTimeout(async () => {
      setState("saving");
      try {
        await post({ action: "save", plan });
        dirty.current = false;
        setState("saved");
      } catch {
        setState("error");
      }
    }, 900);
    return () => clearTimeout(t);
  }, [plan]);

  // Le lancement reçoit toujours le plan réel, jamais une hypothèse.
  const ready = real.result.blocks.filter((b) => b.season.source === "lancement");
  const same = ready.length > 0 && ready.every((b) => input.packs.find((p) => p.season === b.season.label)?.settings.jpSalaryCents === b.payCents);
  const apply = async () => {
    setBusy(true);
    try {
      await post({ action: "apply", seasons: ready.map((b) => ({ season: b.season.label, cents: b.payCents })) });
      setMsg("C'est mis dans ton lancement.");
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  };
  const setMonths = (list: string[], cents: number | null) => {
    const next = { ...plan.months };
    for (const m of list) {
      if (cents === null) delete next[m];
      else next[m] = cents;
    }
    up({ months: next });
  };

  return (
    <div className="sb">
      <style>{CSS}</style>
      <header>
        <p className="mda-eyebrow">Ma paie, de {monthName(months[0].month)} à {monthName(months[months.length - 1].month)}</p>
        <h1 className="mda-h1">{dollars(r.totalCents + view.dividends.reduce((x, d) => x + d.payCents, 0))} pour toi</h1>
        <p className="mda-lead">
          {paying.length ? `${dollars(Math.round(r.totalCents / paying.length))} par mois en moyenne, pendant les ${paying.length} mois où l'argent est là.` : "Avec ces chiffres, il n'y a pas encore d'argent pour te payer."} Les terrains, les coachs et les autres coûts sont déjà enlevés.
        </p>
      </header>

      <div className="sb-mode" role="group" aria-label="Quels chiffres utiliser">
        <button type="button" aria-pressed={!h} onClick={() => hypo({ on: false })}>
          Mon lancement
        </button>
        <button type="button" aria-pressed={Boolean(h)} onClick={() => hypo({ on: true })}>
          Mode hypothèse
        </button>
      </div>
      {h ? <HypothesisCard input={input} h={h} real={real.result.totalCents} now={r.totalCents} onChange={hypo} /> : null}

      <div className="mda-card sb-want">
        <Amount label="Combien tu veux par mois ?" value={plan.monthlyCents} placeholder="Le plus possible" onChange={(monthlyCents) => up({ monthlyCents })} />
        <BankNote bank={input.bank.on ? { cents: input.bank.cents, on: input.bank.on } : null} />
        <Amount label="À toujours garder dans la compagnie" value={plan.reserveCents} placeholder={show(input.reserveCents ?? 0)} onChange={(c) => up({ reserveCents: c })} />
        <div className="sb-verdict" data-ok={view.missingCents === 0}>
          {view.missingCents ? (
            <>
              <CircleAlert size={18} aria-hidden />
              <p>
                <b>Il manque {dollars(view.missingCents)}</b> pour te payer tout ce que tu demandes. {need && !h ? (need.fill !== null ? <>Il faudrait remplir tes programmes à <b>{Math.round(need.fill * 100)} %</b>.</> : need.missingAtFullCents < 100_000 ? <>Il faudrait remplir tous tes programmes à <b>100 %</b>.</> : <>Même avec tous tes programmes pleins, il manquerait <b>{dollars(need.missingAtFullCents)}</b> : il faut plus de programmes, de meilleurs prix ou moins de dépenses.</>) : null}
              </p>
            </>
          ) : (
            <>
              <Check size={18} aria-hidden />
              <p>
                {wanted ? <b>Ton plan passe.</b> : "Le site te donne le plus possible chaque mois."} À la fin, il reste <b>{dollars(r.leftCents)}</b> dans la compagnie.
              </p>
            </>
          )}
        </div>
        {r.hole ? (
          <div className="sb-verdict" data-ok={false}>
            <CircleAlert size={18} aria-hidden />
            <p>
              Même sans te payer, il manque <b>{dollars(r.hole.cents)}</b> en banque en {monthName(r.hole.month)} : les dépenses sortent avant que l&apos;argent rentre. {!input.bank.cents ? "Écris d'abord ton vrai solde en banque ci-dessus, le calcul part de 0 $." : "Fais payer une partie des camps d'avance, ou garde de l'argent de la saison en cours."}
            </p>
          </div>
        ) : null}
      </div>

      <section className="mda-card sb-runs">
        <h2>Ce que tu reçois chaque année</h2>
        <table>
          <thead>
            <tr>
              <th scope="col">Année</th>
              <th scope="col">Salaire</th>
              <th scope="col">Dividendes</th>
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {years.map((y) => (
              <tr key={y.year}>
                <th scope="row">{y.year}{y.year === months[months.length - 1].month.slice(0, 4) && !months[months.length - 1].month.endsWith("-12") ? <small>jusqu&apos;en {monthName(months[months.length - 1].month, false)}</small> : null}</th>
                <td>{dollars(y.salaryCents)}</td>
                <td>{dollars(y.dividendCents)}</td>
                <td><b>{dollars(y.salaryCents + y.dividendCents)}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <Period key={`${months[0].month}:${months.length}`} months={months.map((m) => m.month)} onApply={(from, to, cents) => setMonths(monthsOf(from, to), cents)} />

      <section className="mda-card sb-runs">
        <h2>De quand à quand tu te paies</h2>
        <ul className="sb-lines">
          {payRuns(months).map((x) => (
            <li key={x.from}>
              <span>{x.from === x.to ? monthName(x.from) : `${monthName(x.from)} à ${monthName(x.to)}`}</span>
              <b>{x.cents ? `${dollars(x.cents)} par mois` : "rien"}</b>
            </li>
          ))}
        </ul>
      </section>

      <Dividends list={view.dividends} months={months.map((m) => m.month)} tax={plan.companyTax} auto={!wanted} onTax={(companyTax) => up({ companyTax })} onChange={(month, cents) => {
        const dividends = { ...plan.dividends };
        if (cents) dividends[month] = cents;
        else delete dividends[month];
        up({ dividends });
      }} />

      <h2 className="mda-h2" style={{ margin: "8px 0 -8px" }}>Saison par saison</h2>
      <p className="sb-rule">
        <b>Comment ça marche :</b> une saison te paie seulement 3 mois après l&apos;ouverture de ses ventes. {first.season.opensOn.slice(0, 7) < first.window.from ? <>{first.season.opensOn.slice(0, 7) === addMonths(first.window.from, -1) ? "En" : `De ${monthName(first.season.opensOn.slice(0, 7), false)} à`} {monthName(addMonths(first.window.from, -1))}, </> : null}tu vends {first.season.label}, mais tu vis encore sur la saison en cours. Tu peux changer ces dates dans chaque saison.
      </p>

      {r.blocks.map((b, i) => (
        <Season key={b.season.label} b={b} plan={plan} dates={b.season.source === "cours" ? null :
          <Dates key={`${b.season.opensOn}${b.season.startsOn}${b.season.endsOn}`} b={b} min={i ? addMonths(r.blocks[i - 1].window.from, 1) : (plan.start ?? defaultStart(input.today))} last={i === r.blocks.length - 1} plan={plan} onPlan={up} onSave={async (d) => {
            try {
              await post({ action: "dates", season: b.season.label, ...d });
              router.refresh();
              return null;
            } catch (e) {
              return e instanceof Error ? e.message : "Erreur";
            }
          }} />
        } onMonth={(m, c) => setMonths([m], c)} onAll={(c) => setMonths(b.months.map((x) => x.month), c)} onNumbers={(n) => {
          const seasons = { ...plan.seasons };
          if (n) seasons[b.season.label] = n;
          else delete seasons[b.season.label];
          up({ seasons });
        }} />
      ))}

      <div className="sb-foot">
        {ready.length ? (
          <button type="button" className="admin-btn-primary" disabled={busy || same} onClick={apply}>
            {same ? "Déjà dans ton lancement" : `Mettre ${ready.map((b) => `${dollars(b.payCents)} dans ${b.season.label}`).join(" et ")}`}
          </button>
        ) : null}
        <span role="status">{msg ?? (state === "saving" ? "Enregistrement…" : state === "saved" ? "Plan enregistré." : state === "error" ? "Pas enregistré : change un montant pour réessayer." : "")}</span>
      </div>
      <p className="sb-note">Montants avant tes impôts personnels. Le même calcul se lit dans <a href="/admin/revenus/responsable#ma-paie">Responsable financier</a> et <a href="/admin/revenus/dossier">Dossier financier</a>. Les ventes de {first.season.label} viennent de tes programmes, au remplissage choisi dans l&apos;aperçu. Salaire et dividendes : la forme exacte et les impôts se décident avec ton comptable. Sans compagnie incorporée, il n&apos;y a pas de dividende.</p>
    </div>
  );
}

const PCTS = [50, 60, 70, 80, 90, 100];
/** « Et si mes programmes étaient remplis à 70 % ? » : tous d'un coup, puis un par un, simulations comprises. */
function HypothesisCard({ input, h, real, now, onChange }: { input: SalaryInput; h: Hypothesis; real: number; now: number; onChange: (p: Partial<Hypothesis>) => void }) {
  const packs = input.packs.map((p) => ({ season: p.season, list: programsOf(p) })).filter((p) => p.list.length);
  const diff = now - real;
  return (
    <section className="mda-card sb-hypo">
      <h2>Et si tous tes programmes étaient remplis à…</h2>
      <div className="sb-mode" role="group" aria-label="Remplissage de tous les programmes">
        {PCTS.map((x) => (
          <button key={x} type="button" aria-pressed={Math.round(h.fill * 100) === x} onClick={() => onChange({ fill: x / 100 })}>
            {x} %
          </button>
        ))}
      </div>
      <p>
        {diff === 0 ? "Ça donne le même salaire que ton lancement." : <>Ça te paie <b>{dollars(Math.abs(diff))}</b> de {diff > 0 ? "plus" : "moins"} que ton lancement ({dollars(real)} de salaire).</>} Ton lancement ne bouge pas.
      </p>
      {packs.map((p) => (
        <details key={p.season}>
          <summary>Régler chaque programme ({p.season})</summary>
          <ul className="sb-lines">
            {p.list.map((x) => {
              const rate = Math.round(rateOf(h, x) * 100);
              return (
                <li key={x.id}>
                  <span>
                    {x.name}
                    <small>
                      {rate ? `${Math.floor((x.capacity * rate) / 100 + 1e-9)} sur ${x.capacity} places` : "Pas compté"}
                      {x.counted ? "" : ", simulation"}
                    </small>
                  </span>
                  <select className="admin-input" aria-label={`Remplissage de ${x.name}`} value={x.id in h.programs ? String(rate) : "tous"} onChange={(e) => {
                    const programs = { ...h.programs };
                    if (e.target.value === "tous") delete programs[x.id];
                    else programs[x.id] = Number(e.target.value) / 100;
                    onChange({ programs });
                  }}>
                    <option value="tous">{x.counted ? `Comme les autres (${Math.round(h.fill * 100)} %)` : "Pas compté"}</option>
                    {x.counted ? <option value="0">Pas compté</option> : null}
                    {PCTS.map((n) => (
                      <option key={n} value={n}>
                        {n} %
                      </option>
                    ))}
                  </select>
                </li>
              );
            })}
          </ul>
        </details>
      ))}
    </section>
  );
}

/** Dividendes : un gros montant d'un coup, avec ce qui reste une fois tous les salaires payés. */
function Dividends({ list, months, tax, auto, onTax, onChange }: { list: Dividend[]; months: string[]; tax: number | null; auto: boolean; onTax: (t: number | null) => void; onChange: (month: string, cents: number | null) => void }) {
  const [other, setOther] = useState("");
  const rest = months.filter((m) => !list.some((d) => d.month === m));
  return (
    <section className="mda-card sb-div" id="dividendes">
      <h2>Dividendes : un gros montant d&apos;un coup</h2>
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
            <option value="0.122">12,2 %</option>
            <option value="0.205">20,5 %</option>
          </select>
        </label>
      </div>
      <p className="sb-note">Un dividende se paie après l&apos;impôt de la compagnie : 12,2 % ou 20,5 % au Québec pour une petite entreprise, selon les heures de tes employés. Demande le bon taux à ton comptable{tax === null ? ". Sans lui, les montants ci-dessus sont trop hauts" : ""}.</p>
    </section>
  );
}

function MonthSelect({ label, value, months, onChange }: { label: string; value: string; months: string[]; onChange: (m: string) => void }) {
  return (
    <label className="sb-field">
      <span>{label}</span>
      <select className="admin-input" value={value} onChange={(e) => onChange(e.target.value)}>
        {months.map((m) => (
          <option key={m} value={m}>
            {monthName(m)}
          </option>
        ))}
      </select>
    </label>
  );
}

/** « De tel mois à tel mois, je me paie tant » : écrit le montant dans chaque mois d'un coup. */
function Period({ months, onApply }: { months: string[]; onApply: (from: string, to: string, cents: number | null) => void }) {
  const [from, setFrom] = useState(months[0]);
  const [to, setTo] = useState(months[Math.min(5, months.length - 1)]);
  const [cents, setCents] = useState<number | null>(null);
  return (
    <div className="mda-card sb-period">
      <h2>Changer plusieurs mois d&apos;un coup</h2>
      <MonthSelect label="De" value={from} months={months} onChange={(m) => (setFrom(m), m > to && setTo(m))} />
      <MonthSelect label="À" value={to} months={months.filter((m) => m >= from)} onChange={setTo} />
      <Amount label="Je me paie par mois" value={cents} placeholder="0 = rien" onChange={setCents} />
      <button type="button" className="admin-btn-primary" disabled={cents === null} onClick={() => onApply(from, to, cents)}>
        Appliquer
      </button>
      <button type="button" className="admin-btn-ghost" onClick={() => onApply(from, to, null)}>
        Remettre en auto
      </button>
    </div>
  );
}

/** Les dates d'une saison : ventes et pratiques vivent dans son lancement, le premier mois payé dans le plan de salaire. */
function Dates({ b, min, last, plan, onPlan, onSave }: { b: SalaryBlock; min: string; last: boolean; plan: SalaryPlan; onPlan: (p: Partial<SalaryPlan>) => void; onSave: (d: { opensOn: string; startsOn: string; endsOn: string }) => Promise<string | null> }) {
  const s = b.season;
  const [d, setD] = useState({ opensOn: s.opensOn, startsOn: s.startsOn, endsOn: s.endsOn });
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const changed = d.opensOn !== s.opensOn || d.startsOn !== s.startsOn || d.endsOn !== s.endsOn;
  const field = (label: string, k: keyof typeof d) => (
    <label className="sb-field">
      <span>{label}</span>
      <input className="admin-input" type="date" value={d[k]} onChange={(e) => (setNote(null), setD((x) => ({ ...x, [k]: e.target.value })))} />
    </label>
  );
  return (
    <details>
      <summary>Changer les dates</summary>
      <div className="sb-nums">
        <MonthSelect label="Elle te paie à partir de" value={b.window.from} months={[...new Set([...monthsOf(min, addMonths(min, 14)), b.window.from])].sort()} onChange={(m) => onPlan({ payFrom: { ...plan.payFrom, [s.label]: m } })} />
        {last ? <MonthSelect label="Jusqu'à" value={b.window.to} months={monthsOf(b.window.from, addMonths(b.window.from, 11))} onChange={(payTo) => onPlan({ payTo })} /> : null}
        {field("Ouverture des ventes", "opensOn")}
        {field("Première pratique", "startsOn")}
        {field("Dernière pratique", "endsOn")}
      </div>
      <div className="sb-quick">
        <button type="button" className="admin-btn-primary" disabled={!changed || busy || !d.opensOn || !d.startsOn || !d.endsOn} onClick={async () => {
          setBusy(true);
          setNote((await onSave(d)) ?? "Dates enregistrées dans ton lancement.");
          setBusy(false);
        }}>
          Enregistrer les dates
        </button>
        {plan.payFrom[s.label] || (last && plan.payTo) ? (
          <button type="button" className="admin-btn-ghost" onClick={() => {
            const payFrom = { ...plan.payFrom };
            delete payFrom[s.label];
            onPlan({ payFrom, ...(last ? { payTo: null } : {}) });
          }}>
            Revenir à la règle des 3 mois
          </button>
        ) : null}
      </div>
      {note ? <p className="sb-note" role="status">{note}</p> : null}
    </details>
  );
}

function Season({ b, plan, dates, onMonth, onAll, onNumbers }: { b: SalaryBlock; plan: SalaryPlan; dates: React.ReactNode; onMonth: (m: string, c: number | null) => void; onAll: (c: number | null) => void; onNumbers: (n: SeasonNumbers | null) => void }) {
  const s = b.season;
  const n: SeasonNumbers = { inCents: s.inCents, fieldCents: s.fieldCents, coachCents: s.coachCents, otherCents: s.otherCents };
  const now = s.source === "cours";
  const lines: [string, number][] = now ? [["En banque, factures payées", b.carryCents]] : [
    ["Rapporte", s.inCents],
    ["Terrains", -s.fieldCents],
    ["Coachs", -s.coachCents],
    ["Autres coûts", -s.otherCents],
    ...(b.debtCents ? [["Factures de la saison d'avant", -b.debtCents] as [string, number]] : []),
    ...(Math.abs(b.carryCents) >= 10_000 ? [[b.carryCents > 0 ? "Reste d'avant" : "À garder ou à combler d'avant", b.carryCents] as [string, number]] : [])
  ];
  const free = b.availableCents + b.carryCents;
  return (
    <details className="mda-card sb-season">
      <summary>
        <div>
          <h2>{s.label}</h2>
          <small>{SOURCE[s.source](s)}</small>
        </div>
        <p>
          <b>{dollars(b.payCents)}</b>
          <small>
            pour toi, de {monthName(b.window.from, false)} à {monthName(b.window.to)}
          </small>
        </p>
      </summary>
      <div className="sb-two">
        <div>
          <ul className="sb-lines">
            {lines.map(([label, cents]) => (
              <li key={label}>
                <span>{label}</span>
                <b>{dollars(cents)}</b>
              </li>
            ))}
            <li data-total>
              <span>Disponible pour toi</span>
              <b data-bad={free < 0 || undefined}>{dollars(free)}</b>
            </li>
            {b.loadCents ? (
              <li>
                <span>Dont charges de l&apos;employeur sur ton salaire</span>
                <b>{dollars(b.loadCents)}</b>
              </li>
            ) : null}
          </ul>
          {now ? null : <p className="sb-note">
            Ventes dès le {day(s.opensOn)}. Pratiques du {day(s.startsOn)} au {day(s.endsOn)}.
          </p>}
          {dates}
          {s.source === "lancement" || now ? null : (
            <details>
              <summary>Changer ces chiffres</summary>
              <div className="sb-nums">
                <Amount label="Rapporte" value={n.inCents} onChange={(c) => onNumbers({ ...n, inCents: c ?? 0 })} />
                <Amount label="Terrains" value={n.fieldCents} onChange={(c) => onNumbers({ ...n, fieldCents: c ?? 0 })} />
                <Amount label="Coachs" value={n.coachCents} onChange={(c) => onNumbers({ ...n, coachCents: c ?? 0 })} />
                <Amount label="Autres coûts" value={n.otherCents} onChange={(c) => onNumbers({ ...n, otherCents: c ?? 0 })} />
              </div>
              {s.source === "ecrit" ? (
                <button type="button" className="admin-btn-ghost" onClick={() => onNumbers(null)}>
                  Revenir à l&apos;estimation
                </button>
              ) : null}
              <p className="sb-note">
                Dès que tu lances des programmes pour {s.label} dans le <a href={`/admin/lancement/simulation?saison=${encodeURIComponent(s.label)}`}>simulateur</a>, leurs vrais chiffres prennent la place.
              </p>
            </details>
          )}
        </div>
        <div>
          <div className="sb-quick">
            <button type="button" className="admin-btn-ghost" onClick={() => onAll(0)}>
              Rien cette saison
            </button>
            <button type="button" className="admin-btn-ghost" disabled={!b.months.some((m) => plan.months[m.month] !== undefined)} onClick={() => onAll(null)}>
              Automatique
            </button>
          </div>
          <table>
            <thead>
              <tr>
                <th scope="col">Mois</th>
                <th scope="col">Je veux</th>
                <th scope="col">Je me paie</th>
                <th scope="col">En banque</th>
              </tr>
            </thead>
            <tbody>
              {b.months.map((m) => (
                <tr key={m.month}>
                  <th scope="row">
                    {monthName(m.month)}
                    {m.selling ? <small>ventes {m.selling}</small> : null}
                  </th>
                  <td>
                    <Amount bare label={`Salaire voulu, ${monthName(m.month)}`} value={plan.months[m.month] ?? null} placeholder={now ? "0" : plan.monthlyCents === null ? "auto" : show(plan.monthlyCents)} onChange={(c) => onMonth(m.month, c)} />
                  </td>
                  <td>
                    <b>{dollars(m.payCents)}</b>
                    {m.missingCents ? <small data-bad>manque {dollars(m.missingCents)}</small> : null}
                  </td>
                  <td data-bad={m.bankCents < 0 || undefined}>{dollars(m.bankCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </details>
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
@media (max-width: 1080px) {
  .admin-shell .sb-two { grid-template-columns: minmax(0, 1fr); }
  .admin-shell .sb-period { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 640px) {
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
