import Link from "next/link";

import { LaunchProject, type FicheProject } from "@/components/launch-project";
import { requireAdmin } from "@/lib/admin-auth";
import { getProject } from "@/lib/launch-project-repo";
import { getAcademyBusy, getKnownPlaces, getPrefillSources, listScenarios, torontoToday, type LaunchScenario } from "@/lib/launch-scenarios-repo";
import { addDaysIso, type BusyItem } from "@/lib/launch-schedule";
import { getProjectBoard } from "@/lib/project-pipeline-repo";
import { getJerseySettings } from "@/lib/season-jersey-repo";

export const metadata = { title: "Fiche du projet — Admin", robots: "noindex" };
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** La fiche d'un projet, avant tout lancement (Mandalart P7.2.02, AU11 ; JP 4 déc. 2026).
 *  ?scenario=<id> rouvre une fiche ; ?programme=session:garcons-2014 part d'un programme qui existe ;
 *  ?saison=Été 2027 : simulation ouverte depuis l'aperçu du lancement, pas comptée dans la saison avant le oui de JP ;
 *  ?projet=<clé du sondage> part d'une idée du sondage « Nos projets 2027 » (bouton « Chiffrer » de Mes projets). */
export default async function LaunchProjectPage({ searchParams }: { searchParams: Promise<{ programme?: string; scenario?: string; projet?: string; saison?: string }> }) {
  await requireAdmin({ roles: ["admin"] });
  const sp = await searchParams;
  const today = torontoToday();

  let scenarios: LaunchScenario[] = [];
  let loadError: string | null = null;
  const wanted = sp.scenario && UUID.test(sp.scenario) ? sp.scenario : null;
  const [scenario, sources, academy, places, board, jersey] = await Promise.all([
    wanted ? getProject(wanted, today).catch(() => null) : Promise.resolve(null),
    getPrefillSources(),
    // Horaire de l'académie sur 18 mois : les conflits se voient pendant qu'on tape l'horaire. Une lecture qui échoue
    // se dit à l'écran (« conflits non vérifiés »), jamais un « aucun conflit » faute de données.
    getAcademyBusy(today, addDaysIso(today, 550))
      .then((items) => ({ items, error: null as string | null }))
      .catch((err) => ({ items: [] as BusyItem[], error: err instanceof Error ? err.message : "Erreur" })),
    getKnownPlaces(today).catch(() => []),
    getProjectBoard().catch(() => null),
    getJerseySettings().catch(() => null)
  ]);
  try {
    scenarios = await listScenarios(500, today);
  } catch (err) {
    loadError = err instanceof Error ? err.message : "Erreur";
  }

  const projects: FicheProject[] = (board?.rows ?? []).map((r) => ({
    key: r.project.key,
    label: r.project.label,
    when: r.project.when,
    start: r.project.start,
    market: r.project.market ?? null,
    funding: r.project.funding ?? null,
    dropped: r.project.dropped ?? null,
    interest: r.interest,
    demand: r.demand
  }));

  // Les versions du même projet : la retenue d'abord, puis les autres, les plus récentes en premier.
  const mainId = scenario ? (scenario.inputs.variantOf ?? scenario.id) : null;
  const versions = mainId
    ? scenarios
        .filter((s) => s.id === mainId || s.inputs.variantOf === mainId)
        .sort((a, b) => (a.id === mainId ? -1 : b.id === mainId ? 1 : b.updatedAt.localeCompare(a.updatedAt)))
    : [];

  return (
    <div className="admin-content">
      <div className="admin-section mda">
        {wanted && !scenario ? (
          <p className="mda-card" role="alert" style={{ margin: "0 0 16px", color: "var(--adm-bad)" }}>
            Cette fiche n’existe plus (supprimée, ou remplacée par une autre version). <Link href="/admin/lancement">Retour à Mes projets</Link>. Tu peux aussi en créer une nouvelle ci-dessous.
          </p>
        ) : null}
        <LaunchProject
          key={scenario?.id ?? `nouveau:${sp.programme ?? ""}:${sp.projet ?? ""}:${sp.saison ?? ""}`}
          today={today}
          sources={sources}
          scenarios={scenarios}
          scenario={scenario}
          versions={versions}
          initialProgramKey={sp.programme ?? null}
          initialProjectKey={sp.projet ?? null}
          initialSeason={sp.saison?.trim().slice(0, 40) || null}
          loadError={loadError}
          academyBusy={academy.items}
          academyError={academy.error}
          places={places}
          projects={projects}
          jerseyCostCents={jersey?.unitCostCents ?? null}
        />
      </div>
    </div>
  );
}
