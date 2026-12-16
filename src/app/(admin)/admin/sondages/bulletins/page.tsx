import { AdminTopbar } from "@/components/admin-topbar";
import { dayLabel } from "@/components/mandalart/ui";
import { requireAdmin } from "@/lib/admin-auth";
import { periodLabel, summarizeFeedback, usefulLabel, type Useful } from "@/lib/bulletin-feedback";
import { listFeedback } from "@/lib/bulletin-feedback-repo";
import { getBulletinViewStats } from "@/lib/bulletin-views-repo";
import { activeSeasonId, getConfirmedBulletins, getGateSurvey, getGoogleReviewUrl, listGateStats, syncGoogleLinkTask } from "@/lib/bulletin-gate-repo";
import { currentPeriod } from "@/lib/bulletin-report";
import Link from "next/link";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

export const metadata = { title: "Avis sur les bulletins — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const TONE: Record<Useful, string> = { oui: "var(--adm-good)", en_partie: "var(--adm-warn)", non: "var(--adm-bad)" };

/** « Le bulletin sert-il aux familles ? » (P4.8.11) : la réponse de chaque parent sous le bulletin de sa fille
 *  (oui, en partie, non) et ce qui manque, pour améliorer le prochain bulletin. */
export default async function BulletinFeedbackPage() {
  await requireAdmin();
  // Le sondage avant le bulletin (P4.8.18) existe dès maintenant, pour que JP valide ses questions avant le 8 décembre.
  const seasonId = await activeSeasonId();
  await getGateSurvey(seasonId, currentPeriod(seasonId, new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" })), { create: true }).catch(() => null);
  const [rows, gates, googleUrl] = await Promise.all([listFeedback(), listGateStats().catch(() => []), getGoogleReviewUrl().catch(() => null), syncGoogleLinkTask().catch(() => undefined)]);
  const s = summarizeFeedback(rows);
  const gate = gates[0] ?? null;
  const comments = rows.filter((r) => r.missing);
  // Demandes de rencontre faites à la fin du sondage (JP, 15 déc. 2026) : une tâche de JP par parent et par bulletin.
  const { data: meetingRows } = await (getSupabaseAdminClient() as any)
    .from("team_tasks")
    .select("id, title, details, due, status, created_at")
    .like("ref", "rencontre:%")
    .order("created_at", { ascending: false })
    .limit(200);
  const meetings = (meetingRows ?? []) as { id: string; title: string; details: string | null; due: string | null; status: string; created_at: string }[];
  const meetingsOpen = meetings.filter((m) => m.status === "a_faire").length;
  // Bulletins consultés (JP, 16 déc. 2026) : combien de bulletins remis les familles ont ouverts.
  // Le dernier bulletin remis : fin de saison dès qu'un bulletin de fin de saison est confirmé, sinon mi-saison.
  const confirmedSet = await getConfirmedBulletins();
  const viewPeriod = [...confirmedSet].some((k) => k.endsWith(":fin-saison")) ? "fin-saison" : "mi-saison";
  const views = await getBulletinViewStats(viewPeriod);
  const released = [...confirmedSet].filter((k) => k.endsWith(`:${viewPeriod}`)).map((k) => k.split(":")[0]);
  const { data: viewRegs } = released.length
    ? await (getSupabaseAdminClient() as any).from("registrations").select("id, player_first_name, player_last_name").in("id", released)
    : { data: [] };
  const viewRows = ((viewRegs ?? []) as any[])
    .map((r) => ({ id: r.id as string, name: `${r.player_first_name ?? ""} ${r.player_last_name ?? ""}`.trim(), view: views.byRegistration.get(r.id) ?? null }))
    .sort((a, b) => (a.view ? 0 : 1) - (b.view ? 0 : 1) || a.name.localeCompare(b.name, "fr"));
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda">
          <header>
            <p className="mda-eyebrow">Voix des familles · bulletins</p>
            <h1 className="mda-h1">{gate ? `${gate.responded} parent${gate.responded > 1 ? "s ont" : " a"} répondu au sondage avant le bulletin` : "Sondage avant le bulletin"}</h1>
            <p className="mda-lead">
              Le bulletin remis ne s&apos;ouvre qu&apos;après un questionnaire de 3 minutes, une fois par parent, et tout l&apos;espace famille reste fermé tant qu&apos;il n&apos;est pas rempli. Le parent choisit qui lit son avis : l&apos;équipe, le site, ou le site et Facebook (c&apos;est lui qui publie sur Facebook).
            </p>
          </header>

          <section className="mda-card-flush" id="consultes">
            <div className="mda-card-head">
              <h2 className="mda-h2">Bulletins consultés : {views.girls} sur {released.length}</h2>
              <span style={{ fontSize: "0.85rem", color: "var(--adm-text-2)" }}>{views.families} famille{views.families > 1 ? "s" : ""} · {views.opens} ouverture{views.opens > 1 ? "s" : ""}</span>
            </div>
            <p style={{ margin: 0, padding: "0 16px 10px", fontSize: "0.85rem", color: "var(--adm-text-2)" }}>
              Un bulletin compte comme consulté quand le parent l&apos;a vu dans son espace, après le questionnaire. Les aperçus de l&apos;admin ne comptent pas.
            </p>
            <details>
              <summary style={{ padding: "10px 16px", cursor: "pointer", fontSize: "0.88rem", color: "var(--adm-accent)" }}>Voir chaque bulletin remis</summary>
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {viewRows.map((r) => (
                  <li key={r.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 16px", borderTop: "1px solid var(--adm-line)", fontSize: "0.88rem" }}>
                    <span style={{ color: "var(--adm-text)" }}>{r.name}</span>
                    <span style={{ color: r.view ? "var(--adm-good)" : "var(--adm-text-3)" }}>
                      {r.view ? `Ouvert le ${new Date(r.view.first).toLocaleDateString("fr-CA", { day: "numeric", month: "long", timeZone: "America/Toronto" })}${r.view.count > 1 ? ` · ${r.view.count} fois` : ""}` : "Pas encore ouvert"}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          </section>

          {gates.map((g) => (
            <section key={g.survey.id} className="mda-card" style={{ display: "grid", gap: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "baseline" }}>
                <h2 className="mda-h2" style={{ margin: 0 }}>{g.survey.title}</h2>
                <Link href={`/admin/sondages/${g.survey.id}`} className="admin-btn-ghost">
                  {g.responded ? "Voir les réponses" : "Valider les questions"}
                </Link>
              </div>
              {g.responded ? null : (
                <p className="mda-muted" style={{ margin: 0 }}>
                  Questions à valider avant le 8 décembre : elles se modifient dans le sondage jusqu&apos;à la première réponse.
                </p>
              )}
              <div className="mda-cols-3">
                <div><p className="mda-num">{g.responded}<small style={{ fontSize: "0.9rem", color: "var(--adm-text-3)" }}> / {g.invited}</small></p><p className="mda-label">Ont répondu / ont ouvert le bulletin</p></div>
                <div><p className="mda-num">{g.high}</p><p className="mda-label">Donnent 9 ou 10</p></div>
                <div><p className="mda-num">{g.googleClicks}</p><p className="mda-label">Clics vers Google</p></div>
              </div>
              {googleUrl ? null : (
                <p style={{ margin: 0, color: "var(--adm-warn)", fontWeight: 600 }}>
                  Lien d&apos;avis Google manquant : le bouton reste caché. <Link href="/admin/avis" style={{ color: "var(--adm-accent-strong)" }}>Ajouter le lien</Link> (tâche dans Ma journée).
                </p>
              )}
            </section>
          ))}

          <section id="rencontres" className="mda-card" style={{ display: "grid", gap: 10 }}>
            <h2 className="mda-h2" style={{ margin: 0 }}>
              Demandes de rencontre{meetings.length ? ` · ${meetingsOpen} à appeler` : ""}
            </h2>
            <p className="mda-muted" style={{ margin: 0 }}>
              À la fin du sondage, le parent peut demander une rencontre pour parler de sa fille. Chaque demande est une tâche de JP (Ma journée), due au retour des Fêtes : appeler la famille pour fixer le rendez-vous.
            </p>
            {meetings.length ? (
              <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 8 }}>
                {meetings.map((m) => (
                  <li key={m.id} style={{ borderTop: "1px solid var(--adm-border)", paddingTop: 8 }}>
                    <strong>{m.title}</strong>
                    <span className="mda-muted"> · {m.status === "fait" ? "Rendez-vous fait" : `à appeler d'ici le ${m.due ? dayLabel(m.due) : "—"}`}</span>
                    {m.details ? <p className="mda-muted" style={{ margin: "4px 0 0", whiteSpace: "pre-line" }}>{m.details}</p> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mda-muted" style={{ margin: 0 }}>Aucune demande pour l&apos;instant.</p>
            )}
          </section>

          <h2 className="mda-h2" style={{ margin: "8px 0 0" }}>
            Sous le bulletin : « Ce bulletin vous est-il utile ? »{s.usefulRate !== null ? ` · ${s.usefulRate} % de oui` : ""}
          </h2>
          <section className="mda-cols-3">
            <div className="mda-card">
              <p className="mda-num">{s.total}</p>
              <p className="mda-label">Réponse{s.total > 1 ? "s" : ""}</p>
            </div>
            <div className="mda-card">
              <p className="mda-num">
                <span style={{ color: TONE.oui }}>{s.oui}</span> · <span style={{ color: TONE.en_partie }}>{s.enPartie}</span> · <span style={{ color: TONE.non }}>{s.non}</span>
              </p>
              <p className="mda-label">Oui · En partie · Non</p>
            </div>
            <div className="mda-card">
              <p className="mda-num">{s.withComment}</p>
              <p className="mda-label">Disent ce qui manque</p>
            </div>
          </section>

          {comments.length > 0 && (
            <section className="mda-card-flush">
              <div className="mda-card-head">
                <h2 className="mda-h2">Ce qui manque, selon les parents</h2>
              </div>
              <ul className="mda-tasks">
                {comments.map((r) => (
                  <li key={r.id} className="mda-task" style={{ display: "block" }}>
                    <p style={{ margin: 0, color: "var(--adm-text)" }}>« {r.missing} »</p>
                    <div className="mda-task-meta">
                      <span>{r.parentName ?? r.parentEmail ?? "Parent"}</span>
                      <span>{r.playerName}</span>
                      <span>{periodLabel(r.period)}</span>
                      <span style={{ color: TONE[r.useful] }}>{usefulLabel(r.useful)}</span>
                      <span>{dayLabel(r.updatedAt)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="mda-card-flush">
            <div className="mda-card-head">
              <h2 className="mda-h2">Toutes les réponses</h2>
            </div>
            {rows.length ? (
              <div className="admin-table-wrap mda-scroll" style={{ margin: 0, border: 0, boxShadow: "none" }}>
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Joueuse</th>
                      <th>Parent</th>
                      <th>Bulletin</th>
                      <th>Utile ?</th>
                      <th>Ce qui manque</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td>
                          {r.playerName}
                          {r.category ? <span style={{ display: "block", fontSize: "0.75rem", color: "var(--adm-text-3)" }}>{r.category}</span> : null}
                        </td>
                        <td>{r.parentName ?? r.parentEmail ?? "—"}</td>
                        <td>{periodLabel(r.period)}</td>
                        <td style={{ color: TONE[r.useful], fontWeight: 600 }}>{usefulLabel(r.useful)}</td>
                        <td style={{ maxWidth: 360, color: r.missing ? "var(--adm-text)" : "var(--adm-text-3)" }}>{r.missing ?? "—"}</td>
                        <td style={{ whiteSpace: "nowrap" }}>{dayLabel(r.updatedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mda-muted" style={{ padding: "16px 20px", margin: 0 }}>
                Les réponses arrivent dès qu&apos;un bulletin est remis aux familles (bulletin de mi-saison : 15 décembre).
              </p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
