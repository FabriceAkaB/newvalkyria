import Link from "next/link";

import { AdminTopbar } from "@/components/admin-topbar";
import { Pill } from "@/components/mandalart/ui";
import { requireAdmin } from "@/lib/admin-auth";
import { getPayrollRows, holdDetail, type PayrollRow } from "@/lib/coach-payroll-data";
import { getCoaches } from "@/lib/coaches-repo";
import { getAllContracts } from "@/lib/employee-contracts";
import { listPractices } from "@/lib/practices-repo";
import { getCoachSatisfaction } from "@/lib/surveys-repo";
import { DevelopmentPlanEditor, ModuleOpenToggle, ValidateModule } from "@/components/coach-training";
import { TRAINING_MODULES, trainingProgress } from "@/lib/coach-training";
import { getCoachAccounts } from "@/lib/coach-accounts-repo";
import { getOpenModules, getTraining } from "@/lib/coach-training-repo";
import { RULE_OF_TWO_TITLE } from "@/lib/rule-of-two";
import { getRuleOfTwoPledges } from "@/lib/rule-of-two-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

export const metadata = { title: "Suivi des éducateurs — Admin", robots: "noindex" };
export const dynamic = "force-dynamic";

const TZ = "America/Toronto";
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const DAYS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const dayLabel = (iso: string) => {
  const d = new Date(`${iso}T12:00:00Z`);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};
const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
const money = (c: number) => `${(c / 100).toLocaleString("fr-CA", { maximumFractionDigits: 2 })} $`;

/** Depuis le 19 nov. 2026, un rapport incomplet ne retient plus les heures de terrain : il faut le regarder à part. */
const reportOpen = (r: PayrollRow) => !r.hold && r.attendance === "present" && Boolean(r.reportMissing) && !r.reportExcused && !r.practiceCancelled && r.missingDetail.length > 0;

function rowState(r: PayrollRow): { tone: "good" | "warn" | "bad" | undefined; label: string } {
  if (r.attendance === "absent" || r.attendance === "cancelled") return { tone: undefined, label: "Absent / annulé" };
  if (reportOpen(r)) return { tone: "warn", label: `Rapport pas fini : ${r.missingDetail.join(", ")}` };
  if (!r.hold) return { tone: "good", label: r.paid ? "Complet · payé" : "Complet" };
  return { tone: r.hold === "presence" ? "bad" : "warn", label: holdDetail(r) };
}

/** « Mes éducateurs ont-ils un contrat signé, un accès au portail, et remplissent-ils leurs rapports ? » */
export default async function CoachFollowUpPage() {
  // La fiche, la paie et les contrats sont à JP : la gérante voit les noms sans lien.
  const isAdmin = (await requireAdmin({ roles: ["admin", "gerante"] })) === "admin";
  const t = today();
  const from = addDays(t, -21);
  const [coaches, contracts, rows, practices, satisfaction, { data: goals }] = await Promise.all([
    getCoaches(),
    getAllContracts(),
    getPayrollRows().catch(() => []),
    listPractices({ from, to: t }).catch(() => []),
    getCoachSatisfaction().catch(() => new Map()),
    (getSupabaseAdminClient() as any).from("coaches").select("id, pro_goals, development_plan")
  ]);
  const activeIds = coaches.filter((c) => c.status === "active").map((c) => c.id);
  const [training, openModules, accounts, pledges] = await Promise.all([
    getTraining(activeIds).catch(() => new Map()),
    getOpenModules().catch(() => [] as string[]),
    getCoachAccounts(activeIds).catch(() => new Map()),
    getRuleOfTwoPledges(activeIds).catch(() => new Map())
  ]);
  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("fr-CA", { timeZone: "America/Toronto", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : null);
  const recent = rows.filter((r) => String(r.activityDate).slice(0, 10) >= from && String(r.activityDate).slice(0, 10) <= t);
  const active = coaches.filter((c) => c.status === "active");
  const contractFor = (first: string) => contracts.find((k) => norm(k.employee_name).split(/\s+/)[0] === norm(first).split(/\s+/)[0] && k.status !== "cancelled");
  const unmatchedContracts = contracts.filter((k) => k.status !== "cancelled" && !active.some((c) => norm(k.employee_name).split(/\s+/)[0] === norm(c.first_name).split(/\s+/)[0]));
  const incomplete = recent.filter((r) => (r.hold || reportOpen(r)) && r.attendance !== "absent" && r.attendance !== "cancelled");
  const pastNoCoach = practices.filter((p) => p.date < t && p.source !== "activite" && !p.activityId);
  const pastActivityIds = new Set(rows.map((r) => r.activityId));
  const pastWithoutAssignment = practices.filter((p) => p.date <= t && p.activityId && !pastActivityIds.has(p.activityId) && !p.organization);

  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda">
          <header>
            <p className="mda-eyebrow">3 dernières semaines · contrats, accès, présences et rapports</p>
            <h1 className="mda-h1">{incomplete.length ? `${incomplete.length} rapport${incomplete.length > 1 ? "s" : ""} d'éducateur à compléter` : "Tous les rapports des éducateurs sont complets"}</h1>
            <p className="mda-lead">Depuis le 19 novembre : les heures de terrain sont payées dès la présence dans MonClubSportif ; les coachs gagnent 1 heure de rapport par jour de pratique quand le rapport est fini (présences, évaluations, sondage du jour, retour 2 + 2). Une relance part 24 h après la pratique, et un rappel de noter les exercices une heure après.</p>
          </header>

          <section className="mda-cols-3">
            <div className="mda-card">
              <p className="mda-num">{contracts.filter((k) => k.status === "signed").length}/{contracts.filter((k) => k.status !== "cancelled").length}</p>
              <p className="mda-label">Contrats signés{isAdmin ? <> · <Link href="/admin/contrats" style={{ color: "var(--adm-accent)" }}>Contrats de travail</Link></> : null}</p>
            </div>
            <div className="mda-card">
              <p className="mda-num">{active.filter((c) => accounts.get(c.id)?.activated).length}/{active.length}</p>
              <p className="mda-label">Comptes activés (mot de passe choisi){isAdmin ? <> · <Link href="/admin/entraineurs" style={{ color: "var(--adm-accent)" }}>Entraîneurs</Link></> : null}</p>
            </div>
            <div className="mda-card" style={incomplete.length ? { boxShadow: "inset 3px 0 0 var(--adm-warn)" } : undefined}>
              <p className="mda-num">{recent.length ? Math.round(((recent.length - incomplete.length) / recent.length) * 100) : 0} %</p>
              <p className="mda-label">Rapports complets ({recent.length - incomplete.length} sur {recent.length} activités assignées)</p>
            </div>
          </section>

          <section className="mda-card-flush">
            <div className="mda-card-head">
              <h2 className="mda-h2">Comptes et pratiques lues avant le début</h2>
              <Pill>30 derniers jours · 7 prochains jours</Pill>
            </div>
            <div className="admin-table-wrap" style={{ margin: 0, border: 0, boxShadow: "none" }}>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Éducateur</th>
                    <th>Compte</th>
                    <th>Dernière connexion</th>
                    <th style={{ textAlign: "right" }}>Lues avant le début</th>
                    <th style={{ textAlign: "right" }}>À venir, déjà lues</th>
                  </tr>
                </thead>
                <tbody>
                  {active.map((c) => {
                    const a = accounts.get(c.id);
                    const pct = a && a.pastTotal ? a.readBefore / a.pastTotal : null;
                    return (
                      <tr key={c.id}>
                        <td>{isAdmin ? <Link href={`/admin/entraineurs/${c.id}`} style={{ color: "var(--adm-text)", fontWeight: 600, textDecoration: "none" }}>{c.first_name} {c.last_name}</Link> : <strong>{c.first_name} {c.last_name}</strong>}</td>
                        <td>
                          <Pill tone={a?.activated ? "good" : a?.invitedAt ? "warn" : "bad"}>
                            {a?.activated ? "Activé" : a?.invitedAt ? `Invité le ${when(a.invitedAt)}, pas encore activé` : "Pas invité"}
                          </Pill>
                        </td>
                        <td>{when(a?.lastLogin ?? null) ?? "Jamais"}</td>
                        <td style={{ textAlign: "right", color: pct === null ? "var(--adm-text-3)" : pct >= 0.8 ? "var(--adm-good)" : "var(--adm-warn)", fontWeight: 600 }}>
                          {a && a.pastTotal ? `${a.readBefore}/${a.pastTotal}` : "—"}
                        </td>
                        <td style={{ textAlign: "right" }}>{a && a.upcomingTotal ? `${a.upcomingRead}/${a.upcomingTotal}` : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mda-sub" style={{ padding: "10px 20px 16px", margin: 0 }}>
              « Activé » : l&apos;éducateur a choisi son mot de passe avec le lien reçu par courriel (renvoyer l&apos;invitation : fiche de l&apos;éducateur). « Lues avant le début » : diapos et chaque exercice vus, puis « J&apos;ai pris connaissance de la pratique » confirmé avant l&apos;heure de début.
            </p>
          </section>

          <section className="mda-card-flush">
            <div className="mda-card-head">
              <h2 className="mda-h2">{RULE_OF_TWO_TITLE}</h2>
              <Pill tone={active.every((c) => pledges.get(c.id)?.current) ? "good" : "warn"}>
                {active.filter((c) => pledges.get(c.id)?.current).length}/{active.length} engagements signés
              </Pill>
            </div>
            <div className="admin-table-wrap" style={{ margin: 0, border: 0, boxShadow: "none" }}>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Éducateur</th>
                    <th>Engagement</th>
                    <th>Signé le</th>
                    <th>Nom tapé</th>
                    <th>Adresse IP</th>
                  </tr>
                </thead>
                <tbody>
                  {active.map((c) => {
                    const p = pledges.get(c.id);
                    return (
                      <tr key={c.id}>
                        <td>{c.first_name} {c.last_name}</td>
                        <td>
                          <Pill tone={p?.current ? "good" : p ? "warn" : "bad"}>{p?.current ? "Signé" : p ? "À signer de nouveau (texte modifié)" : "Pas encore signé"}</Pill>
                        </td>
                        <td>{when(p?.signedAt ?? null) ?? <span style={{ color: "var(--adm-text-3)" }}>—</span>}</td>
                        <td>{p?.signerName ?? <span style={{ color: "var(--adm-text-3)" }}>—</span>}</td>
                        <td style={{ color: "var(--adm-text-2)", fontVariantNumeric: "tabular-nums" }}>{p?.signerIp ?? "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mda-sub" style={{ padding: "10px 20px 16px", margin: 0 }}>
              Mandalart P8.3.01 : jamais un adulte seul avec une mineure. Chaque éducateur lit la règle dans « Mon dossier » de son portail et la signe (nom complet, date et adresse IP gardés). Si le texte change, tout le monde signe de nouveau.
            </p>
          </section>

          <section className="mda-card-flush">
            <div className="mda-card-head">
              <h2 className="mda-h2">Formation des éducateurs</h2>
              <Pill>○ à lire · ● lu, à valider · ✓ validé</Pill>
            </div>
            <div className="admin-table-wrap mda-scroll" style={{ margin: 0, border: 0, boxShadow: "none" }}>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Éducateur</th>
                    <th>Progression</th>
                    {TRAINING_MODULES.map((m, i) => (
                      <th key={m.key} title={m.title} style={{ textAlign: "center" }}>
                        <div style={{ display: "grid", gap: 4, justifyItems: "center" }}>
                          {i + 1}
                          <ModuleOpenToggle module={m.key} open={openModules.includes(m.key)} title={m.title} />
                        </div>
                      </th>
                    ))}
                    <th style={{ textAlign: "right" }}>Validés</th>
                  </tr>
                </thead>
                <tbody>
                  {active.map((c) => {
                    const p = trainingProgress(training.get(c.id) ?? []);
                    return (
                      <tr key={c.id}>
                        <td>{c.first_name} {c.last_name}{p.certified ? " ✓" : ""}</td>
                        <td style={{ minWidth: 140 }}>
                          <div role="progressbar" aria-label={`Formation de ${c.first_name}`} aria-valuemin={0} aria-valuemax={p.total} aria-valuenow={p.validated} style={{ position: "relative", height: 8, borderRadius: 999, background: "var(--adm-surface-3)", overflow: "hidden" }}>
                            <div style={{ position: "absolute", inset: 0, width: `${(p.read / p.total) * 100}%`, background: "var(--adm-accent-soft)" }} />
                            <div style={{ position: "absolute", inset: 0, width: `${(p.validated / p.total) * 100}%`, background: "var(--adm-accent-strong)" }} />
                          </div>
                          <span style={{ fontSize: "0.75rem", color: "var(--adm-text-3)" }}>{p.read} lus · {p.validated} validés</span>
                        </td>
                        {p.states.map((s) => (
                          <td key={s.module.key} style={{ textAlign: "center" }}>
                            <ValidateModule coachId={c.id} module={s.module.key} state={s.state} title={s.module.title} />
                          </td>
                        ))}
                        <td style={{ textAlign: "right", fontWeight: 600 }}>{p.validated}/{p.total}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mda-sub" style={{ padding: "10px 20px 16px", margin: 0 }}>
              {TRAINING_MODULES.map((m, i) => `${i + 1}. ${m.title}`).join(" · ")}. « Ouvert / Fermé » rend un module disponible à tous les éducateurs ; un module fermé reste « bientôt disponible » dans leur portail. Touche un rond pour valider un module après avoir observé l&apos;éducateur. La barre : clair = lus, foncé = validés. Tous validés = prêt à diriger un groupe seul.
            </p>
          </section>

          <section className="mda-card-flush">
            <div className="mda-card-head">
              <h2 className="mda-h2">Ce que les parents pensent de chaque éducatrice</h2>
              <Pill>sondages des familles</Pill>
            </div>
            <div className="admin-table-wrap" style={{ margin: 0, border: 0, boxShadow: "none" }}>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Éducateur</th>
                    <th style={{ textAlign: "right" }}>Satisfaction /10</th>
                    <th style={{ textAlign: "right" }}>Réponses</th>
                    <th>Derniers mots des parents</th>
                    <th>Ses objectifs</th>
                    <th>Plan de développement</th>
                  </tr>
                </thead>
                <tbody>
                  {active.map((c) => {
                    const sat = satisfaction.get(c.id);
                    const row = ((goals ?? []) as any[]).find((x) => x.id === c.id);
                    const g = (row?.pro_goals as string | null) ?? undefined;
                    return (
                      <tr key={c.id}>
                        <td>{c.first_name} {c.last_name}</td>
                        <td style={{ textAlign: "right", fontWeight: 600 }}>{sat?.average ?? "—"}</td>
                        <td style={{ textAlign: "right" }}>{sat?.count ?? 0}</td>
                        <td style={{ maxWidth: 320 }}>{sat?.comments.length ? sat.comments.slice(-2).map((x: string) => `« ${x} »`).join(" ") : <span style={{ color: "var(--adm-text-3)" }}>—</span>}</td>
                        <td style={{ maxWidth: 260 }}>{g ?? <span style={{ color: "var(--adm-text-3)" }}>pas encore écrits</span>}</td>
                        <td><DevelopmentPlanEditor coachId={c.id} name={c.first_name} initial={(row?.development_plan as string | null) ?? ""} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mda-sub" style={{ padding: "10px 20px 16px", margin: 0 }}>
              La note vient de la question « satisfaction envers l&apos;éducatrice » des sondages de mi-saison et de fin de saison ; elle va aux éducatrices qui ont coaché la fille (au moins 2 pratiques dans les 45 jours avant la réponse). Chaque éducatrice voit sa note et les mots, sans le nom des familles, dans « Mon dossier » de son portail.
            </p>
          </section>

          {active.map((c) => {
            const k = contractFor(c.first_name);
            const mine = recent.filter((r) => r.coachId === c.id).sort((a, b) => String(b.activityDate).localeCompare(String(a.activityDate)));
            const held = mine.filter((r) => r.hold || reportOpen(r));
            return (
              <section key={c.id} className="mda-card-flush">
                <div className="mda-card-head" style={{ alignItems: "flex-start" }}>
                  <div>
                    <h2 className="mda-h2" style={{ textTransform: "capitalize" }}>
                      {c.first_name} {c.last_name}
                    </h2>
                    <div className="mda-task-meta" style={{ marginTop: 6 }}>
                      {k ? (
                        <Pill tone={k.status === "signed" ? "good" : "warn"}>{k.status === "signed" ? "Contrat signé" : "Contrat envoyé, pas signé"}</Pill>
                      ) : (
                        <Pill tone="bad">Pas de contrat</Pill>
                      )}
                      <Pill tone={c.username && c.email ? "good" : "bad"}>{c.username && c.email ? "Accès au portail" : !c.email ? "Pas de courriel" : "Pas d'identifiant"}</Pill>
                      {held.length ? <Pill tone="warn">{held.length} rapport{held.length > 1 ? "s" : ""} à compléter</Pill> : mine.length ? <Pill tone="good">Rapports à jour</Pill> : <Pill>Aucune activité assignée</Pill>}
                    </div>
                  </div>
                  <span style={{ display: "inline-flex", gap: 8, flexWrap: "wrap" }}>
                    {isAdmin ? <Link href={`/admin/entraineurs/${c.id}`} className="admin-btn-ghost" style={{ textDecoration: "none", padding: "6px 12px" }}>Fiche</Link> : null}
                    {isAdmin && k ? (
                      <Link href="/admin/contrats" className="admin-btn-ghost" style={{ textDecoration: "none", padding: "6px 12px" }}>Contrat</Link>
                    ) : null}
                  </span>
                </div>
                {mine.length ? (
                  <ul className="mda-tasks">
                    {mine.map((r) => {
                      const s = rowState(r);
                      return (
                        <li key={r.assignmentId} className="mda-task" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
                          <div>
                            <Link href={`/admin/entraineurs/activites/${r.activityId}`} className="mda-task-title" style={{ color: "var(--adm-text)", textDecoration: "none", fontWeight: 600 }}>
                              {dayLabel(String(r.activityDate).slice(0, 10))} · {r.activityStart} · {r.activityLabel}
                            </Link>
                            <div className="mda-task-meta">
                              <span>{r.hours.toLocaleString("fr-CA")} h</span>
                              {r.hold ? <span>{r.heldHours.toLocaleString("fr-CA")} h retenues ({money(r.heldPayCents)})</span> : <span>{money(r.payCents)}</span>}
                              {r.reminderSentAt ? <span>Relancé</span> : null}
                            </div>
                          </div>
                          <Pill tone={s.tone}>{s.label}</Pill>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p style={{ padding: "12px 20px", margin: 0, color: "var(--adm-text-3)", fontSize: "0.88rem" }}>Aucune activité assignée ces 3 dernières semaines. Assignez l'éducateur dans chaque pratique (Entraînements) pour suivre ses rapports.</p>
                )}
              </section>
            );
          })}

          {unmatchedContracts.length > 0 && (
            <section className="mda-card">
              <h2 className="mda-h2">Contrats sans fiche d'éducateur</h2>
              <p className="mda-sub">Créez leur fiche dans Entraîneurs (avec courriel et identifiant) pour pouvoir les assigner aux pratiques et suivre leurs rapports.</p>
              <ul style={{ margin: 0, paddingLeft: 18, color: "var(--adm-text-2)", fontSize: "0.9rem", lineHeight: 1.7 }}>
                {unmatchedContracts.map((k) => (
                  <li key={k.id}>
                    {k.employee_name} · {k.title} · {k.status === "signed" ? "signé" : "pas encore signé"}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(pastNoCoach.length > 0 || pastWithoutAssignment.length > 0) && (
            <section className="mda-card-flush">
              <div className="mda-card-head">
                <div>
                  <h2 className="mda-h2">Pratiques passées sans rapport possible · {pastNoCoach.length + pastWithoutAssignment.length}</h2>
                  <p className="mda-sub" style={{ margin: 0 }}>Aucune activité créée, ou aucun éducateur assigné : personne n'a pu remplir le rapport. Créez l'activité et assignez l'éducateur.</p>
                </div>
              </div>
              <ul className="mda-tasks">
                {[...pastWithoutAssignment, ...pastNoCoach]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .slice(0, 30)
                  .map((p) => (
                    <li key={p.key} className="mda-task" style={{ justifyContent: "space-between" }}>
                      <span className="mda-task-title">
                        {dayLabel(p.date)} · {p.start} · {p.group}
                      </span>
                      <Link href={p.activityId ? `/admin/entraineurs/activites/${p.activityId}` : "/admin/pratiques"} className="admin-btn-ghost" style={{ textDecoration: "none", padding: "6px 12px" }}>
                        {p.activityId ? "Assigner" : "Créer"}
                      </Link>
                    </li>
                  ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
