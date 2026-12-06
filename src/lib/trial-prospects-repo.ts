import { CLUB_ID } from "@/lib/club";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { closeRefTasks, getAssignees, syncRefTask } from "@/lib/team-tasks-repo";
import { JP } from "@/lib/team-tasks-core";
import {
  addNote,
  DETACHED,
  isProspectStatus,
  normalizeProspect,
  PROSPECT_STATUS_DEFS,
  prospectTask,
  type ProspectInput,
  type ProspectNote,
  type ProspectStatus,
  type TrialProspect
} from "@/lib/trial-prospects";

/** Filles à suivre (hors plateforme) : fiches faites à la main (table `trial_prospects`), leur fil de notes et la
 *  tâche de leur prochaine étape (`team_tasks.ref` = « prospect:<id> »). Règles pures : trial-prospects.ts.
 *  Affichées dans l'entonnoir des essais (/admin/relances/essais), lues par acquisition-goals-repo.ts. */

function db() {
  return getSupabaseAdminClient() as any;
}

const COLS =
  "id, first_name, last_name, birth_year, origin, via, parent_name, parent_email, parent_phone, owner, status, next_step, next_step_on, trial_on, trial_kind, trial_detail, trial_booked_at, source, notes, linked_ref, created_at, updated_at";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const dateCol = (d: unknown) => (d ? String(d).slice(0, 10) : null);

export function rowToProspect(r: any): TrialProspect {
  return {
    id: String(r.id),
    firstName: r.first_name ?? "",
    lastName: r.last_name ?? null,
    birthYear: r.birth_year ?? null,
    origin: r.origin ?? null,
    via: r.via ?? null,
    parentName: r.parent_name ?? null,
    parentEmail: r.parent_email ?? null,
    parentPhone: r.parent_phone ?? null,
    owner: r.owner ?? JP,
    status: isProspectStatus(r.status) ? r.status : "a-contacter",
    nextStep: r.next_step ?? null,
    nextStepOn: dateCol(r.next_step_on),
    trialOn: dateCol(r.trial_on),
    trialKind: r.trial_kind === "pratique" || r.trial_kind === "match" ? r.trial_kind : null,
    trialDetail: r.trial_detail ?? null,
    trialBookedAt: r.trial_booked_at ? String(r.trial_booked_at) : null,
    source: r.source ?? null,
    notes: Array.isArray(r.notes) ? (r.notes as ProspectNote[]) : [],
    linkedRef: r.linked_ref ?? null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  };
}

export async function listProspects(): Promise<TrialProspect[]> {
  const { data, error } = await db().from("trial_prospects").select(COLS).eq("club_id", CLUB_ID).order("created_at", { ascending: false }).limit(2000);
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map(rowToProspect);
}

async function getProspect(id: string): Promise<TrialProspect> {
  if (!UUID.test(id)) throw new Error("Fiche introuvable.");
  const { data, error } = await db().from("trial_prospects").select(COLS).eq("club_id", CLUB_ID).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Fiche introuvable.");
  return rowToProspect(data);
}

/** Qui peut faire le suivi : JP, la direction et les éducateurs actifs (mêmes personnes que « Confier une tâche »). */
export async function getProspectOwners(): Promise<{ name: string; role: string }[]> {
  const people = await getAssignees().catch(() => []);
  return [{ name: JP, role: "Fondateur" }, ...people.filter((p) => p.name !== JP).map((p) => ({ name: p.name, role: p.role }))];
}

/** La tâche de la prochaine étape, chez la personne qui fait le suivi (courriel avec son lien si ce n'est pas JP). */
export async function syncProspectTask(p: TrialProspect): Promise<void> {
  const t = prospectTask(p);
  if (t.done) {
    await syncRefTask(t.ref, { title: t.title, done: true, doneNote: `Fiche : ${PROSPECT_STATUS_DEFS[p.status].label}` });
    return;
  }
  let email: string | null = null;
  if (t.assignee !== JP) email = (await getAssignees()).find((a) => a.name === t.assignee)?.email ?? null;
  // Une personne sans courriel ne peut pas recevoir la tâche : elle reste à JP.
  await syncRefTask(t.ref, { title: t.title, details: t.details, due: t.due, updateDue: true, assignee: email ? t.assignee : JP, assigneeEmail: email });
}

const toRow = (f: ReturnType<typeof normalizeProspect>) => ({
  first_name: f.firstName,
  last_name: f.lastName,
  birth_year: f.birthYear,
  origin: f.origin,
  via: f.via,
  parent_name: f.parentName,
  parent_email: f.parentEmail,
  parent_phone: f.parentPhone,
  owner: f.owner,
  status: f.status,
  next_step: f.nextStep,
  next_step_on: f.nextStepOn,
  trial_on: f.trialOn,
  trial_kind: f.trialKind,
  trial_detail: f.trialDetail,
  source: f.source
});

const asInput = (p: TrialProspect): ProspectInput => ({ ...p });

/** Crée une fiche ou en modifie une partie (les champs absents de `patch` restent) ; `note` s'ajoute au fil. */
export async function saveProspect(input: { id?: string | null; patch: ProspectInput; note?: string | null; actor: string }): Promise<TrialProspect> {
  const now = new Date().toISOString();
  const prev = input.id ? await getProspect(input.id) : null;
  const merged: ProspectInput = prev ? { ...asInput(prev), ...Object.fromEntries(Object.entries(input.patch).filter(([, v]) => v !== undefined)) } : input.patch;
  const fields = normalizeProspect(merged, prev);
  const notes = input.note?.trim() ? addNote(prev?.notes ?? [], input.note, input.actor, now) : prev?.notes ?? [];
  if (prev && prev.status !== fields.status) {
    notes.push({ at: now, by: input.actor, text: `Étape : ${PROSPECT_STATUS_DEFS[fields.status].label}` });
  }
  const row = {
    ...toRow(fields),
    notes,
    // La date de l'essai fixée (ou changée) compte comme un essai réservé ce jour-là.
    trial_booked_at: fields.trialOn ? (prev?.trialOn === fields.trialOn ? prev.trialBookedAt : now) : null,
    updated_at: now
  };
  const query = prev
    ? db().from("trial_prospects").update(row).eq("club_id", CLUB_ID).eq("id", prev.id)
    : db().from("trial_prospects").insert({ ...row, club_id: CLUB_ID, created_by: input.actor });
  const { data, error } = await query.select(COLS).maybeSingle();
  if (error) throw new Error(error.message);
  const saved = rowToProspect(data);
  await syncProspectTask(saved);
  return saved;
}

/** Une impression de plus au fil, sans rien changer d'autre. */
export async function addProspectNote(input: { id: string; text: string; actor: string }): Promise<TrialProspect> {
  const p = await getProspect(input.id);
  const notes = addNote(p.notes, input.text, input.actor, new Date().toISOString());
  const { data, error } = await db().from("trial_prospects").update({ notes, updated_at: new Date().toISOString() }).eq("club_id", CLUB_ID).eq("id", p.id).select(COLS).maybeSingle();
  if (error) throw new Error(error.message);
  const saved = rowToProspect(data);
  await syncProspectTask(saved); // la dernière note suit dans la tâche
  return saved;
}

/** Relie (ou détache) la fiche à son inscription d'essai. */
export async function linkProspect(input: { id: string; ref: string | null; actor: string; reason?: string }): Promise<void> {
  const p = await getProspect(input.id);
  const now = new Date().toISOString();
  const text = input.ref ? input.reason ?? "Reliée à son formulaire d'essai" : "Détachée de son formulaire d'essai";
  const { error } = await db()
    .from("trial_prospects")
    .update({ linked_ref: input.ref ?? DETACHED, notes: [...p.notes, { at: now, by: input.actor, text }], updated_at: now })
    .eq("club_id", CLUB_ID)
    .eq("id", p.id);
  if (error) throw new Error(error.message);
}

/** Fiche faite par erreur : effacée, sa tâche ouverte fermée. */
export async function deleteProspect(id: string): Promise<void> {
  const p = await getProspect(id);
  await closeRefTasks(prospectTask(p).ref, [], "Fiche effacée");
  const { error } = await db().from("trial_prospects").delete().eq("club_id", CLUB_ID).eq("id", p.id);
  if (error) throw new Error(error.message);
}

/** Enregistre les liaisons trouvées à la lecture, et passe à « Inscrite » une fiche dont le formulaire est devenu une
 *  inscription payée. Erreurs avalées : l'affichage ne doit jamais tomber pour ça. */
export async function persistProspectLinks(prospects: TrialProspect[], links: Map<string, string | null>, inscrite: Set<string>): Promise<void> {
  for (const p of prospects) {
    const ref = links.get(p.id) ?? null;
    try {
      if (ref && !p.linkedRef) {
        await linkProspect({ id: p.id, ref, actor: "Site", reason: "Reliée toute seule à son formulaire d'essai (même nom ou même courriel)" });
        p.linkedRef = ref;
      }
      if (ref && inscrite.has(ref) && p.status !== "inscrite") {
        const saved = await saveProspect({ id: p.id, patch: { status: "inscrite" satisfies ProspectStatus }, actor: "Site" });
        Object.assign(p, saved);
      }
    } catch (e) {
      console.error("Filles à suivre : liaison impossible", p.id, e);
    }
  }
}
