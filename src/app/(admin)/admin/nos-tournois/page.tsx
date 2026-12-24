import Link from "next/link";

import { AdminTopbar } from "@/components/admin-topbar";
import { NewHostedTournament } from "@/components/hosted-tournament-admin";
import { requireAdmin } from "@/lib/admin-auth";
import { playing } from "@/lib/hosted-tournament";
import { listHosted } from "@/lib/hosted-tournament-repo";

export const metadata = { title: "Nos tournois — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const day = (iso: string) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "Date à choisir");

/** Les tournois qu'on organise (JP, 24 déc. 2026 : un par mois dès février 2027). */
export default async function Page() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const list = await listHosted();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const next = list.filter((x) => x.t.date >= today).reverse();
  const past = list.filter((x) => x.t.date < today);
  const card = (x: (typeof list)[number]) => (
    <Link key={x.id} href={`/admin/nos-tournois/${x.id}`} className="mda-card" style={{ textDecoration: "none", color: "inherit", display: "grid", gap: 6 }}>
      <strong style={{ color: "var(--adm-text)", fontSize: "1.0625rem" }}>{x.t.name}</strong>
      <span style={{ color: "var(--adm-text-2)", fontSize: "0.875rem" }}>{[day(x.t.date), x.t.place].filter(Boolean).join(" · ")}</span>
      <span style={{ color: "var(--adm-text-2)", fontSize: "0.875rem" }}>{playing(x.t).length} équipes inscrites, {x.t.categories.length} catégories, {x.t.matches.length ? `${x.scored} matchs joués sur ${x.t.matches.length}` : "horaire à faire"}</span>
    </Link>
  );
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16 }}>
          <header>
            <h1 className="mda-h1" style={{ margin: 0 }}>Nos tournois</h1>
            <p className="mda-lead" style={{ margin: "4px 0 0" }}>Inscris les équipes, le site fait l&apos;horaire, les classements et les finales. Rien n&apos;est visible du public tant que tu n&apos;ouvres pas la page des parents.</p>
          </header>
          <NewHostedTournament previous={list.map((x) => ({ id: x.id, name: x.t.name }))} today={today} />
          {next.length ? <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: 12 }}>{next.map(card)}</div> : <p style={{ margin: 0, color: "var(--adm-text-2)" }}>Aucun tournoi à venir.</p>}
          {past.length ? <details><summary style={{ cursor: "pointer", fontWeight: 600, color: "var(--adm-text)" }}>Tournois passés ({past.length})</summary><div style={{ display: "grid", gap: 12, marginTop: 12 }}>{past.map(card)}</div></details> : null}
        </div>
      </div>
    </>
  );
}
