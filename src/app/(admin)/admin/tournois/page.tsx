import Link from "next/link";

import { FollowTournamentButton } from "@/components/admin-tournament-followup";
import { NewTournament } from "@/components/admin-tournament";
import { TournamentStay } from "@/components/tournament-stay";
import { AdminTopbar } from "@/components/admin-topbar";
import { requireAdmin } from "@/lib/admin-auth";
import { followupProgress, readFollowup, type SurveyAnswer } from "@/lib/tournament-followup";
import { getTournamentSurvey } from "@/lib/tournament-followup-repo";
import { money } from "@/lib/tournaments-core";
import { hotelRowsOf } from "@/lib/tournament-hotel-rows";
import { getAdminTournament, listTournaments } from "@/lib/tournaments-repo";

export const metadata = { title: "Tournois et compétitions — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Tournois (JP, 25 nov. 2026) : lesquels peuvent partir ? Minimum, réponses, go, paiements. */
export default async function Page() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const [list, survey] = await Promise.all([listTournaments(), getTournamentSurvey().catch(() => null)]);
  const stays = (await Promise.all(list.filter((t) => t.settings.lodging && !t.settings.cancelled).map((t) => getAdminTournament(t.slug).catch((e) => (console.error("chambres du tournoi", e), null))))).flatMap((data) => (data ? [{ data, rows: hotelRowsOf(data) }] : [])).sort((a, b) => b.data.tournament.tally.paid - a.data.tournament.tally.paid);
  const names = (l: SurveyAnswer[]) => l.map((a) => a.player).join(", ");
  const followed = (name: string, team: string) => list.find((t) => t.settings.survey?.option === name && t.settings.teamLabel === team);
  const alive = list.filter((t) => !t.settings.cancelled);
  const ready = alive.filter((t) => t.progress.reached && !t.settings.go).length;
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda">
          <header>
            <p className="mda-eyebrow">Tournois et compétitions</p>
            <h1 className="mda-h1">{alive.length ? (ready ? `${ready} tournoi${ready > 1 ? "s" : ""} prêt${ready > 1 ? "s" : ""} pour le go` : `${alive.length} tournoi${alive.length > 1 ? "s" : ""} en préparation`) : "Aucun tournoi pour l'instant"}</h1>
            <p className="mda-lead">L&apos;académie n&apos;avance rien : les familles disent si leur fille est intéressée ou disponible ; au minimum de joueuses, tu donnes le go et chaque famille disponible reçoit son lien de paiement (inscription du tournoi + coach, partagés entre les joueuses), avec une date limite et un rappel.</p>
          </header>
          {/* Qui vient et qui prend une chambre (JP, 27 déc. 2026) : tout de suite en haut, pour s'organiser. */}
          {stays.map(({ data, rows }) => (
            <section key={data.tournament.slug} className="mda-card" id={data.tournament.slug} style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(0, 1fr)", scrollMarginTop: 80 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <h2 className="mda-h2" style={{ margin: 0 }}>{data.tournament.name}</h2>
                  <p className="mda-sub" style={{ margin: "4px 0 0" }}>{data.tournament.datesLabel}. {data.tournament.settings.hotel.name || "Hôtel à choisir"}{data.tournament.settings.hotel.nightCents ? `, ${money(data.tournament.settings.hotel.nightCents)} la nuit` : ""}</p>
                </div>
                <Link href={`/admin/tournois/${data.tournament.slug}#hotel`} className="admin-btn-ghost" style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>Changer les chambres</Link>
              </div>
              <TournamentStay title={data.tournament.name} when={data.tournament.datesLabel} hotel={data.tournament.settings.hotel} rows={rows} />
            </section>
          ))}
          <NewTournament />
          {list.length ? (
            <section className="mda-card-flush">
              <div className="admin-table-wrap" style={{ margin: 0, border: 0, boxShadow: "none" }}>
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Tournoi</th>
                      <th>Dates</th>
                      <th>Disponibles / minimum</th>
                      <th style={{ textAlign: "right" }}>Par joueuse</th>
                      <th>Prochaine étape</th>
                      <th>État</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((t) => (
                      <tr key={t.slug}>
                        <td>
                          <Link href={`/admin/tournois/${t.slug}`} style={{ color: "var(--adm-text)", fontWeight: 600 }}>{t.name}</Link>
                          {t.settings.teamLabel ? <span style={{ display: "block", color: "var(--adm-text-3)", fontSize: "0.8rem" }}>{t.settings.teamLabel}</span> : null}
                        </td>
                        <td>
                          {t.datesLabel}
                          {t.settings.lodging && !t.settings.cancelled ? <Link href={`/admin/tournois/${t.slug}#hotel`} style={{ display: "block", fontSize: "0.8rem" }}>{t.settings.hotel.name ? `Hôtel : ${t.settings.hotel.name}` : "Hôtel à noter"} · {t.tally.hotel} avec hôtel</Link> : null}
                        </td>
                        <td style={{ minWidth: 160 }}>
                          <span className="mda-tnum">{t.progress.count} / {t.minPlayers}</span>
                          <div className="mda-bar mda-bar-thin" style={{ marginTop: 6 }}>
                            <div className="mda-fill" style={{ width: `${t.progress.pct}%`, background: t.progress.reached ? "var(--adm-good)" : undefined }} />
                          </div>
                        </td>
                        <td style={{ textAlign: "right" }} className="mda-tnum">{t.settings.go ? money(t.settings.go.priceCents) : t.cost.high ? `≤ ${money(t.cost.high)}` : "À fixer"}</td>
                        <td style={{ minWidth: 180 }}>
                          {(() => {
                            const p = followupProgress(readFollowup(t.presentation));
                            return (
                              <>
                                {p.next?.label ?? "Terminé"}
                                <span style={{ display: "block", color: "var(--adm-text-3)", fontSize: "0.8rem" }}>{p.done} sur {p.total}</span>
                              </>
                            );
                          })()}
                        </td>
                        <td>
                          <span className="mda-pill" data-tone={t.settings.go ? "good" : t.progress.reached ? "accent" : undefined}>
                            {t.settings.go ? `Go · ${t.tally.paid} payée${t.tally.paid > 1 ? "s" : ""}` : t.progress.reached ? "Prêt pour le go" : t.published ? "Publié, en attente" : "Brouillon"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {survey ? (
            <section className="mda-card-flush">
              <div className="mda-card-head">
                <div>
                  <h2 className="mda-h2">Ce que les familles ont répondu</h2>
                  <p className="mda-sub" style={{ margin: 0 }}>{survey.title} : {survey.answered} familles sur {survey.sent} ont répondu. Chaque fille est dans son équipe de MonClubSportif. Un oui est un intérêt, pas encore une confirmation.</p>
                </div>
              </div>
              {survey.dates.map((d) => (
                <div key={d.option} style={{ padding: "16px 20px", borderTop: "1px solid var(--adm-line)", display: "grid", gap: 12 }}>
                  <p style={{ margin: 0, fontWeight: 600, color: "var(--adm-text)" }}>{d.name} <span style={{ fontWeight: 400, color: "var(--adm-text-2)" }}>{d.when}</span></p>
                  {d.teams.map((t) => {
                    const f = followed(d.name, t.team);
                    const av = /\bAV\b/.test(t.team);
                    return (
                      <div key={t.team} style={{ display: "flex", gap: 12, alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap" }}>
                        <div style={{ flex: "1 1 300px", fontSize: "0.9rem" }}>
                          <strong>{t.team} : {t.yes.length} oui, {t.maybe.length} peut-être</strong>
                          {survey.teamSizes[t.team] ? <span style={{ color: "var(--adm-text-3)" }}> sur {survey.teamSizes[t.team]} joueuses</span> : null}
                          {t.yes.length ? <span style={{ display: "block", color: "var(--adm-text-2)" }}>Oui : {names(t.yes)}</span> : null}
                          {t.maybe.length ? <span style={{ display: "block", color: "var(--adm-text-3)" }}>Peut-être : {names(t.maybe)}</span> : null}
                        </div>
                        {f ? (
                          <Link href={`/admin/tournois/${f.slug}`} className="admin-btn-ghost" style={{ textDecoration: "none" }}>Voir le suivi →</Link>
                        ) : av ? (
                          <FollowTournamentButton input={{ name: `${d.name} ${d.dates[0]?.slice(0, 4) ?? ""} · ${t.team.replace("Équipe ", "")}`, teamLabel: t.team, birthYears: t.team.match(/\d{4}/g) ?? [], advancedOnly: true, location: "Mississauga (Ontario)", organizer: "Game Awareness", dates: d.dates, survey: { id: survey.id, option: d.name } }} />
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ))}
              <div style={{ padding: "16px 20px", borderTop: "1px solid var(--adm-line)", display: "grid", gap: 8, fontSize: "0.9rem" }}>
                {survey.no.length ? <p style={{ margin: 0 }}><strong>Ont dit non :</strong> {names(survey.no)}</p> : null}
                {survey.silent.length ? <p style={{ margin: 0 }}><strong>Pas encore répondu ({survey.silent.length}) :</strong> {survey.silent.map((x) => x.players).join(" ; ")}</p> : null}
                {survey.comments.length ? (
                  <details>
                    <summary style={{ cursor: "pointer" }}>Commentaires des familles ({survey.comments.length})</summary>
                    <ul style={{ margin: "8px 0 0", paddingLeft: 18, color: "var(--adm-text-2)" }}>{survey.comments.map((c, i) => <li key={`${c.player}-${i}`}>{c.player} : {c.comment}</li>)}</ul>
                  </details>
                ) : null}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </>
  );
}
