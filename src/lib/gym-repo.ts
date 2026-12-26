import { createHash, randomBytes } from "node:crypto";

import { cookies } from "next/headers";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { CLUB_ID } from "@/lib/club";
import { cleanDay, cleanSettings, review, type DayLog, type GymSettings } from "@/lib/gym";
import { verifyPassword } from "@/lib/password";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Accès et données de la gym de JP (JP, 26 déc. 2026). Son code court n'ouvre QUE la gym : il a son propre témoin et sa propre table,
 *  il ne devient jamais une session de l'admin. Le code est gardé haché (`app_settings` « gym_code »), jamais dans le dépôt. */

const db = () => getSupabaseAdminClient() as any;
export const GYM_COOKIE = "nv_gym";
export const GYM_TTL_SECONDS = 60 * 60 * 24 * 90;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

async function setting(key: string): Promise<any> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", key).maybeSingle();
  if (error) throw new Error(error.message);
  try {
    return typeof data?.value === "string" ? JSON.parse(data.value) : (data?.value ?? null);
  } catch {
    return null;
  }
}
async function store(key: string, value: unknown): Promise<void> {
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key, value: JSON.stringify(value), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}

/** Six chiffres ; les espaces ne comptent pas. */
export async function isGymCode(typed: string): Promise<boolean> {
  const code = typed.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(code)) return false;
  const saved = await setting("gym_code").catch(() => null);
  return typeof saved?.hash === "string" && verifyPassword(code, saved.hash);
}
export async function openGym(): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const { error } = await db().from("jp_gym_access").insert({ token_hash: hash(token), expires_at: new Date(Date.now() + GYM_TTL_SECONDS * 1000).toISOString() });
  if (error) throw new Error(error.message);
  return token;
}
export async function closeGym(): Promise<void> {
  const token = (await cookies()).get(GYM_COOKIE)?.value;
  if (token) await db().from("jp_gym_access").delete().eq("token_hash", hash(token));
}
/** JP connecté à l'admin, ou un appareil ouvert avec son code. Jamais la gérante ni la borne. */
export async function canSeeGym(): Promise<boolean> {
  const token = (await cookies()).get(GYM_COOKIE)?.value;
  if (token) {
    const { data } = await db().from("jp_gym_access").select("expires_at").eq("token_hash", hash(token)).maybeSingle();
    if (data && Date.parse(data.expires_at) > Date.now()) return true;
  }
  return (await getCurrentAdminRole()) === "admin";
}

export async function getGymDays(): Promise<DayLog[]> {
  const { data, error } = await db().from("jp_gym_days").select("data").eq("club_id", CLUB_ID).order("day").limit(1000);
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).flatMap((r) => cleanDay(r.data) ?? []);
}
export const getGymSettings = async (): Promise<GymSettings> => cleanSettings(await setting("gym_reglages"));
export const saveGymSettings = async (raw: unknown): Promise<GymSettings> => {
  const old = await getGymSettings();
  // Une page ouverte avant cette nouveauté n'envoie pas les preuves : elles ne s'effacent pas.
  const r = (raw ?? {}) as Partial<GymSettings>;
  const next = cleanSettings({ ...r, daily: r.daily ?? old.daily, profile: r.profile ?? old.profile, extra: r.extra ?? old.extra, changedOn: r.changedOn === undefined ? old.changedOn : r.changedOn });
  if (next.weights.length > old.weights.length || next.weights.at(-1)?.on !== old.weights.at(-1)?.on) await syncWeighTask(next).catch((e) => console.error("tâche pesée", e));
  await store("gym_reglages", next);
  // Une nuit de 7 heures compte aussi dans l'habitude « Sommeil », sans remplacer un chiffre qu'il y a déjà noté.
  for (const p of next.daily.filter((x) => x.sleep && !old.daily.some((o) => o.on === x.on && o.sleep)).slice(-7)) {
    try {
      const { getHabitLogs, getHabits, logHabit } = await import("@/lib/jp-repo");
      const sleep = (await getHabits()).find((h) => /sommeil/i.test(h.name) && h.kind === "nombre");
      if (sleep && !(await getHabitLogs(p.on, p.on)).some((l) => l.habit_id === sleep.id)) await logHabit(sleep.id, p.on, 7);
    } catch (e) {
      console.error("habitude sommeil", e);
    }
  }
  return next;
};

/** Range une séance. Une copie plus vieille n'écrase jamais une plus récente ; la réponse est ce qui est gardé. */
export async function saveGymDay(raw: unknown): Promise<DayLog> {
  const next = cleanDay(raw);
  if (!next) throw new Error("Séance illisible.");
  const { data, error } = await db().from("jp_gym_days").select("data").eq("club_id", CLUB_ID).eq("day", next.day).maybeSingle();
  if (error) throw new Error(error.message);
  const old = data ? cleanDay(data.data) : null;
  if (old && old.rev > next.rev) return old;
  const { error: e2 } = await db().from("jp_gym_days").upsert({ club_id: CLUB_ID, day: next.day, workout: next.workout, data: next, finished_at: next.finishedAt, updated_at: new Date().toISOString() }, { onConflict: "club_id,day" });
  if (e2) throw new Error(e2.message);
  // L'habitude « Gym » de l'espace JP se coche toute seule ; un raté ici ne bloque jamais la séance.
  if (next.finishedAt && !old?.finishedAt) {
    try {
      const { getHabits, logHabit } = await import("@/lib/jp-repo");
      const gym = (await getHabits()).find((h) => /\bgym\b/i.test(h.name));
      if (gym) await logHabit(gym.id, next.day, 1);
    } catch (e) {
      console.error("habitude gym", e);
    }
  }
  return next;
}

/** « Te peser » dans Ma journée chaque lundi, cochée toute seule à la pesée (cron `pratiques`, 2 fois par jour). */
export async function syncWeighTask(settings?: GymSettings): Promise<void> {
  const { syncRefTask } = await import("@/lib/team-tasks-repo");
  const s = settings ?? (await getGymSettings());
  if (!s.weights.length) return;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const r = review(today, s);
  await syncRefTask("gym:pesee", { title: "⚖️ Te peser et lire ton bilan (2 minutes, avant de déjeuner)", details: `Ouvre Ma gym, onglet Objectif.\nhttps://www.newvalkyria.com/gym/seance`, due: today, done: !r.weighDue, doneNote: "Pesée notée" });
}

/** Images dans le stockage privé : jamais d'adresse publique. */
export async function getGymImage(name: string): Promise<Blob | null> {
  if (!/^[a-z0-9-]{2,60}$/.test(name)) return null;
  const { data } = await db().storage.from("documents").download(`jp-gym/${name}.webp`);
  return data ?? null;
}
