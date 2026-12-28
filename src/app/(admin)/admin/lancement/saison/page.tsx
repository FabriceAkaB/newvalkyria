import Link from "next/link";
import { redirect } from "next/navigation";

import { AgePyramid } from "@/components/age-pyramid";
import { BonusPlanBody } from "@/components/bonus-plan-body";
import { Suspense } from "react";

import { PlanFieldsEmbed, PlanWeekEmbed } from "@/components/launch-plan-embed";
import { LaunchPlanPay } from "@/components/launch-plan-pay";
import { LaunchYearLink } from "@/components/launch-year-link";
import { getAgeCounts } from "@/lib/age-pyramid-repo";
import { LaunchTrip } from "@/components/launch-trip";
import { LaunchFiles } from "@/components/launch-files";
import { SeasonLaunch } from "@/components/season-launch";
import { YearNav } from "@/components/year-nav";
import { getAttentionsView } from "@/lib/attentions-repo";
import { requireAdmin } from "@/lib/admin-auth";
import { getBonusBoard, getBonusPlan } from "@/lib/coach-bonus-repo";
import { getFunding } from "@/lib/follow-ups-repo";
import { launchYears } from "@/lib/pay-by-year";
import { partOf } from "@/lib/season-title";
import { getSponsorCare } from "@/lib/sponsor-care-repo";
import { getSatisfaction } from "@/lib/launch-glance-repo";
import { getLaunchFiles } from "@/lib/launch-files-repo";
import { switchBlocker } from "@/lib/season-launch";
import { getLaunchView } from "@/lib/season-launch-repo";
import { getBoxConcepts, getChristmasBoxUrl } from "@/lib/sponsor-uniforms";
import { computeTrip } from "@/lib/trip-plan";
import { getTrip } from "@/lib/trip-plan-repo";
import { getQuizFacts } from "@/lib/trial-quiz-repo";
import { gateOf } from "@/lib/venue-launch";
import { getMethod, listBooks } from "@/lib/venue-launch-repo";

export const metadata = { title: "Prochaine saison — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const day = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).replace(/^1 /, "1er ") : null);

/** Lancement de la prochaine saison (JP, 21 déc. 2026) : programmes, trousse, chandail, livraison, expérience, rabais,
 *  pub, matériel, charges et résultat au même endroit ; on valide, on crée la saison, puis on archive l'ancienne. */
export default async function SeasonLaunchPage({ searchParams }: { searchParams: Promise<{ saison?: string }> }) {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const { saison } = await searchParams;
  // Christine voit la même saison par le rapport, qui ne lui envoie ni salaire, ni paie, ni banque, ni résultat (JP, 26 déc. 2026).
  if (role !== "admin") redirect(`/admin/lancement/saison/rapport${saison ? `?saison=${encodeURIComponent(saison)}` : ""}`);
  const missing = (what: string) => (e: unknown) => (console.error(what, e), null);
  const agesRead = getAgeCounts().catch(missing("années de naissance"));
  const [trip, plan, board] = [getTrip().catch(missing("voyage")), getBonusPlan().catch(missing("plan de bonus")), getBonusBoard().catch(missing("bonus"))];
  const [view, boxConcepts, christmasBoxUrl, quizFacts] = await Promise.all([getLaunchView(saison, true, true), getBoxConcepts(), getChristmasBoxUrl(), getQuizFacts().catch((e) => (console.error("paris de la saison", e), null))]);
  const [files, funding] = await Promise.all([getLaunchFiles(view.season), getFunding().catch(missing("financement"))]);
  const [travel, bonus, coaches, ages] = await Promise.all([trip, plan, board, agesRead]);
  const [attentions, satisfaction, sponsors, books, method] = await Promise.all([getAttentionsView().catch(missing("petites attentions")), getSatisfaction().catch(missing("satisfaction")), getSponsorCare().catch(missing("commanditaires")), listBooks().catch(missing("livres de lancement")), getMethod().catch(missing("méthode"))]);
  const opening = books && method ? books.filter((b) => b.state === "prepare").map((b) => ({ id: b.id, name: b.name, gate: gateOf(b, method) })) : null;
  const cost = travel ? computeTrip(travel.plan) : null;
  const card: React.CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, minHeight: 48, cursor: "pointer" };
  const here = partOf(view.season);
  const years = launchYears(view.today);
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
          <p className="mda-lead">Ce que la saison rapporte, ce que tu te paies, et chaque section à remplir.</p>
          {/* L'année d'abord, puis ses saisons (JP, 27 déc. 2026) ; une autre période garde les boutons simples. */}
          {here && years.includes(here.year) ? <YearNav year={here.year} years={years} active={here.part} detail /> : (
            <nav aria-label="Saisons" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
              {view.seasons.map((s) => (
                <Link key={s} href={`/admin/lancement/saison?saison=${encodeURIComponent(s)}`} aria-current={s === view.season ? "page" : undefined} className={s === view.season ? "admin-btn-primary" : "admin-btn-ghost"} style={{ minHeight: 40, display: "inline-flex", alignItems: "center" }}>
                  {s}
                </Link>
              ))}
            </nav>
          )}
        </header>
        {/* La priorité de la saison (JP, 24 déc. 2026) : ouvrir des lieux, et garder la trace de comment on l'a fait. */}
        <Link href="/admin/methode-lieux" className="mda-card" style={{ ...card, margin: 0, color: "var(--adm-text)", textDecoration: "none" }}>
          <span>
            <strong>Ouvrir des lieux</strong>
            <br />
            <span className="mda-muted">{opening === null ? "Les livres de lancement ne répondent pas en ce moment." : opening.length ? opening.map((o) => `${o.name} : ${o.gate.title.toLowerCase()}`).join(" · ") : "Aucun lieu en préparation. Crée le premier livre de lancement."}</span>
          </span>
          <span style={{ color: "var(--adm-accent)", whiteSpace: "nowrap" }}>Ouvrir</span>
        </Link>
        <LaunchYearLink />
        <details id="pyramide" className="mda-card" style={{ margin: 0 }} open>
          <summary style={card}>
            <strong>Effectifs et pyramide d&apos;âges · relève 2018–2019</strong>
            <span>Objectif 40–50 filles</span>
          </summary>
          <div className="pm"><AgePyramid now={ages} /></div>
        </details>
        <SeasonLaunch key={view.season} view={view} blocker={switchBlocker(view)} boxConcepts={boxConcepts} christmasBoxUrl={christmasBoxUrl} quizFacts={quizFacts}
          files={
            <details id="fichiers" className="mda-card" style={{ margin: 0 }}>
              <summary style={card}>
                <strong>Les fichiers de la saison</strong>
                <span>{files.length} fichier{files.length > 1 ? "s" : ""}</span>
              </summary>
              <LaunchFiles season={view.season} files={files} />
            </details>
          }
          pyramid={<div className="pm"><AgePyramid now={ages} summary /></div>}
          voyage={travel && cost ? <LaunchTrip title={travel.plan.title} cost={cost} funding={funding} startsOn={view.data.startsOn} endsOn={view.data.endsOn} /> : null}
          attentions={attentions}
          satisfaction={satisfaction}
          sponsors={sponsors}
          bonus={
            bonus && coaches && bonus.season === view.season ? (
              <details id="bonus-coachs">
                <summary style={card}>
                  <strong>Plan de bonus {bonus.season}</strong>
                  <span>{bonus.approvedAt ? "Approuvé" : "À approuver"}</span>
                </summary>
                <BonusPlanBody plan={bonus} board={coaches} />
              </details>
            ) : null
          }
        />
        <details id="plan-maitre" className="mda-card" style={{ margin: 0 }}>
          <summary style={card}>
            <strong>Plan maître 2027 · Été et Hiver 2027-2028</strong>
            <span>Paie, activités perso, calendrier, terrains</span>
          </summary>
          <Suspense fallback={<p className="mda-muted">Calcul du Plan maître…</p>}><LaunchPlanPay /></Suspense>
          <PlanWeekEmbed winter={view.season.startsWith("Hiver")} />
          <PlanFieldsEmbed />
        </details>
      </div>
    </div>
  );
}
