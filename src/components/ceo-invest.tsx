"use client";

import { ExternalLink, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { bySize, domainMoney, investTotals, TRAINING_STATUSES, type InvestDomain, type InvestPlan, type Training, type TrainingStatus } from "@/lib/ceo-invest";
import { dollars } from "@/lib/launch-calculator";

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", timeZone: "UTC" });
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

function Money({ label, value, onChange }: { label: string; value: number | null; onChange: (c: number | null) => void }) {
  const [t, setT] = useState(value === null ? "" : String(value / 100).replace(".", ","));
  return (
    <label className="ci-f">
      <span>{label}</span>
      <span className="ci-in">
        <input
          className="admin-input"
          inputMode="decimal"
          placeholder="à décider"
          value={t}
          onChange={(e) => {
            setT(e.target.value);
            const s = e.target.value.replace(/[\s $]/g, "").replace(",", ".");
            const n = Number(s);
            if (!s) onChange(null);
            else if (Number.isFinite(n) && n >= 0) onChange(Math.round(n * 100));
          }}
        />
        $
      </span>
    </label>
  );
}

export function CeoInvest({ plan }: { plan: InvestPlan }) {
  const router = useRouter();
  // L'ordre est fixé à l'ouverture : une carte ne saute pas pendant qu'on écrit son budget.
  const [p, setP] = useState<InvestPlan>(() => ({ ...plan, domains: bySize(plan.domains) }));
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const t = investTotals(p);
  const next = t.toPay[0] ?? null;

  const domain = (id: string, x: Partial<InvestDomain>) => (setP((o) => ({ ...o, domains: o.domains.map((d) => (d.id === id ? { ...d, ...x } : d)) })), setDirty(true), setMsg(null));
  const training = (d: InvestDomain, id: string, x: Partial<Training>) => domain(d.id, { trainings: d.trainings.map((y) => (y.id === id ? { ...y, ...x } : y)) });

  const save = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/investissement", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan: p }) });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Pas enregistré : réessaie dans un moment.");
      setDirty(false);
      setMsg("Enregistré.");
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ci">
      <style>{CSS}</style>
      <header>
        <p className="mda-eyebrow">Compté dans tes dépenses · {p.season}</p>
        <h1 className="mda-h1">Investir sur moi</h1>
      </header>

      <section className="mda-card">
        <div className="ci-top">
          <div>
            <p className="ci-label">Budget de la saison</p>
            <p className="ci-big">{dollars(t.plannedCents)}</p>
          </div>
          <div>
            <p className="ci-label">Déjà payé</p>
            <p className="ci-mid">{dollars(t.paidCents)}</p>
          </div>
          <div>
            <p className="ci-label">Reste à payer</p>
            <p className="ci-mid">{dollars(t.leftCents)}</p>
          </div>
        </div>
        {next ? (
          <p style={{ margin: 0 }}>
            <strong>Prochaine à payer : {next.title}</strong>, {next.cents === null ? "prix à trouver" : dollars(next.cents)}
            {next.due ? `, d'ici le ${day(next.due)}` : ""}.
          </p>
        ) : null}
        <Link href="/admin/lancement/saison">Voir l&apos;effet sur ce que tu peux te payer</Link>
      </section>

      {p.domains.map((d) => {
        const m = domainMoney(d);
        return (
          <section key={d.id} className="mda-card">
            <div className="ci-head">
              <div>
                <h2 className="mda-h2">{d.title}</h2>
                <p className="mda-muted" style={{ margin: 0 }}>{d.goal}</p>
              </div>
              <Money label="Budget" value={d.budgetCents} onChange={(budgetCents) => domain(d.id, { budgetCents })} />
            </div>
            {m.overCents ? <p style={{ margin: 0, color: "var(--adm-warn)" }}>Les formations choisies dépassent ce budget de {dollars(m.overCents)}.</p> : null}
            {d.trainings.length ? (
              <ul className="ci-list">
                {d.trainings.map((x) => (
                  <li key={x.id}>
                    <details>
                      <summary>
                        <span>
                          <strong>{x.title || "Nouvelle formation"}</strong>
                          <small>
                            {[x.provider, TRAINING_STATUSES.find((s) => s.key === x.status)?.label, x.status === "choisie" && x.due ? `d'ici le ${day(x.due)}` : "", x.paidOn ? `le ${day(x.paidOn)}` : "", x.cents === 0 ? x.priceNote : ""].filter(Boolean).join(" · ")}
                          </small>
                        </span>
                        <b>{x.cents === null ? "prix à trouver" : dollars(x.cents)}</b>
                      </summary>
                      <div className="ci-grid">
                        <label className="ci-f">
                          <span>État</span>
                          <select className="admin-input" value={x.status} onChange={(e) => training(d, x.id, { status: e.target.value as TrainingStatus, paidOn: e.target.value === "payee" || e.target.value === "finie" ? (x.paidOn ?? today()) : null })}>
                            {TRAINING_STATUSES.map((s) => (
                              <option key={s.key} value={s.key}>{s.label}</option>
                            ))}
                          </select>
                        </label>
                        <Money label="Prix, taxes comprises" value={x.cents} onChange={(cents) => training(d, x.id, { cents })} />
                        <label className="ci-f">
                          <span>À payer d&apos;ici le</span>
                          <input className="admin-input" type="date" value={x.due ?? ""} onChange={(e) => training(d, x.id, { due: e.target.value || null })} />
                        </label>
                        <label className="ci-f">
                          <span>Nom</span>
                          <input className="admin-input" maxLength={120} value={x.title} onChange={(e) => training(d, x.id, { title: e.target.value })} />
                        </label>
                        <label className="ci-f">
                          <span>Offerte par</span>
                          <input className="admin-input" maxLength={80} value={x.provider} onChange={(e) => training(d, x.id, { provider: e.target.value })} />
                        </label>
                        <label className="ci-f">
                          <span>Lien</span>
                          <input className="admin-input" type="url" maxLength={400} value={x.url} onChange={(e) => training(d, x.id, { url: e.target.value })} />
                        </label>
                      </div>
                      {x.priceNote ? <small>{x.priceNote}</small> : null}
                      <div className="ci-foot">
                        {/^https?:\/\//i.test(x.url) ? (
                          <a className="admin-btn-ghost" href={x.url} target="_blank" rel="noreferrer">
                            Voir la formation <ExternalLink size={14} aria-hidden />
                          </a>
                        ) : null}
                        <button type="button" className="admin-btn-ghost" onClick={() => domain(d.id, { trainings: d.trainings.filter((y) => y.id !== x.id) })}>
                          <Trash2 size={15} aria-hidden /> Retirer
                        </button>
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            ) : null}
            <button type="button" className="admin-btn-ghost ci-add" onClick={() => domain(d.id, { trainings: [...d.trainings, { id: crypto.randomUUID(), title: "", provider: "", url: "", cents: null, priceNote: "", status: "option", due: null, paidOn: null }] })}>
              <Plus size={16} aria-hidden /> Ajouter
            </button>
          </section>
        );
      })}

      <div className="ci-save">
        <button type="button" className="admin-btn-primary" disabled={!dirty || busy} onClick={save}>
          {busy ? "Enregistrement…" : "Enregistrer"}
        </button>
        <span role="status">{msg ?? (dirty ? "Changements pas encore enregistrés." : "")}</span>
      </div>
    </div>
  );
}

const CSS = `
.admin-shell .ci { display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr); font-variant-numeric: tabular-nums; }
.admin-shell .ci .mda-card { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); margin: 0; }
.admin-shell .ci h2 { margin: 0; }
.admin-shell .ci small { display: block; color: var(--adm-text-3); font-size: 0.82rem; font-weight: 400; }
.admin-shell .ci-top { display: flex; flex-wrap: wrap; gap: 12px 40px; align-items: flex-end; }
.admin-shell .ci-label { margin: 0; color: var(--adm-text-2); }
.admin-shell .ci-big { margin: 0; font-size: 2.6rem; line-height: 1.15; font-weight: 700; }
.admin-shell .ci-mid { margin: 0; font-size: 1.5rem; font-weight: 700; }
.admin-shell .ci-head { display: flex; flex-wrap: wrap; gap: 12px 24px; justify-content: space-between; align-items: flex-start; }
.admin-shell .ci-head > div { flex: 1 1 260px; min-width: 0; }
.admin-shell .ci-head > label { flex: 0 0 170px; }
.admin-shell .ci-f { display: grid; gap: 4px; font-size: 0.85rem; }
.admin-shell .ci-f input, .admin-shell .ci-f select { width: 100%; min-width: 0; min-height: 44px; font-size: 1rem; }
.admin-shell .ci-in { display: flex; align-items: center; gap: 6px; }
.admin-shell .ci-list { list-style: none; margin: 0; padding: 0; }
.admin-shell .ci-list li { border-top: 1px solid var(--adm-line); }
.admin-shell .ci-list summary { display: flex; justify-content: space-between; align-items: center; gap: 16px; min-height: 52px; padding: 8px 0; cursor: pointer; }
.admin-shell .ci-list summary b { white-space: nowrap; }
.admin-shell .ci-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 210px), 1fr)); padding: 4px 0 10px; }
.admin-shell .ci-foot { display: flex; flex-wrap: wrap; gap: 8px; padding: 10px 0 14px; }
.admin-shell .ci-foot > *, .admin-shell .ci-add { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; }
.admin-shell .ci-add { justify-self: start; }
.admin-shell .ci-save { display: flex; gap: 12px; align-items: center; }
`;
