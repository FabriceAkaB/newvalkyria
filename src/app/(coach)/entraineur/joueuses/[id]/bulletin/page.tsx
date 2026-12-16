import Link from "next/link";
import { notFound } from "next/navigation";

import { BulletinReport } from "@/components/bulletin-report";
import { CoachBulletinComment } from "@/components/coach-bulletin-comment";
import { CoachBulletinConfirm } from "@/components/coach-bulletin-confirm";
import { getAdminCoachId } from "@/lib/admin-my-practices";
import { bulletinKey, queueNav, type BulletinPeriod } from "@/lib/bulletin-report";
import { getBulletinQueue, getConfirmedBulletins, getHeldBulletins } from "@/lib/bulletin-gate-repo";
import { getBulletinReport } from "@/lib/bulletin-repo";
import { CoachTopbar } from "@/components/coach-topbar";
import { requireCoach } from "@/lib/coach-auth";
import { coachCanSeePlayer } from "@/lib/coach-portal-repo";
import { hasReportHour } from "@/lib/coach-report";
import { getCoach } from "@/lib/coaches-repo";

export const metadata = { title: "Bulletin — Espace Technique" };
export const dynamic = "force-dynamic";

export default async function CoachBulletinPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ bulletin?: string }> }) {
  const sp = await searchParams;
  const period = sp.bulletin === "mi-saison" || sp.bulletin === "fin-saison" ? sp.bulletin : null;
  const coachId = await requireCoach({ consultant: true });
  const { id } = await params;
  if (!(await coachCanSeePlayer(coachId, id))) notFound();

  const [coach, data] = await Promise.all([getCoach(coachId), getBulletinReport(id, { period, audience: "equipe" })]);
  if (!data) notFound();
  // JP seulement : un bulletin retenu se confirme un par un (JP, 15 déc. 2026).
  const isJp = coachId === (await getAdminCoachId().catch(() => null));
  const held: BulletinPeriod[] = isJp ? await getHeldBulletins().catch(() => []) : [];
  const confirmedSet = isJp ? await getConfirmedBulletins().catch(() => new Set<string>()) : new Set<string>();
  const showConfirm = isJp && held.includes(data.range.period) && !data.range.provisional;
  // La file de JP : combien sont confirmés, et la suivante à relire (sans celles qui n'ont pas de bulletin à remettre).
  const nav = showConfirm ? await getBulletinQueue(data.range.period).then((q) => queueNav(q, id)).catch(() => null) : null;

  return (
    <>
      <CoachTopbar coachName={coach ? `${coach.first_name} ${coach.last_name}` : "Entraîneur"} />
      <div className="admin-content">
        <div className="admin-section">
          <Link href={`/entraineur/joueuses/${id}`} className="admin-btn-ghost" style={{ textDecoration: "none", display: "inline-block", marginBottom: "1rem" }}>
            ← Dossier de la joueuse
          </Link>
          {showConfirm ? (
            <CoachBulletinConfirm
              key={`c-${data.range.period}`}
              registrationId={id}
              period={data.range.period}
              firstName={data.player.firstName}
              confirmed={confirmedSet.has(bulletinKey(id, data.range.period))}
              ready={data.readiness.ready}
              nav={nav}
            />
          ) : null}
          {/* Les assistants lisent le bulletin ; seuls les coachs qui remplissent les rapports écrivent le mot pour la famille. */}
          {hasReportHour(coach?.role) ? (
            <CoachBulletinComment
              key={data.range.period}
              registrationId={id}
              period={data.range.period}
              firstName={data.player.firstName}
              initial={data.familyComments.find((c) => c.coachId === coachId)?.text ?? ""}
            />
          ) : null}
          <BulletinReport data={data} periodHref={(p) => `/entraineur/joueuses/${id}/bulletin?bulletin=${p}`} />
        </div>
      </div>
    </>
  );
}
