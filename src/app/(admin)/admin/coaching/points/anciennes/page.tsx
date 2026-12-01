import Link from "next/link";

import { AdminTopbar } from "@/components/admin-topbar";
import { requireAdmin } from "@/lib/admin-auth";
import { listConsultantActivities } from "@/lib/consultant-repo";
import { SEASON } from "@/lib/practices-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

export const metadata = { title: "Ajouter des gagnantes — Coaching", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Toutes les pratiques de la saison, de la plus récente à la plus ancienne : ajouter les gagnantes qui manquent. */
export default async function PastWinnersPage() {
  await requireAdmin();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const acts = (await listConsultantActivities(SEASON.start, today)).filter((a) => ["Pratique", "Camp"].includes(a.type)).reverse();
  const { data } = await (getSupabaseAdminClient() as any).from("champion_posts").select("activity_id").limit(5000);
  const count = new Map<string, number>();
  for (const p of (data ?? []) as any[]) count.set(p.activity_id, (count.get(p.activity_id) ?? 0) + 1);
  const months = [...new Set(acts.map((a) => a.date.slice(0, 7)))];
  const missing = acts.filter((a) => !count.get(a.id)).length;
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda">
          <header>
            <p className="mda-eyebrow"><Link href="/admin/coaching/points">Points et récompenses</Link> · gagnantes</p>
            <h1 className="mda-h1">{missing} pratique{missing > 1 ? "s" : ""} sans gagnante</h1>
            <p className="mda-lead">Les points comptent tout de suite. Une ancienne édition se range à sa date dans le fil des familles, sans avis par courriel.</p>
          </header>
          {months.map((m) => (
            <section key={m} className="mda-card-flush">
              <div className="mda-card-head"><h2 className="mda-h2" style={{ textTransform: "capitalize" }}>{new Date(`${m}-01T12:00:00Z`).toLocaleDateString("fr-CA", { month: "long", year: "numeric", timeZone: "UTC" })}</h2></div>
              <ul className="mda-tasks">
                {acts.filter((a) => a.date.startsWith(m)).map((a) => (
                  <li key={a.id} className="mda-task" style={{ alignItems: "center" }}>
                    <div className="mda-task-body">
                      <p className="mda-task-title" style={{ fontWeight: 600 }}>{a.title}</p>
                      <div className="mda-task-meta"><span>{new Date(`${a.date}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}, {a.start.replace(":", " h ")}</span><span>{count.get(a.id) ? `${count.get(a.id)} publication${count.get(a.id)! > 1 ? "s" : ""}` : "Aucune gagnante"}</span></div>
                    </div>
                    <Link href={`/admin/coaching/points/anciennes/${a.id}`} className="admin-btn-ghost" style={{ textDecoration: "none", whiteSpace: "nowrap" }}>{count.get(a.id) ? "Voir" : "Ajouter"}</Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
