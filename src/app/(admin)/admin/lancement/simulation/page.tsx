import { getAgeCounts } from "@/lib/age-pyramid-repo";
import { planCharges } from "@/lib/plan-maitre-charges";
import { mergeLiveScenarios } from "@/lib/plan-maitre-ete-2027";
import { ProjectSimulator, type SimRow } from "@/components/project-simulator";
import { requireAdmin } from "@/lib/admin-auth";
import { monthlyCents, SEASON_CHOICES, projectIsLive } from "@/lib/launch-calculator";
import { listScenarios, torontoToday } from "@/lib/launch-scenarios-repo";
import { demandOptions, guessDemand } from "@/lib/program-demand";
import { getSeatSource } from "@/lib/program-demand-repo";
import { getDemandOverview } from "@/lib/return-intents-repo";
import { BASE_KEY, provenOf } from "@/lib/project-credibility";
import { getDemandChoices, getLaunchView, getPastCities } from "@/lib/season-launch-repo";
import { DEFAULT_LAUNCH_SEASON } from "@/lib/season-launch";

export const metadata = { title: "Simulation de projet — Admin", robots: "noindex" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Le simulateur (JP, 24 déc. 2026) : nom, prix, nombre, coûts, la règle des 50 %, puis « lancement » ou « simulation ». */
export default async function SimulationPage({ searchParams }: { searchParams: Promise<{ scenario?: string; saison?: string }> }) {
  await requireAdmin({ roles: ["admin"] });
  const sp = await searchParams;
  const today = torontoToday();
  const missing = (what: string) => (e: unknown) => (console.error(what, e), null);
  const [all, demand, chosen, past, launch, ages] = await Promise.all([listScenarios(500, today), getDemandOverview().then(getSeatSource).catch(missing("demande des programmes")), getDemandChoices().catch(missing("sondages reliés")), getPastCities().catch(missing("villes déjà louées")), getLaunchView("Été 2027", false).catch(missing("lancement")), getAgeCounts().catch(missing("années de naissance"))]);
  const choices = chosen ?? {};
  const options = demand ? demandOptions(demand) : [];
  const scenario = all.find((s) => s.id === sp.scenario) ?? null;
  const season = sp.saison?.trim().slice(0, 40) || DEFAULT_LAUNCH_SEASON;
  const rows: SimRow[] = all
    .filter((s) => projectIsLive(s.inputs))
    .map((s) => ({ id: s.id, name: s.name, season: s.inputs.season.trim(), camp: s.inputs.format === "camp", priceCents: monthlyCents(s.inputs), months: s.inputs.months, week: { format: s.inputs.format, days: s.inputs.days, startTime: s.inputs.startTime, endTime: s.inputs.endTime, location: s.inputs.location, startDate: s.inputs.startDate, endDate: s.inputs.endDate, hoursPerSession: s.inputs.hoursPerSession, weeks: s.inputs.weeks, jpLed: s.inputs.jpLed, coachLines: s.inputs.coachLines }, capacity: s.inputs.capacity, proven: provenOf({ name: s.name, location: s.inputs.location, format: s.inputs.format, checks: s.checks }, past ?? []), base: s.checks[BASE_KEY] === true, margin: s.results.ready ? s.results.margin70 : null, launched: s.results.ready && !s.inputs.developing && Boolean(s.inputs.season.trim()), link: choices[s.id] === undefined ? guessDemand({ name: s.name, location: s.inputs.location, days: s.inputs.days, format: s.inputs.format }, options) : choices[s.id] || null }));
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <p style={{ margin: "0 0 12px" }}><a className="admin-btn-ghost" href="#simulation-plan">Simuler l&apos;Été 2027 et l&apos;Hiver 2027-2028 au complet</a></p>
        <ProjectSimulator today={today} scenario={scenario} season={season} seasons={[...new Set([...SEASON_CHOICES, season, ...rows.map((r) => r.season).filter(Boolean)])]} rows={rows} demand={demand} choices={choices} gone={Boolean(sp.scenario && !scenario)}
          plan={{ programs: mergeLiveScenarios(all).programs, ...planCharges(launch), taxMode: launch?.data.taxes ?? "ajoutees", ages, winterFirst: !/été/i.test(sp.saison ?? "") }} />
      </div>
    </div>
  );
}
