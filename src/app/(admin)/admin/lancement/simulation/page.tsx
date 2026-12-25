import { ProjectSimulator, type SimRow } from "@/components/project-simulator";
import { requireAdmin } from "@/lib/admin-auth";
import { SEASON_CHOICES, projectIsLive } from "@/lib/launch-calculator";
import { listScenarios, torontoToday } from "@/lib/launch-scenarios-repo";
import { DEFAULT_LAUNCH_SEASON } from "@/lib/season-launch";

export const metadata = { title: "Simulation de projet — Admin", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Le simulateur (JP, 24 déc. 2026) : nom, prix, nombre, coûts, la règle des 50 %, puis « lancement » ou « simulation ». */
export default async function SimulationPage({ searchParams }: { searchParams: Promise<{ scenario?: string; saison?: string }> }) {
  await requireAdmin({ roles: ["admin"] });
  const sp = await searchParams;
  const today = torontoToday();
  const all = await listScenarios(500, today);
  const scenario = all.find((s) => s.id === sp.scenario) ?? null;
  const season = sp.saison?.trim().slice(0, 40) || DEFAULT_LAUNCH_SEASON;
  const rows: SimRow[] = all
    .filter((s) => projectIsLive(s.inputs))
    .map((s) => ({ id: s.id, name: s.name, season: s.inputs.season.trim(), camp: s.inputs.format === "camp", priceCents: s.inputs.priceCents, capacity: s.inputs.capacity, margin: s.results.ready ? s.results.margin70 : null, launched: s.results.ready && !s.inputs.developing && Boolean(s.inputs.season.trim()) }));
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <ProjectSimulator today={today} scenario={scenario} season={season} seasons={[...new Set([...SEASON_CHOICES, season, ...rows.map((r) => r.season).filter(Boolean)])]} rows={rows} gone={Boolean(sp.scenario && !scenario)} />
      </div>
    </div>
  );
}
