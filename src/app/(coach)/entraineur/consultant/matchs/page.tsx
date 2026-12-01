import Link from "next/link";

import { ConsultantShell, frDay, todayMontreal } from "@/components/consultant-shell";
import { requireConsultant } from "@/lib/coach-auth";
import { getPlayerMatchStats, inScope, listMatchCards } from "@/lib/match-results";
import { evalLabel, hasScore, minutesLabel, outcomeOf, OUTCOME_LABEL, recordHeadline, seasonRange, seasonRecord, seasonStartYear, timeLabel } from "@/lib/match-results-core";

export const metadata = { title: "Matchs — Espace consultant" };
export const dynamic = "force-dynamic";

/** Nos matchs de la saison et ce que chaque joueuse y a fait (lecture seule). */
export default async function ConsultantMatches() {
  const coachId = await requireConsultant();
  const today = todayMontreal();
  const season = seasonStartYear(today);
  const { from, to } = seasonRange(season);
  const [all, stats] = await Promise.all([listMatchCards(), getPlayerMatchStats(season, today).catch(() => null)]);
  const cards = all.filter((c) => c.date >= from && c.date <= to && inScope(c, "academie") && c.status !== "cancelled");
  const played = cards.filter((c) => c.date <= today).reverse();
  const coming = cards.filter((c) => c.date > today);
  const list = (title: string, rows: typeof cards) => (
    <section className="mda-card-flush">
      <div className="mda-card-head"><h2 className="mda-h2">{title}</h2></div>
      {rows.length ? (
        <ul className="mda-tasks">
          {rows.map((m) => {
            const outcome = outcomeOf(m.scoreUs, m.scoreThem);
            const body = (
              <>
                <span className="mda-task-body">
                  <span className="mda-task-title" style={{ display: "block", fontWeight: 600 }}>{m.category ?? m.ourName} contre {m.opponent ?? "adversaire à confirmer"}</span>
                  <span className="mda-task-meta"><span>{frDay(m.date)}{m.start ? `, ${timeLabel(m.start)}` : ""}</span>{m.location ? <span>{m.location.split(/[,–]/)[0]}</span> : null}</span>
                </span>
                <span className="mda-tnum" style={{ whiteSpace: "nowrap", color: "var(--adm-text)" }}>{hasScore(m) ? `${m.scoreUs} à ${m.scoreThem}` : ""}{outcome ? ` · ${OUTCOME_LABEL[outcome]}` : ""}</span>
              </>
            );
            return (
              <li key={m.id} className="mda-task" style={{ padding: 0 }}>
                {m.activityId ? <Link href={`/entraineur/consultant/activites/${m.activityId}`} style={{ display: "flex", gap: 12, alignItems: "center", flex: 1, padding: "12px 20px", textDecoration: "none", color: "inherit" }}>{body}</Link> : <span style={{ display: "flex", gap: 12, flex: 1, padding: "12px 20px" }}>{body}</span>}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mda-sub" style={{ margin: 0, padding: "0 20px 20px" }}>Aucun match.</p>
      )}
    </section>
  );
  return (
    <ConsultantShell coachId={coachId} eyebrow={`Saison ${season}-${season + 1}`} title={recordHeadline(seasonRecord(cards, today))} sub="Ouvre un match pour la vidéo, le temps de jeu, les évaluations des éducateurs, et pour écrire ton analyse.">
      {list("Joués", played)}
      {list("À venir", coming)}
      {stats?.stats.length ? (
        <section className="mda-card-flush">
          <div className="mda-card-head"><h2 className="mda-h2">Les joueuses en match</h2></div>
          <div className="admin-table-wrap" style={{ margin: 0, border: 0 }}>
            <table className="admin-table">
              <thead><tr><th>Joueuse</th><th style={{ textAlign: "right" }}>Matchs</th><th style={{ textAlign: "right" }}>Titulaire</th><th style={{ textAlign: "right" }}>Minutes</th><th style={{ textAlign: "right" }}>Note</th></tr></thead>
              <tbody>
                {stats.stats.map((p) => (
                  <tr key={p.key}>
                    <td style={{ fontWeight: 600 }}>{p.name}</td>
                    <td style={{ textAlign: "right" }} className="mda-tnum">{p.matches}</td>
                    <td style={{ textAlign: "right" }} className="mda-tnum">{p.starts}</td>
                    <td style={{ textAlign: "right" }} className="mda-tnum">{p.timedMatches ? minutesLabel(p.minutes) : "—"}</td>
                    <td style={{ textAlign: "right" }} className="mda-tnum">{evalLabel(p.evalAvg)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </ConsultantShell>
  );
}
