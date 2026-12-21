import { CareSummary } from "@/components/coach-care";
import { requireAdmin } from "@/lib/admin-auth";
import { needsNews } from "@/lib/player-care";
import { getCareBoard } from "@/lib/player-care-repo";

export const metadata = { title: "Joueuses prises en charge — Coaching", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Qui suit qui (JP, 20 déc. 2026) : chaque coach avec ses filles et ce qu'elles lui ont dit, puis celles que personne ne suit. */
export default async function AdminCarePage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const { entries, girls, today, window } = await getCareBoard();
  const byGirl = new Map(girls.map((g) => [g.registrationId, g]));
  const coaches = [...new Map(entries.map((e) => [e.coachId, e.coachName])).entries()].sort((a, b) => a[1].localeCompare(b[1], "fr"));
  const taken = new Set(entries.map((e) => e.registrationId));
  const free = girls.filter((g) => !taken.has(g.registrationId));
  return (
    <div className="admin-content">
      <div className="admin-section mda" style={{ maxWidth: 1000 }}>
        <header>
          <p className="mda-eyebrow">Une fille, un coach de référence</p>
          <h1 className="mda-h1">Joueuses prises en charge</h1>
          <p className="mda-lead">
            {girls.length - free.length} filles sur {girls.length} ont un coach de référence. {window.open ? `C'est le moment : jusqu'au ${window.until}, le portail propose à chaque coach les filles de sa séance.` : "Le portail le propose aux coachs pendant les 3 premières semaines de la saison et au retour des Fêtes, dès le 4 janvier."}
          </p>
        </header>
        <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
          {coaches.map(([id, name]) => {
            const mine = entries.filter((e) => e.coachId === id);
            return (
              <section key={id} className="mda-card" style={{ margin: 0 }}>
                <h2 className="mda-h" style={{ marginTop: 0 }}>{name} ({mine.length})</h2>
                {mine.map((e, i) => (
                  <details key={e.id} style={{ borderTop: i ? "1px solid var(--adm-line)" : undefined, padding: "10px 0" }}>
                    <summary style={{ cursor: "pointer", minHeight: 28 }}>
                      <strong>{byGirl.get(e.registrationId)?.name ?? "Joueuse"}</strong>
                      <span className="mda-muted"> · {byGirl.get(e.registrationId)?.group}{!e.goals && !e.wantsToWork && !e.wouldLike ? " · pas encore de notes" : needsNews(e, today) ? " · 4 semaines sans note" : ""}</span>
                    </summary>
                    <CareSummary entry={e} />
                  </details>
                ))}
              </section>
            );
          })}
        </div>
        {free.length ? (
          <details className="mda-card" style={{ marginTop: 16 }} open={!coaches.length}>
            <summary style={{ cursor: "pointer", fontWeight: 600, minHeight: 28 }}>Personne ne les suit encore ({free.length})</summary>
            <p style={{ color: "var(--adm-text-2)", lineHeight: 1.7, marginBottom: 0 }}>{free.map((g) => g.name).join(" · ")}</p>
          </details>
        ) : null}
      </div>
    </div>
  );
}
