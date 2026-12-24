"use client";

import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";

import { dollars } from "@/lib/launch-calculator";
import { teamMoney, type TeamIdea, type TeamPlan, type TeamSession } from "@/lib/launch-team";
import type { LaunchProjectView } from "@/lib/season-launch-repo";

/** Chapitre Coachs du lancement (JP, 23 déc. 2026) : la paie de chacun, garder, trouver, former et évaluer. */

type MoneyField = (p: { value: number | null; onChange: (c: number | null) => void; label: string }) => React.ReactNode;
type NumField = (p: { value: number | null; onChange: (n: number | null) => void; label: string }) => React.ReactNode;
type TextField = (p: { value: string; onChange: (s: string) => void; label: string; type?: string; max?: number }) => React.ReactNode;
const uid = () => Math.random().toString(36).slice(2, 10);
const h = (n: number) => `${String(Math.round(n * 10) / 10).replace(".", ",")} h`;

export function TeamChapter({ plan, coaches, hourlyCents, projects, onChange, bonus, extra, practices, account, Money, Num, Text }: {
  extra: React.ReactNode;
  practices: number;
  account: React.ReactNode;
  plan: TeamPlan;
  coaches: number;
  hourlyCents: number;
  projects: LaunchProjectView[];
  onChange: (p: TeamPlan) => void;
  bonus: React.ReactNode;
  Money: MoneyField;
  Num: NumField;
  Text: TextField;
}) {
  const m = teamMoney(plan, coaches, hourlyCents, practices);
  const people = new Map<string, { hours: number; cents: number; where: string[] }>();
  for (const p of projects.filter((x) => x.included)) {
    for (const x of p.pay) {
      const name = x.name.trim() || "Pas encore choisi";
      const o = people.get(name) ?? { hours: 0, cents: 0, where: [] };
      people.set(name, { hours: o.hours + x.hours, cents: o.cents + x.cents, where: o.where.includes(p.name) ? o.where : [...o.where, p.name] });
    }
  }
  const pay = [...people.entries()].sort((a, b) => b[1].cents - a[1].cents);
  const total = pay.reduce((s, [, x]) => s + x.cents, 0);

  const ideas = (key: "keep" | "recruit") => (
    <>
      <ul className="sl-owed">
        {plan[key].map((x) => {
          const set = (y: Partial<TeamIdea>) => onChange({ ...plan, [key]: plan[key].map((z) => (z.id === x.id ? { ...z, ...y } : z)) });
          return (
            <li key={x.id}>
              <label className="sl-check">
                <input type="checkbox" checked={x.on} onChange={(e) => set({ on: e.target.checked })} />
                <span>{x.label}</span>
              </label>
              {x.on ? <Money label="Coût pour la saison" value={x.cents} onChange={(cents) => set({ cents })} /> : <small>{x.cents === 0 ? "Gratuit" : x.cents === null ? "Prix à trouver" : dollars(x.cents)}</small>}
            </li>
          );
        })}
      </ul>
      <form
        className="lt-add"
        onSubmit={(e) => {
          e.preventDefault();
          const input = e.currentTarget.elements.namedItem("idee") as HTMLInputElement;
          const label = input.value.trim();
          if (label) onChange({ ...plan, [key]: [...plan[key], { id: uid(), label, cents: null, on: true }] });
          input.value = "";
        }}
      >
        <input name="idee" className="admin-input" maxLength={200} aria-label="Ton idée" placeholder="Ton idée" />
        <button type="submit" className="admin-btn-ghost sl-add">
          <Plus size={16} aria-hidden /> Ajouter
        </button>
      </form>
    </>
  );
  const sessions = (key: "trainings" | "evaluations", add: string) => (
    <div className="sl-lines">
      {plan[key].map((x) => {
        const set = (y: Partial<TeamSession>) => onChange({ ...plan, [key]: plan[key].map((z) => (z.id === x.id ? { ...z, ...y } : z)) });
        return (
          <div key={x.id} className="lt-session">
            <Text label="Quoi" max={200} value={x.label} onChange={(label) => set({ label })} />
            <Text label="Date" type="date" value={x.on ?? ""} onChange={(on) => set({ on: on || null })} />
            <Num label="Heures payées" value={x.hours} onChange={(n) => set({ hours: Math.max(0, n ?? 0) })} />
            <Money label="Formateur ou salle" value={x.cents} onChange={(cents) => set({ cents })} />
            <button type="button" className="sl-x" aria-label={`Retirer ${x.label}`} onClick={() => onChange({ ...plan, [key]: plan[key].filter((z) => z.id !== x.id) })}>
              <Trash2 size={16} aria-hidden />
            </button>
          </div>
        );
      })}
      <button type="button" className="admin-btn-ghost sl-add" onClick={() => onChange({ ...plan, [key]: [...plan[key], { id: uid(), label: "", on: null, hours: 1, cents: 0 }] })}>
        <Plus size={16} aria-hidden /> {add}
      </button>
    </div>
  );

  return (
    <>
      <h3 className="sl-h3">La paie de la saison : {dollars(total)}</h3>
      <ul className="lt-pay">
        {pay.map(([name, x]) => (
          <li key={name}>
            <span>
              <strong>{name}</strong>
              <small>{x.where.join(", ")}</small>
            </span>
            <span>
              {h(x.hours)}, {dollars(x.hours ? Math.round(x.cents / x.hours) : 0)} de l&apos;heure
            </span>
            <b>{dollars(x.cents)}</b>
            {name === "Pas encore choisi" ? null : (
              <Text label="Arrive le" type="date" value={plan.arrivals[name] ?? ""} onChange={(on) => {
                const arrivals = { ...plan.arrivals };
                if (on) arrivals[name] = on;
                else delete arrivals[name];
                onChange({ ...plan, arrivals });
              }} />
            )}
          </li>
        ))}
      </ul>
      <small>Les noms, les heures et les taux viennent de la fiche de chaque programme.</small>

      <h3 className="sl-h3">Deux taux : le terrain et l&apos;analyse</h3>
      <p style={{ margin: 0 }}>Le taux du terrain est celui de chaque coach. Le rapport et l&apos;analyse après la pratique ont leur propre taux.</p>
      <div className="sl-grid">
        <Money label="Taux de l'heure d'analyse" value={plan.analysis.hourlyCents} onChange={(c) => onChange({ ...plan, analysis: { ...plan.analysis, hourlyCents: c } })} />
        <Num label="Heures par pratique" value={plan.analysis.hours} onChange={(n) => onChange({ ...plan, analysis: { ...plan.analysis, hours: Math.max(0, n ?? 0) } })} />
        <Num label="Coachs qui la font" value={plan.analysis.coaches} onChange={(n) => onChange({ ...plan, analysis: { ...plan.analysis, coaches: Math.max(0, Math.round(n ?? 0)) } })} />
      </div>
      <p style={{ margin: 0 }}>
        {h(m.analysisHours)} d&apos;analyse pour {practices} pratiques : <strong>{plan.analysis.hourlyCents === null ? "choisis le taux" : dollars(m.analysisCents)}</strong>.
        {plan.analysis.hourlyCents !== null && hourlyCents > plan.analysis.hourlyCents ? ` Au taux du terrain, ce serait ${dollars(Math.round(m.analysisHours * hourlyCents))}.` : ""}
      </p>

      <h3 className="sl-h3">Le compte des employés</h3>
      {account}

      <h3 className="sl-h3">Bonus</h3>
      {bonus ?? <Link href="/admin/entraineurs/argent">Préparer le plan de bonus de la saison</Link>}

      {extra}

      <h3 className="sl-h3">Comment on les garde</h3>
      {ideas("keep")}

      <h3 className="sl-h3">Comment on en trouve</h3>
      <a className="admin-btn-ghost" style={{ justifySelf: "start", minHeight: 44, display: "inline-flex", alignItems: "center" }} href="/admin/structure/talents">
        Voir les personnes à recruter
      </a>
      {ideas("recruit")}
      <Link href="/admin/structure">Voir les postes ouverts et les candidatures</Link>

      <h3 className="sl-h3">Formations : {plan.trainings.length} dans la saison</h3>
      {sessions("trainings", "Ajouter une formation")}

      <h3 className="sl-h3">Évaluations : {plan.evaluations.length} par coach</h3>
      {sessions("evaluations", "Ajouter une évaluation")}
      <p className="mda-muted" style={{ margin: 0 }}>
        Les dates sont une proposition : change-les. Formations et évaluations : {h(m.hours)} payées à {coaches} coachs, {dollars(m.cents)} en tout, déjà dans ton résultat.
      </p>
    </>
  );
}

export const TEAM_CSS = `
.admin-shell .lt-pay { list-style: none; margin: 0; padding: 0; }
.admin-shell .lt-pay li { display: grid; grid-template-columns: minmax(0, 1fr) auto 96px; gap: 4px 16px; align-items: baseline; padding: 10px 0; border-top: 1px solid var(--adm-line); font-size: 0.9rem; font-variant-numeric: tabular-nums; }
.admin-shell .lt-pay li > span:first-child { display: grid; gap: 1px; }
.admin-shell .lt-pay li > .sl-f { grid-column: 1 / -1; grid-template-columns: auto 180px; align-items: center; justify-content: start; gap: 10px; }
.admin-shell .lt-pay b { text-align: right; }
.admin-shell .lt-session .admin-input { min-width: 0; }
.admin-shell .lt-add { display: flex; gap: 8px; flex-wrap: wrap; }
.admin-shell .lt-add .admin-input { flex: 1 1 220px; min-height: 44px; font-size: 1rem; }
.admin-shell .lt-session { display: grid; gap: 10px; align-items: end; grid-template-columns: minmax(0, 2fr) 172px 104px 140px 44px; padding-bottom: 10px; border-bottom: 1px solid var(--adm-line); }
@media (max-width: 820px) { .admin-shell .lt-session { grid-template-columns: 1fr 1fr; } .admin-shell .lt-session > :first-child { grid-column: 1 / -1; } .admin-shell .lt-pay li { grid-template-columns: minmax(0, 1fr) auto; } .admin-shell .lt-pay li > span:nth-child(2) { grid-column: 1; grid-row: 2; color: var(--adm-text-3); } }
`;
