import { NoPlan, SuiviPage } from "@/components/jp-suivi-page";
import { Bar } from "@/components/mandalart/ui";
import { requireAdmin } from "@/lib/admin-auth";
import { BLOCK_LABEL, progressOf, SIDE_LABEL } from "@/lib/jp-suivi";
import { getPlanWithTasks } from "@/lib/jp-suivi-repo";
import { monthLabelFr } from "@/lib/team-tasks-repo";

export const metadata = { title: "Les 3 du mois — Espace JP", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Trois choses par mois, rien de plus. */
export default async function SuiviMonthPage() {
  await requireAdmin({ roles: ["admin"] });
  const v = await getPlanWithTasks();
  if (!v) return <SuiviPage><NoPlan /></SuiviPage>;
  const key = v.today.slice(0, 7);
  const now = v.plan.months.find((m) => m.key === key);
  const next = v.plan.months.filter((m) => m.key > key);
  return (
    <SuiviPage>
      <h1 className="mda-h1">{now ? `Les 3 choses de ${monthLabelFr(key)}` : `Rien d'écrit pour ${monthLabelFr(key)}`}</h1>
      {now ? (
        <ol className="sv-list">
          {now.goals.map((g) => {
            const p = progressOf(v.tasks.filter((t) => t.goal === `${key}.${g.rank}`));
            return (
              <li key={g.rank} className="mda-card sv-prio" data-first={g.rank === 1 ? "" : undefined}>
                <span className="sv-rank" aria-hidden>{g.rank}</span>
                <div className="sv-card">
                  <div><p className="sv-title">{g.title}</p><p className="sv-muted">{BLOCK_LABEL[g.block]} · {SIDE_LABEL[g.side]}</p></div>
                  {p.total ? <div><Bar value={p.pct / 100} /><p className="sv-muted" style={{ marginTop: 6 }}>{p.done} action{p.done > 1 ? "s" : ""} faite{p.done > 1 ? "s" : ""} sur {p.total}</p></div> : null}
                </div>
              </li>
            );
          })}
        </ol>
      ) : null}
      {next.length ? <section className="mda-card sv-card"><h2>Les mois suivants</h2>{next.map((m) => <details key={m.key}><summary style={{ minHeight: 44, cursor: "pointer", alignContent: "center", textTransform: "capitalize" }}>{monthLabelFr(m.key)}</summary><ol style={{ margin: "4px 0 8px", paddingLeft: 20, display: "grid", gap: 6 }}>{m.goals.map((g) => <li key={g.rank}>{g.title}</li>)}</ol></details>)}</section> : null}
    </SuiviPage>
  );
}
