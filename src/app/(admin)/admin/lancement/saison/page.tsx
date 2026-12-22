import Link from "next/link";

import { SeasonLaunch } from "@/components/season-launch";
import { requireAdmin } from "@/lib/admin-auth";
import { switchBlocker } from "@/lib/season-launch";
import { getLaunchView } from "@/lib/season-launch-repo";
import { getBoxConcepts, getChristmasBoxUrl } from "@/lib/sponsor-uniforms";
import { getQuizFacts } from "@/lib/trial-quiz-repo";

export const metadata = { title: "Prochaine saison — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const day = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : null);

/** Lancement de la prochaine saison (JP, 21 déc. 2026) : programmes, trousse, chandail, livraison, expérience, rabais,
 *  pub, matériel, charges et résultat au même endroit ; on valide, on crée la saison, puis on archive l'ancienne. */
export default async function SeasonLaunchPage({ searchParams }: { searchParams: Promise<{ saison?: string }> }) {
  await requireAdmin({ roles: ["admin"] });
  const { saison } = await searchParams;
  const [view, boxConcepts, christmasBoxUrl, quizFacts] = await Promise.all([getLaunchView(saison), getBoxConcepts(), getChristmasBoxUrl(), getQuizFacts().catch((e) => (console.error("paris de la saison", e), null))]);
  const opens = day(view.data.opensOn);
  const days = view.data.opensOn ? Math.round((Date.parse(view.data.opensOn) - Date.parse(view.today)) / 86_400_000) : null;
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <header>
          <p className="mda-eyebrow">
            {opens ? `Inscriptions le ${opens}${days !== null && days > 0 ? `, dans ${days} jours` : ""}` : "Date d'ouverture à choisir"}
          </p>
          <h1 className="mda-h1">Lancement {view.season}</h1>
          <p className="mda-lead">Ouvre chaque section, remplis ce qui manque, valide. Quand tout est vert, tu crées la saison d&apos;un clic.</p>
          <nav aria-label="Saisons" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
            {view.seasons.map((s) => (
              <Link key={s} href={`/admin/lancement/saison?saison=${encodeURIComponent(s)}`} aria-current={s === view.season ? "page" : undefined} className={s === view.season ? "admin-btn-primary" : "admin-btn-ghost"} style={{ minHeight: 40, display: "inline-flex", alignItems: "center" }}>
                {s}
              </Link>
            ))}
          </nav>
        </header>
        <SeasonLaunch key={view.season} view={view} blocker={switchBlocker(view)} boxConcepts={boxConcepts} christmasBoxUrl={christmasBoxUrl} quizFacts={quizFacts} />
      </div>
    </div>
  );
}
