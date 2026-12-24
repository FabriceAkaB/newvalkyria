"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";

import { ChannelIcon } from "@/components/channel-icon";
import { dollars } from "@/lib/launch-calculator";
import { channelRows, referralCommission, VERDICTS, type ChannelFact, type ChannelPlan, type EmployeeReferral } from "@/lib/launch-channels";

type MoneyField = (p: { value: number | null; onChange: (c: number | null) => void; label: string }) => React.ReactNode;
type NumField = (p: { value: number | null; onChange: (n: number | null) => void; label: string; suffix?: string; placeholder?: string }) => React.ReactNode;
type TextField = (p: { value: string; onChange: (s: string) => void; label: string; type?: string; max?: number }) => React.ReactNode;

/** D'où viendront les filles : un objectif par canal, son coût, puis les vraies inscriptions et le bilan. */
export function ChannelBoard({ plan, input, needed, onChange, Num }: { plan: ChannelPlan; input: Omit<Parameters<typeof channelRows>[1], "facts"> & { facts: ChannelFact[] }; needed: number | null; onChange: (p: ChannelPlan) => void; Num: NumField }) {
  const r = channelRows(plan, input);
  const started = input.facts.length > 0 || input.ended;
  return (
    <>
      <p style={{ margin: 0 }}>
        Objectifs : <strong>{r.goal}</strong>
        {needed ? ` sur ${needed} inscriptions prévues` : ""}.{" "}
        {needed && r.goal < needed ? <span className="sl-warn">Il en manque {needed - r.goal} à placer dans un canal.</span> : null}
      </p>
      <ul className="ch-list">
        {r.rows.map((c) => (
          <li key={c.id}>
            <ChannelIcon id={c.id} />
            <div className="ch-name">
              <Link href={c.href}>{c.label}</Link>
              <small>{c.how}</small>
            </div>
            <Num label="Objectif" value={c.goal} placeholder="0" onChange={(n) => onChange({ ...plan, goals: { ...plan.goals, [c.id]: Math.max(0, Math.round(n ?? 0)) } })} />
            <dl>
              <div>
                <dt>Venues</dt>
                <dd>{c.actual}</dd>
              </div>
              <div>
                <dt>Coût d&apos;une fille</dt>
                <dd>{c.eachCents === null ? "—" : c.eachCents ? dollars(c.eachCents) : "0 $"}</dd>
              </div>
              <div>
                <dt>Te laisse</dt>
                <dd className={c.leavesCents !== null && c.leavesCents <= 0 ? "sl-warn" : undefined}>{c.leavesCents === null ? "—" : dollars(c.leavesCents)}</dd>
              </div>
              {input.ended && c.goal ? (
                <div>
                  <dt>Bilan</dt>
                  <dd>{VERDICTS[c.verdict]}</dd>
                </div>
              ) : null}
            </dl>
          </li>
        ))}
      </ul>
      {r.unknown ? <p className="sl-warn" style={{ margin: 0 }}>{r.unknown} famille{r.unknown > 1 ? "s n'ont" : " n'a"} pas dit d&apos;où elle{r.unknown > 1 ? "s viennent" : " vient"} : demande-le pour un vrai bilan.</p> : null}
      <p className="mda-muted" style={{ margin: 0 }}>
        {started ? "« Venues » compte les inscriptions payées, d'après la réponse à « Comment nous avez-vous connus ? »." : "« Venues » se remplira tout seul dès la première inscription payée."} « Te laisse » : le prix d&apos;un programme, moins la carte, la trousse et le coût du canal. Le bilan s&apos;affiche à la fin de la saison.
      </p>
    </>
  );
}

/** Un employé amène une fille : sa commission se calcule et se verse avec sa paie. */
export function EmployeeReferrals({ plan, names, priceCents, perSignupCents, onChange, Money, Num, Text }: { plan: ChannelPlan; names: string[]; priceCents: number; perSignupCents: number | null; onChange: (p: ChannelPlan) => void; Money: MoneyField; Num: NumField; Text: TextField }) {
  const each = referralCommission(priceCents, plan.employeeRate);
  const left = perSignupCents === null ? null : Math.round(perSignupCents) - each;
  const total = plan.referrals.reduce((s, x) => s + referralCommission(x.invoiceCents, plan.employeeRate), 0);
  return (
    <>
      <div className="sl-grid">
        <Num label="Commission sur la facture" suffix="%" value={Math.round(plan.employeeRate * 100)} onChange={(n) => onChange({ ...plan, employeeRate: Math.min(1, Math.max(0, (n ?? 0) / 100)) })} />
      </div>
      <p style={{ margin: 0 }}>
        Pour un programme de {dollars(priceCents)}, l&apos;employé reçoit <strong>{dollars(each)}</strong>.{" "}
        {left === null ? "" : left > 0 ? <>Il te reste {dollars(left)} par fille amenée.</> : <span className="sl-warn">À ce taux, tu perds {dollars(-left)} par fille amenée.</span>}
      </p>
      {plan.referrals.map((x) => {
        const set = (p: Partial<EmployeeReferral>) => onChange({ ...plan, referrals: plan.referrals.map((y) => (y.id === x.id ? { ...y, ...p } : y)) });
        return (
          <div key={x.id} className="ch-ref">
            <label className="sl-f">
              <span>Employé</span>
              <select className="admin-input" value={x.coach} onChange={(e) => set({ coach: e.target.value })}>
                <option value="">Choisir</option>
                {[...new Set([...names, x.coach].filter(Boolean))].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <Text label="Fille amenée" value={x.girl} onChange={(girl) => set({ girl })} />
            <Money label="Facture payée" value={x.invoiceCents} onChange={(c) => set({ invoiceCents: c ?? 0 })} />
            <label className="sl-check">
              <input type="checkbox" checked={x.paid} onChange={(e) => set({ paid: e.target.checked })} />
              <span>{dollars(referralCommission(x.invoiceCents, plan.employeeRate))} versés</span>
            </label>
            <button type="button" className="sl-x" aria-label={`Retirer ${x.girl}`} onClick={() => onChange({ ...plan, referrals: plan.referrals.filter((y) => y.id !== x.id) })}>
              <Trash2 size={16} aria-hidden />
            </button>
          </div>
        );
      })}
      <button type="button" className="admin-btn-ghost sl-add" onClick={() => onChange({ ...plan, referrals: [...plan.referrals, { id: Math.random().toString(36).slice(2, 10), coach: "", girl: "", invoiceCents: priceCents, on: null, paid: false }] })}>
        Noter une fille amenée
      </button>
      <p className="mda-muted" style={{ margin: 0 }}>
        {total ? `Total : ${dollars(total)}. ` : ""}Une commission est du salaire : elle passe par la paie, avec les retenues. Les coachs ne voient rien tant que tu ne l&apos;annonces pas.
      </p>
    </>
  );
}

export const CHANNELS_CSS = `
.admin-shell .ch-list { list-style: none; margin: 0; padding: 0; }
.admin-shell .ch-list > li { display: grid; grid-template-columns: 36px minmax(0, 1fr) 96px minmax(280px, 0.9fr); gap: 18px; align-items: center; padding: 12px 0; border-top: 1px solid var(--adm-line); }
.admin-shell .ch-name { display: grid; gap: 2px; min-width: 0; }
.admin-shell .ch-name a { color: var(--adm-text); font-weight: 600; }
.admin-shell .ch-list dl { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 12px; margin: 0; }
.admin-shell .ch-list dt { font-size: 0.76rem; color: var(--adm-text-3); }
.admin-shell .ch-list dd { margin: 0; font-size: 0.95rem; font-variant-numeric: tabular-nums; }
.admin-shell .ch-ref { display: grid; grid-template-columns: 150px minmax(0, 1fr) 130px 150px 44px; gap: 10px; align-items: end; padding-bottom: 10px; border-bottom: 1px solid var(--adm-line); }
.admin-shell .ch-ref .sl-check { padding-bottom: 12px; }
@media (max-width: 820px) {
  .admin-shell .ch-list > li { grid-template-columns: 36px minmax(0, 1fr) 84px; }
  .admin-shell .ch-list dl { grid-column: 1 / -1; }
  .admin-shell .ch-ref { grid-template-columns: 1fr 1fr; }
}
`;
