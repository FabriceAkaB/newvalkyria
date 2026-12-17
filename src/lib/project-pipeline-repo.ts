import { CLUB_ID } from "@/lib/club";
import { listScenarios, type LaunchScenario } from "@/lib/launch-scenarios-repo";
import { PROJECTS_2027, PROJECT_CHECKLIST_ID, projectOption, countInterest, evaluateProject, sortByDecision, type Interest, type Project, type ProjectEvaluation } from "@/lib/project-pipeline";
import type { ProjectDemand, ReferralFamily } from "@/lib/return-intents";
import { getDemandOverview, type DemandOverview } from "@/lib/return-intents-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Intérêt des familles : réponses du sondage d'intérêt (surveys de type « interet » qui contiennent les questions des
 *  projets), fiches de « Lancer un projet » reliées (launch_scenarios.project_key) et anciennes étapes placées dans les
 *  tâches de JP (team_tasks.ref = « projet:<clé>:<étape> », avant le 4 déc. 2026 : depuis, « On y va » dans la fiche
 *  place le plan « lancement:<fiche>:<étape> »). Lecture seule. */

const db = () => getSupabaseAdminClient() as any;

export interface ProjectRow {
  project: Project;
  interest: Interest;
  interestedNames: string[];
  scenario: LaunchScenario | null;
  evaluation: ProjectEvaluation;
  scheduled: number;
  /** Filles déjà rangées par les sondages (sûres, probables, sans réponse), par plage (JP, 16 déc. 2026). */
  demand: ProjectDemand | null;
}

export interface ProjectBoard {
  rows: ProjectRow[];
  /** `checklist` = le sondage « Nos projets 2027 » (la liste à cocher commune) ; les autres sondent un seul projet. */
  surveys: { id: string; title: string; status: string; invited: number; responded: number; checklist: boolean }[];
  referral: ReferralFamily[];
  bulletin: DemandOverview["bulletin"] | null;
}

export async function getProjectBoard(): Promise<ProjectBoard> {
  const keys = new Set([...PROJECTS_2027.map((p) => p.key), PROJECT_CHECKLIST_ID]);
  const [{ data: surveys }, scenarios, { data: tasks }, demand] = await Promise.all([
    db().from("surveys").select("id, title, status, questions").eq("club_id", CLUB_ID).eq("kind", "interet").order("created_at", { ascending: false }),
    listScenarios(200),
    db().from("team_tasks").select("ref").eq("club_id", CLUB_ID).like("ref", "projet:%").in("status", ["a_faire", "en_cours", "fait"]),
    // Une lecture des cases qui échoue n'empêche pas la page : le calcul retombe sur l'intérêt du sondage seul.
    getDemandOverview().catch(() => null)
  ]);
  const projectSurveys = ((surveys ?? []) as any[]).filter((s) => (s.questions ?? []).some((q: any) => keys.has(q.id)));
  const ids = projectSurveys.map((s) => s.id);
  const [{ data: responses }, { data: invites }] = ids.length
    ? await Promise.all([
        db().from("survey_responses").select("survey_id, invite_id, answers, created_at").in("survey_id", ids).order("created_at", { ascending: false }),
        db().from("survey_invites").select("id, survey_id, parent_email, player_names, parent_name, responded_at, segment").in("survey_id", ids)
      ])
    : [{ data: [] }, { data: [] }];
  const inviteById = new Map(((invites ?? []) as any[]).map((i) => [i.id, i]));

  const rows: ProjectRow[] = PROJECTS_2027.map((project) => {
    const answers: unknown[] = [];
    const names: string[] = [];
    // Une famille qui répond à deux sondages (ex. projets 2027 puis préparatoire Sport-Études) compte une fois : sa réponse la plus récente.
    const seen = new Set<string>();
    for (const r of (responses ?? []) as any[]) {
      const inv = r.invite_id ? inviteById.get(r.invite_id) : null;
      const list = r.answers?.[PROJECT_CHECKLIST_ID];
      // Liste à cocher : cochée = oui ; pas cochée = non, seulement si le choix était proposé à cette famille.
      const a = r.answers?.[project.key] ?? (Array.isArray(list) && !project.ownSurvey ? (list.includes(projectOption(project)) ? "Oui" : !project.segment || String(inv?.segment ?? "").includes(project.segment) ? "Non" : undefined) : undefined);
      if (a === undefined) continue;
      const fam = String(inv?.parent_email ?? `réponse:${r.invite_id ?? Math.random()}`).toLowerCase();
      if (seen.has(fam)) continue;
      seen.add(fam);
      answers.push(a);
      if (/^(oui|peut)/i.test(String(Array.isArray(a) ? a[0] : a))) {
        const who = inv?.player_names || inv?.parent_name;
        if (who) names.push(`${who}${/^peut/i.test(String(a)) ? " (peut-être)" : ""}`);
      }
    }
    const d = demand?.projects.find((x) => x.key === project.key) ?? null;
    const asked = d && d.girls.sure + d.girls.probable + d.girls.non > 0 ? d : null;
    // Projet sondé ailleurs (bulletin, voyage) : ses familles rangées tiennent lieu de réponses.
    const interest = answers.length || !asked ? countInterest(answers) : familiesInterest(asked);
    const scenario = scenarios.find((s) => s.projectKey === project.key) ?? null;
    const scheduled = ((tasks ?? []) as any[]).filter((t) => String(t.ref).startsWith(`projet:${project.key}:`)).length;
    if (!names.length && asked) names.push(...asked.families.filter((f) => f.bucket === "sure" || f.bucket === "probable").map((f) => `${f.girls.map((g) => g.label).join(", ")}${f.bucket === "probable" ? " (probable)" : ""}`));
    return { project, interest, interestedNames: names, scenario, evaluation: evaluateProject(interest, scenario, asked ? asked.girls : null), scheduled, demand: asked };
  });

  return {
    referral: demand?.referral ?? [],
    bulletin: demand?.bulletin ?? null,
    rows: sortByDecision(rows),
    surveys: projectSurveys.map((s) => {
      const inv = ((invites ?? []) as any[]).filter((i) => i.survey_id === s.id);
      return { id: s.id, title: s.title, status: s.status, invited: inv.length, responded: inv.filter((i) => i.responded_at).length, checklist: (s.questions ?? []).some((q: any) => q.id === PROJECT_CHECKLIST_ID) };
    })
  };
}

/** Réponses par famille tirées des cases : sûre = oui, probable = peut-être. */
function familiesInterest(d: ProjectDemand): Interest {
  const out: Interest = { yes: 0, maybe: 0, no: 0, answered: 0 };
  for (const f of d.families) {
    if (f.bucket === "sans-reponse") continue;
    out.answered++;
    if (f.bucket === "sure") out.yes++;
    else if (f.bucket === "probable") out.maybe++;
    else out.no++;
  }
  return out;
}
