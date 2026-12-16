import { AdminTopbar } from "@/components/admin-topbar";
import { ReviewActions, ReviewSettingsForm } from "@/components/admin-reviews";
import { Pill } from "@/components/mandalart/ui";
import { requireAdmin } from "@/lib/admin-auth";
import { VIDEO_STATUS_LABEL } from "@/lib/family-reviews";
import { getReviewSettings, listReviews } from "@/lib/family-reviews-repo";
import { listParentVoices, type ParentVoice } from "@/lib/surveys-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

export const metadata = { title: "Avis et témoignages — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const fr = (iso: string) => new Date(iso).toLocaleDateString("fr-CA", { day: "numeric", month: "long", timeZone: "America/Toronto" });
const frYear = (iso: string) => new Date(iso).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Toronto" });
const stars = (n: number | null) => (n ? "★".repeat(n) + "☆".repeat(5 - n) : "—");

/** « Qu'est-ce que les familles disent de nous ? » Les avis écrits dans l'espace famille (et s'ils ont cliqué pour
 *  les publier sur Google et Facebook), les témoignages vidéo à valider (crédit sur la prochaine saison). */
export default async function ReviewsPage({ searchParams }: { searchParams: Promise<{ sondage?: string }> }) {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const { sondage } = await searchParams;
  const [reviews, settings, allVoices] = await Promise.all([listReviews(), getReviewSettings(), listParentVoices()]);
  const sources = [...new Map(allVoices.map((v) => [v.surveyId, v.surveyTitle])).entries()];
  const voices = sondage ? allVoices.filter((v) => v.surveyId === sondage) : allVoices;
  // Cette saison et la saison passée, chacune à part (JP, 16 déc. 2026), d'après le début de la saison active.
  const { data: season } = await (getSupabaseAdminClient() as any).from("seasons").select("label, starts_on").eq("is_active", true).maybeSingle();
  const cut = season?.starts_on ? String(season.starts_on).slice(0, 10) : "2026-09-01";
  const groups: { key: string; title: string; list: ParentVoice[] }[] = [
    { key: "cette-saison", title: `Cette saison${season?.label ? ` (${season.label})` : ""}`, list: voices.filter((v) => v.at.slice(0, 10) >= cut) },
    { key: "saison-passee", title: "Saison passée (été 2026)", list: voices.filter((v) => v.at.slice(0, 10) < cut) }
  ];
  const avgOf = (list: ParentVoice[]) => {
    const sc = list.filter((v) => v.score != null);
    return sc.length ? (sc.reduce((t, v) => t + (v.score ?? 0), 0) / sc.length).toLocaleString("fr-CA", { maximumFractionDigits: 1 }) : null;
  };
  const toValidate = reviews.filter((r) => r.videoStatus === "a-valider");
  const written = reviews.filter((r) => r.body);
  const avg = written.length ? written.reduce((s, r) => s + (r.stars ?? 0), 0) / written.length : null;

  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda">
          <header>
            <p className="mda-eyebrow">Voix des familles · avis et témoignages</p>
            <h1 className="mda-h1">{toValidate.length ? `${toValidate.length} témoignage${toValidate.length > 1 ? "s" : ""} vidéo à valider` : `${written.length + allVoices.length} avis de parents${avg ? ` · ${avg.toLocaleString("fr-CA", { maximumFractionDigits: 1 })} sur 5 dans l'espace famille` : ""}`}</h1>
            <p className="mda-lead">
              Tout ce que les parents nous ont dit, au même endroit : leurs avis écrits dans l&apos;espace famille, puis leurs mots dans chaque sondage (sondage du bulletin, sondages de fin de saison, Google Forms de l&apos;été 2026). Le site ne publie jamais un avis à la place d&apos;un parent, et aucun crédit n&apos;est lié à un avis Google ou Facebook. Le crédit récompense seulement le témoignage vidéo, validé ici.
            </p>
          </header>

          <section className="mda-card-flush" id="sondages">
            <div className="mda-card-head">
              <h2 className="mda-h2">Ce que les parents disent dans les sondages</h2>
              <Pill>{voices.length}</Pill>
            </div>
            {sources.length > 1 ? (
              <p style={{ margin: 0, padding: "10px 16px", display: "flex", gap: 8, flexWrap: "wrap", fontSize: "0.85rem" }}>
                <a href="/admin/avis#sondages" style={{ fontWeight: sondage ? 400 : 700, color: "var(--adm-accent)" }}>Tous</a>
                {sources.map(([id, title]) => (
                  <a key={id} href={`/admin/avis?sondage=${id}#sondages`} style={{ fontWeight: sondage === id ? 700 : 400, color: "var(--adm-accent)" }}>{title}</a>
                ))}
              </p>
            ) : null}
            {groups.map((g) => (
              <div key={g.key} id={g.key}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "12px 16px", borderTop: "1px solid var(--adm-line)", background: "var(--adm-surface-2, transparent)" }}>
                  <h3 style={{ margin: 0, fontSize: "0.95rem", fontWeight: 600, color: "var(--adm-text)" }}>{g.title}</h3>
                  <span style={{ fontSize: "0.85rem", color: "var(--adm-text-2)" }}>{g.list.length} avis{avgOf(g.list) ? ` · recommandation ${avgOf(g.list)} sur 10` : ""}</span>
                </div>
                {g.list.length ? (
                  <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                    {g.list.map((v) => (
                      <li key={v.responseId} style={{ display: "grid", gap: 4, padding: "12px 16px", borderTop: "1px solid var(--adm-line)" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", fontSize: "0.82rem", color: "var(--adm-text-3)" }}>
                          <span>
                            <strong style={{ color: "var(--adm-text)" }}>{v.parentName ?? "Parent (anonyme)"}</strong>
                            {v.playerNames ? ` · ${v.playerNames}` : ""}
                            {v.score != null ? ` · ${v.score} sur 10` : ""}
                          </span>
                          <span>{frYear(v.at)} · <a href={`/admin/sondages/${v.surveyId}`} style={{ color: "var(--adm-text-2)" }}>{v.surveyTitle}</a></span>
                        </div>
                        <p style={{ margin: 0, color: "var(--adm-text)", whiteSpace: "pre-line" }}>{v.text}</p>
                        {v.improve ? <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--adm-text-2)", whiteSpace: "pre-line" }}>À améliorer : {v.improve}</p> : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p style={{ margin: 0, padding: "12px 16px", borderTop: "1px solid var(--adm-line)", color: "var(--adm-text-2)" }}>Aucun avis pour l&apos;instant.</p>
                )}
              </div>
            ))}
          </section>

          <section className="mda-card-flush">
            <div className="mda-card-head"><h2 className="mda-h2">Avis écrits dans l&apos;espace famille</h2><Pill>{reviews.length}</Pill></div>
            {reviews.length ? (
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {reviews.map((r) => (
                  <li key={r.id} style={{ display: "grid", gap: 6, padding: "14px 16px", borderTop: "1px solid var(--adm-line)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                      <p style={{ margin: 0, fontWeight: 600, color: "var(--adm-text)" }}>
                        {r.parentName || r.parentEmail}{r.playerNames ? ` · ${r.playerNames}` : ""} <span style={{ color: "var(--adm-accent)", letterSpacing: 1 }}>{stars(r.stars)}</span>
                      </p>
                      <span style={{ fontSize: "0.82rem", color: "var(--adm-text-3)" }}>{fr(r.updatedAt)}</span>
                    </div>
                    {r.body ? <p style={{ margin: 0, color: "var(--adm-text)", whiteSpace: "pre-line" }}>{r.body}</p> : null}
                    {r.siteQuote ? (
                      <p style={{ margin: 0, color: "var(--adm-text)", whiteSpace: "pre-line" }}>
                        <span style={{ fontSize: "0.82rem", color: "var(--adm-text-2)" }}>Avis du sondage du bulletin{r.siteName ? `, signé « ${r.siteName} »` : ""} : </span>
                        {r.siteQuote}
                      </p>
                    ) : null}
                    <p style={{ margin: 0, fontSize: "0.82rem", color: r.siteConsentAt ? "var(--adm-good)" : "var(--adm-text-2)" }}>
                      {r.siteConsentAt ? `Le parent autorise son avis sur le site (prénom seulement) depuis le ${fr(r.siteConsentAt)}.${r.showOnSite ? " Affiché sur le site." : " À relire, puis cocher « Afficher sur le site »."}` : "Pas d'autorisation pour le site : avis lu par l'équipe seulement."}
                    </p>
                    <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--adm-text-2)" }}>
                      Google : {r.googleClickedAt ? `ouvert le ${fr(r.googleClickedAt)}` : "pas encore"} · Facebook : {r.facebookClickedAt ? `ouvert le ${fr(r.facebookClickedAt)}` : "pas encore"} · Vidéo : {VIDEO_STATUS_LABEL[r.videoStatus] ?? r.videoStatus}
                      {r.creditedAt && r.creditCents ? ` · crédit de ${(r.creditCents / 100).toLocaleString("fr-CA", { style: "currency", currency: "CAD" })} versé` : ""}
                    </p>
                    <ReviewActions id={r.id} videoStatus={r.videoStatus} hasVideo={r.hasVideo} showOnSite={r.showOnSite} siteAllowed={!!r.siteConsentAt} canValidate={role === "admin"} />
                  </li>
                ))}
              </ul>
            ) : (
              <p style={{ margin: 0, padding: "14px 16px", color: "var(--adm-text-2)" }}>Aucun avis pour l&apos;instant. Les familles le trouvent dans leur espace : Plus › Votre avis.</p>
            )}
          </section>

          {role === "admin" && (
            <section className="mda-card-flush">
              <div className="mda-card-head"><h2 className="mda-h2">Liens et crédit</h2></div>
              <ReviewSettingsForm googleUrl={settings.googleUrl ?? ""} facebookUrl={settings.facebookUrl ?? ""} creditCents={settings.videoCreditCents} />
            </section>
          )}
        </div>
      </div>
    </>
  );
}
