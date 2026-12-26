import Link from "next/link";

import { ProjectActions } from "@/components/project-actions";
import { DemandPills, ProjectDemandCard, ReferralCard } from "@/components/project-demand";
import { requireAdmin } from "@/lib/admin-auth";
import { DECISION_LABEL, JP_HOUR_TARGET_CENTS, MAYBE_CONVERSION, YES_CONVERSION, type Decision } from "@/lib/project-pipeline";
import { getProjectBoard } from "@/lib/project-pipeline-repo";
import { getDemandOverview, getFamilyPortrait } from "@/lib/return-intents-repo";

export const metadata = { title: "Intérêt des familles — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const TONE: Record<Decision, string> = { lancer: "good", "a-risque": "warn", "pas-assez": "bad", non: "bad", "a-chiffrer": "info", "en-attente": "" };
const money = (c: number | null) => (c === null ? "—" : `${Math.round(c / 100).toLocaleString("fr-CA")} $`);
const pct = (x: number) => `${Math.round(x * 100)} %`;

/** « Quels projets valent la peine ? » (JP, 17 nov. 2026). Pour chaque projet du sondage d'intérêt : les familles
 *  intéressées, les inscrites probables, le nombre pour ne rien perdre et le bénéfice de sa fiche, ce que rapporte
 *  une heure de JP. La décision se prend dans la fiche (Lancer un projet). */
export default async function ProjectsPage() {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  if (role !== "admin") return <ManagerInterest />;
  const [{ rows, surveys, referral, bulletin }, portrait] = await Promise.all([getProjectBoard(), getFamilyPortrait()]);
  // Les projets qui ont déjà des filles rangées, le plus de places à compter d'abord ; les autres, pas encore sondés.
  const live = rows.filter((r) => !r.project.dropped);
  // L'été 2027 d'abord (contrainte n°1 jusqu'au 28 févr.), puis la réinscription, puis le reste.
  const FIRST = ["valkyria-ete-2027", "saison-2027-2028", "camp-ete-2027"];
  const rank = (k: string) => (FIRST.includes(k) ? FIRST.indexOf(k) : FIRST.length);
  const ranked = live
    .filter((r) => r.demand)
    .sort((a, b) => rank(a.project.key) - rank(b.project.key) || b.demand!.expected - a.demand!.expected || b.demand!.girls.sure - a.demand!.girls.sure);
  const unasked = live.filter((r) => !r.demand);
  const toLaunch = rows.filter((r) => r.evaluation.decision === "lancer");
  // Le sondage « Nos projets 2027 » (la liste à cocher commune), pas le plus récent : celui des tournois sonde un seul projet.
  const survey = surveys.find((s) => s.checklist) ?? surveys[0] ?? null;
  const others = surveys.filter((s) => s.id !== survey?.id);

  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <header>
          <p className="mda-eyebrow">Projets 2027 · intérêt des familles × fiche du projet</p>
          <h1 className="mda-h1">{toLaunch.length ? `${toLaunch.length} projet${toLaunch.length > 1 ? "s" : ""} à lancer` : "Aucun projet prêt à lancer pour l'instant"}</h1>
          <p className="mda-lead">
            Un projet est à lancer quand les familles intéressées dépassent son seuil de survie et qu&apos;une heure de ton temps y rapporte au moins {money(JP_HOUR_TARGET_CENTS)}.
            Inscrites probables = {pct(YES_CONVERSION)} des « oui » + {pct(MAYBE_CONVERSION)} des « peut-être ». Chiffre chaque projet dans sa fiche (prix, places, coûts, tes heures), puis décide : « On y va » place le plan de lancement dans tes tâches.
          </p>
          <p className="mda-muted" style={{ marginTop: 8 }}>
            {survey ? (
              <>
                Sondage : <Link href={`/admin/sondages/${survey.id}`}>{survey.title}</Link> · {survey.status === "brouillon" ? "pas encore envoyé" : `${survey.responded} réponse${survey.responded > 1 ? "s" : ""} sur ${survey.invited} familles`}
              </>
            ) : (
              <>Aucun sondage des projets : en créer un dans <Link href="/admin/sondages">Voix des familles</Link> (modèle « Intérêt »).</>
            )}
            {others.length ? (
              <>
                {" "}· Aussi : {others.map((o, k) => (
                  <span key={o.id}>
                    {k ? ", " : ""}
                    <Link href={`/admin/sondages/${o.id}`}>{o.title}</Link>
                  </span>
                ))}
              </>
            ) : null}
          </p>
        </header>

        <section className="mda-card" id="demande">
          <h2 className="mda-h2" style={{ marginTop: 0 }}>Clientes déjà là, projet par projet</h2>
          <p className="mda-sub">
            Chaque réponse des sondages range la fille dans une case. <strong>Sûre</strong> : réinscription « Oui », ou intérêt « Oui » avec une plage (ou une date) choisie ; pour l&apos;été, une plage choisie et « Oui » à la réinscription.{" "}
            <strong>Probable</strong> : « Peut-être », ou intéressée sans plage choisie. <strong>Sans réponse</strong> : fille de la saison ou famille sondée qui n&apos;a pas encore répondu.
            Une fille compte une seule fois par projet ; le revenu promis = les sûres × le prix. Ces chiffres nourrissent le verdict de chaque fiche.
            {bulletin ? ` Sondage du bulletin : ${bulletin.responded} famille${bulletin.responded > 1 ? "s" : ""} sur ${bulletin.invited} ont répondu.` : ""}
          </p>
          {ranked.length ? (
            <div style={{ display: "grid", gap: 28 }}>
              {ranked.map((r) => (
                <div key={r.project.key} style={{ borderTop: "1px solid var(--adm-line)", paddingTop: 20 }}>
                  <ProjectDemandCard d={r.demand!} />
                  <p style={{ margin: "10px 0 0", fontSize: "0.8125rem" }}>
                    {r.scenario ? <Link href={`/admin/lancement/projet?scenario=${r.scenario.id}`}>Ouvrir la fiche « {r.scenario.name} »</Link> : <Link href={`/admin/lancement/projet?projet=${r.project.key}`}>Chiffrer ce projet dans une fiche</Link>}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mda-muted" style={{ margin: 0 }}>Aucune réponse pour l&apos;instant.</p>
          )}
          {unasked.length ? (
            <p className="mda-muted" style={{ margin: "20px 0 0", fontSize: "0.8125rem" }}>
              Pas encore sondés : {unasked.map((r) => r.project.label).join(", ")}.
            </p>
          ) : null}
        </section>

        <ReferralCard list={referral} />

        <section className="mda-card" id="portrait">
          <h2 className="mda-h2" style={{ marginTop: 0 }}>Portrait des familles</h2>
          <p className="mda-sub">
            « Combien d&apos;enfants avez-vous ? » et « Combien jouent au soccer ? », demandés aux familles membres dans le sondage qui ouvre le bulletin (jamais dans les formulaires d&apos;inscription). La base pour chiffrer les projets : rabais famille, camps, parascolaire, garçons.
          </p>
          {portrait.answered === 0 ? (
            <p className="mda-muted" style={{ margin: 0 }}>Aucune famille n&apos;a encore répondu : les réponses arrivent avec le sondage du bulletin.</p>
          ) : (
            <>
              <div className="mda-cols-4">
                <div>
                  <p className="mda-num">{portrait.answered}</p>
                  <p className="mda-label">Familles qui ont répondu</p>
                </div>
                <div>
                  <p className="mda-num">{portrait.avgChildren === null ? "—" : portrait.avgChildren.toLocaleString("fr-CA")}</p>
                  <p className="mda-label">Enfants par famille en moyenne</p>
                </div>
                <div>
                  <p className="mda-num">{portrait.multiKid}</p>
                  <p className="mda-label">Familles de 2 enfants ou plus</p>
                </div>
                <div>
                  <p className="mda-num">{portrait.notPlaying}</p>
                  <p className="mda-label">Enfants qui ne jouent pas encore au soccer (sur {portrait.totalChildren})</p>
                </div>
              </div>
              <p className="mda-label" style={{ marginTop: 16 }}>
                {portrait.byChildren.map((b) => `${b.label} : ${b.count}`).join(" · ")} · {portrait.soccerKids} enfant{portrait.soccerKids > 1 ? "s" : ""} qui jouent au soccer
              </p>
            </>
          )}
        </section>

        <section className="mda-card-flush">
          <div className="admin-table-wrap mda-scroll" style={{ margin: 0, border: 0, boxShadow: "none" }}>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Projet</th>
                  <th style={{ textAlign: "right" }}>Oui</th>
                  <th style={{ textAlign: "right" }}>Peut-être</th>
                  <th style={{ textAlign: "right" }}>Probables</th>
                  <th style={{ textAlign: "right" }}>Pour ne rien perdre</th>
                  <th style={{ textAlign: "right" }}>Bénéfice probable</th>
                  <th style={{ textAlign: "right" }}>Par heure de JP</th>
                  <th>Verdict</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.filter((r) => !r.project.dropped).map(({ project, interest, interestedNames, scenario, evaluation, scheduled }) => (
                  <tr key={project.key}>
                    <td style={{ minWidth: 220 }}>
                      <strong>{project.label}</strong>
                      <span style={{ display: "block", fontSize: "0.75rem", color: "var(--adm-text-3)" }}>{project.when}</span>
                      {project.proposed ? <span style={{ display: "block", fontSize: "0.75rem", color: "var(--adm-accent)", marginTop: 4 }}>Nouvelle idée, tirée du sondage : {project.proposed}</span> : null}
                      <span style={{ display: "block", fontSize: "0.8125rem", color: "var(--adm-text-2)", marginTop: 4 }}>{evaluation.sentence}</span>
                      {project.market ? <span style={{ display: "block", fontSize: "0.75rem", color: "var(--adm-text-3)", marginTop: 4 }}>Marché : {project.market}</span> : null}
                      {project.funding ? <span style={{ display: "block", fontSize: "0.75rem", color: "var(--adm-text-3)", marginTop: 4 }}>Financement : {project.funding}</span> : null}
                      {interestedNames.length ? (
                        <details style={{ marginTop: 4, fontSize: "0.75rem", color: "var(--adm-text-3)" }}>
                          <summary style={{ cursor: "pointer" }}>Qui est intéressé</summary>
                          {interestedNames.join(", ")}
                        </details>
                      ) : null}
                    </td>
                    <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{interest.yes}</td>
                    <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{interest.maybe}</td>
                    <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{evaluation.probable}</td>
                    <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{evaluation.breakEven ?? "—"}</td>
                    <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", color: (evaluation.profitCents ?? 0) < 0 ? "var(--adm-bad)" : "var(--adm-text)" }}>{money(evaluation.profitCents)}
                      {evaluation.profitWithGrantCents !== null ? <span style={{ display: "block", fontSize: "0.75rem", color: "var(--adm-good)" }}>{money(evaluation.profitWithGrantCents)} si le financement est confirmé</span> : null}
                    </td>
                    <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{evaluation.profitPerJpHourCents === null ? (scenario?.results.ready ? "heures à mettre" : "—") : money(evaluation.profitPerJpHourCents)}</td>
                    <td><span className="mda-pill" data-tone={TONE[evaluation.decision] || undefined}>{DECISION_LABEL[evaluation.decision]}</span></td>
                    <td>
                      <ProjectActions projectKey={project.key} scenarioId={scenario?.id ?? null} scheduled={scheduled} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        {rows.some((r) => r.project.dropped) ? (
          <section className="mda-card">
            <h2 className="mda-h2">Projets écartés</h2>
            <ul style={{ margin: "8px 0 0", paddingLeft: 18, display: "grid", gap: 6, color: "var(--adm-text-2)" }}>
              {rows.filter((r) => r.project.dropped).map((r) => (
                <li key={r.project.key}><strong style={{ color: "var(--adm-text)" }}>{r.project.label}</strong> ({r.interest.yes} oui sur {r.interest.answered}) : {r.project.dropped}</li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}

/** La même demande pour la gérante : qui veut quoi, sans prix, revenu promis ni bénéfice (JP, 26 déc. 2026). */
async function ManagerInterest() {
  const { projects, referral } = await getDemandOverview();
  const wanted = projects.filter((d) => d.girls.sure + d.girls.probable > 0);
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <header>
          <p className="mda-eyebrow">Lancement · intérêt des familles</p>
          <h1 className="mda-h1">{wanted.length} projet{wanted.length > 1 ? "s ont" : " a"} déjà des filles intéressées</h1>
          <p className="mda-lead">Sûre : elle a dit oui et choisi sa plage. Probable : « peut-être », ou pas de plage choisie. Ce que chaque famille a écrit est dans <Link href="/admin/sondages/intentions">Qui veut quoi</Link>.</p>
        </header>
        <section className="mda-card">
          {wanted.map((d) => (
            <details key={d.key} style={{ borderTop: "1px solid var(--adm-line)", padding: "12px 0" }}>
              <summary style={{ cursor: "pointer", display: "flex", flexWrap: "wrap", gap: "6px 14px", justifyContent: "space-between", alignItems: "center", minHeight: 44 }}>
                <strong>{d.label}</strong>
                <DemandPills d={d} />
              </summary>
              <div style={{ marginTop: 14 }}><ProjectDemandCard d={d} money={false} heading={false} /></div>
            </details>
          ))}
          {!wanted.length ? <p className="mda-muted" style={{ margin: 0 }}>Aucune réponse pour l&apos;instant.</p> : null}
        </section>
        {referral.length ? <ReferralCard list={referral} /> : null}
      </div>
    </div>
  );
}
