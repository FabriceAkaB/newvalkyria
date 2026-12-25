import { CLUB_ID } from "@/lib/club";
import { env } from "@/lib/env";
import { normalizeInputs, projectIsLive, type DecisionStatus, type LaunchActuals, type LaunchInputs } from "@/lib/launch-calculator";
import { launchPlan, nextAction, planRef, projectStage, type NextAction, type PlanStep, type ProjectStage } from "@/lib/launch-plan";
import { getScenario, listScenarios, patchScenario, saveScenario, torontoToday, type LaunchScenario, type SaveScenarioInput } from "@/lib/launch-scenarios-repo";
import { getProjectBoard } from "@/lib/project-pipeline-repo";
import { PROJECTS_2027, type Interest, type Project, type ProjectEvaluation } from "@/lib/project-pipeline";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { closeRefTasks, syncRefTask } from "@/lib/team-tasks-repo";

/** Lancer un projet (JP, 4 déc. 2026) : la fiche de chaque projet (launch_scenarios), ses tâches et le tableau
 *  « Mes projets ». Les tâches :
 *  - « financement:<fiche>:<ligne> » : chaque demande de financement « à demander » qui a une date limite, due 2 semaines
 *    avant ; cochée quand la ligne passe à demandé, confirmé ou reçu ; fermée si la ligne disparaît ou est refusée ;
 *  - « lancement:<fiche>:<étape> » : le plan de lancement, placé quand JP dit « On y va » ; fermé si le projet est
 *    reporté, laissé tomber ou devient une autre version.
 *  L'échéance d'une tâche ouverte ne change que si la date qui la fixe a changé (date de début, date limite) : une
 *  échéance déplacée par JP reste. Une tâche déjà faite n'est jamais recréée. */

const db = () => getSupabaseAdminClient() as any;
const CHRISTINE_EMAIL = "Christinedurand.2@hotmail.com";

/** Cases du plan cochées : `checks` de la fiche, plus les tâches du plan que JP (ou Christine) a cochées « fait ». */
async function doneTaskKeys(ids: string[]): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>();
  if (!ids.length) return out;
  const { data } = await db().from("team_tasks").select("ref").eq("club_id", CLUB_ID).like("ref", "lancement:%").eq("status", "fait");
  for (const t of (data ?? []) as { ref: string }[]) {
    const [, id, key] = t.ref.split(":");
    if (!ids.includes(id)) continue;
    if (!out.has(id)) out.set(id, new Set());
    out.get(id)!.add(key);
  }
  return out;
}

const withDoneTasks = (s: LaunchScenario, done: Set<string> | undefined): LaunchScenario =>
  done?.size ? { ...s, checks: { ...s.checks, ...Object.fromEntries([...done].map((k) => [k, true])) } } : s;

/** La fiche renvoyée à l'écran après une action : avec les étapes cochées dans les tâches, comme à l'ouverture. */
async function forScreen(s: LaunchScenario): Promise<LaunchScenario> {
  return withDoneTasks(s, (await doneTaskKeys([s.id])).get(s.id));
}

/** Place, met à jour ou ferme les tâches d'une fiche, d'après son plan (et le plan d'avant, pour les échéances). */
export async function syncLaunchTasks(s: LaunchScenario, previous: LaunchScenario | null): Promise<void> {
  const live = projectIsLive(s.inputs);
  const go = s.inputs.decision?.status === "go";
  const before = new Map((previous ? launchPlan(previous) : []).map((p) => [p.key, p.due]));
  const keep: string[] = [];
  if (live) {
    for (const p of launchPlan(s)) {
      if (!p.funding && !go) continue;
      if (p.done) {
        await syncRefTask(p.ref, { title: taskTitle(p, s), done: true, doneNote: p.funding ? "Demande envoyée (fiche du projet)" : "Coché dans la fiche du projet" });
        continue;
      }
      if (p.due === null) continue;
      keep.push(p.ref);
      await syncRefTask(p.ref, {
        title: taskTitle(p, s),
        details: p.who === "Christine" ? p.hint : `${p.hint}\nFiche du projet : ${env.publicSiteUrl}/admin/lancement/projet?scenario=${s.id}`,
        due: p.due,
        updateDue: !previous || before.get(p.key) !== p.due,
        skipIfDone: true,
        assignee: p.who === "Christine" ? "Christine" : undefined,
        assigneeEmail: p.who === "Christine" ? CHRISTINE_EMAIL : null
      });
    }
  }
  const d = s.inputs.decision?.status;
  const note = !live ? (d === "annule" ? "Projet laissé tomber" : d === "reporte" ? "Projet reporté" : "Autre version du projet") : "Retiré du plan de lancement";
  await closeRefTasks(`lancement:${s.id}:`, keep, note);
  await closeRefTasks(`financement:${s.id}:`, keep, note);
}

const taskTitle = (p: PlanStep, s: LaunchScenario) => `${p.label} (${s.name})`;

/** Le lien au projet du sondage : déplacé s'il était sur une autre fiche (une seule fiche par projet). */
async function moveProjectKey(id: string | null, key: string | null | undefined): Promise<string | null> {
  if (!key) return null;
  const { data } = await db().from("launch_scenarios").select("id, name").eq("club_id", CLUB_ID).eq("project_key", key).maybeSingle();
  if (!data || data.id === id) return null;
  await db().from("launch_scenarios").update({ project_key: null }).eq("id", data.id).eq("club_id", CLUB_ID);
  return data.name as string;
}

/** Enregistre la fiche. La décision, le bilan et la version ne changent jamais par ici (actions à part) : une fiche
 *  ouverte depuis longtemps ne les écrase pas. Une nouvelle fiche part sans décision ni bilan. */
export async function saveProject(input: SaveScenarioInput): Promise<{ scenario: LaunchScenario | null; movedFrom: string | null }> {
  const previous = input.id ? await getScenario(input.id) : null;
  const inputs = normalizeInputs(input.inputs as LaunchInputs);
  if (previous) {
    inputs.decision = previous.inputs.decision;
    inputs.actuals = previous.inputs.actuals;
    inputs.variantOf = previous.inputs.variantOf;
  } else {
    inputs.decision = null;
    inputs.actuals = null;
    if (inputs.variantOf && !(await getScenario(inputs.variantOf))) inputs.variantOf = null;
  }
  const movedFrom = input.projectKey !== undefined ? await moveProjectKey(input.id ?? null, input.projectKey) : null;
  const scenario = await saveScenario({ ...input, inputs });
  if (scenario) await syncLaunchTasks(scenario, previous);
  return { scenario: scenario ? await forScreen(scenario) : null, movedFrom };
}

/** On y va / Plus tard / On laisse tomber (raison exigée) ; null = revenir sur la décision. */
export async function decideProject(id: string, status: DecisionStatus | null, note: string): Promise<LaunchScenario> {
  const previous = await getScenario(id);
  if (!previous) throw new Error("Cette fiche n'existe plus.");
  if (status === "annule" && note.trim().length < 3) throw new Error("Dis en une phrase pourquoi on laisse tomber.");
  if (status === "go" && !previous.results.ready) throw new Error("Il faut d'abord un verdict : le prix, les places et les coûts.");
  // « On y va » : ce n'est plus une simulation, le projet compte dans sa saison.
  const inputs = { ...previous.inputs, ...(status === "go" ? { developing: false } : {}), decision: status ? { status, date: torontoToday(), note: note.trim().slice(0, 300) } : null };
  const scenario = await patchScenario(id, { inputs });
  if (!scenario) throw new Error("Cette fiche n'existe plus.");
  await syncLaunchTasks(scenario, previous);
  return forScreen(scenario);
}

export async function setProjectActuals(id: string, actuals: LaunchActuals | null): Promise<LaunchScenario> {
  const previous = await getScenario(id);
  if (!previous) throw new Error("Cette fiche n'existe plus.");
  const scenario = await patchScenario(id, { inputs: { ...previous.inputs, actuals } });
  if (!scenario) throw new Error("Cette fiche n'existe plus.");
  return forScreen(scenario);
}

/** Coche ou décoche une étape du plan (la tâche suit). */
export async function setPlanCheck(id: string, key: string, done: boolean): Promise<LaunchScenario> {
  const previous = await getScenario(id);
  if (!previous) throw new Error("Cette fiche n'existe plus.");
  const scenario = await patchScenario(id, { checks: { ...previous.checks, [key]: done } });
  if (!scenario) throw new Error("Cette fiche n'existe plus.");
  // Décocher rouvre la tâche faite (une mise à jour, donc aucun nouveau courriel) : sinon la case revient cochée à la
  // lecture suivante, d'après la tâche « fait ».
  if (!done) {
    await db()
      .from("team_tasks")
      .update({ status: "a_faire", done_at: null, done_note: null, updated_at: new Date().toISOString() })
      .eq("club_id", CLUB_ID)
      .eq("ref", planRef(id, key))
      .eq("status", "fait");
  }
  await syncLaunchTasks(scenario, previous);
  return forScreen(scenario);
}

/** Relie la fiche à un projet du sondage (ou la détache) ; le lien quitte l'autre fiche s'il y était. */
export async function linkProject(id: string, key: string | null): Promise<{ scenario: LaunchScenario; movedFrom: string | null }> {
  if (key && !PROJECTS_2027.some((p) => p.key === key)) throw new Error("Projet du sondage inconnu.");
  const movedFrom = await moveProjectKey(id, key);
  const scenario = await patchScenario(id, { projectKey: key });
  if (!scenario) throw new Error("Cette fiche n'existe plus.");
  return { scenario: await forScreen(scenario), movedFrom };
}

/** Cette version devient la version retenue : l'ancienne et les autres versions pointent vers elle ; le lien au
 *  sondage la suit. */
export async function retainVersion(id: string): Promise<LaunchScenario> {
  const target = await getScenario(id);
  if (!target) throw new Error("Cette fiche n'existe plus.");
  const mainId = target.inputs.variantOf;
  if (!mainId) return forScreen(target);
  const all = await listScenarios(500);
  const main = all.find((s) => s.id === mainId);
  const family = all.filter((s) => s.id !== id && (s.id === mainId || s.inputs.variantOf === mainId));
  // D'abord la version elle-même (si elle a disparu entre-temps, rien d'autre ne bouge).
  let retained = await patchScenario(id, { inputs: { ...target.inputs, variantOf: null } });
  if (!retained) throw new Error("Cette fiche n'existe plus.");
  // Le lien au sondage est unique : il quitte l'ancienne version retenue avant de passer à celle-ci, et y revient si
  // le passage échoue (jamais perdu).
  const key = main?.projectKey ?? null;
  if (main && key) {
    await patchScenario(main.id, { projectKey: null });
    try {
      retained = (await patchScenario(id, { projectKey: key })) ?? retained;
    } catch (err) {
      await patchScenario(main.id, { projectKey: key }).catch(() => null);
      throw err;
    }
  }
  for (const s of family) {
    const updated = await patchScenario(s.id, { inputs: { ...s.inputs, variantOf: id } });
    if (updated) await syncLaunchTasks(updated, s);
  }
  await syncLaunchTasks(retained, target);
  return forScreen(retained);
}

/** Supprime une fiche : ses tâches ouvertes sont fermées ; si c'était la version retenue, la plus récente des autres
 *  versions la remplace. */
export async function deleteProject(id: string): Promise<void> {
  const s = await getScenario(id);
  if (!s) return;
  const versions = (await listScenarios(500)).filter((x) => x.inputs.variantOf === id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  await closeRefTasks(`lancement:${id}:`, [], "Fiche du projet supprimée");
  await closeRefTasks(`financement:${id}:`, [], "Fiche du projet supprimée");
  const { error } = await db().from("launch_scenarios").delete().eq("id", id).eq("club_id", CLUB_ID);
  if (error) throw new Error(error.message);
  const [heir, ...rest] = versions;
  if (!heir) return;
  const promoted = await patchScenario(heir.id, { inputs: { ...heir.inputs, variantOf: null }, projectKey: s.projectKey ?? heir.projectKey });
  if (promoted) await syncLaunchTasks(promoted, heir);
  for (const v of rest) await patchScenario(v.id, { inputs: { ...v.inputs, variantOf: heir.id } });
}

// ── Mes projets ──────────────────────────────────────────────────

export interface BoardProject {
  scenario: LaunchScenario;
  stage: ProjectStage;
  next: NextAction | null;
  versions: LaunchScenario[];
  project: Project | null;
  interest: Interest | null;
  evaluation: ProjectEvaluation | null;
}

export interface FundingAsk {
  scenarioId: string;
  scenarioName: string;
  lineId: string;
  name: string;
  amountCents: number;
  per: string;
  deadline: string | null;
  /** Jour où envoyer (date limite − 14 jours) ; null = date limite à trouver. */
  sendBy: string | null;
  status: string;
}

export interface LaunchBoard {
  today: string;
  projects: BoardProject[];
  /** Projets du sondage sans fiche : « idée pas chiffrée ». */
  ideas: { project: Project; interest: Interest; evaluation: ProjectEvaluation }[];
  /** Projets du sondage écartés sans fiche. */
  dropped: Project[];
  fundingAsks: FundingAsk[];
  /** Les 3 prochaines choses à faire, tous projets confondus. */
  nextActions: { scenarioId: string; name: string; action: NextAction }[];
}

export async function getLaunchBoard(today = torontoToday()): Promise<LaunchBoard> {
  const [all, board] = await Promise.all([listScenarios(500, today), getProjectBoard()]);
  const done = await doneTaskKeys(all.map((s) => s.id));
  const scenarios = all.map((s) => withDoneTasks(s, done.get(s.id)));
  const ids = new Set(scenarios.map((s) => s.id));
  const isMain = (s: LaunchScenario) => !s.inputs.variantOf || !ids.has(s.inputs.variantOf);
  const rowByKey = new Map(board.rows.map((r) => [r.project.key, r]));

  const projects: BoardProject[] = scenarios.filter(isMain).map((s) => {
    const row = s.projectKey ? rowByKey.get(s.projectKey) : undefined;
    const project = row?.project ?? null;
    const stage: ProjectStage = project?.dropped && !s.inputs.decision ? "ecarte" : projectStage(s, today);
    return {
      scenario: s,
      stage,
      next: stage === "ecarte" ? null : nextAction(s, today),
      versions: scenarios.filter((v) => v.inputs.variantOf === s.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      project,
      interest: row?.interest ?? null,
      evaluation: row?.evaluation ?? null
    };
  });

  const linked = new Set(scenarios.map((s) => s.projectKey).filter(Boolean));
  const ideas = board.rows.filter((r) => !linked.has(r.project.key) && !r.project.dropped && !r.project.existing).map((r) => ({ project: r.project, interest: r.interest, evaluation: r.evaluation }));
  const dropped = board.rows.filter((r) => !linked.has(r.project.key) && r.project.dropped).map((r) => r.project);

  const fundingAsks: FundingAsk[] = [];
  for (const p of projects) {
    if (p.stage === "ecarte" || p.stage === "reporte" || p.stage === "termine") continue;
    for (const f of p.scenario.inputs.fundingLines) {
      if (f.status !== "a_demander" && f.status !== "demande") continue;
      const sendBy = f.status === "a_demander" && f.deadline ? addDays(f.deadline, -14) : null;
      fundingAsks.push({ scenarioId: p.scenario.id, scenarioName: p.scenario.name, lineId: f.id, name: f.name || "Financement", amountCents: f.amountCents, per: f.per, deadline: f.deadline, sendBy, status: f.status });
    }
  }
  fundingAsks.sort((a, b) => (a.status === b.status ? 0 : a.status === "a_demander" ? -1 : 1) || (a.sendBy ?? "0000").localeCompare(b.sendBy ?? "0000"));

  const nextActions = projects
    .filter((p) => p.next)
    .map((p) => ({ scenarioId: p.scenario.id, name: p.scenario.name, action: p.next as NextAction }))
    .sort((a, b) => (a.action.due ?? "9999").localeCompare(b.action.due ?? "9999"))
    .slice(0, 3);

  return { today, projects, ideas, dropped, fundingAsks, nextActions };
}

/** Une fiche, avec les cases du plan cochées par les tâches. */
export async function getProject(id: string, today = torontoToday()): Promise<LaunchScenario | null> {
  const s = await getScenario(id, today);
  if (!s) return null;
  const done = await doneTaskKeys([s.id]);
  return withDoneTasks(s, done.get(s.id));
}

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
