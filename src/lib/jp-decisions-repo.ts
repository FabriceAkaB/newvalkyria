import { randomUUID } from "node:crypto";

import { nameSet } from "@/lib/avatar-core";
import { CLUB_ID } from "@/lib/club";
import { norm, type Category } from "@/lib/inbox-agent";
import { cleanDecision, decisionFromReply, DECISIONS_KEY, maskPersonal, MAX_DECISIONS, readDecisions, type DecisionSource, type JpDecision } from "@/lib/jp-decisions";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

const db = () => getSupabaseAdminClient() as any;

export async function getDecisions(): Promise<JpDecision[]> {
  const { data, error } = await db().from("app_settings").select("value").eq("key", DECISIONS_KEY).maybeSingle();
  if (error) throw new Error(error.message);
  return readDecisions(data?.value ?? null);
}

async function write(list: JpDecision[]): Promise<void> {
  const row = { club_id: CLUB_ID, key: DECISIONS_KEY, value: JSON.stringify(list), updated_at: new Date().toISOString() };
  const { data } = await db().from("app_settings").select("key").eq("key", DECISIONS_KEY).maybeSingle();
  const { error } = data ? await db().from("app_settings").update(row).eq("key", DECISIONS_KEY) : await db().from("app_settings").insert(row);
  if (error) throw new Error(error.message);
}

/** Prénoms et noms des familles, pour qu'aucun ne reste dans une décision. */
async function knownNames(extra: (string | null | undefined)[]): Promise<Set<string>> {
  const rows = await Promise.all(["registrations", "session_program_registrations", "sport_etudes_registrations", "boys_trials"].map((t) => db().from(t).select(`player_first_name, player_last_name, ${t === "sport_etudes_registrations" ? "parent_first_name, parent_last_name" : "parent_name"}`).order("created_at", { ascending: false }).limit(1000)));
  if (rows.some((x: any) => x.error)) throw new Error("Lecture des noms impossible : rien n'est gardé.");
  const names = rows.flatMap((x: any) => ((x.data ?? []) as any[]).flatMap((p) => [p.player_first_name, p.player_last_name, p.parent_name, p.parent_first_name, p.parent_last_name]));
  return new Set([...nameSet([...names, ...extra])].map((n) => norm(n)));
}

/** Ajoute ou corrige une décision. Les noms sont retirés même quand JP l'écrit à la main. */
export async function saveDecision(input: Partial<JpDecision> & { situation: string; decision: string }): Promise<JpDecision> {
  const names = await knownNames([]);
  const list = await getDecisions();
  const i = input.id ? list.findIndex((d) => d.id === input.id) : -1;
  if (input.id && i < 0) throw new Error("Décision introuvable.");
  const mask = (s: string | undefined) => maskPersonal(String(s ?? ""), names);
  const base = i >= 0 ? list[i] : null;
  const next = cleanDecision({ ...base, ...input, situation: mask(input.situation), decision: mask(input.decision), why: mask(input.why ?? base?.why), reply: mask(input.reply ?? base?.reply), id: base?.id ?? randomUUID(), at: base?.at ?? input.at ?? new Date().toISOString(), source: base?.source ?? input.source ?? "main" });
  if (!next) throw new Error("Il faut la situation et la décision.");
  if (i >= 0) list[i] = next;
  else {
    const same = list.find((d) => norm(d.situation) === norm(next.situation));
    if (same) return same;
    list.unshift(next);
  }
  await write(list.slice(0, MAX_DECISIONS));
  return next;
}

export async function deleteDecision(id: string): Promise<void> {
  const list = await getDecisions();
  await write(list.filter((d) => d.id !== id));
}

/** Retient comment JP a répondu à un courriel (`reply` null = il a choisi de ne pas répondre). Un échec ne défait
 *  jamais l'envoi. */
export async function rememberReply(row: { subject: string | null; body_text: string | null; category: Category | null; from_name: string | null; sender?: { parentName?: string | null; girls?: string[] } | null }, reply: string | null, source: DecisionSource): Promise<void> {
  try {
    const names = await knownNames([row.from_name, row.sender?.parentName, ...(row.sender?.girls ?? [])]);
    const d = decisionFromReply({ subject: row.subject, received: row.body_text, reply, category: row.category, source, names });
    if (d) await saveDecision(d);
  } catch (e) {
    console.error("[jp-decisions]", e instanceof Error ? e.message : e);
  }
}
