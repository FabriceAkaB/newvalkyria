import { randomUUID } from "node:crypto";

import { CLUB_ID } from "@/lib/club";
import {
  IRRITANTS_KEY,
  PRACTICES_TASK_DUE,
  PRACTICES_TASK_REF,
  COMMENTS_KEY,
  WHEN_LABEL,
  findSolution,
  irritantsOf,
  practicesTaskDetails,
  readIrritantState,
  readLinks,
  taskDueFor,
  type Choice,
  type CostInfo,
  type IrritantState,
  type ParentComment,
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
  const clean = text.trim().slice(0, 400);
  if (!clean) throw new Error("Écrivez l'idée");
  const state = await getIrritantState();
  if (!irritantsOf(state).some((i) => i.id === irritantId)) throw new Error("Problème inconnu");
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

/** Un problème que la fiche n'a pas : JP l'ajoute, puis y écrit ses solutions. */
export async function addProblem(title: string): Promise<IrritantState> {
  const clean = title.trim().slice(0, 160);
  if (!clean) throw new Error("Écris le problème en une phrase.");
  const state = await getIrritantState();
  state.problems.push({ id: `pb-${randomUUID().slice(0, 8)}`, title: clean });
  await save(state);
  return state;
}

/* ── Chaque commentaire, relié à son problème (JP, 23 déc. 2026 : « il n'en manque aucun ») ── */

async function getLinks(): Promise<Record<string, string[]>> {
  const { data, error } = await db().from("app_settings").select("value").eq("key", COMMENTS_KEY).maybeSingle();
  if (error) throw new Error(error.message);
  return readLinks(data?.value ?? null);
}

const clean = (v: unknown) => String(v ?? "").trim().replace(/\s+/g, " ");

/** Toutes les réponses écrites des sondages aux familles, les avis et la boîte à idées. Une réponse d'un ou deux mots
 *  (« Rien », « Merci ») n'est pas un commentaire. */
export async function getParentComments(): Promise<ParentComment[]> {
  const [links, surveys, responses, reviews, ideas] = await Promise.all([
    getLinks(),
    db().from("surveys").select("id, kind, title, questions").eq("club_id", CLUB_ID),
    db().from("survey_responses").select("id, survey_id, answers, created_at, invite:survey_invites(parent_name, player_names)").order("created_at", { ascending: false }).limit(5000),
    db().from("family_reviews").select("id, body, parent_name, created_at").eq("club_id", CLUB_ID),
    db().from("idea_box").select("id, message, author_name, player_name, source, created_at").eq("club_id", CLUB_ID)
  ]);
  for (const r of [surveys, responses, reviews, ideas]) if (r.error) throw new Error(r.error.message);
  const byId = new Map<string, any>((surveys.data as any[]).map((s) => [s.id, s]));
  const out: ParentComment[] = [];
  const add = (id: string, text: string, source: string, who: string, at: string) => {
    if (links[id] !== undefined || text.length >= 12) out.push({ id, text, source, who, at, links: links[id] ?? null });
  };
  for (const r of responses.data as any[]) {
    const s = byId.get(r.survey_id);
    // Le sondage de la marque personnelle de JP n'est pas une voix de parent.
    if (!s || /personal branding/i.test(s.title)) continue;
    const names = Array.isArray(r.invite?.player_names) ? r.invite.player_names.join(", ") : clean(r.invite?.player_names);
    const who = [clean(r.invite?.parent_name), names].filter(Boolean).join(" · ") || "Anonyme";
    for (const [field, v] of Object.entries((r.answers ?? {}) as Record<string, unknown>)) {
      if (typeof v !== "string" || field === "reference") continue;
      const q = ((s.questions ?? []) as any[]).find((x) => x.id === field);
      if (q && !/text/.test(String(q.type))) continue;
      add(`${r.id}:${field}`, clean(v), s.title, who, r.created_at);
    }
  }
  for (const r of reviews.data as any[]) if (r.body) add(`${r.id}:avis`, clean(r.body), "Avis des parents", clean(r.parent_name) || "Anonyme", r.created_at);
  for (const r of ideas.data as any[]) if (r.message) add(`${r.id}:idee`, clean(r.message), "Boîte à idées", clean(r.author_name || r.player_name) || "Anonyme", r.created_at);
  return out;
}

/** Relie un commentaire à un ou plusieurs problèmes ; liste vide = lu, rien à régler. */
export async function linkComment(id: string, to: string[]): Promise<void> {
  const known = new Set(irritantsOf(await getIrritantState()).map((i) => i.id));
  const links = await getLinks();
  links[id] = [...new Set(to)].filter((x) => known.has(x));
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: COMMENTS_KEY, value: JSON.stringify({ links }), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}
