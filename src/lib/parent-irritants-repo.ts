import { randomUUID } from "node:crypto";

import { CLUB_ID } from "@/lib/club";
import {
  IRRITANTS_KEY,
  PRACTICES_TASK_DUE,
  PRACTICES_TASK_REF,
  PARENT_IRRITANTS,
  WHEN_LABEL,
  findSolution,
  practicesTaskDetails,
  readIrritantState,
  taskDueFor,
  type Choice,
  type CostInfo,
  type IrritantState,
  type SolutionAxis,
  type When
} from "@/lib/parent-irritants";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { closeRefTasks, syncRefTask } from "@/lib/team-tasks-repo";

const db = () => getSupabaseAdminClient() as any;
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

export async function getIrritantState(): Promise<IrritantState> {
  const { data } = await db().from("app_settings").select("value").eq("key", IRRITANTS_KEY).maybeSingle();
  return readIrritantState(data?.value ?? null);
}

async function save(state: IrritantState): Promise<void> {
  const row = { club_id: CLUB_ID, key: IRRITANTS_KEY, value: JSON.stringify(state), updated_at: new Date().toISOString() };
  const { data } = await db().from("app_settings").select("key").eq("key", IRRITANTS_KEY).maybeSingle();
  const { error } = data ? await db().from("app_settings").update(row).eq("key", IRRITANTS_KEY) : await db().from("app_settings").insert(row);
  if (error) throw error;
}

/** JP choisit pour une solution : « On le fait » (avec le moment), « Plus tard », « Non », ou rien (choix effacé).
 *  « On le fait » = une tâche de JP `voix-parents:<id>` ; un autre choix ferme cette tâche. */
export async function pickSolution(id: string, choice: Choice | null, when: When | undefined, by: string): Promise<IrritantState> {
  const state = await getIrritantState();
  const found = findSolution(id, state);
  if (!found) throw new Error("Solution inconnue");
  if (choice) state.picks[id] = { choice, when: choice === "oui" ? when ?? "ete-2027" : undefined, at: new Date().toISOString(), by };
  else delete state.picks[id];
  await save(state);
  const ref = `voix-parents:${id}`;
  await syncPracticesTask(state);
  if (choice === "oui" && state.picks[id].when === "pratiques") {
    await closeRefTasks(ref, [], "Rangée dans la tâche « Refaire les pratiques du reste de la saison »");
  } else if (choice === "oui") {
    const w = state.picks[id].when;
    await syncRefTask(ref, {
      title: `Voix des parents (${WHEN_LABEL[w ?? "ete-2027"]}) : ${found.solution.text}`.slice(0, 240),
      details: `Problème soulevé par ${found.irritant.parents} parent${found.irritant.parents > 1 ? "s" : ""} : « ${found.irritant.title} ». Solution retenue dans Voix des familles › Problèmes des parents (/admin/avis/solutions).`,
      due: taskDueFor(w, today()),
      updateDue: true
    });
  } else {
    await closeRefTasks(ref, [], "Solution plus retenue dans Problèmes des parents");
  }
  return state;
}

/** Une idée de plus pour un problème, écrite par JP ou la gérante. */
export async function addCustomSolution(irritantId: string, axis: SolutionAxis, text: string, costInfo?: CostInfo): Promise<IrritantState> {
  if (!PARENT_IRRITANTS.some((i) => i.id === irritantId)) throw new Error("Problème inconnu");
  const clean = text.trim().slice(0, 400);
  if (!clean) throw new Error("Écrivez l'idée");
  const state = await getIrritantState();
  state.custom.push({ id: `perso-${randomUUID().slice(0, 8)}`, irritantId, axis, text: clean, costInfo });
  await save(state);
  return state;
}

export async function removeCustomSolution(id: string): Promise<IrritantState> {
  const state = await getIrritantState();
  state.custom = state.custom.filter((c) => c.id !== id);
  delete state.picks[id];
  await save(state);
  await closeRefTasks(`voix-parents:${id}`, [], "Idée retirée");
  return state;
}

/** Une seule tâche pour tout ce qui va dans les pratiques du reste de la saison (refaites aux Fêtes). */
export async function syncPracticesTask(state: IrritantState): Promise<void> {
  const has = Object.values(state.picks).some((p) => p.choice === "oui" && p.when === "pratiques");
  if (!has) return;
  await syncRefTask(PRACTICES_TASK_REF, {
    title: "Aux Fêtes : refaire les pratiques du reste de la saison (jonglerie, psychomotricité, neurocognitif, ball mastery amélioré et solutions des parents)",
    details: practicesTaskDetails(state),
    due: PRACTICES_TASK_DUE,
    skipIfDone: true
  });
}
