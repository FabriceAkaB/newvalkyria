import Link from "next/link";

import { BonusPlanBody } from "@/components/bonus-plan-body";
import { LaunchFiles } from "@/components/launch-files";
import { SeasonLaunch } from "@/components/season-launch";
import { requireAdmin } from "@/lib/admin-auth";
import { getBonusBoard, getBonusPlan } from "@/lib/coach-bonus-repo";
import { dollars } from "@/lib/launch-calculator";
import { getFunding } from "@/lib/follow-ups-repo";
import { getLaunchFiles } from "@/lib/launch-files-repo";
import { switchBlocker } from "@/lib/season-launch";
import { getLaunchView } from "@/lib/season-launch-repo";
import { getBoxConcepts, getChristmasBoxUrl } from "@/lib/sponsor-uniforms";
import { computeTrip } from "@/lib/trip-plan";
import { getTrip } from "@/lib/trip-plan-repo";
import { getQuizFacts } from "@/lib/trial-quiz-repo";

export const metadata = { title: "Prochaine saison — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const day = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : null);

/** Lancement de la prochaine saison (JP, 21 déc. 2026) : programmes, trousse, chandail, livraison, expérience, rabais,
 *  pub, matériel, charges et résultat au même endroit ; on valide, on crée la saison, puis on archive l'ancienne. */
export default async function SeasonLaunchPage({ searchParams }: { searchParams: Promise<{ saison?: string }> }) {
  await requireAdmin({ roles: ["admin"] });
  const { saison } = await searchParams;
  const missing = (what: string) => (e: unknown) => (console.error(what, e), null);
  const [trip, plan, board] = [getTrip().catch(missing("voyage")), getBonusPlan().catch(missing("plan de bonus")), getBonusBoard().catch(missing("bonus"))];
  const [view, boxConcepts, christmasBoxUrl, quizFacts] = await Promise.all([getLaunchView(saison), getBoxConcepts(), getChristmasBoxUrl(), getQuizFacts().catch((e) => (console.error("paris de la saison", e), null))]);
  const [files, funding] = await Promise.all([getLaunchFiles(view.season), getFunding().catch(missing("financement"))]);
  const [travel, bonus, coaches] = await Promise.all([trip, plan, board]);
  const cost = travel ? computeTrip(travel.plan) : null;
  const card: React.CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, minHeight: 48, cursor: "pointer" };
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
        <SeasonLaunch key={view.season} view={view} blocker={switchBlocker(view)} boxConcepts={boxConcepts} christmasBoxUrl={christmasBoxUrl} quizFacts={quizFacts} together={
          <>
            <details id="fichiers" className="mda-card" style={{ margin: 0 }}>
              <summary style={card}>
                <strong>Les fichiers de la saison</strong>
                <span>{files.length} fichier{files.length > 1 ? "s" : ""}</span>
              </summary>
              <LaunchFiles season={view.season} files={files} />
            </details>
            {travel && cost ? (
              <Link id="voyage" href="/admin/lancement/voyage" className="mda-card" style={{ ...card, margin: 0, color: "var(--adm-text)" }}>
                <span>
                  <strong>{travel.plan.title}</strong>
                  <small style={{ display: "block" }}>{cost.girls} filles, {travel.plan.tournaments.length} tournois pour le payer{funding ? `, ${dollars(funding.trip.raisedCents)} ramassés` : ""}. Argent des familles : hors du résultat de la saison.</small>
                </span>
                <span style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                  <b>{dollars(cost.parentCents)}</b>
                  <small style={{ display: "block" }}>par parent</small>
                </span>
              </Link>
            ) : null}
            {bonus && coaches && bonus.season === view.season ? (
              <details id="bonus-coachs" className="mda-card" style={{ margin: 0 }}>
                <summary style={card}>
                  <strong>Bonus des coachs</strong>
                  <span>{bonus.approvedAt ? "Approuvé" : "À approuver"}</span>
                </summary>
                <BonusPlanBody plan={bonus} board={coaches} />
              </details>
            ) : null}
          </>
        } />
      </div>
    </div>
  );
}
