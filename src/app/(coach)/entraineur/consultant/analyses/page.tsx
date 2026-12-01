import { ConsultantReviewList } from "@/components/consultant-review-list";
import { ConsultantShell } from "@/components/consultant-shell";
import { requireConsultant } from "@/lib/coach-auth";
import { listReviews } from "@/lib/consultant-repo";

export const metadata = { title: "Mes analyses — Espace consultant" };
export const dynamic = "force-dynamic";

export default async function ConsultantReviewsPage() {
  const coachId = await requireConsultant();
  const reviews = await listReviews({ coachId });
  const n = new Set(reviews.map((r) => r.activityId)).size;
  return (
    <ConsultantShell coachId={coachId} eyebrow="Espace consultant" title={n ? `${n} activité${n > 1 ? "s" : ""} analysée${n > 1 ? "s" : ""}` : "Mes analyses"} sub="Ouvre un match ou une pratique dans le calendrier pour écrire une analyse ou évaluer une joueuse. JP les lit dans son espace Coaching.">
      {n ? <ConsultantReviewList reviews={reviews} href={(id) => `/entraineur/consultant/activites/${id}`} /> : <div className="mda-card"><p style={{ margin: 0 }}>Aucune analyse pour l&apos;instant.</p></div>}
    </ConsultantShell>
  );
}
