import Link from "next/link";

import { reviewScore } from "@/lib/consultant-core";
import type { ReviewWithContext } from "@/lib/consultant-repo";
import { POSITION_LABELS } from "@/lib/match-evaluation";

/** Les analyses du consultant, activité par activité (son espace et l'admin). */
export function ConsultantReviewList({ reviews, href, author = false }: { reviews: ReviewWithContext[]; href: (activityId: string, isMatch: boolean) => string; author?: boolean }) {
  const ids = [...new Set(reviews.map((r) => r.activityId))];
  const line = (label: string, text: string | null, color: string) => (text ? <p style={{ margin: 0, whiteSpace: "pre-line", color: "var(--adm-text)" }}><strong style={{ color }}>{label} :</strong> {text}</p> : null);
  return (
    <>
      {ids.map((id) => {
        const list = reviews.filter((r) => r.activityId === id).sort((a, b) => Number(Boolean(a.registrationId)) - Number(Boolean(b.registrationId)) || (a.playerName ?? "").localeCompare(b.playerName ?? "", "fr"));
        const a = list[0].activity;
        return (
          <section key={id} className="mda-card" style={{ display: "grid", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div>
                <h2 className="mda-h2" style={{ margin: 0 }}>{a.title}</h2>
                <p className="mda-sub" style={{ margin: 0 }}>{a.date ? new Date(`${a.date}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }) : ""}{author ? ` · ${[...new Set(list.map((r) => r.author))].join(", ")}` : ""}</p>
              </div>
              <Link href={href(id, a.isMatch)} className="admin-btn-ghost" style={{ textDecoration: "none", alignSelf: "start" }}>{a.isMatch ? "Voir le match" : "Voir la pratique"}</Link>
            </div>
            {list.map((r) => {
              const score = reviewScore(r);
              return (
                <div key={r.id} style={{ display: "grid", gap: 4, borderTop: "1px solid var(--adm-line)", paddingTop: 10 }}>
                  <strong style={{ color: "var(--adm-text)" }}>{r.playerName ?? "Toute l'équipe"}{score !== null ? ` · ${score.toLocaleString("fr-CA")}/10` : ""}{r.positionCode ? ` · ${POSITION_LABELS[r.positionCode] ?? r.positionCode}` : ""}</strong>
                  {line(r.registrationId ? "Points forts" : "Ce qui va bien", r.strengths, "var(--adm-good)")}
                  {line(r.registrationId ? "À travailler" : "À améliorer", r.toImprove, "var(--adm-warn)")}
                  {line(r.registrationId ? "Observation" : "Proposition", r.comment, "var(--adm-text-2)")}
                </div>
              );
            })}
          </section>
        );
      })}
    </>
  );
}
