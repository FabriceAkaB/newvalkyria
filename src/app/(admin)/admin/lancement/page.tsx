import Link from "next/link";
import { AlertTriangle, ArrowRight, Plus } from "lucide-react";

import { LaunchYearLink } from "@/components/launch-year-link";
import { Pill } from "@/components/mandalart/ui";
import { requireAdmin } from "@/lib/admin-auth";
import { FUNDING_PER, VERDICT_LABEL, VERDICT_TONE, dollars, gapsSentence, marginLabel, shortDate } from "@/lib/launch-calculator";
import { FICHE_STEPS, STAGES, whoPays, type ProjectStage } from "@/lib/launch-plan";
import { getLaunchBoard, type BoardProject } from "@/lib/launch-project-repo";
import { getLaunchAlerts, torontoToday, type LaunchScenario } from "@/lib/launch-scenarios-repo";
import { scheduleInfo } from "@/lib/launch-schedule";

export const metadata = { title: "Mes projets — Admin", robots: "noindex" };
export const dynamic = "force-dynamic";

const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("fr-CA")} ${n > 1 ? many : one}`;

/** « Où en sont mes projets, et quoi faire ensuite ? » (JP, 4 déc. 2026 : la section « Lancer un projet », nécessaire
 *  avant le lancement de n'importe quel projet). Les 3 prochaines choses à faire, les demandes de financement à envoyer,
 *  puis chaque projet rangé par étape (à compléter, à décider, lancés…), les idées du sondage pas encore chiffrées. */
export default async function LaunchHomePage() {
  await requireAdmin({ roles: ["admin"] });
  const today = torontoToday();
  const [board, alerts] = await Promise.all([getLaunchBoard(today), getLaunchAlerts(today).catch(() => [])]);
  const byStage = new Map<ProjectStage, BoardProject[]>();
  for (const p of board.projects) byStage.set(p.stage, [...(byStage.get(p.stage) ?? []), p]);
  const active = board.projects.filter((p) => p.stage !== "ecarte" && p.stage !== "reporte" && p.stage !== "termine").length;
  const asks = board.fundingAsks.filter((a) => a.status === "a_demander");

  return (
    <div className="admin-content">
      <div className="admin-section mda lh">
        <style>{CSS}</style>
        <LaunchYearLink />
        <header className="lh-head">
          <div>
            <h1 className="mda-h1" style={{ margin: 0 }}>
              {active ? `${count(active, "projet")} en route` : "Aucun projet en route"}
            </h1>
            <p className="mda-lead" style={{ margin: "6px 0 0" }}>
              Une fiche par projet. Le verdict dit si c’est une bonne idée ; « On y va » met le plan de lancement dans tes tâches.
            </p>
          </div>
          <Link className="admin-btn-primary lh-btn" href="/admin/lancement/projet">
            <Plus size={16} aria-hidden="true" />
            Nouveau projet
          </Link>
        </header>

        {board.nextActions.length ? (
          <section className="mda-card" aria-labelledby="lh-next">
            <h2 className="mda-h2" id="lh-next" style={{ margin: 0 }}>
              À faire ensuite
            </h2>
            <ul className="lh-next">
              {board.nextActions.map((n) => (
                <li key={n.scenarioId}>
                  <Link href={`/admin/lancement/projet?scenario=${n.scenarioId}#${n.action.anchor}`}>
                    <ArrowRight size={16} aria-hidden="true" />
                    <span style={{ minWidth: 0 }}>
                      <strong>{n.action.label}</strong>
                      <span className="lh-meta">
                        {n.name}
                        {n.action.due ? ` · ${n.action.due < today ? `en retard depuis le ${shortDate(n.action.due)}` : `avant le ${shortDate(n.action.due)}`}` : ""}
                        {n.action.who !== "JP" ? ` · ${n.action.who}` : ""}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {asks.length ? (
          <section className="mda-card-flush" style={{ boxShadow: "inset 3px 0 0 var(--adm-warn)" }} aria-labelledby="lh-asks">
            <div className="mda-card-head">
              <div>
                <h2 className="mda-h2" id="lh-asks">
                  Demandes de financement à envoyer · {asks.length}
                </h2>
                <p className="mda-sub" style={{ margin: 0 }}>Subventions et partenaires notés dans les fiches. Chaque demande avec une date limite est aussi dans tes tâches, 2 semaines avant.</p>
              </div>
            </div>
            <ul className="mda-tasks">
              {asks.map((a) => (
                <li key={`${a.scenarioId}:${a.lineId}`} className="mda-task" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
                  <div>
                    <p className="mda-task-title" style={{ fontWeight: 600 }}>{a.name}</p>
                    <div className="mda-task-meta">
                      <span>{a.scenarioName}</span>
                      {a.amountCents ? (
                        <span>
                          {dollars(a.amountCents)}
                          {a.per === "inscrite" ? " par inscrite" : a.per === "nature" ? ` (${FUNDING_PER.find((x) => x.key === "nature")!.label.toLowerCase()})` : ""}
                        </span>
                      ) : null}
                      <span style={a.sendBy && a.sendBy < today ? { color: "var(--adm-bad)" } : undefined}>
                        {a.sendBy ? `Envoyer avant le ${shortDate(a.sendBy)} (date limite le ${shortDate(a.deadline as string)})` : "Date limite à trouver"}
                      </span>
                    </div>
                  </div>
                  <Link className="admin-btn-ghost lh-btn" href={`/admin/lancement/projet?scenario=${a.scenarioId}#lc-financement`}>
                    Ouvrir
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {alerts.length ? (
          <section className="mda-card-flush" style={{ boxShadow: "inset 3px 0 0 var(--adm-bad)" }} aria-labelledby="lh-alerts">
            <div className="mda-card-head">
              <div>
                <h2 className="mda-h2" id="lh-alerts">
                  Lancements à surveiller · {alerts.length}
                </h2>
                <p className="mda-sub" style={{ margin: 0 }}>Début dans 2 semaines ou moins, inscrites sous le nombre pour ne rien perdre : remplir, reporter, fusionner ou annuler.</p>
              </div>
            </div>
            <ul className="mda-tasks">
              {alerts.map((a) => (
                <li key={a.scenarioId} className="mda-task" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
                  <div>
                    <p className="mda-task-title" style={{ fontWeight: 600 }}>{a.name}</p>
                    <div className="mda-task-meta">
                      <span>
                        Début le {shortDate(a.startDate)} ({a.daysToStart === 0 ? "aujourd’hui" : `dans ${count(a.daysToStart, "jour")}`})
                      </span>
                      <span>
                        {a.presales === null
                          ? "Inscrites à entrer"
                          : a.breakEvenCount === null
                            ? `${count(a.presales, "inscrite")} · le prix ne couvre jamais les coûts`
                            : `${count(a.presales, "inscrite")} sur ${a.breakEvenCount} nécessaires`}
                      </span>
                    </div>
                  </div>
                  <Link className="admin-btn-ghost lh-btn" href={`/admin/lancement/projet?scenario=${a.scenarioId}#lc-familles`}>
                    Ouvrir
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {STAGES.filter((st) => st.key !== "ecarte").map((st) => {
          const list = byStage.get(st.key) ?? [];
          if (!list.length) return null;
          return (
            <section key={st.key} className="mda-card-flush" aria-labelledby={`lh-${st.key}`}>
              <div className="mda-card-head">
                <div>
                  <h2 className="mda-h2" id={`lh-${st.key}`}>
                    {st.label} · {list.length}
                  </h2>
                  <p className="mda-sub" style={{ margin: 0 }}>{st.hint}</p>
                </div>
              </div>
              <ul className="lh-list">
                {list.map((p) => (
                  <ProjectRow key={p.scenario.id} p={p} today={today} />
                ))}
              </ul>
            </section>
          );
        })}

        {board.ideas.length ? (
          <section className="mda-card-flush" aria-labelledby="lh-ideas">
            <div className="mda-card-head">
              <div>
                <h2 className="mda-h2" id="lh-ideas">
                  Idées du sondage pas encore chiffrées · {board.ideas.length}
                </h2>
                <p className="mda-sub" style={{ margin: 0 }}>
                  Les projets proposés aux familles dans « Nos projets 2027 ». « Chiffrer » ouvre une fiche déjà reliée au sondage. Le détail des réponses est dans <Link href="/admin/lancement/interet">Intérêt des familles</Link>.
                </p>
              </div>
            </div>
            <ul className="lh-list">
              {board.ideas.map(({ project, interest, evaluation }) => (
                <li key={project.key}>
                  <div style={{ minWidth: 0 }}>
                    <p className="lh-name">{project.label}</p>
                    <p className="lh-meta">
                      {project.when}
                      {interest.answered ? ` · ${interest.yes} oui, ${interest.maybe} peut-être · ${evaluation.probable} inscrites probables` : " · pas encore de réponse"}
                    </p>
                  </div>
                  <Link className="admin-btn-ghost lh-btn" href={`/admin/lancement/projet?projet=${encodeURIComponent(project.key)}`}>
                    Chiffrer
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {(byStage.get("ecarte")?.length ?? 0) + board.dropped.length ? (
          <details className="mda-card lh-fold">
            <summary>
              <span className="mda-h2" style={{ margin: 0 }}>
                Écartés · {(byStage.get("ecarte")?.length ?? 0) + board.dropped.length}
              </span>
            </summary>
            <ul className="lh-list" style={{ marginTop: 8 }}>
              {(byStage.get("ecarte") ?? []).map((p) => (
                <ProjectRow key={p.scenario.id} p={p} today={today} />
              ))}
              {board.dropped.map((d) => (
                <li key={d.key}>
                  <div style={{ minWidth: 0 }}>
                    <p className="lh-name">{d.label}</p>
                    <p className="lh-meta">{d.dropped}</p>
                  </div>
                </li>
              ))}
            </ul>
          </details>
        ) : null}

        {!board.projects.length && !board.ideas.length ? (
          <section className="mda-card">
            <h2 className="mda-h2">Commence par une idée</h2>
            <p className="mda-sub">Une fiche par projet : l’idée, quand et où, ce que la famille reçoit, ce que ça coûte, qui d’autre paie, le prix, l’intérêt des familles, puis la décision.</p>
            <Link className="admin-btn-primary lh-btn" href="/admin/lancement/projet">
              <Plus size={16} aria-hidden="true" />
              Nouveau projet
            </Link>
          </section>
        ) : null}

        <details className="mda-card lh-fold">
          <summary>
            <span className="mda-h2" style={{ margin: 0 }}>Comment ça marche</span>
          </summary>
          <ol className="lh-how">
            {FICHE_STEPS.map((s) => (
              <li key={s.key}>{s.title}</li>
            ))}
          </ol>
          <p className="mda-sub">
            <strong>GO</strong> : au moins 50 % de marge même si seulement 70 % des places se vendent. <strong>À risque</strong> : entre 35 % et 50 %. <strong>NO-GO</strong> : moins de 35 %, ou trop peu d’inscrites 2 semaines avant le début.
            Un coût laissé vide rend le verdict <em>provisoire</em> : entre-le, ou confirme qu’il n’y en a pas. Seul l’argent confirmé d’un organisme compte ; l’argent demandé donne un 2e verdict, « si c’est confirmé ».
          </p>
          <p className="mda-sub" style={{ marginBottom: 0 }}>
            « On y va » place le plan dans les tâches : le lieu 4 mois avant, les éducateurs et les taxes 2 mois avant, l’assurance, la page d’inscription, l’ouverture de la vente (le 15 janvier pour un projet d’été) et la vérification des inscrites 2 semaines avant. Chaque étape a son responsable (toi ou Christine).
          </p>
        </details>
      </div>
    </div>
  );
}

function ProjectRow({ p, today }: { p: BoardProject; today: string }) {
  const s = p.scenario;
  const r = s.results;
  const sched = scheduleInfo(s.inputs);
  const when = [s.inputs.season.trim() || null, sched.complete ? sched.label : s.inputs.startDate ? `début le ${shortDate(s.inputs.startDate)}` : null].filter(Boolean).join(" · ");
  const decisionNote = s.inputs.decision?.status === "annule" || s.inputs.decision?.status === "reporte" ? s.inputs.decision.note : "";
  return (
    <li>
      <div style={{ minWidth: 0 }}>
        <p className="lh-name">
          <Link href={`/admin/lancement/projet?scenario=${s.id}`}>{s.name}</Link>
        </p>
        <p className="lh-meta">
          {when || "Période à choisir"} · Qui paie : {whoPays(s.inputs)}
          {p.interest?.answered ? ` · ${p.interest.yes} oui au sondage` : ""}
        </p>
        {decisionNote ? <p className="lh-meta">{decisionNote}</p> : null}
        {p.next ? (
          <p className="lh-todo">
            {p.next.due && p.next.due < today ? <AlertTriangle size={14} aria-hidden="true" /> : <ArrowRight size={14} aria-hidden="true" />}
            <span>
              À faire : {p.next.label}
              {p.next.due ? ` · ${p.next.due < today ? `en retard (prévu le ${shortDate(p.next.due)})` : `avant le ${shortDate(p.next.due)}`}` : ""}
              {p.next.who !== "JP" ? ` · ${p.next.who}` : ""}
            </span>
          </p>
        ) : null}
        {p.versions.length ? (
          <details className="lh-versions">
            <summary>
              {count(p.versions.length, "autre version", "autres versions")}
            </summary>
            <ul>
              {p.versions.map((v: LaunchScenario) => (
                <li key={v.id}>
                  <Link href={`/admin/lancement/projet?scenario=${v.id}`}>{v.name}</Link>
                  <span className="lh-meta"> · {dollars(v.inputs.priceCents)} · {v.results.ready ? `${VERDICT_LABEL[v.results.verdict]}, marge de ${marginLabel(v.results.margin70)} si 70 % des places sont prises` : "pas de verdict"}</span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </div>
      <div className="lh-verdict">
        {r.ready ? <Pill tone={VERDICT_TONE[r.verdict]}>{VERDICT_LABEL[r.verdict]}</Pill> : <Pill>Pas de verdict</Pill>}
        <span className="lh-meta" style={{ textAlign: "right" }}>
          {r.ready ? `Marge de ${marginLabel(r.margin70)} si 70 % des places sont prises` : ""}
          {r.ready && r.provisional ? ` · provisoire (${gapsSentence(r.gaps)})` : ""}
          {r.ifFunded && r.ifFunded.verdict !== r.verdict ? ` · ${VERDICT_LABEL[r.ifFunded.verdict]} si le financement est confirmé` : ""}
        </span>
      </div>
    </li>
  );
}

const CSS = `
.admin-shell .lh { display: flex; flex-direction: column; gap: 24px; }
.admin-shell .lh-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; }
.admin-shell .lh-btn { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 16px; white-space: nowrap; }
.admin-shell .lh-next { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.admin-shell .lh-next a { display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border-radius: var(--adm-radius-sm); background: var(--adm-accent-soft); color: var(--adm-text); text-decoration: none; font-size: 0.9rem; }
.admin-shell .lh-next a > svg { flex: none; margin-top: 2px; color: var(--adm-accent); }
.admin-shell .lh-next strong { display: block; font-weight: 600; }
.admin-shell .lh-list { list-style: none; margin: 0; padding: 0; }
.admin-shell .lh-list > li { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; padding: 14px 20px; border-top: 1px solid var(--adm-line); }
.admin-shell .lh-list > li:first-child { border-top: 0; }
.admin-shell details .lh-list > li { padding: 12px 0; }
.admin-shell .lh-name { margin: 0; font-size: 0.95rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .lh-name a { color: inherit; text-decoration: none; }
.admin-shell .lh-name a:hover { text-decoration: underline; }
.admin-shell .lh-meta { display: block; margin: 2px 0 0; font-size: 0.8rem; color: var(--adm-text-2); }
.admin-shell .lh-todo { display: flex; gap: 6px; align-items: flex-start; margin: 6px 0 0; font-size: 0.82rem; color: var(--adm-text); }
.admin-shell .lh-todo > svg { flex: none; margin-top: 2px; color: var(--adm-accent); }
.admin-shell .lh-verdict { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; flex: none; max-width: 260px; }
.admin-shell .lh-versions { margin-top: 6px; font-size: 0.8rem; color: var(--adm-text-2); }
.admin-shell .lh-versions summary { cursor: pointer; min-height: 32px; display: flex; align-items: center; }
.admin-shell .lh-versions ul { margin: 4px 0 0; padding-left: 16px; display: grid; gap: 4px; }
.admin-shell .lh-versions a { color: var(--adm-text); }
.admin-shell .lh-fold > summary { cursor: pointer; min-height: 44px; display: flex; align-items: center; list-style-position: inside; }
.admin-shell .lh-how { margin: 12px 0; padding-left: 20px; display: grid; gap: 4px; font-size: 0.9rem; color: var(--adm-text); }
@media (max-width: 640px) {
  .admin-shell .lh-list > li { flex-direction: column; padding: 14px 16px; }
  .admin-shell .lh-verdict { align-items: flex-start; max-width: none; }
  .admin-shell .lh-verdict .lh-meta { text-align: left !important; }
}
`;
