import { LaunchCalculator } from "@/components/launch-calculator";
import { requireAdmin } from "@/lib/admin-auth";
import { getAcademyBusy, getAccountingSeasons, getKnownPlaces, getLaunchAlerts, getPrefillSources, getSeasonSettings, listScenarios, torontoToday, type LaunchAlert, type LaunchScenario } from "@/lib/launch-scenarios-repo";
import { addDaysIso, type BusyItem } from "@/lib/launch-schedule";
import type { SeasonSettings } from "@/lib/season-budget";

export const metadata = { title: "Calculateur de lancement — Admin", robots: "noindex" };
export const dynamic = "force-dynamic";

/** « Ce nouveau programme est-il rentable avant de le lancer ? » (Mandalart P7.2.02, AU11).
 *  ?programme=session:garcons-2014 ou ?programme=saison:automne-hiver-2026:TV ouvre le calcul prérempli ;
 *  ?scenario=<id> rouvre un scénario enregistré. Le menu et les onglets du hub Revenus viennent de la mise en page. */
export default async function LaunchCalculatorPage({ searchParams }: { searchParams: Promise<{ programme?: string; scenario?: string; saison?: string }> }) {
  await requireAdmin({ roles: ["admin"] });
  const sp = await searchParams;
  const today = torontoToday();

  let scenarios: LaunchScenario[] = [];
  let alerts: LaunchAlert[] = [];
  let seasons: Record<string, SeasonSettings> = {};
  let loadError: string | null = null;
  const sourcesPromise = getPrefillSources();
  try {
    [scenarios, alerts, seasons] = await Promise.all([listScenarios(100, today), getLaunchAlerts(today), getSeasonSettings()]);
  } catch (err) {
    loadError = err instanceof Error ? err.message : "Erreur";
  }
  // Horaire de l'académie sur 18 mois : les conflits d'un projet se voient pendant qu'on tape son horaire.
  // Une erreur de lecture se dit à l'écran (« conflits non vérifiés »), jamais un « aucun conflit » faute de données.
  const [sources, accountingSeasons, academy, places] = await Promise.all([
    sourcesPromise,
    getAccountingSeasons().catch(() => []),
    getAcademyBusy(today, addDaysIso(today, 550))
      .then((items) => ({ items, error: null as string | null }))
      .catch((err) => ({ items: [] as BusyItem[], error: err instanceof Error ? err.message : "Erreur" })),
    getKnownPlaces(today).catch(() => [])
  ]);

  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <LaunchCalculator
          today={today}
          sources={sources}
          scenarios={scenarios}
          alerts={alerts}
          seasons={seasons}
          accountingSeasons={accountingSeasons}
          initialSeason={sp.saison ?? null}
          loadError={loadError}
          initialProgramKey={sp.programme ?? null}
          initialScenarioId={sp.scenario ?? null}
          academyBusy={academy.items}
          academyError={academy.error}
          places={places}
        />
      </div>
    </div>
  );
}
