"use client";

import { CircleAlert, Trash2 } from "lucide-react";
import Link from "next/link";

import { dollars } from "@/lib/launch-calculator";
import { addMonths, familyPlan, paymentsFor, signupPace, type CashSettings, type SeasonPeriod } from "@/lib/launch-cash";
import { groupViews, type GroupPlan, type Milestone } from "@/lib/launch-groups";
import type { GirlStatus } from "@/lib/launch-clients";
import type { SalaryView } from "@/lib/launch-pilot";

/** Salaire de JP mois par mois, compte des employés, versements des familles, dates clés et groupes (JP, 23 déc. 2026). */

type MoneyField = (p: { value: number | null; onChange: (c: number | null) => void; label: string }) => React.ReactNode;
type NumField = (p: { value: number | null; onChange: (n: number | null) => void; label: string; suffix?: string }) => React.ReactNode;
type TextField = (p: { value: string; onChange: (s: string) => void; label: string; type?: string; max?: number }) => React.ReactNode;

const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("fr-CA", { month: "long", year: "numeric", timeZone: "UTC" });
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export function SalaryChapter({ v, cash, yearCents, reserveCents, periods, next, bank, fillPct, onCash, onYear, onReserve, onCatchUp, auto, Money, Num }: {
  /** Saison d'où viennent les chiffres de la suivante ; null = à écrire. */
  auto: string | null;
  onCatchUp: () => void;
  Num: NumField;
  v: SalaryView | null;
  cash: CashSettings;
  yearCents: number | null;
  reserveCents: number | null;
  periods: SeasonPeriod[];
  next: SeasonPeriod | null;
  bank: { cents: number; on: string } | null;
  fillPct: number;
  onCash: (p: Partial<CashSettings>) => void;
  onYear: (c: number | null) => void;
  onReserve: (c: number | null) => void;
  Money: MoneyField;
}) {
  if (!v) return <p className="sl-warn">Choisis l&apos;ouverture, le début et la fin de la saison dans Programmes : le calcul part de là.</p>;
  const { plan } = v;
  const top = Math.max(1, ...plan.rows.map((r) => Math.abs(r.balanceCents)));
  const options = Array.from({ length: 12 }, (_, i) => addMonths(v.from < "2027-01" ? v.from : `${v.from.slice(0, 4)}-01`, i));
  return (
    <>
      <p style={{ margin: 0 }}>
        Pour décider combien tu te paies chaque mois sur trois saisons de suite, dividendes compris : <Link href="/admin/lancement/salaire">Ma paie</Link>. Ici, c&apos;est cette saison toute seule.
      </p>
      <div className="ls-head">
        <div>
          <small>Chaque mois, sans jamais vider la compagnie</small>
          <strong>{dollars(plan.safeMonthlyCents)}</strong>
          <small>à partir de {monthName(v.payFrom)}, si {fillPct} % des places sont remplies</small>
        </div>
        <div>
          {plan.hole ? (
            <p className="sl-warn">
              <CircleAlert size={16} aria-hidden /> Même sans te payer, il manque <b>{dollars(plan.hole.cents)}</b> en {monthName(plan.hole.month)}. Ton profit arrive avec les camps, après les dépenses. Fais payer une partie des camps d&apos;avance, ou garde de l&apos;argent de cette saison.
            </p>
          ) : null}
          {plan.best.monthlyCents > plan.safeMonthlyCents ? (
            <p>
              Mieux : commence en <b>{monthName(plan.best.from)}</b>, tu peux te verser <b>{dollars(plan.best.monthlyCents)}</b> par mois.
              {plan.best.from !== v.payFrom ? (
                <button type="button" className="admin-btn-ghost sl-add" onClick={() => onCash({ payFrom: plan.best.from })}>
                  Commencer ce mois-là
                </button>
              ) : null}
            </p>
          ) : null}
          <p>
            D&apos;ici le 31 décembre {plan.calendarYear.year}, tu peux te verser <b>{dollars(Math.max(plan.calendarYear.safeCents, plan.calendarYear.bestCents))}</b> en tout, avec cette saison seulement.
          </p>
          {v.wantMonthlyCents ? (
            plan.shortIn ? (
              <p className="sl-warn">
                <CircleAlert size={16} aria-hidden /> Avec {dollars(v.wantMonthlyCents)} par mois, l&apos;argent manque dès <b>{monthName(plan.shortIn)}</b>. Au pire moment, il manque {dollars(plan.shortCents)}.
              </p>
            ) : (
              <p className="sl-ok">Avec {dollars(v.wantMonthlyCents)} par mois, il reste toujours assez d&apos;argent en banque.</p>
            )
          ) : (
            <p>Écris ce que tu veux sur un an : tu verras si l&apos;argent suit, mois par mois.</p>
          )}
        </div>
      </div>
      <div className="sl-grid">
        <Money label="Ton salaire voulu sur un an" value={yearCents} onChange={onYear} />
        <label className="sl-f">
          <span>Premier mois de salaire</span>
          <select className="admin-input" value={v.payFrom} onChange={(e) => onCash({ payFrom: e.target.value })}>
            {[...new Set([v.payFrom, ...options])].sort().map((m) => (
              <option key={m} value={m}>
                {monthName(m)}
              </option>
            ))}
          </select>
        </label>
        <Money label="En banque au départ" value={cash.startCents ?? bank?.cents ?? null} onChange={(startCents) => onCash({ startCents })} />
        <Num label="Places remplies avant le début" suffix="%" value={Math.round(cash.presale * 100)} onChange={(n) => onCash({ presale: Math.min(1, Math.max(0.05, (n ?? 70) / 100)) })} />
        <Num label="Part des camps payée d'avance" suffix="%" value={Math.round(cash.campAhead * 100)} onChange={(n) => onCash({ campAhead: Math.min(1, Math.max(0, (n ?? 0) / 100)) })} />
        <Money label="Réserve à ne jamais toucher" value={reserveCents} onChange={onReserve} />
      </div>
      {!bank && cash.startCents === null ? <p className="sl-warn" style={{ margin: 0 }}>Ton solde en banque n&apos;est pas noté : le calcul part de 0 $.</p> : null}

      <p style={{ margin: 0 }}>
        Prévente : <strong>{dollars(v.presaleCents)}</strong> rentrés avant la première pratique. Les factures de la saison d&apos;avant tombent dans leur mois ; une facture marquée « Payée » dans <button type="button" className="ls-link" onClick={onCatchUp}>Rattrapage</button> sort d&apos;ici.
      </p>

      <h3 className="sl-h3">Mois par mois</h3>
      <div style={{ overflowX: "auto" }}>
        <table className="sl-kit ls-months">
          <thead>
            <tr>
              <th>Mois</th>
              <th>Rentre</th>
              <th>Sort</th>
              <th>Ta paie</th>
              <th>Reste en banque</th>
            </tr>
          </thead>
          <tbody>
            {plan.rows.map((r) => (
              <tr key={r.month} data-low={r.balanceCents < v.reserveCents || undefined}>
                <td>
                  {monthName(r.month)}
                  <small>{periods.find((p) => p.startsOn.slice(0, 7) <= r.month && r.month <= p.endsOn.slice(0, 7))?.label ?? "entre deux saisons"}</small>
                </td>
                <td>{dollars(r.inCents)}</td>
                <td>{dollars(r.outCents)}</td>
                <td>{r.payCents ? dollars(r.payCents) : "—"}</td>
                <td>
                  <b>{dollars(r.balanceCents)}</b>
                  <i style={{ width: `${(Math.abs(r.balanceCents) / top) * 100}%` }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mda-muted" style={{ margin: 0 }}>
        Quand une saison finit, l&apos;argent gardé continue de te payer jusqu&apos;à la suivante. Les taxes ne sont pas ton argent : elles sont à part. Montants avant tes impôts personnels.
      </p>

      <h3 className="sl-h3">Les saisons, toujours aux mêmes dates</h3>
      <ul className="lt-pay">
        {periods.map((p) => (
          <li key={p.label}>
            <span>
              <strong>{p.label}</strong>
              <small>{p.source}</small>
            </span>
            <span>
              {day(p.startsOn)} au {day(p.endsOn)}
            </span>
          </li>
        ))}
      </ul>
      {next ? (
        <>
          <p style={{ margin: 0 }}>
            <strong>{next.label}</strong> {auto && cash.nextInCents === null ? <>: chiffres repris du lancement « {auto} ». Écris un montant pour le remplacer.</> : <>n&apos;est pas compté tant que tu n&apos;as pas mis ses chiffres.</>}
          </p>
          <div className="sl-grid">
            <Money label="Ce qui rentrera en tout" value={cash.nextInCents} onChange={(nextInCents) => onCash({ nextInCents })} />
            <Money label="Ce qui sortira en tout" value={cash.nextOutCents} onChange={(nextOutCents) => onCash({ nextOutCents })} />
          </div>
        </>
      ) : null}
      <p className="mda-muted" style={{ margin: 0 }}>
        Quand QuickBooks sera relié, les vrais montants de chaque mois se compareront à ces prévisions. Avocat, fiscaliste et comptable : dans <Link href="/admin/investissement">Investir sur moi</Link>, déjà comptés.
      </p>
    </>
  );
}

/** Un compte à part pour payer l'équipe : toujours plein avant la paie. */
export function PayrollAccount({ v, cash, onCash, Money, Num }: { v: SalaryView | null; cash: CashSettings; onCash: (p: Partial<CashSettings>) => void; Money: MoneyField; Num: NumField }) {
  if (!v || !v.payroll.rows.length) return <p className="mda-muted">Choisis les dates de la saison dans Programmes : les virements se calculent tout seuls.</p>;
  const p = v.payroll;
  return (
    <>
      <p style={{ margin: 0 }}>
        Un compte de banque qui sert seulement à payer l&apos;équipe. Il faut <strong>{dollars(p.totalCents)}</strong> pour la saison, plus {dollars(p.marginCents)} de marge.
      </p>
      <ul className="lt-pay">
        {p.rows.map((r) => (
          <li key={r.month}>
            <span>
              <strong>{monthName(r.month)}</strong>
              <small>environ {dollars(Math.round(r.cents / 2.17))} par paie, aux 2 semaines</small>
            </span>
            <span>à virer avant le 1er</span>
            <b>{dollars(r.transferCents)}</b>
          </li>
        ))}
      </ul>
      <div className="sl-grid">
        <Money label="Dans ce compte aujourd'hui" value={cash.payrollCents} onChange={(payrollCents) => onCash({ payrollCents })} />
        <Num label="Marge en plus" suffix="%" value={Math.round(cash.payrollMargin * 100)} onChange={(n) => onCash({ payrollMargin: Math.min(0.5, Math.max(0, (n ?? 0) / 100)) })} />
      </div>
      {p.nextMissingCents === null ? null : p.nextMissingCents ? (
        <p className="sl-warn" style={{ margin: 0 }}>Il manque {dollars(p.nextMissingCents)} pour payer {monthName(p.rows[0].month)}.</p>
      ) : (
        <p className="sl-ok" style={{ margin: 0 }}>La paie de {monthName(p.rows[0].month)} est couverte.</p>
      )}
      <p className="mda-muted" style={{ margin: 0 }}>Compris : terrain, formations, analyse, bonus, consultant, paie de Christine et charges de l&apos;employeur, dès que leur montant est écrit. La paie doit partir en dépôt direct, avec un bulletin à chaque paie.</p>
    </>
  );
}

export function FamilyPayments({ cash, opensOn, startsOn, priceCents, feesCents, payments, actualShare, onCash, Money, Num }: {
  cash: CashSettings;
  opensOn: string | null;
  startsOn: string | null;
  priceCents: number;
  feesCents: number;
  payments: number;
  actualShare: number | null;
  onCash: (p: Partial<CashSettings>) => void;
  Money: MoneyField;
  Num: NumField;
}) {
  const set = (p: Partial<CashSettings["plan"]>) => onCash({ plan: { ...cash.plan, ...p } });
  const months = opensOn && startsOn && opensOn <= startsOn ? signupPace(opensOn, startsOn) : [];
  return (
    <>
      <p style={{ margin: 0 }}>Plus la famille s&apos;inscrit tôt, plus elle a de versements : c&apos;est sa récompense. Tout est payé quand la saison commence.</p>
      <ul className="lt-pay">
        {months.map((p) => {
          const n = paymentsFor(p.month, startsOn!, cash.plan.max);
          const f = familyPlan(priceCents, n, cash.plan.feeCents);
          return (
            <li key={p.month}>
              <span>
                <strong>Inscrite en {monthName(p.month)}</strong>
                <small>{n > 1 ? `${n} versements au plus, dont ${dollars(f.feesCents)} de frais` : "Payé en une fois, aucun frais"}</small>
              </span>
              <span>{priceCents ? (n > 1 ? `${n} × ${dollars(f.each[1])}` : dollars(priceCents)) : "—"}</span>
              <b>{priceCents ? dollars(f.totalCents) : "—"}</b>
            </li>
          );
        })}
      </ul>
      <div className="sl-grid">
        <Num label="Versements au plus" value={cash.plan.max} onChange={(n) => set({ max: Math.min(12, Math.max(1, Math.round(n ?? 1))) })} />
        <Money label="Frais par versement" value={cash.plan.feeCents} onChange={(c) => set({ feeCents: c ?? 0 })} />
        <Num label="Familles en versements" suffix="%" value={cash.plan.share === null ? null : Math.round(cash.plan.share * 100)} onChange={(n) => set({ share: n === null ? null : Math.min(1, Math.max(0, n / 100)) })} />
      </div>
      <p style={{ margin: 0 }}>
        {cash.plan.share ? (
          <>
            Les frais rapportent <strong className="sl-ok">{dollars(feesCents)}</strong> ({payments} versements), déjà dans ton résultat.
          </>
        ) : (
          <>Mets la part des familles en versements pour compter ces frais.</>
        )}{" "}
        {actualShare !== null ? `Cette saison, c'est ${Math.round(actualShare * 100)} % des familles.` : ""}
      </p>
      <p className="mda-muted" style={{ margin: 0 }}>À faire valider par ton avocat avant l&apos;ouverture : la façon d&apos;afficher des frais de versement aux familles.</p>
    </>
  );
}

export function KeyDates({ list, today, onChange, Text }: { list: Milestone[]; today: string; onChange: (l: Milestone[]) => void; Text: TextField }) {
  return (
    <div className="sl-lines">
      {[...list]
        .sort((a, b) => (a.on ?? "9").localeCompare(b.on ?? "9"))
        .map((x) => {
          const set = (p: Partial<Milestone>) => onChange(list.map((y) => (y.id === x.id ? { ...y, ...p } : y)));
          return (
            <div key={x.id} className="ls-date" data-done={x.done || undefined}>
              <label className="sl-check">
                <input type="checkbox" checked={x.done} onChange={(e) => set({ done: e.target.checked })} aria-label={`Fait : ${x.label}`} />
              </label>
              <Text label={!x.done && x.on && x.on < today ? "En retard" : "Quoi"} max={200} value={x.label} onChange={(label) => set({ label })} />
              <Text label="Date" type="date" value={x.on ?? ""} onChange={(on) => set({ on: on || null })} />
              <button type="button" className="sl-x" aria-label={`Retirer ${x.label}`} onClick={() => onChange(list.filter((y) => y.id !== x.id))}>
                <Trash2 size={16} aria-hidden />
              </button>
            </div>
          );
        })}
      <button type="button" className="admin-btn-ghost sl-add" onClick={() => onChange([...list, { id: Math.random().toString(36).slice(2, 10), label: "", on: null, done: false }])}>
        Ajouter une date
      </button>
    </div>
  );
}

/** Chaque groupe et son objectif : qui est là, qui hésite, qui part, combien il en manque. */
export function GroupBoard({ girls, plan, onChange, Num }: { girls: GirlStatus[]; plan: GroupPlan; onChange: (p: GroupPlan) => void; Num: NumField }) {
  const views = groupViews(girls, plan);
  const name = (g: GirlStatus) => `${g.first} ${g.last}`.trim();
  const list = (title: string, xs: GirlStatus[], k: string) =>
    xs.length ? (
      <div className="ls-col" data-b={k}>
        <strong>
          {title} ({xs.length})
        </strong>
        <ul>
          {xs.map((g) => (
            <li key={g.key}>
              <span>
                {name(g)} {g.year ? <small>{g.year}</small> : <small>année à trouver</small>}
              </span>
              <select className="admin-input" aria-label={`Groupe de ${name(g)}`} value={plan.placed[g.key] ?? "auto"} onChange={(e) => {
                const placed = { ...plan.placed };
                if (e.target.value === "auto") delete placed[g.key];
                else placed[g.key] = e.target.value;
                onChange({ ...plan, placed });
              }}>
                <option value="auto">Groupe proposé</option>
                {plan.list.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
                <option value="">Aucun groupe</option>
              </select>
            </li>
          ))}
        </ul>
      </div>
    ) : null;
  return (
    <div className="lc">
      {views.map((v) => {
        const goal = Math.max(1, v.group?.goal ?? 1);
        return (
          <details key={v.group?.id ?? "none"} className="sl-prod">
            <summary>
              <span>
                <strong>{v.group?.name ?? "À placer dans un groupe"}</strong>
                <small>
                  {v.sure.length} là, {v.probable.length} pas sûre{v.probable.length > 1 ? "s" : ""}, {v.silent.length} sans réponse, {v.gone.length} ne revien{v.gone.length > 1 ? "nent" : "t"} pas
                </small>
                {v.group ? (
                  <span className="sl-bar" role="img" aria-label={`${v.sure.length} sur ${goal}`}>
                    <span data-k="sure" style={{ width: `${Math.min(100, (v.sure.length / goal) * 100)}%` }} />
                    <span data-k="probable" style={{ width: `${Math.min(100 - Math.min(100, (v.sure.length / goal) * 100), (v.probable.length / goal) * 100)}%` }} />
                  </span>
                ) : null}
              </span>
              <span className="sl-amt">
                <b>{v.group ? (v.toFind ? `${v.toFind} à trouver` : "Complet") : `${v.sure.length + v.probable.length + v.silent.length + v.gone.length} filles`}</b>
              </span>
            </summary>
            <div className="ls-group">
              {v.group ? <Num label="Objectif" value={v.group.goal} onChange={(n) => onChange({ ...plan, list: plan.list.map((x) => (x.id === v.group!.id ? { ...x, goal: Math.max(0, Math.round(n ?? 0)) } : x)) })} /> : null}
              {list("Sera là", v.sure, "sure")}
              {list("Pas sûre", v.probable, "probable")}
              {list("Pas assez répondu", v.silent, "sans-reponse")}
              {list("Ne sera pas là", v.gone, "non")}
            </div>
          </details>
        );
      })}
    </div>
  );
}

export const SALARY_CSS = `
.admin-shell .ls-head { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: 24px; align-items: center; }
.admin-shell .ls-head > div:first-child { display: grid; gap: 2px; }
.admin-shell .ls-head > div:first-child strong { font-size: 2.2rem; line-height: 1.15; font-weight: 600; color: var(--adm-text); font-variant-numeric: tabular-nums; }
.admin-shell .ls-head p { margin: 0 0 8px; font-size: 0.92rem; line-height: 1.5; }
.admin-shell .ls-head p svg { display: inline; vertical-align: -3px; }
.admin-shell .ls-group > .sl-f { max-width: 160px; }
.admin-shell .ls-head button { margin: 8px 0 0; display: flex; }
.admin-shell .ls-link { padding: 0; border: 0; background: none; font: inherit; color: var(--adm-accent); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.admin-shell .ls-months td:first-child small { display: block; }
.admin-shell .ls-months td:last-child { min-width: 130px; }
.admin-shell .ls-months td i { display: block; height: 4px; margin: 4px 0 0 auto; border-radius: 999px; background: var(--adm-good); }
.admin-shell .ls-months tr[data-low] td i { background: var(--adm-bad); }
.admin-shell .ls-months tr[data-low] td b { color: var(--adm-bad); }
.admin-shell .ls-date { display: grid; grid-template-columns: 24px minmax(0, 1fr) 172px 44px; gap: 12px; align-items: end; }
.admin-shell .ls-date .sl-check { padding-bottom: 12px; }
.admin-shell .ls-date[data-done] .admin-input { color: var(--adm-text-3); }
.admin-shell .ls-group { display: grid; gap: 16px; padding: 4px 12px 14px; }
.admin-shell .ls-col ul { list-style: none; margin: 6px 0 0; padding: 0; }
.admin-shell .ls-col li { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 6px 0; border-top: 1px solid var(--adm-line); font-size: 0.9rem; }
.admin-shell .ls-col select { width: 180px; min-height: 44px; flex-shrink: 0; }
.admin-shell .sl-prod summary .sl-bar { width: 100%; max-width: 420px; }
@media (max-width: 720px) {
  .admin-shell .ls-head { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .admin-shell .ls-date { grid-template-columns: 24px minmax(0, 1fr) 44px; }
  .admin-shell .ls-date > :nth-child(3) { grid-column: 2; grid-row: 2; }
  .admin-shell .ls-col select { width: 140px; }
}
`;
