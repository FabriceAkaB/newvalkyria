import { CoachChangePasswordForm } from "@/components/coach-password-forms";
import { ConsultantShell } from "@/components/consultant-shell";
import { requireConsultant } from "@/lib/coach-auth";

export const metadata = { title: "Mon mot de passe — Espace consultant" };
export const dynamic = "force-dynamic";

export default async function ConsultantAccountPage() {
  const coachId = await requireConsultant();
  return (
    <ConsultantShell coachId={coachId} eyebrow="Espace consultant" title="Mon mot de passe" wide={false}>
      <section className="mda-card"><CoachChangePasswordForm /></section>
    </ConsultantShell>
  );
}
