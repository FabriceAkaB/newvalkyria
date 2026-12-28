import Link from "next/link";

import { AdminTopbar } from "@/components/admin-topbar";
import { Pill } from "@/components/mandalart/ui";
import { ReportReminderToggle } from "@/components/pay-budget-form";
import { requireAdmin } from "@/lib/admin-auth";
import { getEveningBoard, getEveningState } from "@/lib/evening-check-repo";
import { finishedReports, isLateReport, REPORT_CLOSED_DAYS, REPORT_DAYS, REPORT_STATE_LABEL, type ReportState } from "@/lib/evening-check";

export const metadata = { title: "Suivi du soir — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const when = (iso: string) => new Date(iso).toLocaleString("fr-CA", { timeZone: "America/Toronto", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
const TONE: Record<ReportState, "good" | "warn" | "bad" | undefined> = { "a-temps": "good", accepte: "good", "sans-date": undefined, "a-faire": undefined, bientot: "warn", "en-retard": "bad", "fait-en-retard": "warn", ferme: "bad" };

/** « Est-ce que tout le monde était là, et les rapports sont-ils faits à temps ? » (JP, 24 déc. 2026). Admin seulement. */
export default async function EveningPage() {
  await requireAdmin({ roles: ["admin"] });
  const [board, state] = await Promise.all([getEveningBoard(), getEveningState()]);
  const last = state.records.at(-1) ?? null;
  const open = board.reports.filter((r) => ["a-faire", "bientot", "en-retard"].includes(r.state));
  const closed = board.reports.filter((r) => r.state === "ferme" || r.state === "fait-en-retard");
  const done = finishedReports(board.reports, new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" })).slice(0, 30);
  const urgent = open.filter((r) => r.state !== "a-faire").length;
  const noCoach = board.activities.filter((a) => !a.confirmed.length).length;
  const problems = [noCoach ? `${noCoach} activité${noCoach > 1 ? "s" : ""} sans coach confirmé` : "", board.presences.length ? `${board.presences.length} présence${board.presences.length > 1 ? "s" : ""} à confirmer` : "", urgent ? `${urgent} rapport${urgent > 1 ? "s" : ""} à finir vite ou en retard` : ""].filter(Boolean);
  const link: React.CSSProperties = { color: "var(--adm-text)", fontWeight: 600, textDecoration: "none" };
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda">
          <header>
            <p className="mda-eyebrow">{last ? `Dernière vérification : ${when(last.at)}` : "La première vérification se fera à 22 h"}</p>
            <h1 className="mda-h1">{problems.length ? problems.join(", ") : "Rien à signaler"}</h1>
            <p className="mda-lead">Chaque soir à 22 h et 23 h, le site relit MonClubSportif, puis vérifie les présences des coachs et leurs rapports.</p>
          </header>
          {last?.mcsProblem ? <p role="alert" style={{ color: "var(--adm-bad)", margin: 0 }}>MonClubSportif n&apos;a pas pu être lu au dernier passage : {last.mcsProblem}</p> : null}

          <section className="mda-card-flush">
            <div className="mda-card-head"><h2 className="mda-h2" style={{ textTransform: "none" }}>Qui était là, {day(board.day)}</h2></div>
            {board.activities.length ? (
              <ul className="mda-tasks">
                {board.activities.map((a) => (
                  <li key={`${a.start}|${a.label}`} className="mda-task" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
                    <div>
                      {a.activityId ? <Link href={`/admin/entraineurs/activites/${a.activityId}`} style={link}>{a.start} · {a.label}</Link> : <strong>{a.start} · {a.label}</strong>}
                      <div className="mda-task-meta">
                        <span>{a.confirmed.length ? `Présents : ${a.confirmed.join(", ")}` : "Aucun coach confirmé"}</span>
                        {a.waiting.length ? <span>À confirmer : {a.waiting.join(", ")}</span> : null}
                        {a.absent.length ? <span>Absents : {a.absent.join(", ")}</span> : null}
                      </div>
                    </div>
                    <Pill tone={a.confirmed.length ? "good" : "bad"}>{a.confirmed.length ? "Confirmé" : "À vérifier"}</Pill>
                  </li>
                ))}
              </ul>
            ) : <p className="mda-muted" style={{ padding: "14px 20px 16px", margin: 0 }}>Aucune activité terminée ce jour-là.</p>}
          </section>

          {board.presences.length ? (
            <section className="mda-card-flush">
              <div className="mda-card-head"><h2 className="mda-h2">Présences pas confirmées</h2><Pill tone="warn">3 dernières semaines</Pill></div>
              <ul className="mda-tasks">
                {board.presences.map((p) => (
                  <li key={p.assignmentId} className="mda-task"><Link href={`/admin/entraineurs/activites/${p.activityId}`} style={link}>{p.name} · {day(p.date)}, {p.start} · {p.label}</Link></li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="mda-card-flush">
            <div className="mda-card-head"><h2 className="mda-h2">Rapports à finir</h2></div>
            {open.length ? (
              <ul className="mda-tasks">
                {open.map((r) => (
                  <li key={r.assignmentId} className="mda-task" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
                    <div>
                      <Link href={`/admin/entraineurs/activites/${r.activityId}`} style={link}>{r.name} · {day(r.date)}, {r.start} · {r.label}</Link>
                      <div className="mda-task-meta"><span>{r.state === "en-retard" ? "Limite passée :" : "À finir avant"} {r.deadline}</span><span>{r.missing.join(", ")}</span></div>
                    </div>
                    <Pill tone={TONE[r.state]}>{REPORT_STATE_LABEL[r.state]}</Pill>
                  </li>
                ))}
              </ul>
            ) : <p className="mda-muted" style={{ padding: "14px 20px 16px", margin: 0 }}>Tous les rapports sont finis.</p>}
          </section>

          <section className="mda-card-flush">
            <div className="mda-card-head"><h2 className="mda-h2">Assiduité de chaque coach</h2><Pill>depuis le 18 décembre 2026</Pill></div>
            {board.punctuality.length ? (
              <table className="mda-table">
                <thead><tr><th>Coach</th><th className="r">À temps</th><th className="r">En retard</th><th className="r">À faire</th></tr></thead>
                <tbody>
                  {board.punctuality.map((c) => (
                    <tr key={c.coachId}><td>{c.name}</td><td className="r">{c.onTime}</td><td className="r" style={{ color: c.late ? "var(--adm-bad)" : undefined, fontWeight: 600 }}>{c.late}</td><td className="r">{c.open}</td></tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="mda-muted" style={{ padding: "14px 20px 16px", margin: 0 }}>Aucun rapport demandé depuis cette date.</p>}
            <p className="mda-sub" style={{ padding: "10px 20px 16px", margin: 0 }}>
              À temps : fini dans les {REPORT_DAYS} jours après la pratique. Après {REPORT_CLOSED_DAYS} jours, le rapport est fermé pour le bonus{closed.length ? ` (${closed.filter((r) => isLateReport(r.state) && r.state === "ferme").length} fermé, ${closed.filter((r) => r.state === "fait-en-retard").length} remis en retard)` : ""}. Un rapport que tu acceptes toi-même ne compte jamais comme un retard.
            </p>
          </section>

          {done.length ? (
            <section className="mda-card-flush">
              <div className="mda-card-head"><h2 className="mda-h2">Rapports finis, et dans quelle paie ils entrent</h2></div>
              <div className="admin-table-wrap" style={{ margin: 0, border: 0, boxShadow: "none" }}>
                <table className="mda-table">
                  <thead><tr><th>Coach</th><th>Pratique</th><th>Fini le</th><th>Heure de rapport</th><th className="r">État</th></tr></thead>
                  <tbody>
                    {done.map((r) => (
                      <tr key={r.assignmentId}><td>{r.name}</td><td><Link href={`/admin/entraineurs/activites/${r.activityId}`} style={link}>{day(r.date)}, {r.start}</Link></td><td>{when(r.doneAt)}</td><td>{r.payDate ? `Paie du ${day(r.payDate)}` : "Pas gagnée"}</td><td className="r"><Pill tone={TONE[r.state]}>{REPORT_STATE_LABEL[r.state]}</Pill></td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mda-sub" style={{ padding: "10px 20px 16px", margin: 0 }}>Une paie se ferme le mercredi soir. Un rapport fini après passe à la paie suivante, et c&apos;est le dernier rapport de la journée qui compte.</p>
            </section>
          ) : null}

          <section className="mda-card" style={{ display: "grid", gap: 10 }}>
            <h2 className="mda-h2" style={{ margin: 0 }}>Rappel aux coachs avant la limite</h2>
            <p className="mda-muted" style={{ margin: 0 }}>{state.remind ? "Allumé : chaque coach reçoit un seul courriel par rapport, dans les 36 heures avant sa limite." : "Éteint : les coachs ne reçoivent rien de plus qu'aujourd'hui."}</p>
            <div><ReportReminderToggle on={state.remind} /></div>
          </section>

          {state.records.length ? (
            <section className="mda-card-flush">
              <div className="mda-card-head"><h2 className="mda-h2">Relevés des derniers soirs</h2></div>
              <div className="admin-table-wrap" style={{ margin: 0, border: 0, boxShadow: "none" }}>
                <table className="mda-table">
                  <thead><tr><th>Soir</th><th>MonClubSportif</th><th className="r">Activités</th><th className="r">Sans coach</th><th className="r">Présences à confirmer</th><th className="r">Rapports bientôt dus</th><th className="r">En retard</th><th className="r">Fermés</th></tr></thead>
                  <tbody>
                    {[...state.records].reverse().slice(0, 14).map((r) => (
                      <tr key={r.day}><td>{day(r.day)}</td><td style={{ color: r.mcsProblem ? "var(--adm-bad)" : undefined }}>{r.mcsProblem ? "Pas lu" : "Lu"}</td><td className="r">{r.activities}</td><td className="r">{r.noCoach}</td><td className="r">{r.unconfirmed}</td><td className="r">{r.reportsSoon}</td><td className="r">{r.reportsLate}</td><td className="r">{r.reportsClosed}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </>
  );
}
