"use client";

import { Check, CircleAlert, Minus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { BankNote } from "@/components/bank-note";
import { FinanceFix } from "@/components/finance-fix";
import { safeFetch } from "@/lib/admin-post";
import type { FileCheck, Solidity } from "@/lib/finance-file";
import type { FinanceFile } from "@/lib/finance-file-repo";
import { dollars } from "@/lib/launch-calculator";

const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("fr-CA", { month: "long", year: "numeric", timeZone: "UTC" });
const WORD: Record<Solidity, string> = { solide: "Solide", moyen: "À renforcer", manque: "Manque" };
const ORDER: Solidity[] = ["manque", "moyen", "solide"];
const Icon = ({ s }: { s: Solidity }) => (s === "solide" ? <Check size={16} aria-hidden /> : s === "moyen" ? <Minus size={16} aria-hidden /> : <CircleAlert size={16} aria-hidden />);

export function FinanceFileBoard({ f }: { f: FinanceFile }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const post = async (body: unknown) => {
    setBusy(true);
    setErr(null);
    const res = await safeFetch("/api/admin/dossier-financier", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) setErr((await res.json().catch(() => ({}))).error ?? "Pas enregistré : réessaie.");
    else router.refresh();
    setBusy(false);
  };
  const first = f.checks.find((c) => c.state === "manque") ?? f.checks.find((c) => c.state === "moyen") ?? null;
  const total = f.position.totalCents;
  return (
    <div className="ff">
      <style>{CSS}</style>
      <header>
        <p className="mda-eyebrow">Dossier financier de l&apos;académie</p>
        <h1 className="mda-h1">{f.score.word} : {f.score.percent} %</h1>
        <p className="mda-lead">
          {f.score.solid} point{f.score.solid > 1 ? "s" : ""} solide{f.score.solid > 1 ? "s" : ""} sur {f.score.total}. {first ? <>À régler en premier : <b>{(first.action?.label ?? first.label).replace(/^./, (x) => x.toLowerCase())}</b>.</> : "Ton dossier peut être montré à une banque."}
        </p>
        <span className="ff-bar" role="img" aria-label={`${f.score.percent} % solide`}><i style={{ width: `${f.score.percent}%` }} /></span>
      </header>
      {err ? <p role="alert" className="ff-bad">{err}</p> : null}

      <section className="mda-card">
        <h2>L&apos;argent vraiment là</h2>
        <div className="ff-two">
          <div>
            <BankNote bank={f.bank} />
            <p className="ff-note">Le site calcule {dollars(f.computedCents)} à partir des ventes et des dépenses notées. Ce n&apos;est pas ton compte de banque : seul le solde que tu notes compte ici.</p>
          </div>
          <ul className="ff-lines">
            <li>
              <span>En banque</span>
              <b>{f.bank ? dollars(f.bank.cents) : "à noter"}</b>
            </li>
            {f.position.lines.map((l) => (
              <li key={l.label}>
                <span>
                  {l.label}
                  {l.estimate ? <small>Estimation, {l.estimate}</small> : null}
                </span>
                <b>{dollars(l.cents)}</b>
              </li>
            ))}
            <li data-total>
              <span>Si tu réglais tout aujourd&apos;hui</span>
              <b className={total !== null && total < 0 ? "ff-bad" : undefined}>{total === null ? "—" : dollars(total)}</b>
            </li>
          </ul>
        </div>
        {f.taxFrom ? <p className="ff-note">Taxes : ventes encaissées depuis {monthName(f.taxFrom)}, si tes prix comprenaient déjà la TPS et la TVQ et si tes programmes sont taxables. L&apos;entraînement de soccer vendu par une compagnie est taxable ; ton comptable confirme le montant.</p> : null}
      </section>

      <FinanceFix f={f} />

      <section className="mda-card">
        <h2>Ce qui rend ton dossier crédible</h2>
        <ul className="ff-checks">
          {[...f.checks].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state)).map((c) => (
            <CheckRow key={c.key} c={c} busy={busy} onConfirm={(on) => void post({ action: "confirm", key: c.key, on })} />
          ))}
        </ul>
      </section>

      <section className="mda-card">
        <h2>Test de résistance : et si ça va mal ?</h2>
        <p>
          {f.breakEven !== null ? <>Ta prochaine saison couvre tous ses coûts et les vieilles factures à partir de <b>{Math.round(f.breakEven * 100)} % des places</b>.</> : <>Même pleine, ta prochaine saison ne couvre pas encore tous ses coûts et les vieilles factures.</>}
          {f.reserveAdviceCents ? <> Réserve conseillée : <b>{dollars(f.reserveAdviceCents)}</b>, soit 3 mois de dépenses.</> : null}
        </p>
        <div className="ff-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Situation</th>
                <th scope="col">Inscriptions</th>
                <th scope="col">La saison laisse</th>
                <th scope="col">Tu peux te payer</th>
              </tr>
            </thead>
            <tbody>
              {f.stress.map((s) => (
                <tr key={s.key} data-on={s.key === "plan" || undefined}>
                  <th scope="row">
                    {s.label}
                    <small>{s.detail}</small>
                  </th>
                  <td>{s.signups}</td>
                  <td className={s.seasonCents < 0 ? "ff-bad" : "ff-good"}>{dollars(s.seasonCents)}</td>
                  <td>
                    <b>{dollars(s.payCents)}</b>
                    {s.missingCents ? <small>manque {dollars(s.missingCents)}</small> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="ff-note">« La saison laisse » : la prochaine saison, après tous ses coûts et les factures d&apos;avant, avant ta paie. « Tu peux te payer » : tout ton plan dans <a href="/admin/lancement/salaire">Ma paie</a>.</p>
      </section>

      <section className="mda-card" id="prevu-reel">
        <h2>Prévu contre réel</h2>
        <p>{f.baselineOn ? `Prévision figée le ${f.baselineOn}. Elle ne bouge plus : l'écart dit la vérité.` : "Fige ta prévision quand ton plan te convient, avant d'ouvrir les ventes. Ensuite, chaque mois se compare tout seul."}</p>
        <div className="ff-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Mois</th>
                <th scope="col">Rentré, prévu</th>
                <th scope="col">Rentré, réel</th>
                <th scope="col">Sorti, prévu</th>
                <th scope="col">Sorti, réel</th>
              </tr>
            </thead>
            <tbody>
              {f.compare.map((r) => (
                <tr key={r.month}>
                  <th scope="row">
                    {monthName(r.month)}
                    {!r.done && r.real ? <small>en cours</small> : null}
                  </th>
                  <td>{r.plan ? dollars(r.plan.inCents) : "—"}</td>
                  <td className={r.done && r.plan && r.real ? (r.real.inCents >= r.plan.inCents ? "ff-good" : "ff-bad") : undefined}>{r.real ? dollars(r.real.inCents) : "—"}</td>
                  <td>{r.plan ? dollars(r.plan.outCents) : "—"}</td>
                  <td className={r.done && r.plan && r.real ? (r.real.outCents <= r.plan.outCents ? "ff-good" : "ff-bad") : undefined}>{r.real ? dollars(r.real.outCents) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <button type="button" className={f.baselineOn ? "admin-btn-ghost" : "admin-btn-primary"} disabled={busy} onClick={() => (!f.baselineOn || window.confirm("Remplacer ta prévision figée par celle d'aujourd'hui ?")) && void post({ action: "freeze" })}>
            {f.baselineOn ? "Figer de nouveau" : "Figer ma prévision"}
          </button>
        </div>
        <p className="ff-note">Le réel vient des ventes et des dépenses notées dans Finances. Une dépense pas notée n&apos;y est pas.</p>
      </section>
    </div>
  );
}

function CheckRow({ c, busy, onConfirm }: { c: FileCheck; busy: boolean; onConfirm: (on: boolean) => void }) {
  return (
    <li data-s={c.state}>
      <span className="ff-dot"><Icon s={c.state} /></span>
      <span className="ff-text">
        <strong>{c.label}</strong>
        <span>{c.fact}</span>
        {c.state === "solide" ? null : <small>{c.why}</small>}
      </span>
      <span className="ff-act">
        <em>{WORD[c.state]}</em>
        {c.manual ? (
          <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => onConfirm(c.state !== "solide")}>
            {c.state === "solide" ? "Pas encore réglé" : "C'est réglé"}
          </button>
        ) : c.action && c.state !== "solide" ? (
          <a href={c.action.href}>{c.action.label}</a>
        ) : null}
      </span>
    </li>
  );
}

const CSS = `
.admin-shell .ff { display: grid; gap: 20px; grid-template-columns: minmax(0, 1fr); color: var(--adm-text-2); font-variant-numeric: tabular-nums; }
.admin-shell .ff .mda-card { margin: 0; display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .ff p { margin: 0; }
.admin-shell .ff h2 { margin: 0; font-size: 1.1rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .ff b { font-weight: 600; color: var(--adm-text); }
.admin-shell .ff small { display: block; font-size: 0.8rem; color: var(--adm-text-3); }
.admin-shell .ff a { color: var(--adm-accent); font-weight: 500; }
.admin-shell .ff .ff-bad { color: var(--adm-bad); }
.admin-shell .ff .ff-good { color: var(--adm-good); }
.admin-shell .ff-note { font-size: 0.82rem; color: var(--adm-text-3); }
.admin-shell .ff-bar { display: block; height: 8px; margin-top: 14px; border-radius: 999px; background: var(--adm-surface-3); overflow: hidden; }
.admin-shell .ff-bar i { display: block; height: 100%; background: var(--adm-accent); }
.admin-shell .ff-two { display: grid; gap: 20px 40px; grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr); }
.admin-shell .ff-two > div { display: grid; gap: 12px; align-content: start; }
.admin-shell .ff-lines, .admin-shell .ff-checks { list-style: none; margin: 0; padding: 0; }
.admin-shell .ff-lines li { display: flex; justify-content: space-between; gap: 16px; padding: 10px 0; border-bottom: 1px solid var(--adm-line); font-size: 0.92rem; }
.admin-shell .ff-lines li:last-child { border: 0; }
.admin-shell .ff-lines li[data-total] { color: var(--adm-text); font-weight: 600; }
.admin-shell .ff-lines b { white-space: nowrap; }
.admin-shell .ff-checks li { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto; gap: 12px; padding: 14px 0; border-bottom: 1px solid var(--adm-line); }
.admin-shell .ff-checks li:last-child { border: 0; }
.admin-shell .ff-dot { width: 26px; height: 26px; border-radius: 999px; display: grid; place-items: center; background: var(--adm-bad-soft); color: var(--adm-bad); }
.admin-shell .ff-checks li[data-s="moyen"] .ff-dot { background: var(--adm-warn-soft); color: var(--adm-warn); }
.admin-shell .ff-checks li[data-s="solide"] .ff-dot { background: var(--adm-good-soft); color: var(--adm-good); }
.admin-shell .ff-text { display: grid; gap: 3px; font-size: 0.92rem; line-height: 1.5; min-width: 0; }
.admin-shell .ff-text strong { color: var(--adm-text); font-weight: 600; }
.admin-shell .ff-act { display: grid; gap: 6px; justify-items: end; align-content: start; font-size: 0.88rem; }
.admin-shell .ff-act em { font-style: normal; font-size: 0.8rem; color: var(--adm-text-3); }
.admin-shell .ff-act a { min-height: 36px; display: inline-flex; align-items: center; }
.admin-shell .ff button { min-height: 44px; }
.admin-shell .ff-fix { display: grid; gap: 10px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .ff-fix + .ff-fix { padding-top: 16px; border-top: 1px solid var(--adm-line); }
.admin-shell .ff h3 { margin: 0; font-size: 0.98rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .ff-fix .ff-lines li { align-items: center; }
.admin-shell .ff-fix .ff-lines button { flex: none; }
.admin-shell .ff-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.admin-shell .ff-chips button[aria-pressed="true"] { border-color: var(--adm-accent); color: var(--adm-accent); }
.admin-shell .ff-form { display: grid; gap: 12px; grid-template-columns: 2fr 1fr 1fr 1fr auto; align-items: end; }
.admin-shell .ff-form label { display: grid; gap: 6px; min-width: 0; font-size: 0.88rem; font-weight: 500; }
.admin-shell .ff-form .admin-input { width: 100%; min-height: 44px; }
.admin-shell .ff button.ff-link { min-height: 0; padding: 0; border: 0; background: none; color: var(--adm-accent); font: inherit; font-weight: 500; cursor: pointer; }
.admin-shell .ff-scroll { overflow-x: auto; }
.admin-shell .ff table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
.admin-shell .ff th, .admin-shell .ff td { padding: 10px 8px; text-align: right; font-weight: 400; color: var(--adm-text); border-bottom: 1px solid var(--adm-line); white-space: nowrap; }
.admin-shell .ff thead th { font-size: 0.78rem; color: var(--adm-text-3); white-space: normal; }
.admin-shell .ff th:first-child { text-align: left; padding-left: 0; white-space: normal; min-width: 130px; }
.admin-shell .ff tr[data-on] th:first-child { font-weight: 600; }
@media (max-width: 860px) {
  .admin-shell .ff-form { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .admin-shell .ff-form label:first-child, .admin-shell .ff-form button { grid-column: 1 / -1; }
  .admin-shell .ff-two { grid-template-columns: minmax(0, 1fr); }
  .admin-shell .ff-checks li { grid-template-columns: 28px minmax(0, 1fr); }
  .admin-shell .ff-act { grid-column: 2; justify-items: start; }
  .admin-shell .ff-act em { display: none; }
  .admin-shell .ff table { font-size: 0.82rem; }
  .admin-shell .ff th, .admin-shell .ff td { padding: 9px 4px; }
  .admin-shell .ff td small { white-space: normal; }
  .admin-shell .ff th:first-child { min-width: 112px; }
}
`;
