import "server-only";

import { beforeAfterScript, CYCLE_KEY, cycleLabel, cycleWeek, MIN_WEEKS_APART, normalizeCycle, pairForMontage, type BAVideo, type CycleSettings, type MontagePair } from "@/lib/before-after";
import { CLUB_ID } from "@/lib/club";
import { addDays, NO_PUBLISH_BEFORE, torontoDay } from "@/lib/content-machine";
import { getBeforeAfterCycle, PROGRESS_BUCKET } from "@/lib/progress-videos-repo";
import { dayShootPlan, isBoysGroup } from "@/lib/shooting-guide-core";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Le studio avant-après (JP, 10 déc. 2026) : pour chaque fille, l'avant et l'après du cycle de 10 semaines, puis
 *  un reel vertical sans visage fabriqué dans le navigateur et rangé dans la file de publication (Agents du contenu).
 *  Vidéos d'enfants : compartiment privé, liens signés d'une heure, rien de public avant le clic de JP. */

function db() {
  return getSupabaseAdminClient() as any;
}

export { getBeforeAfterCycle };

export async function setBeforeAfterCycle(raw: unknown): Promise<CycleSettings> {
  // Ce qui n'est pas envoyé (prises, gestes) garde sa valeur actuelle.
  const current = await getBeforeAfterCycle();
  const patch = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const cycle = normalizeCycle({ ...current, ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) });
  const { error } = await db().from("app_settings").upsert({ key: CYCLE_KEY, value: JSON.stringify(cycle), updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(error.message);
  // Les vidéos déjà déposées prennent leur semaine dans le nouveau cycle.
  const { data } = await db().from("player_progress_videos").select("id, filmed_on, created_at").eq("club_id", CLUB_ID);
  for (const v of (data ?? []) as any[]) {
    const day = String(v.filmed_on ?? v.created_at).slice(0, 10);
    await db().from("player_progress_videos").update({ cycle_week: cycleWeek(cycle, day) }).eq("id", v.id);
  }
  return cycle;
}

export interface MontageGirl {
  registrationId: string;
  /** Prénom + initiale : jamais le nom complet à l'écran. */
  name: string;
  group: string;
  videos: number;
  /** A sa vidéo de la semaine 0 (ou 1). */
  hasBefore: boolean;
  pair: MontagePair | null;
  /** Déjà un reel avant-après pour cette paire. */
  scriptId: string | null;
}

const initial = (s: string | null | undefined) => (s?.trim() ? `${s.trim()[0].toUpperCase()}.` : "");

export async function listMontageGirls(): Promise<{ cycle: CycleSettings; today: string; girls: MontageGirl[] }> {
  const [cycle, vids, scripts] = await Promise.all([
    getBeforeAfterCycle(),
    db().from("player_progress_videos").select("id, registration_id, filmed_on, created_at, title, gesture, cycle_week, touches_30s").eq("club_id", CLUB_ID).order("created_at"),
    db().from("jp_video_shoots").select("id, inspiration").eq("club_id", CLUB_ID).eq("agent", "avant-apres")
  ]);
  if (vids.error) throw new Error(vids.error.message);
  const byReg = new Map<string, any[]>();
  for (const v of (vids.data ?? []) as any[]) byReg.set(v.registration_id, [...(byReg.get(v.registration_id) ?? []), v]);
  const regIds = [...byReg.keys()];
  const { data: regs } = regIds.length ? await db().from("registrations").select("id, player_first_name, player_last_name, category_id").in("id", regIds) : { data: [] };
  const regById = new Map(((regs ?? []) as any[]).map((r) => [r.id, r]));
  const done = new Map<string, string>();
  for (const s of (scripts.data ?? []) as any[]) if (s.inspiration?.beforeId && s.inspiration?.afterId) done.set(`${s.inspiration.beforeId}:${s.inspiration.afterId}`, s.id);
  const girls: MontageGirl[] = [];
  for (const [registrationId, list] of byReg) {
    const reg = regById.get(registrationId);
    const videos: BAVideo[] = list.map((v) => ({ id: v.id, filmedOn: v.filmed_on ? String(v.filmed_on).slice(0, 10) : null, createdAt: String(v.created_at), title: v.title ?? null, gesture: v.gesture ?? null, cycleWeek: v.cycle_week ?? null, touches: v.touches_30s ?? null }));
    const pair = pairForMontage(videos);
    girls.push({
      registrationId,
      name: reg ? `${String(reg.player_first_name ?? "").trim()} ${initial(reg.player_last_name)}`.trim() : "Joueuse",
      group: reg?.category_id ?? "",
      videos: list.length,
      hasBefore: list.some((v) => v.cycle_week === 0 || v.cycle_week === 1),
      pair,
      scriptId: pair ? (done.get(`${pair.before.id}:${pair.after.id}`) ?? null) : null
    });
  }
  girls.sort((a, b) => Number(!!b.pair) - Number(!!a.pair) || a.group.localeCompare(b.group) || a.name.localeCompare(b.name, "fr"));
  return { cycle, today: torontoDay(new Date()), girls };
}

/** Les deux vidéos d'une paire, en liens signés d'une heure (lus seulement par le studio de l'admin). */
export async function montageSources(registrationId: string, beforeId: string, afterId: string): Promise<{ before: string; after: string }> {
  const { data } = await db().from("player_progress_videos").select("id, storage_path, registration_id").in("id", [beforeId, afterId]);
  const rows = (data ?? []) as any[];
  if (rows.length !== 2 || rows.some((r) => r.registration_id !== registrationId)) throw new Error("Vidéos introuvables.");
  const sign = async (id: string) => {
    const r = rows.find((x) => x.id === id);
    const { data: s, error } = await db().storage.from(PROGRESS_BUCKET).createSignedUrl(r.storage_path, 3600);
    if (error || !s?.signedUrl) throw new Error(error?.message ?? "Lien impossible.");
    return s.signedUrl as string;
  };
  return { before: await sign(beforeId), after: await sign(afterId) };
}

/** Crée (ou retrouve) le reel avant-après d'une paire : une ligne de la file de publication, format sans visage.
 *  Aucun prénom, nom, numéro ni école dans le texte ; JP coche l'autorisation photo avant d'approuver. */
export async function createMontageScript(input: { registrationId: string; beforeId: string; afterId: string; by: string }): Promise<{ id: string; created: boolean }> {
  const { girls } = await listMontageGirls();
  const g = girls.find((x) => x.registrationId === input.registrationId);
  if (!g?.pair || g.pair.before.id !== input.beforeId || g.pair.after.id !== input.afterId) throw new Error(`Il faut l'avant et un après à au moins ${MIN_WEEKS_APART} semaines d'écart.`);
  if (g.scriptId) return { id: g.scriptId, created: false };
  const { count } = await db().from("jp_video_shoots").select("id", { count: "exact", head: true }).eq("club_id", CLUB_ID).eq("agent", "avant-apres");
  const gesture = g.pair.after.gesture ?? g.pair.before.gesture ?? null;
  const s = beforeAfterScript({ weeksApart: g.pair.weeksApart, gesture, seed: count ?? 0, touchesBefore: g.pair.before.touches, touchesAfter: g.pair.after.touches });
  const day = torontoDay(new Date());
  const { data, error } = await db()
    .from("jp_video_shoots")
    .insert({
      club_id: CLUB_ID,
      account: "newvalkyria",
      series: "avant-apres",
      agent: "avant-apres",
      status: "tourne",
      title: s.title,
      hook: s.hook,
      message: s.body,
      shots: "Pieds et ballon seulement : l'avant en haut, l'après en bas, même cadrage.",
      angle: s.angle,
      cta: "essai",
      caption: s.caption,
      format: "reel30",
      post_kind: "essai",
      funnel: "bas",
      content_family: "preuve",
      publish_on: day < NO_PUBLISH_BEFORE ? NO_PUBLISH_BEFORE : addDays(day, 1),
      networks: ["instagram"],
      people: "Personne n'est reconnaissable : pieds et ballon seulement",
      trial_reel: true,
      inspiration: { day, by: input.by, beforeId: input.beforeId, afterId: input.afterId, weeksApart: g.pair.weeksApart, faceless: "pieds-ballon" }
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return { id: data.id, created: true };
}

export interface ShootDay {
  label: string;
  date: string;
  start: string;
  location: string;
  theme: string | null;
  boys: boolean;
  plan: ReturnType<typeof dayShootPlan>;
}

/** Ce que Will filme aujourd'hui (ou au prochain jour de pratique) : une liste par pratique, tirée de son plan. */
export async function getShootDays(): Promise<ShootDay[]> {
  const { getKioskPractices, getKioskPlan } = await import("@/lib/kiosk-practice-repo");
  const { getActivity } = await import("@/lib/coaches-repo");
  const { getActivityRoster } = await import("@/lib/coach-portal-repo");
  const [practices, cycle] = await Promise.all([getKioskPractices(), getBeforeAfterCycle()]);
  const out: ShootDay[] = [];
  for (const p of practices) {
    const activity = p.activityId ? await getActivity(p.activityId).catch(() => null) : null;
    const [plan, roster] = await Promise.all([
      p.activityId ? getKioskPlan(p.activityId).catch(() => null) : Promise.resolve(null),
      activity ? getActivityRoster(activity).catch(() => []) : Promise.resolve([])
    ]);
    out.push({
      label: p.label,
      date: p.date,
      start: p.start.slice(0, 5),
      location: p.location,
      theme: plan?.theme?.theme ?? null,
      boys: isBoysGroup(`${p.label} ${activity?.title ?? ""} ${activity?.category ?? ""}`),
      plan: dayShootPlan({
        blocks: (plan?.blocks ?? []).map((b) => ({ type: b.type, title: b.title, from: b.from, minutes: b.minutes })),
        cycle: cycleLabel(cycle, p.date),
        consentNames: roster.filter((r) => r.imageConsent).map((r) => `${r.firstName} ${initial(r.lastName)}`.trim()),
        boysGroup: isBoysGroup(`${p.label} ${activity?.title ?? ""} ${activity?.category ?? ""}`)
      })
    });
  }
  return out;
}
