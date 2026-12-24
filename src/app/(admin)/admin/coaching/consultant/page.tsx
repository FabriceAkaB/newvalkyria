import { AdminTopbar } from "@/components/admin-topbar";
import { ConsultantReviewList } from "@/components/consultant-review-list";
import { InviteConsultant } from "@/components/consultant-invite";
import { requireAdmin } from "@/lib/admin-auth";
import { getConsultants } from "@/lib/coaches-repo";
import { listReviews } from "@/lib/consultant-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

export const metadata = { title: "Consultant — Coaching", robots: "noindex" };
export const dynamic = "force-dynamic";

/** « Que dit notre consultant de nos matchs, de nos pratiques et de nos joueuses ? » */
export default async function ConsultantAdminPage() {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const [consultants, reviews, { data: pw }] = await Promise.all([getConsultants(), listReviews(), (getSupabaseAdminClient() as any).from("coaches").select("id, password_hash").eq("status", "consultant")]);
  const activated = new Set(((pw ?? []) as any[]).filter((c) => c.password_hash).map((c) => c.id));
  const n = new Set(reviews.map((r) => r.activityId)).size;
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda">
          <header>
            <p className="mda-eyebrow">Espace coaching · consultant</p>
            <h1 className="mda-h1">{n ? `${n} activité${n > 1 ? "s" : ""} analysée${n > 1 ? "s" : ""}` : "Aucune analyse pour l'instant"}</h1>
            <p className="mda-lead">Le consultant voit tout le volet technique sans rien modifier. Ses analyses sont ici, à part : elles ne comptent pas dans les bulletins, les moyennes ni les rapports, et les éducateurs ne les voient pas.</p>
          </header>
          <section className="mda-card-flush">
            <ul className="mda-tasks">
              {consultants.map((c) => (
                <li key={c.id} className="mda-task" style={{ alignItems: "center", flexWrap: "wrap" }}>
                  <div className="mda-task-body" style={{ flexBasis: 220 }}>
                    <p className="mda-task-title" style={{ fontWeight: 600 }}>{c.first_name} {c.last_name}</p>
                    <div className="mda-task-meta"><span>{c.email}</span><span>{activated.has(c.id) ? "Compte activé" : "N'a pas encore créé son mot de passe"}</span></div>
                  </div>
                  {role === "admin" ? <a href={`/api/admin/apercu/coach/${c.id}`} className="admin-btn-ghost" style={{ textDecoration: "none" }}>Voir son espace</a> : null}
                  <InviteConsultant id={c.id} again={activated.has(c.id)} />
                </li>
              ))}
            </ul>
          </section>
          <ConsultantReviewList reviews={reviews} author href={(id, isMatch) => (isMatch ? `/admin/matchs/resultats/${id}` : `/admin/entraineurs/activites/${id}`)} />
        </div>
      </div>
    </>
  );
}
