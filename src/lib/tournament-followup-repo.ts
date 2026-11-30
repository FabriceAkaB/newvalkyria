import { env } from "@/lib/env";
import { matchTeams } from "@/lib/family-access";
import { loadAccessBase } from "@/lib/family-access-repo";
import { sameMemberName } from "@/lib/mcs-rules";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { syncRefTask } from "@/lib/team-tasks-repo";
import { FOLLOWUP_STEPS, followupProgress, interestByDate, readFollowup, stanceOf, type DateInterest, type SurveyAnswer, type TournamentMode } from "@/lib/tournament-followup";
import { getTournament, playerSurveyQuestion } from "@/lib/tournaments-repo";

/** Suivi des tournois et compétitions (JP, 30 nov. 2026) : étapes cochées dans `presentation.tournament.followup`,
 *  prochaine étape dans les tâches de JP (ref `tournoi:<slug>:suivi`), et réponses du sondage date par date. */

function db() {
  return getSupabaseAdminClient() as any;
}

export async function saveFollowup(slug: string, patch: { mode?: TournamentMode; step?: string; done?: boolean; note?: string; by?: string }): Promise<void> {
  const found = await getTournament(slug);
  if (!found) throw new Error("Tournoi introuvable.");
  const pres = found.tournament.presentation as Record<string, any>;
  const f = readFollowup(pres);
  if (patch.mode) f.mode = patch.mode;
  if (patch.step) {
    if (!FOLLOWUP_STEPS[f.mode].some((s) => s.key === patch.step)) throw new Error("Étape inconnue.");
    if (patch.done === true && !f.done[patch.step]) f.done[patch.step] = { at: new Date().toISOString(), by: patch.by ?? "JP" };
    if (patch.done === false) delete f.done[patch.step];
    if (patch.note !== undefined) {
      if (patch.note.trim()) f.notes[patch.step] = patch.note.trim().slice(0, 500);
      else delete f.notes[patch.step];
    }
  }
  const { error } = await db().from("session_programs").update({ presentation: { ...pres, tournament: { ...(pres.tournament ?? {}), followup: f } }, updated_at: new Date().toISOString() }).eq("slug", slug);
  if (error) throw new Error(error.message);
  // La prochaine étape entre dans les tâches de JP dès que la décision d'y aller est prise.
  if (!f.done.decision) return;
  const p = followupProgress(f);
  await syncRefTask(`tournoi:${slug}:suivi`, {
    title: p.next ? `${found.tournament.name} : ${p.next.label}` : `${found.tournament.name} : suivi terminé`,
    details: p.next ? `${p.next.hint} Étape ${p.done + 1} sur ${p.total} : ${env.publicSiteUrl}/admin/tournois/${slug}` : null,
    due: new Date(Date.now() + 7 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Toronto" }),
    ...(p.next ? {} : { done: true, doneNote: "Toutes les étapes sont faites" })
  });
}

export interface TournamentSurvey {
  id: string;
  title: string;
  sent: number;
  answered: number;
  dates: DateInterest[];
  /** Familles qui ont dit non, et celles qui n'ont pas répondu. */
  no: SurveyAnswer[];
  silent: { players: string; parentName: string }[];
  comments: SurveyAnswer[];
  teamSizes: Record<string, number>;
}

/** Le dernier sondage d'intérêt sur les tournois, avec l'équipe réelle de chaque fille (MonClubSportif). */
export async function getTournamentSurvey(): Promise<TournamentSurvey | null> {
  const { data: surveys } = await db().from("surveys").select("id, title, questions").eq("kind", "interet").neq("status", "brouillon").order("created_at", { ascending: false });
  const survey = ((surveys ?? []) as any[]).find((s) => (s.questions ?? []).some((q: any) => q.id === playerSurveyQuestion));
  const question = survey?.questions.find((q: any) => q.id === "tournois");
  if (!survey || !question) return null;
  const [{ data: invites }, base] = await Promise.all([
    db().from("survey_invites").select("id, parent_name, player_names, survey_responses(answers)").eq("survey_id", survey.id),
    loadAccessBase()
  ]);
  const girls = [...base.girls.values()];
  const answers: SurveyAnswer[] = [];
  const silent: TournamentSurvey["silent"] = [];
  let answered = 0;
  for (const i of (invites ?? []) as any[]) {
    const raw = Array.isArray(i.survey_responses) ? i.survey_responses[0] : i.survey_responses;
    if (!raw) {
      silent.push({ players: i.player_names ?? "", parentName: i.parent_name ?? "" });
      continue;
    }
    answered++;
    const names = String(i.player_names ?? "").split(",").map((s: string) => s.trim()).filter(Boolean);
    const list: SurveyAnswer[] = names.map((n: string) => {
      const g = girls.find((x) => sameMemberName(n, x.firstName, x.lastName));
      return { player: n, team: (g && matchTeams(g)[0]) ?? null, parentName: i.parent_name ?? "", stance: stanceOf(raw.answers?.[playerSurveyQuestion]), dates: ((raw.answers?.tournois ?? []) as unknown[]).map(String), comment: String(raw.answers?.commentaire ?? "").trim() || null };
    });
    // Deux enfants, dont un hors de nos équipes : seule la joueuse d'une équipe compte.
    answers.push(...(list.some((x) => x.team) ? list.filter((x) => x.team) : list));
  }
  const teamSizes: Record<string, number> = {};
  for (const g of girls) for (const t of matchTeams(g)) teamSizes[t] = (teamSizes[t] ?? 0) + 1;
  return { id: survey.id, title: survey.title, sent: (invites ?? []).length, answered, dates: interestByDate(question.options as string[], answers), no: answers.filter((x) => x.stance === "non"), silent, comments: answers.filter((x) => x.comment), teamSizes };
}
