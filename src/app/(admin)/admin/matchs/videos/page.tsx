import { MatchVideosAdmin, type AdminVideoRow, type ArchiveSummary, type PlaceOption } from "@/components/match-videos-admin";
import { requireAdmin } from "@/lib/admin-auth";
import { candidatesOn, listMatchVideos, posterOf, type MatchVideo } from "@/lib/match-videos";
import { durationLabel } from "@/lib/match-videos-core";
import { loadTeamTargets } from "@/lib/mcs-robot-runner";
import { getVeoStatus } from "@/lib/veo-config";
import { archiveLabel } from "@/lib/video-archive";
import { viewsByVideo, viewTotals } from "@/lib/video-views";
import { getVideoViews, viewerNames } from "@/lib/video-views-repo";

export const metadata = { title: "Matchs et pratiques filmés — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const hhmm = (m: number | null) => (m === null ? "" : ` ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`);

/** Les enregistrements Veo « Newval » rangés par le robot : matchs (familles de l'équipe) et pratiques (éducateurs). */
export default async function MatchVideosPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const [list, veo, teams, views, names] = await Promise.all([listMatchVideos(), getVeoStatus(), loadTeamTargets(), getVideoViews(), viewerNames().catch(() => new Map<string, string>())]);
  const seen = viewsByVideo(views);
  const totals = viewTotals(views, new Date());
  const shortDay = (at: string) => new Date(at).toLocaleDateString("fr-CA", { day: "numeric", month: "short", timeZone: "America/Toronto" });
  const row = async (v: MatchVideo & { teamName: string | null }): Promise<AdminVideoRow> => ({
    id: v.id,
    kind: v.kind,
    status: v.status,
    date: v.match_date,
    title: v.title,
    veoTitle: v.veo_title,
    teamName: v.teamName,
    duration: durationLabel(v.duration_s),
    poster: await posterOf(v),
    goals: v.highlights.filter((h) => h.type === "goal").length,
    moments: v.highlights.length,
    published: v.published,
    views: seen.get(v.id)?.count ?? 0,
    viewers: (seen.get(v.id)?.viewers ?? []).map((x) => ({ name: names.get(x.user) ?? "Un parent", count: x.count, last: shortDay(x.last) })),
    reason: v.error,
    veoUrl: v.veo_slug ? `https://app.veo.co/matches/${v.veo_slug}/` : null,
    archive: archiveLabel(v)
  });
  const kept = list.filter((v) => v.archive_status === "fait");
  const archive: ArchiveSummary = {
    kept: kept.length,
    keptGo: `${(kept.reduce((n, v) => n + (v.archive_size ?? 0), 0) / 1e9).toFixed(1).replace(".", ",")} Go`,
    waiting: list.filter((v) => v.archive_status !== "fait" && !v.veo_expired).length,
    blocked: list.find((v) => v.archive_status === "erreur")?.archive_error ?? null
  };
  // Ranger à la main : les activités du même jour d'abord, puis n'importe quelle équipe (match ou pratique).
  const teamOptions: PlaceOption[] = teams
    .filter((t) => t.kind === "match" || t.kind === "pratique")
    .flatMap((t) => (["match", "pratique"] as const).map((kind) => ({ kind, teamId: t.id, mcsEventId: null, activityId: null, teamName: t.name, label: `${t.name} · ${kind === "match" ? "match (familles)" : "pratique (éducateurs)"}` })));
  const toClassify = await Promise.all(
    list
      .filter((v) => v.status === "a-classer")
      .map(async (v) => ({
        v: await row(v),
        options: v.match_date
          ? (await candidatesOn(v.match_date).catch(() => [])).map((c) => ({ kind: c.kind, teamId: c.teamId, mcsEventId: c.mcsEventId, activityId: c.activityId, teamName: c.teamName, label: `Ce jour-là : ${c.teamName} · ${c.kind}${hhmm(c.startMin)}` }))
          : []
      }))
  );
  return (
    <div className="admin-content">
      <div className="admin-section mda" style={{ maxWidth: 1000 }}>
        <header>
          <p className="mda-eyebrow">Caméra Veo, rangé au bon endroit</p>
          <h1 className="mda-h1">Matchs et pratiques filmés</h1>
          <p className="mda-lead">Un match est dans l&apos;espace client des familles de l&apos;équipe (et des joueuses présentes) ; une pratique est dans le portail des éducateurs, sur la page de l&apos;activité. Lecture en 1080p, avec les périodes et les temps forts de Veo.</p>
        </header>
        {list.some((v) => v.status === "erreur") ? (
          <section className="mda-card">
            <h2 className="mda-h2" style={{ marginTop: 0 }}>Effacées chez Veo avant d&apos;être téléchargées</h2>
            <ul className="mda-sub" style={{ margin: 0, paddingLeft: 18 }}>
              {list
                .filter((v) => v.status === "erreur")
                .map((v) => (
                  <li key={v.id}>
                    {v.match_date} · {v.title} : {v.error}
                  </li>
                ))}
            </ul>
          </section>
        ) : null}
        <section className="mda-card" id="vues">
          <h2 className="mda-h2" style={{ marginTop: 0 }}>Combien de fois les parents nous regardent</h2>
          <dl style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 16, margin: "12px 0" }}>
            {([["Vidéos regardées", totals.total], ["Ces 28 derniers jours", totals.last28], ["Parents différents", totals.parents], ["Vidéos vues au moins une fois", totals.videos]] as const).map(([k, n]) => (
              <div key={k}>
                <dt style={{ fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>{k}</dt>
                <dd style={{ margin: 0, fontSize: "1.5rem", fontWeight: 700, color: "var(--adm-text)", fontVariantNumeric: "tabular-nums" }}>{n.toLocaleString("fr-CA")}</dd>
              </div>
            ))}
          </dl>
          <p className="mda-sub" style={{ margin: 0 }}>
            {totals.since ? `Compté depuis le ${shortDay(totals.since)} : matchs et vidéos de progression de l'espace client. ` : ""}Un parent qui rouvre la même vidéo dans la demi-heure compte une seule fois. Tes aperçus ne comptent pas.
          </p>
        </section>
        <MatchVideosAdmin videos={await Promise.all(list.filter((v) => v.status === "pret").map(row))} archive={archive} toClassify={toClassify} teams={teamOptions} veo={veo ? { email: veo.email, updatedAt: veo.updatedAt } : null} />
      </div>
    </div>
  );
}
