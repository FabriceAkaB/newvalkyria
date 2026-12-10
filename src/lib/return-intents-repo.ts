import "server-only";

import { byProgram, FAMILY_CHILDREN_ID, FAMILY_SOCCER_ID, familyPortrait, girlIntents, RETURN_QUESTION_ID, type FamilyPortrait, type GirlIntent, type ProgramIntent } from "@/lib/return-intents";
import { getActiveSeasonId } from "@/lib/season-admin-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

export interface ReturnOverview {
  seasonId: string | null;
  girls: GirlIntent[];
  programs: ProgramIntent[];
  totals: { oui: number; peutEtre: number; non: number; sansReponse: number; promisedCents: number; likelyCents: number };
}

/** Les filles payées de la saison active et ce que leur famille a répondu à « Comptez-vous la réinscrire ? » dans les
 *  sondages des bulletins (mi-saison puis fin de saison : la plus récente compte). */
export async function getReturnOverview(): Promise<ReturnOverview> {
  const db = getSupabaseAdminClient() as any;
  const seasonId = await getActiveSeasonId();
  const empty = { seasonId, girls: [], programs: [], totals: { oui: 0, peutEtre: 0, non: 0, sansReponse: 0, promisedCents: 0, likelyCents: 0 } };
  if (!seasonId) return empty;
  const [{ data: regs }, { data: programs }, { data: surveys }] = await Promise.all([
    db.from("registrations").select("player_first_name, player_last_name, parent_email, program_id").eq("season_id", seasonId).eq("status", "paid"),
    db.from("programs").select("id, name, price_cents").eq("season_id", seasonId),
    db.from("surveys").select("id").eq("kind", "bulletin")
  ]);
  const prog = new Map<string, any>(((programs ?? []) as any[]).map((p) => [p.id, p]));
  const ids = ((surveys ?? []) as any[]).map((s) => s.id);
  const { data: resp } = ids.length
    ? await db.from("survey_responses").select("answers, created_at, invite:survey_invites(parent_email, player_names)").in("survey_id", ids)
    : { data: [] };
  const seen = new Set<string>();
  const girls = ((regs ?? []) as any[])
    .map((r) => ({
      name: [r.player_first_name, r.player_last_name].map((s: any) => String(s ?? "").trim()).filter(Boolean).join(" "),
      parentEmail: String(r.parent_email ?? ""),
      program: prog.get(r.program_id)?.name ?? r.program_id ?? "Sans programme",
      priceCents: Number(prog.get(r.program_id)?.price_cents ?? 0)
    }))
    .filter((g) => {
      const k = g.name.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  const responses = ((resp ?? []) as any[])
    .filter((r) => r.invite?.parent_email)
    .map((r) => ({ parentEmail: r.invite.parent_email, playerNames: r.invite.player_names ?? null, answer: r.answers?.[RETURN_QUESTION_ID], at: r.created_at }));
  const list = girlIntents(responses, girls);
  const per = byProgram(list);
  const totals = per.reduce(
    (t, p) => ({ oui: t.oui + p.oui, peutEtre: t.peutEtre + p.peutEtre, non: t.non + p.non, sansReponse: t.sansReponse + p.sansReponse, promisedCents: t.promisedCents + p.promisedCents, likelyCents: t.likelyCents + p.likelyCents }),
    empty.totals
  );
  return { seasonId, girls: list, programs: per, totals };
}

/** Portrait des familles membres : réponses des sondages des bulletins (la plus récente de chaque famille). */
export async function getFamilyPortrait(): Promise<FamilyPortrait> {
  const db = getSupabaseAdminClient() as any;
  const { data: surveys } = await db.from("surveys").select("id").eq("kind", "bulletin");
  const ids = ((surveys ?? []) as any[]).map((s) => s.id);
  const { data: resp } = ids.length
    ? await db.from("survey_responses").select("answers, created_at, invite:survey_invites(parent_email)").in("survey_id", ids)
    : { data: [] };
  return familyPortrait(
    ((resp ?? []) as any[])
      .filter((r) => r.invite?.parent_email)
      .map((r) => ({ parentEmail: r.invite.parent_email, children: r.answers?.[FAMILY_CHILDREN_ID], soccer: r.answers?.[FAMILY_SOCCER_ID], at: r.created_at }))
  );
}
