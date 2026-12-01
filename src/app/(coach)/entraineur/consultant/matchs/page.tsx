import { MatchBrowser } from "@/components/match-browser";
import { toBrowserMatch } from "@/lib/match-browser";
import { ConsultantShell, todayMontreal } from "@/components/consultant-shell";
import { requireConsultant } from "@/lib/coach-auth";
import { getPlayerMatchStats, inScope, listMatchCards } from "@/lib/match-results";
import { evalLabel, minutesLabel, recordHeadline, seasonRange, seasonRecord, seasonStartYear } from "@/lib/match-results-core";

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
  return (
    <ConsultantShell coachId={coachId} eyebrow={`Saison ${season}-${season + 1}`} title={recordHeadline(seasonRecord(cards, today))} sub="Ouvre un match pour la vidéo, le temps de jeu, les évaluations des éducateurs, et pour écrire ton analyse.">
      <MatchBrowser matches={cards.map((c) => toBrowserMatch(c, today, (m) => (m.activityId ? `/entraineur/consultant/activites/${m.activityId}` : null)))} />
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
