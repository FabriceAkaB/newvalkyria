import "./program-budget.css";

import Link from "next/link";

import { PARTS, partSeason, partTitle, type YearPart } from "@/lib/season-title";

/** L'année, puis ses sous-sections : le même menu partout dans le lancement (JP, 27 déc. 2026). `detail` : rester dans le lancement complet. */
export function YearNav({ year, years, active, detail = false }: { year: number; years: number[]; active: YearPart | "annee"; detail?: boolean }) {
  const home = `/admin/lancement/annee/${year}`;
  const link = (p: YearPart) => (detail ? `/admin/lancement/saison?saison=${encodeURIComponent(partSeason(p, year))}` : `${home}/${p}`);
  return (
    <div className="yn">
      <nav className="sy-row" aria-label="Années" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{years.map((y) => <Link key={y} href={`/admin/lancement/annee/${y}`} className={y === year ? "admin-btn-primary" : "admin-btn-ghost"} aria-current={y === year ? "true" : undefined} style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>{y}</Link>)}</nav>
      <nav className="yn-parts" aria-label={`Sections de ${year}`}>
        <Link href={home} aria-current={active === "annee" ? "page" : undefined}>Résumé et ma paie</Link>
        {PARTS.map((p) => <Link key={p} href={link(p)} aria-current={active === p ? "page" : undefined}>{partTitle(p, year)}</Link>)}
      </nav>
    </div>
  );
}
