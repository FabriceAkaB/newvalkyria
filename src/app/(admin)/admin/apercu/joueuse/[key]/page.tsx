import Link from "next/link";
import { notFound } from "next/navigation";

import { AdminTopbar } from "@/components/admin-topbar";
import { requireAdmin } from "@/lib/admin-auth";
import { getGirlAccessDetail } from "@/lib/family-access-admin";
import { fmtDay, fmtHours, fmtTime } from "@/lib/family-schedule-core";

export const metadata = { title: "Ce que la famille voit — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** « Qu'est-ce que cette famille voit, et pourquoi ? » Calculé par les mêmes fonctions que l'espace famille. */
export default async function GirlAccessPage({ params }: { params: Promise<{ key: string }> }) {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const d = await getGirlAccessDetail(decodeURIComponent((await params).key));
  if (!d) notFound();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const btn = { textDecoration: "none", whiteSpace: "nowrap" as const };
  const past = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", timeZone: "UTC" }) : "Date inconnue");
  const line = (key: string, title: string, because: string | null) => (
    <li key={key} className="mda-task">
      <div className="mda-task-body">
        <p className="mda-task-title">{title}</p>
        {because ? <div className="mda-task-meta"><span>{because}</span></div> : null}
      </div>
    </li>
  );
  const empty = (text: string) => <p className="admin-empty-text" style={{ padding: "0 20px 20px", margin: 0 }}>{text}</p>;
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda">
          <header>
            <p className="mda-eyebrow"><Link href="/admin/apercu">Espaces des familles</Link></p>
            <h1 className="mda-h1">{d.row.firstName} {d.row.lastName}</h1>
            <p className="mda-lead">
              {d.row.teams.length ? `Joue avec ${d.row.teams.join(", ")}.` : "Dans aucune équipe de matchs."} Sa famille voit {d.row.upcoming} match{d.row.upcoming > 1 ? "s" : ""} à venir et {d.row.videos} match{d.row.videos > 1 ? "s" : ""} filmé{d.row.videos > 1 ? "s" : ""}.
            </p>
          </header>
          {d.row.alert ? <p style={{ margin: 0, color: "var(--adm-warn)" }}>{d.row.alert}.</p> : null}

          <section className="mda-card-flush">
            <div className="mda-card-head"><h2 className="mda-h2">Son compte</h2></div>
            {d.row.accounts.length ? (
              <ul className="mda-tasks">
                {d.row.accounts.map((a) => (
                  <li key={a.userId} className="mda-task" style={{ alignItems: "center", flexWrap: "wrap" }}>
                    <div className="mda-task-body" style={{ flexBasis: 220 }}>
                      <p className="mda-task-title" style={{ overflowWrap: "anywhere" }}>{a.email}</p>
                      <div className="mda-task-meta"><span>{a.verified ? "Courriel confirmé : voit tout ce qui suit" : "Courriel pas confirmé : ne voit aucun match ni vidéo"}</span></div>
                    </div>
                    <a href={`/api/admin/apercu/famille/${a.userId}`} className="admin-btn-primary" style={btn}>Ouvrir son espace →</a>
                  </li>
                ))}
              </ul>
            ) : (
              empty(`Aucun compte au courriel de l'inscription (${d.emails.join(", ") || "aucun courriel"}). Voici ce que la famille verrait en le créant.`)
            )}
          </section>

          <section className="mda-card-flush">
            <div className="mda-card-head"><h2 className="mda-h2">Ses équipes dans MonClubSportif</h2></div>
            {d.memberships.length ? (
              <ul className="mda-tasks">
                {d.memberships.map((m) => (
                  <li key={m.teamName} className="mda-task" style={{ alignItems: "center" }}>
                    <div className="mda-task-body">
                      <p className="mda-task-title">{m.teamName}</p>
                      <div className="mda-task-meta"><span>{m.section === "joueuse" ? "Joueuse" : "Remplaçante : voit seulement les activités où elle est assignée"}</span><span>{m.assigned} activité{m.assigned > 1 ? "s" : ""} assignée{m.assigned > 1 ? "s" : ""}</span></div>
                    </div>
                    {m.mcsUrl ? <a href={m.mcsUrl} target="_blank" rel="noopener noreferrer" className="admin-btn-ghost" style={btn}>Voir l&apos;équipe</a> : null}
                  </li>
                ))}
              </ul>
            ) : (
              empty("Aucune : elle ne voit que son groupe de pratique payé, jamais un match.")
            )}
          </section>

          <section className="mda-card-flush">
            <div className="mda-card-head"><h2 className="mda-h2">Ses matchs (joués, et à venir avec adversaire confirmé)</h2><Link href="/admin/matchs/resultats" className="mda-muted">Nos matchs →</Link></div>
            {d.played.length ? <ul className="mda-tasks">{d.played.map((m, i) => line(`m${i}`, [m.upcoming ? "À venir" : m.filmed ? "Joué, filmé" : "Joué, pas filmé", m.upcoming ? fmtDay(m.date, today) : past(m.date), fmtTime(m.start), `${m.teamName}${m.opponent ? ` contre ${m.opponent}` : ""}`].filter(Boolean).join(" · "), m.because))}</ul> : empty("Aucun match.")}
          </section>

          <section className="mda-card-flush">
            <div className="mda-card-head"><h2 className="mda-h2">Ses matchs filmés</h2><Link href="/admin/matchs/videos" className="mda-muted">Toutes les vidéos →</Link></div>
            {d.videos.length ? <ul className="mda-tasks">{d.videos.map((v, i) => line(`v${i}`, `${past(v.date)} · ${v.title}`, v.because))}</ul> : empty("Aucun match filmé.")}
            {d.hiddenVideos.length ? <p className="mda-sub" style={{ margin: 0, padding: "12px 20px 16px" }}>Cachés, pas à elle : {d.hiddenVideos.map((v) => `${past(v.date)} ${v.title.replace(" — match", "")}`).join(" ; ")}.</p> : null}
          </section>

          <section className="mda-card-flush">
            <div className="mda-card-head"><h2 className="mda-h2">Ses pratiques des 14 prochains jours</h2></div>
            {d.schedule?.practices.length ? <ul className="mda-tasks">{d.schedule.practices.map((p, i) => line(`p${i}`, [fmtDay(p.date, today), fmtHours(p.start, p.end)].filter(Boolean).join(" · "), [p.group, p.title].filter(Boolean).join(" · ")))}</ul> : empty("Aucune pratique prévue.")}
          </section>
        </div>
      </div>
    </>
  );
}
