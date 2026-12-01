import { MatchBubbles } from "@/components/match-bubbles";
import { getMatchFaces } from "@/lib/match-faces";
import Link from "next/link";

import { ConsultantShell, frDay, frTime, todayMontreal } from "@/components/consultant-shell";
import { requireConsultant } from "@/lib/coach-auth";
import { getCoach } from "@/lib/coaches-repo";
import { getConsultantCalendar, listReviews } from "@/lib/consultant-repo";
import { videosForCoach } from "@/lib/match-videos";
import { SEASON_DB_ID } from "@/lib/season-2027-db-map";
import { getThemeForDate } from "@/lib/season-themes-repo";

export const metadata = { title: "Vue d'ensemble — Espace consultant" };
export const dynamic = "force-dynamic";

const shift = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** « Qu'est-ce que je dois regarder ? » Le thème de la semaine, ce qui s'en vient, les matchs et pratiques à analyser. */
export default async function ConsultantHome() {
  const coachId = await requireConsultant();
  const today = todayMontreal();
  const [coach, items, reviews, theme, videos, faces] = await Promise.all([
    getCoach(coachId),
    getConsultantCalendar(shift(today, -30), shift(today, 10)),
    listReviews({ coachId }),
    getThemeForDate(SEASON_DB_ID, new Date(`${today}T12:00:00`)).catch(() => null),
    videosForCoach({ allPractices: true }).catch(() => []),
    getMatchFaces().catch(() => null)
  ]);
  const reviewed = new Set(reviews.map((r) => r.activityId));
  const coming = items.filter((i) => i.date >= today && i.kind !== "privee").slice(0, 8);
  const pastMatches = items.filter((i) => i.date < today && i.kind === "match" && i.activityId).reverse().slice(0, 6);
  const pastPractices = items.filter((i) => i.date < today && i.kind === "pratique" && i.activityId).reverse().slice(0, 8);
  const row = (i: (typeof items)[number], past: boolean) => {
    const filmed = videos.some((v) => v.date === i.date && v.kind === (i.kind === "match" ? "match" : "pratique"));
    const face = i.kind === "match" ? faces?.byActivity(i.activityId) ?? null : null;
    const body = (
      <>
        {i.kind === "match" ? <MatchBubbles opponent={face?.opponent ?? null} logo={face?.logo} size={36} /> : null}
        <span className="mda-task-body">
          <span className="mda-task-title" style={{ display: "block", fontWeight: 600 }}>{i.label}{face && !i.label.includes(face.opponent ?? "") ? ` contre ${face.opponent}` : ""}</span>
          <span className="mda-task-meta">
            <span>{frDay(i.date)}, {frTime(i.start)}</span>
            <span>{i.kind === "match" ? "Match" : "Pratique"}</span>
            {past && filmed ? <span>Filmé ce jour-là</span> : null}
          </span>
        </span>
        {past && i.activityId ? <span className="mda-pill" data-tone={reviewed.has(i.activityId) ? "good" : undefined}>{reviewed.has(i.activityId) ? "Analysé" : "À analyser"}</span> : null}
      </>
    );
    return (
      <li key={i.key} className="mda-task" style={{ padding: 0 }}>
        {i.activityId ? (
          <Link href={`/entraineur/consultant/activites/${i.activityId}`} style={{ display: "flex", gap: 12, alignItems: "center", flex: 1, padding: "12px 20px", textDecoration: "none", color: "inherit" }}>{body}</Link>
        ) : (
          <span style={{ display: "flex", gap: 12, flex: 1, padding: "12px 20px" }}>{body}</span>
        )}
      </li>
    );
  };
  const block = (title: string, list: typeof items, past: boolean, empty: string) => (
    <section className="mda-card-flush">
      <div className="mda-card-head">
        <h2 className="mda-h2">{title}</h2>
      </div>
      {list.length ? <ul className="mda-tasks">{list.map((i) => row(i, past))}</ul> : <p className="mda-sub" style={{ margin: 0, padding: "0 20px 20px" }}>{empty}</p>}
    </section>
  );
  return (
    <ConsultantShell coachId={coachId} eyebrow="Espace consultant" title={`Bonjour ${coach?.first_name ?? ""}`.trim()} sub="Tu consultes tout le volet technique de l'Académie. La seule chose que tu écris : tes analyses, lues par JP.">
      {theme?.theme ? (
        <section className="mda-card">
          <p className="mda-label" style={{ margin: 0 }}>Le thème de la semaine</p>
          <p className="mda-h2" style={{ margin: "4px 0 0" }}>{theme.theme}</p>
          {theme.notes ? <p className="mda-sub" style={{ whiteSpace: "pre-line" }}>{theme.notes}</p> : null}
          <Link href="/entraineur/consultant/plan">Voir la planification de l&apos;année</Link>
        </section>
      ) : null}
      {block("Les derniers matchs", pastMatches, true, "Aucun match ces 30 derniers jours.")}
      {block("Les dernières pratiques", pastPractices, true, "Aucune pratique ces 30 derniers jours.")}
      {block("Ce qui s'en vient", coming, false, "Rien à l'horaire ces 10 prochains jours.")}
    </ConsultantShell>
  );
}
