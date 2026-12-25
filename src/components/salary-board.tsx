"use client";

import { Check, CircleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { safeFetch } from "@/lib/admin-post";
import { dollars } from "@/lib/launch-calculator";
import { addMonths } from "@/lib/launch-cash";
import { monthsOf, payRuns, salaryPlan, withWritten, type SalaryBlock, type SalaryPlan, type SalarySeason, type SeasonNumbers } from "@/lib/salary-18";
import type { SalaryInput } from "@/lib/salary-18-repo";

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
  vide: () => "Pas encore chiffrée"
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

  const bankCents = plan.bankCents ?? input.bank.cents;
  const reserveCents = plan.reserveCents ?? input.reserveCents ?? 0;
  const r = useMemo(() => salaryPlan(withWritten(input.seasons, plan), plan, input.dues, bankCents, reserveCents), [input, plan, bankCents, reserveCents]);
  const months = r.blocks.flatMap((b) => b.months);
  const first = r.blocks[0];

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

  const ready = r.blocks.filter((b) => b.season.source === "lancement");
  const same = ready.length > 0 && ready.every((b) => input.targets[b.season.label]?.cents === b.payCents);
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
        <h1 className="mda-h1">{dollars(r.averageCents)} par mois</h1>
        <p className="mda-lead">
          En moyenne, de {monthName(months[0].month)} à {monthName(months[months.length - 1].month)} : {dollars(r.totalCents)} pour toi en {months.length} mois. Les terrains, les coachs et les autres coûts de chaque saison sont déjà enlevés.
        </p>
      </header>

      <div className="mda-card sb-want">
        <Amount label="Combien tu veux par mois ?" value={plan.monthlyCents} placeholder="Le plus possible" onChange={(monthlyCents) => up({ monthlyCents })} />
        <Amount label="En banque aujourd'hui" value={plan.bankCents} placeholder={show(input.bank.cents) || "0"} onChange={(c) => up({ bankCents: c })} />
        <Amount label="À toujours garder dans la compagnie" value={plan.reserveCents} placeholder={show(input.reserveCents ?? 0)} onChange={(c) => up({ reserveCents: c })} />
        <div className="sb-verdict" data-ok={r.missingCents === 0}>
          {r.missingCents ? (
            <>
              <CircleAlert size={18} aria-hidden />
              <p>
                Il manque <b>{dollars(r.missingCents)}</b> sur {months.length} mois pour te payer tout ce que tu demandes. Plus bas, tu vois ce que tu peux vraiment prendre chaque mois.
              </p>
            </>
          ) : (
            <>
              <Check size={18} aria-hidden />
              <p>
                {plan.monthlyCents === null && !Object.keys(plan.months).length ? "Le site te donne le plus possible chaque mois." : "Ton plan tient."} À la fin, il reste <b>{dollars(r.leftCents)}</b> dans la compagnie.
              </p>
            </>
          )}
        </div>
        {r.hole ? (
          <div className="sb-verdict" data-ok={false}>
            <CircleAlert size={18} aria-hidden />
            <p>
              Même sans te payer, il manque <b>{dollars(r.hole.cents)}</b> en banque en {monthName(r.hole.month)} : les dépenses sortent avant que l&apos;argent rentre. {plan.bankCents === null && !input.bank.cents ? "Écris d'abord ton vrai solde en banque ci-dessus, le calcul part de 0 $." : "Fais payer une partie des camps d'avance, ou garde de l'argent de la saison en cours."}
            </p>
          </div>
        ) : null}
      </div>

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

      <p className="sb-rule">
        <b>Comment ça marche :</b> une saison te paie seulement 3 mois après l&apos;ouverture de ses ventes. {first.season.opensOn.slice(0, 7) < first.window.from ? <>{first.season.opensOn.slice(0, 7) === addMonths(first.window.from, -1) ? "En" : `De ${monthName(first.season.opensOn.slice(0, 7), false)} à`} {monthName(addMonths(first.window.from, -1))}, </> : null}tu vends {first.season.label}, mais tu vis encore sur la saison en cours. Tu peux changer ces dates dans chaque saison.
      </p>

      {r.blocks.map((b, i) => (
        <Season key={b.season.label} b={b} plan={plan} dates={
          <Dates key={`${b.season.opensOn}${b.season.startsOn}${b.season.endsOn}`} b={b} min={i ? addMonths(r.blocks[i - 1].window.from, 1) : input.today.slice(0, 7)} last={i === r.blocks.length - 1} plan={plan} onPlan={up} onSave={async (d) => {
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
      <p className="sb-note">Montants avant tes impôts personnels. Les ventes de {first.season.label} viennent de tes programmes, au remplissage choisi dans l&apos;aperçu.</p>
    </div>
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
  const lines: [string, number][] = [
    ["Rapporte", s.inCents],
    ["Terrains", -s.fieldCents],
    ["Coachs", -s.coachCents],
    ["Autres coûts", -s.otherCents],
    ...(b.debtCents ? [["Factures de la saison d'avant", -b.debtCents] as [string, number]] : []),
    ...(Math.abs(b.carryCents) >= 10_000 ? [[b.carryCents > 0 ? "Reste d'avant" : "À garder ou à combler d'avant", b.carryCents] as [string, number]] : [])
  ];
  const free = b.availableCents + b.carryCents;
  return (
    <section className="mda-card sb-season">
      <header>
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
      </header>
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
          <p className="sb-note">
            Ventes dès le {day(s.opensOn)}. Pratiques du {day(s.startsOn)} au {day(s.endsOn)}.
          </p>
          {dates}
          {s.source === "lancement" ? null : (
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
                    <Amount bare label={`Salaire voulu, ${monthName(m.month)}`} value={plan.months[m.month] ?? null} placeholder={plan.monthlyCents === null ? "auto" : show(plan.monthlyCents)} onChange={(c) => onMonth(m.month, c)} />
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
    </section>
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
.admin-shell .sb-want { display: grid; gap: 16px; grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: end; }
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
.admin-shell .sb-season { display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .sb-season > header { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 24px; }
.admin-shell .sb-season h2 { margin: 0; font-size: 1.15rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .sb-season > header p { display: grid; text-align: right; }
.admin-shell .sb-season > header p b { font-size: 1.35rem; }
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
  .admin-shell .sb-season > header p { text-align: left; }
  .admin-shell .sb table { font-size: 0.82rem; }
  .admin-shell .sb th, .admin-shell .sb td { padding: 7px 3px; }
  .admin-shell .sb td .sb-field { width: 74px; }
  .admin-shell .sb td .admin-input { padding: 0 18px 0 8px; }
  .admin-shell .sb td .sb-input small { right: 7px; }
  .admin-shell .sb td > small { white-space: normal; }
  .admin-shell .sb-foot button { white-space: normal; }
}
`;
