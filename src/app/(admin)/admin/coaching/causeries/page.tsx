import { AdminTopbar } from "@/components/admin-topbar";
import { GroupTalkHistory } from "@/components/group-talk-history";
import { requireAdmin } from "@/lib/admin-auth";
import { CAUSERIE_MINUTES } from "@/lib/coach-guide";
import { getTalkHistory, talkKeys } from "@/lib/group-talk-repo";

export const metadata = { title: "Causeries — Coaching", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Causeries de groupe enregistrées sur la borne (JP, 29 nov. 2026) : le rapport de chaque discussion de fin de
 *  pratique (qui a proposé quoi, ce qu'on améliore et pourquoi, les suites), groupe par groupe. */
export default async function GroupTalksPage({ searchParams }: { searchParams: Promise<{ groupe?: string }> }) {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const group = (await searchParams).groupe?.trim() || null;
  const { talks, groups } = await getTalkHistory({ group });
  const keys = talkKeys();
  const toReview = talks.filter((t) => t.status === "pret" && t.report?.decisions.some((_, i) => !t.retained.includes(i))).length;
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda">
          <header>
            <p className="mda-eyebrow">Espace coaching · à la fin de la pratique</p>
            <h1 className="mda-h1">{talks.length ? `${talks.length} causerie${talks.length > 1 ? "s" : ""}${group ? ` · ${group}` : ""}` : "Causeries de groupe"}</h1>
            <p className="mda-lead">
              Sur la borne iPad, onglet « Causerie » : l&apos;éducateur appuie sur « Commencer la causerie », touche le prénom de la fille qui parle, puis « Finir ». Tout reste sur l&apos;iPad sans réseau et part tout seul ensuite. Ici, le rapport de chaque causerie ({CAUSERIE_MINUTES} minutes aux 2 semaines avec JP, ou quand l&apos;éducateur le veut) : les idées des filles, ce qu&apos;elles aimeraient améliorer et pourquoi, les décisions. « Retenir » met une suite dans tes tâches. L&apos;audio est effacé dès que le rapport est fait.
              {toReview ? ` ${toReview} causerie${toReview > 1 ? "s ont" : " a"} des suites pas encore retenues.` : ""}
            </p>
          </header>
          {!keys.transcription || !keys.report ? (
            <div className="admin-stat-card" style={{ borderLeft: "3px solid var(--adm-warn)" }}>
              <p style={{ margin: 0, color: "var(--adm-text)", fontWeight: 600 }}>
                {!keys.transcription ? "Transcription de l'audio pas encore branchée" : "Rapport par l'assistant pas encore branché"}
              </p>
              <p style={{ margin: "4px 0 0", color: "var(--adm-text-2)" }}>
                {!keys.transcription
                  ? "Le rapport se fait avec le texte en direct de l'iPad quand il marche ; sans réseau au terrain, l'audio attend la clé OPENAI_API_KEY dans Vercel (tâche dans Ma journée). "
                  : ""}
                {!keys.report ? "Sans la clé ANTHROPIC_API_KEY, le rapport est simple : les phrases des filles, et chaque demande de changement devient une suite que tu retiens ou non." : ""}
              </p>
            </div>
          ) : null}
          <GroupTalkHistory action="/admin/coaching/causeries" talks={talks} groups={groups} group={group} admin activityHref={(id) => `/admin/entraineurs/activites/${id}`} />
        </div>
      </div>
    </>
  );
}
