import { PlanWeekEmbed } from "@/components/launch-plan-embed";
import { LaunchYearLink } from "@/components/launch-year-link";
import { ProjectYearCalendar, type CalendarProject } from "@/components/launch-year-calendar";
import { requireAdmin } from "@/lib/admin-auth";
import { getAcademyBusy, listScenarios, torontoToday, type LaunchScenario } from "@/lib/launch-scenarios-repo";
import { addDaysIso, calendarWindow, mondayOf, projectColors, scenarioItems, scheduleInfo, type BusyItem } from "@/lib/launch-schedule";

export const metadata = { title: "Calendrier des projets — Admin", robots: "noindex" };
export const dynamic = "force-dynamic";

/** « Mes projets tiennent-ils dans l'année, sans se marcher dessus ni marcher sur l'académie ? » (JP, 4 déc. 2026).
 *  Les séances de chaque scénario du calculateur (jours, heures, lieu) placées sur l'année, à côté de l'horaire de
 *  l'académie ; conflits, heures de terrain par semaine et plages à réserver. Lecture seule : on modifie l'horaire
 *  dans le calculateur. */
export default async function ProjectCalendarPage() {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const today = torontoToday();

  let scenarios: LaunchScenario[] = [];
  let loadError: string | null = null;
  try {
    scenarios = await listScenarios(200, today);
  } catch (err) {
    loadError = err instanceof Error ? err.message : "Erreur";
  }

  const infos = scenarios.map((s) => ({ s, info: scheduleInfo(s.inputs), items: scenarioItems(s) }));
  const colors = projectColors(infos.map(({ s, info }) => ({ id: s.id, createdAt: s.createdAt, scheduled: info.complete })));
  const { from, to } = calendarWindow(
    infos.flatMap((x) => x.items),
    today
  );

  let academy: BusyItem[] = [];
  let academyError: string | null = null;
  try {
    // Semaines entières aux deux bouts : le graphique des heures compte toute la première et la dernière semaine.
    academy = await getAcademyBusy(mondayOf(from), addDaysIso(mondayOf(to), 6));
  } catch (err) {
    academyError = err instanceof Error ? err.message : "Erreur";
  }

  const projects: CalendarProject[] = infos.map(({ s, info, items }) => ({
    id: s.id,
    name: s.name,
    season: s.inputs.season.trim(),
    label: info.label,
    issues: info.empty ? ["Aucun horaire : jours, heures et dates à remplir dans le calculateur."] : info.issues,
    complete: info.complete,
    location: s.inputs.location,
    color: colors.get(s.id) ?? 0,
    items,
    createdAt: s.createdAt
  }));

  return (
    <div className="admin-content">
      <div className="admin-section mda">
        {role === "admin" ? <LaunchYearLink text="La semaine type commune à New Valkyria et à tes activités perso est dans le Plan maître." /> : null}
        <ProjectYearCalendar today={today} from={from} to={to} projects={projects} academy={academy} loadError={loadError} academyError={academyError} canOpen={role === "admin"} />
        {role === "admin" ? <PlanWeekEmbed /> : null}
      </div>
    </div>
  );
}
