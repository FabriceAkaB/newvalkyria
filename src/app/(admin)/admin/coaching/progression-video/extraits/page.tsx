import { AdminTopbar } from "@/components/admin-topbar";
import { ClipCutter } from "@/components/clip-cutter";
import { requireAdmin } from "@/lib/admin-auth";
import { getBeforeAfterCycle, getProgressBoard } from "@/lib/progress-videos-repo";

export const metadata = { title: "Extraits des vidéos 360 — Coaching", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Extraits des vidéos 360 (JP, 16 déc. 2026) : la vidéo de groupe reste sur l'appareil ; on coupe pour chaque fille un
 *  extrait recadré sur elle (fille choisie à la main, suivie du doigt, aucune reconnaissance faciale) et seul l'extrait
 *  va dans sa fiche vidéo. Plan complet : docs/strategie/videos-360-joueuses.md. */
export default async function ClipCutterPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const [{ rows }, cycle] = await Promise.all([getProgressBoard({ withPhotos: true }), getBeforeAfterCycle()]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda">
          <header>
            <p className="mda-eyebrow">Espace coaching · progression en vidéo</p>
            <h1 className="mda-h1">Extraits des vidéos 360</h1>
            <p className="mda-lead">Une seule vidéo pour tout le groupe, un extrait par fille : tu la choisis dans la liste, tu la touches dans l&apos;image et tu la suis du doigt. Aucune reconnaissance du visage. L&apos;extrait va dans sa fiche vidéo, à l&apos;interne ; la famille ne voit que les vidéos d&apos;étape.</p>
          </header>
          <ClipCutter endpoint="/api/admin/coaching/progression-video" girls={rows.map((r) => ({ registrationId: r.registrationId, name: r.name, group: r.group, photoUrl: r.photoUrl ?? null }))} gestures={cycle.gestures.filter(Boolean)} today={today} />
        </div>
      </div>
    </>
  );
}
