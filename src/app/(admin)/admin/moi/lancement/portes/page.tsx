import { frDate, NoPlan, SuiviPage } from "@/components/jp-suivi-page";
import { Bar } from "@/components/mandalart/ui";
import { requireAdmin } from "@/lib/admin-auth";
import { latest } from "@/lib/jp-suivi-kpis";
import { getNumbers } from "@/lib/jp-suivi-repo";

export const metadata = { title: "Portes et cibles — Espace JP", robots: "noindex" };
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** On y va ou pas : chaque porte a sa date et son nombre, écrits d'avance. */
export default async function GatesPage() {
  await requireAdmin({ roles: ["admin"] });
  const v = await getNumbers();
  if (!v) return <SuiviPage><NoPlan /></SuiviPage>;
  const { plan, today } = v;
  return (
    <SuiviPage wide>
      <h1 className="mda-h1">Les portes d&apos;avril</h1>
      <div className="mda-cols-2">
        {plan.gates.map((g) => {
          // La porte se juge sur ce qui était vendu ce jour-là, pas sur les ventes d'après.
          const sold = latest(v.log.filter((n) => n.on <= g.on))?.sold[g.offer];
          const ok = (sold ?? 0) >= g.min;
          const past = today >= g.on;
          return (
            <section key={g.on + g.offer} className="mda-card sv-card">
              <div className="sv-between"><h2>{g.label}</h2><span className="mda-pill" data-tone={ok ? "good" : past && sold !== undefined ? "bad" : undefined}>{ok ? "On y va" : sold === undefined ? "Rien de noté" : past ? "On n'ouvre pas" : "Pas encore"}</span></div>
              <p className="mda-num">{sold ?? "—"} sur {g.min}</p>
              <Bar value={(sold ?? 0) / g.min} color={ok ? "var(--adm-good)" : undefined} />
              <p className="sv-muted">Décision le {frDate(g.on)}.</p>
            </section>
          );
        })}
      </div>
      <section className="mda-card sv-card">
        <h2>Cibles de JP Coach, total à chaque date</h2>
        <div className="sv-scroll">
          <table className="sv-table">
            <thead><tr><th>Date</th>{plan.offers.map((o) => <th key={o.key}>{o.label}</th>)}</tr></thead>
            <tbody>
              <tr><th>Vendu{v.now ? `, noté le ${frDate(v.now.on)}` : ""}</th>{plan.offers.map((o) => <td key={o.key}><b>{v.now?.sold[o.key] ?? "—"}</b></td>)}</tr>
              {plan.milestones.map((m) => <tr key={m.on}><th>{frDate(m.on)}{m.label ? `, ${m.label}` : ""}</th>{plan.offers.map((o) => <td key={o.key}>{m.values[o.key] ?? "—"}</td>)}</tr>)}
              <tr><th>Cible finale</th>{plan.offers.map((o) => <td key={o.key}>{o.final}</td>)}</tr>
            </tbody>
          </table>
        </div>
        <p className="sv-muted">New Valkyria se suit à part, dans Lancement de saison, Réservations.</p>
      </section>
    </SuiviPage>
  );
}
