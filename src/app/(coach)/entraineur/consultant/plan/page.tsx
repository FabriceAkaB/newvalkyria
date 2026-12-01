import Link from "next/link";

import { ConsultantShell, frDay, todayMontreal } from "@/components/consultant-shell";
import { requireConsultant } from "@/lib/coach-auth";
import { listPractices, SEASON } from "@/lib/practices-repo";
import { SEASON_DB_ID } from "@/lib/season-2027-db-map";
import { mondayOf, seasonWeeks } from "@/lib/season-plan";
import { getSeasonThemes } from "@/lib/season-themes-repo";

export const metadata = { title: "Planification de l'année — Espace consultant" };
export const dynamic = "force-dynamic";

/** La planification de l'année, semaine par semaine (lecture seule) : bloc, thème, thèmes par catégorie, tests. */
export default async function ConsultantPlan() {
  const coachId = await requireConsultant();
  const today = todayMontreal();
  const [themes, practices] = await Promise.all([getSeasonThemes(SEASON_DB_ID), listPractices({ from: SEASON.start, to: SEASON.end }).catch(() => [])]);
  const themeOf = new Map(themes.map((t) => [String(t.week_start_date).slice(0, 10), t]));
  const weeks = seasonWeeks(SEASON);
  const months = [...new Set(weeks.map((w) => w.weekStart.slice(0, 7)))];
  const open = weeks.filter((w) => !w.closed);
  return (
    <ConsultantShell coachId={coachId} eyebrow={`Du ${frDay(SEASON.start)} au ${frDay(SEASON.end)}`} title="La planification de l'année" sub={`${open.filter((w) => themeOf.get(w.weekStart)?.theme).length} semaines sur ${open.length} ont leur thème. Le contenu de chaque pratique est dans le calendrier.`}>
      {months.map((m) => (
        <section key={m} className="mda-card-flush">
          <div className="mda-card-head" style={{ gap: 12 }}>
            <h2 className="mda-h2" style={{ textTransform: "capitalize" }}>{frDay(`${m}-01`, { month: "long", year: "numeric" })}</h2>
            <Link href={`/entraineur/consultant/calendrier?mois=${m}`} className="mda-muted">Les pratiques du mois</Link>
          </div>
          <ul className="sp-weeks">
            {weeks.filter((w) => w.weekStart.startsWith(m)).map((w) => {
              const t = themeOf.get(w.weekStart);
              const ps = practices.filter((p) => !p.organization && mondayOf(p.date) === w.weekStart);
              return (
                <li key={w.weekStart} className="sp-week" data-closed={w.closed || undefined} data-current={w.weekStart === mondayOf(today) || undefined} style={w.closed ? undefined : { display: "grid", gap: 4 }}>
                  <span className="mda-muted">Semaine du {frDay(w.weekStart, { day: "numeric", month: "long" })}{w.closed ? "" : ` · ${ps.length} pratique${ps.length > 1 ? "s" : ""}`}</span>
                  {w.closed ? <span>Pas de séance</span> : (
                    <>
                      <strong style={{ color: "var(--adm-text)" }}>{t?.theme ?? (w.weekStart < mondayOf(today) ? "Pas de thème noté" : "Thème à venir")}</strong>
                      {t?.block_label || t?.test_week ? <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{t.block_label ? <span className="mda-pill">{t.block_label}</span> : null}{t.test_week ? <span className="mda-pill" data-tone="accent">Semaine de tests</span> : null}</span> : null}
                      {Object.entries(t?.by_category ?? {}).filter(([, v]) => v).map(([c, v]) => <span key={c} style={{ fontSize: "0.88rem" }}>{c} : {String(v)}</span>)}
                      {t?.notes ? <span style={{ fontSize: "0.88rem", color: "var(--adm-text-2)", whiteSpace: "pre-line" }}>{t.notes}</span> : null}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </ConsultantShell>
  );
}
