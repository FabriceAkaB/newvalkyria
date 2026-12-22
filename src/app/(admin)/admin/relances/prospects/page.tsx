import Link from "next/link";

import { TrialDateButton, TrialStateLine } from "@/components/admin-trial-date";
import { sourceLabel } from "@/lib/acquisition-core";
import { requireAdmin } from "@/lib/admin-auth";
import { getTrialFunnel } from "@/lib/acquisition-goals-repo";
import { localDay, stageLabel, type FunnelRow } from "@/lib/trial-funnel";
import { RETARGET_LABEL } from "@/lib/retarget-prospects";
import { getRetargetGirls } from "@/lib/retarget-prospects-repo";
import { PROSPECT_STATUS_DEFS } from "@/lib/trial-prospects";
import { dayFr } from "@/lib/trial-schedule";
import { getTrialInfos } from "@/lib/trial-schedule-repo";
import { quizLine } from "@/lib/trial-quiz";
import { getQuizzes } from "@/lib/trial-quiz-repo";

export const metadata = { title: "Liste des prospects — Admin", robots: "noindex" };
export const dynamic = "force-dynamic";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;

/** Toutes les filles qui ne sont pas encore inscrites (JP, 8 déc. 2026) : celles du formulaire d'essai et les filles à
 *  suivre hors plateforme, sur une seule liste. Pour chaque essai : la date (pratique ou match précis), le courriel
 *  envoyé à la famille et sa confirmation. Admin et gérante. */
export default async function ProspectsPage() {
  await requireAdmin();
  const [f, retarget] = await Promise.all([getTrialFunnel(), getRetargetGirls()]);
  const girls = f.rows.filter((r) => r.table === "registrations" && r.stage !== "inscrite");
  const open = girls.filter((r) => r.stage !== "perdue");
  const lost = girls.filter((r) => r.stage === "perdue");
  const [infos, quizzes] = await Promise.all([getTrialInfos(open.map((r) => r.id)), getQuizzes(open.map((r) => r.id))]);
  const fiches = f.prospects.filter((p) => !p.linked && p.fiche.status !== "inscrite" && p.fiche.status !== "pas-interessee");
  const today = localDay(new Date());

  const count = (state: string) => open.filter((r) => infos.get(r.id)?.state.state === state).length;
  const upcoming = (r: FunnelRow) => Boolean(r.trialDate && r.trialDate >= today);
  // Les essais à venir d'abord (par date), puis ceux sans date, puis les essais passés.
  const sorted = [...open].sort((a, b) => {
    const rank = (r: FunnelRow) => (upcoming(r) ? 0 : !r.trialDate ? 1 : 2);
    return rank(a) - rank(b) || (rank(a) === 0 ? String(a.trialDate).localeCompare(String(b.trialDate)) : b.createdAt.localeCompare(a.createdAt));
  });

  return (
    <div className="admin-content">
      <div className="admin-section mda" style={{ maxWidth: 1000 }}>
        <header>
          <p className="mda-eyebrow">Filles pas encore inscrites · formulaire d&apos;essai et hors plateforme</p>
          <h1 className="mda-h1">{plural(open.length + fiches.length + retarget.length, "prospect")}</h1>
          <p className="mda-lead">
            Donnez une date d&apos;essai : vous choisissez la pratique ou le match, vous relisez le courriel, puis vous confirmez. La famille le reçoit tout de suite, en reçoit un autre si la date change, et confirme sa présence d&apos;un clic. Le jour venu, la fille est dans la liste de l&apos;activité : présences, évaluation, sondage, tournoi et match.
          </p>
        </header>

        <section className="mda-cols-4">
          <div className="mda-card" style={count("sans-date") ? { boxShadow: "inset 3px 0 0 var(--adm-warn)" } : undefined}>
            <p className="mda-num">{count("sans-date")}</p>
            <p className="mda-label">Sans date d&apos;essai</p>
          </div>
          <div className="mda-card">
            <p className="mda-num">{count("envoye") + count("a-envoyer")}</p>
            <p className="mda-label">Date donnée, confirmation de la famille attendue</p>
          </div>
          <div className="mda-card">
            <p className="mda-num" style={{ color: count("confirme") ? "var(--adm-good)" : undefined }}>{count("confirme")}</p>
            <p className="mda-label">Présence confirmée par la famille</p>
          </div>
          <div className="mda-card">
            <p className="mda-num">{fiches.length}</p>
            <p className="mda-label">Filles à suivre hors plateforme (sans formulaire)</p>
          </div>
        </section>

        <section className="mda-card" style={{ display: "grid", gap: 0, padding: 0 }}>
          <h2 className="mda-h2" style={{ margin: 0, padding: "16px 20px 8px" }}>Formulaire d&apos;essai</h2>
          {!sorted.length ? <p className="admin-empty-text" style={{ padding: "0 20px 16px" }}>Aucune fille à l&apos;essai en ce moment.</p> : null}
          {sorted.map((r) => {
            const info = infos.get(r.id);
            return (
              <div key={r.ref} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 8, padding: "14px 20px", borderTop: "1px solid var(--adm-line)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "baseline" }}>
                  <div>
                    <p style={{ margin: 0, fontWeight: 600, color: "var(--adm-text)" }}>
                      {r.playerName}
                      {info?.birthYear ? <span style={{ color: "var(--adm-text-3)", fontWeight: 400 }}> · née en {info.birthYear}</span> : null}
                    </p>
                    <p style={{ margin: "2px 0 0", fontSize: "0.8rem", color: "var(--adm-text-3)", overflowWrap: "anywhere" }}>
                      {[r.parentName, r.parentPhone, r.parentEmail].filter(Boolean).join(" · ")}
                      {r.source ? ` · ${sourceLabel(r.source)}` : ""}
                    </p>
                  </div>
                  <span style={{ fontSize: "0.75rem", padding: "2px 10px", borderRadius: 999, background: "var(--adm-surface-3)", color: "var(--adm-text-2)" }}>{stageLabel(r.stage)}</span>
                </div>
                {quizzes.get(r.id) ? <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--adm-text-2)" }}>{quizLine(quizzes.get(r.id)!)}</p> : null}
                {info ? <TrialStateLine activity={info.activity} state={info.state.state} label={info.state.label} /> : null}
                {r.next ? <p style={{ margin: 0, fontSize: "0.8rem", color: r.next.late ? "var(--adm-bad)" : "var(--adm-text-2)" }}>Prochaine étape : {r.next.label} ({dayFr(r.next.due)})</p> : null}
                <div><TrialDateButton registrationId={r.id} playerName={r.playerName} hasDate={Boolean(info?.activity || r.trialDate)} /></div>
              </div>
            );
          })}
        </section>

        <section className="mda-card" style={{ display: "grid", gap: 0, padding: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "16px 20px 8px", gap: 12, flexWrap: "wrap" }}>
            <h2 className="mda-h2" style={{ margin: 0 }}>Hors plateforme (sans formulaire)</h2>
            <Link href="/admin/relances/essais#suivre" className="admin-btn-ghost">Ajouter ou modifier une fiche</Link>
          </div>
          {!fiches.length ? <p className="admin-empty-text" style={{ padding: "0 20px 16px" }}>Aucune fille à suivre hors plateforme.</p> : null}
          {fiches.map((p) => (
            <div key={p.fiche.id} style={{ display: "grid", gap: 4, padding: "14px 20px", borderTop: "1px solid var(--adm-line)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "baseline" }}>
                <p style={{ margin: 0, fontWeight: 600, color: "var(--adm-text)" }}>
                  {p.name}
                  {p.fiche.birthYear ? <span style={{ color: "var(--adm-text-3)", fontWeight: 400 }}> · née en {p.fiche.birthYear}</span> : null}
                </p>
                <span style={{ fontSize: "0.75rem", padding: "2px 10px", borderRadius: 999, background: "var(--adm-surface-3)", color: "var(--adm-text-2)" }}>{PROSPECT_STATUS_DEFS[p.fiche.status].label}</span>
              </div>
              <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--adm-text-3)" }}>
                {[p.fiche.via ? `par ${p.fiche.via}` : null, p.fiche.origin, `suivi : ${p.fiche.owner}`, p.fiche.parentName, p.fiche.parentPhone].filter(Boolean).join(" · ")}
              </p>
              {p.fiche.trialOn ? <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--adm-text-2)" }}>Essai prévu : {dayFr(p.fiche.trialOn)}{p.fiche.trialDetail ? ` · ${p.fiche.trialDetail}` : ""}</p> : null}
              {p.fiche.nextStep ? <p style={{ margin: 0, fontSize: "0.8rem", color: p.alert?.tone === "bad" ? "var(--adm-bad)" : "var(--adm-text-2)" }}>Prochaine étape : {p.fiche.nextStep}{p.fiche.nextStepOn ? ` (${dayFr(p.fiche.nextStepOn)})` : ""}</p> : null}
              <p style={{ margin: 0, fontSize: "0.75rem", color: "var(--adm-text-3)" }}>Quand la famille remplit le formulaire d&apos;essai, la fiche s&apos;y relie toute seule et la date se donne ici.</p>
            </div>
          ))}
        </section>

        <section id="recibler" className="mda-card" style={{ display: "grid", gap: 0, padding: 0, scrollMarginTop: 80 }}>
          <div style={{ padding: "16px 20px 8px" }}>
            <h2 className="mda-h2" style={{ margin: 0 }}>À recibler : pas inscrites cette saison ({retarget.length})</h2>
            <p style={{ margin: "4px 0 0", fontSize: "0.8rem", color: "var(--adm-text-3)" }}>
              Formulaire rempli mais pas payé, inscription annulée ou indisponible cette saison. Vérifiées par le nom et le courriel du parent dans toutes les inscriptions payées : une fille inscrite ailleurs n&apos;y est pas, une même fille n&apos;y est qu&apos;une fois.
            </p>
          </div>
          {!retarget.length ? <p className="admin-empty-text" style={{ padding: "0 20px 16px" }}>Aucune fille à recibler.</p> : null}
          {retarget.map((g) => (
            <div key={g.id} style={{ display: "grid", gap: 4, padding: "12px 20px", borderTop: "1px solid var(--adm-line)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "baseline" }}>
                <p style={{ margin: 0, fontWeight: 600, color: "var(--adm-text)" }}>
                  {g.name}
                  {g.birthYear ? <span style={{ color: "var(--adm-text-3)", fontWeight: 400 }}> · née en {g.birthYear}</span> : null}
                </p>
                <span style={{ fontSize: "0.75rem", padding: "2px 10px", borderRadius: 999, background: "var(--adm-surface-3)", color: "var(--adm-text-2)" }}>{RETARGET_LABEL[g.reason]}</span>
              </div>
              <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--adm-text-3)", overflowWrap: "anywhere" }}>
                {[g.parentName, g.parentPhone, g.parentEmail].filter(Boolean).join(" · ")}
                {g.source ? ` · ${sourceLabel(g.source)}` : ""}
              </p>
              <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--adm-text-2)" }}>
                {[g.program ? `Voulait : ${g.program}` : null, `formulaire du ${dayFr(g.createdAt.slice(0, 10))}`, g.forms > 1 ? `${g.forms} fiches regroupées` : null, g.lastContact ? `dernier message : ${dayFr(g.lastContact.at.slice(0, 10))}` : "aucun message noté"].filter(Boolean).join(" · ")}
              </p>
            </div>
          ))}
        </section>

        {lost.length ? (
          <details className="mda-card">
            <summary style={{ cursor: "pointer", color: "var(--adm-text-2)" }}>{plural(lost.length, "prospect fermé", "prospects fermés")} (pas intéressées ou annulées)</summary>
            <ul style={{ margin: "10px 0 0", paddingLeft: 18, color: "var(--adm-text-2)", fontSize: "0.85rem" }}>
              {lost.map((r) => <li key={r.ref}>{r.playerName}{r.parentName ? ` · ${r.parentName}` : ""}</li>)}
            </ul>
          </details>
        ) : null}
      </div>
    </div>
  );
}
