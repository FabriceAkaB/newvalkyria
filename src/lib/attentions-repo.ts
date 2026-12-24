import "server-only";

import { ATTENTIONS_KEY, attentionMoney, attentionStatusFor, canSpend, readAttentionBudget, type Attention, type AttentionBudget } from "@/lib/attentions";
import { CLUB_ID } from "@/lib/club";
import { getCoaches } from "@/lib/coaches-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { syncRefTask } from "@/lib/team-tasks-repo";

const db = () => getSupabaseAdminClient() as any;
const DECISION_REF = (id: string) => `attention:${id}`;

export async function getAttentionBudget(): Promise<AttentionBudget> {
  const { data, error } = await db().from("app_settings").select("value").eq("key", ATTENTIONS_KEY).maybeSingle();
  if (error) throw new Error(error.message);
  return readAttentionBudget(data?.value ?? null);
}

export async function saveAttentionBudget(raw: unknown): Promise<void> {
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: ATTENTIONS_KEY, value: JSON.stringify(readAttentionBudget(raw)), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}

export async function listAttentions(season: string): Promise<Attention[]> {
  const { data, error } = await db().from("coach_attentions").select("*, coach:coaches(first_name, last_name)").eq("club_id", CLUB_ID).eq("season", season).order("created_at", { ascending: false }).limit(1000);
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map((x) => ({ id: x.id, coachId: x.coach_id, coach: `${x.coach?.first_name ?? ""} ${x.coach?.last_name ?? ""}`.trim(), player: x.player_name, what: x.what, why: x.why, cents: x.cents, status: x.status, at: x.created_at }));
}

/** Un coach note ce qu'il a acheté, ou demande plus que son maximum. Le droit et le budget se revérifient ici. */
export async function addAttention(coachId: string, input: { player: string; what: string; why: string; cents: number }): Promise<Attention["status"]> {
  const b = await getAttentionBudget();
  if (!canSpend(b, coachId)) throw new Error("Ce budget n'est pas ouvert pour toi.");
  const status = attentionStatusFor(input.cents, b, attentionMoney(b, await listAttentions(b.season)).leftCents);
  const { data, error } = await db().from("coach_attentions").insert({ club_id: CLUB_ID, season: b.season, coach_id: coachId, player_name: input.player, what: input.what, why: input.why, cents: input.cents, status }).select("id").single();
  if (error) throw new Error(error.message);
  if (status === "demandee") {
    await syncRefTask(DECISION_REF(data.id), { title: `Petite attention à approuver : ${input.what}, ${(input.cents / 100).toFixed(2).replace(".", ",")} $`, details: `Pour ${input.player}. ${input.why} Réponds dans Argent des employés › Petites attentions.`, due: new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" }) });
  }
  return status;
}

/** JP accepte, refuse ou marque remboursée. Le site ne verse jamais rien. */
export async function decideAttention(id: string, status: "acceptee" | "refusee" | "remboursee"): Promise<void> {
  const { data, error } = await db().from("coach_attentions").update({ status, decided_at: new Date().toISOString() }).eq("club_id", CLUB_ID).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Cette dépense n'existe plus : recharge la page.");
  await syncRefTask(DECISION_REF(id), { title: "", done: true, doneNote: status === "refusee" ? "Refusée" : "Acceptée" });
}

/** Tout ce que JP voit : le budget, chaque dépense de sa saison, et les coachs actifs (comptes d'essai exclus). */
export async function getAttentionsView(): Promise<{ budget: AttentionBudget; list: Attention[]; coaches: { id: string; name: string }[] }> {
  const budget = await getAttentionBudget();
  const [list, coaches] = await Promise.all([listAttentions(budget.season), getCoaches()]);
  return { budget, list, coaches: coaches.filter((c) => c.status === "active" && !/d[ée]mo/i.test(c.last_name)).map((c) => ({ id: c.id, name: `${c.first_name} ${c.last_name}` })) };
}
