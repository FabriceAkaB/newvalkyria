import { ClipCutter } from "@/components/clip-cutter";
import { CoachTopbar } from "@/components/coach-topbar";
import { requireCoach } from "@/lib/coach-auth";
import { getCoach } from "@/lib/coaches-repo";
import { getBeforeAfterCycle, getProgressBoard } from "@/lib/progress-videos-repo";

export const metadata = { title: "Extraits des vidéos 360 — Espace Technique" };
export const dynamic = "force-dynamic";

/** Le vidéaste coupe, dans la vidéo 360 de la pratique, un extrait par fille (choisie à la main, suivie du doigt). */
export default async function CoachClipCutterPage() {
  const coachId = await requireCoach();
  const coach = await getCoach(coachId);
  const allowed = Boolean(coach?.is_videographer);
  const data = allowed ? await Promise.all([getProgressBoard({ withPhotos: true }), getBeforeAfterCycle()]) : null;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  return (
    <>
      <CoachTopbar coachName={coach ? `${coach.first_name} ${coach.last_name}` : "Entraîneur"} />
      <div className="admin-content">
        <div className="admin-section coach-page coach-page--wide">
          <p className="coach-eyebrow"><a href="/entraineur/videos-joueuses">Vidéos des joueuses</a> · extraits des vidéos 360</p>
          {!data ? (
            <>
              <h1 className="coach-title coach-title--xl">Réservé au vidéaste</h1>
              <p className="coach-sub">Cette page sert à couper les vidéos 360 en extraits pour chaque joueuse. Demande à JP si tu dois y avoir accès.</p>
            </>
          ) : (
            <>
              <h1 className="coach-title coach-title--xl">Extraits des vidéos 360</h1>
              <p className="coach-sub">Ouvre l&apos;export à plat de la caméra 360 (il reste sur ton appareil). Pour chaque fille : choisis-la dans la liste, touche-la dans l&apos;image, place le début et la fin, puis coupe. Suis-la du doigt pendant l&apos;enregistrement.</p>
              <div style={{ marginTop: 16 }}>
                <ClipCutter endpoint="/api/coach/progression-video" girls={data[0].rows.map((r) => ({ registrationId: r.registrationId, name: r.name, group: r.group, photoUrl: r.photoUrl ?? null }))} gestures={data[1].gestures.filter(Boolean)} today={today} />
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
