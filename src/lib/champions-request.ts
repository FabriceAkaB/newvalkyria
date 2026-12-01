import { getActivityAttendance } from "@/lib/coach-portal-repo";
import { PARTICIPATED } from "@/lib/coach-report";
import { jsonError } from "@/lib/http";
import { CHAMPION_KINDS, type ChampionKind } from "@/lib/player-points";
import { deleteChampionPost, getActivityChampions, publishChampions } from "@/lib/player-points-repo";
import { getSurveyData } from "@/lib/practice-survey-repo";
import { getRosterPlayersByIds } from "@/lib/match-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Gagnantes du jour sur la borne et dans l'admin (JP, 30 nov. 2026) : plusieurs jeux par pratique, la même fille peut
 *  gagner plusieurs fois, photo si chaque fille a l'autorisation de sa famille ; tout va dans le fil des familles et
 *  dans les points. Mêmes règles que le portail (player-points.ts). */

const MAX_PHOTO = 8 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

export interface ChampionCandidate {
  id: string;
  name: string;
  consent: boolean;
  present: boolean;
}

/** Les filles qu'on peut choisir : attendues ce jour-là ou notées présentes. Absentes en dernier, pas choisissables. */
export async function championCandidates(activityId: string): Promise<ChampionCandidate[]> {
  const [survey, attendance] = await Promise.all([getSurveyData(activityId).catch(() => null), getActivityAttendance(activityId).catch(() => [])]);
  const status = new Map(attendance.map((a) => [a.registration_id, a.status]));
  const roster = survey?.roster ?? [];
  const extra = await getRosterPlayersByIds(attendance.filter((a) => PARTICIPATED.includes(a.status) && !roster.some((r) => r.registrationId === a.registration_id)).map((a) => a.registration_id)).catch(() => []);
  const ids = [...roster.map((r) => r.registrationId), ...extra.map((r) => r.registrationId)];
  const { data } = ids.length ? await (getSupabaseAdminClient() as any).from("registrations").select("id, players(image_consent)").in("id", ids) : { data: [] };
  const consent = new Map(((data ?? []) as any[]).map((r) => [r.id, r.players?.image_consent === true]));
  const nice = (s: string) => s.trim().toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase());
  return [...roster, ...extra]
    .map((r) => {
      const s = status.get(r.registrationId);
      return { id: r.registrationId, name: `${nice(r.firstName)} ${r.lastName.trim().charAt(0).toUpperCase()}.`, consent: consent.get(r.registrationId) ?? false, present: !s || PARTICIPATED.includes(s) };
    })
    .sort((a, b) => Number(b.present) - Number(a.present) || a.name.localeCompare(b.name, "fr"));
}

/** GET la liste, POST une publication, DELETE une publication (l'appelant a déjà vérifié l'accès). */
export async function handleChampions(request: Request, activityId: string, coachId: string | null): Promise<Response> {
  if (request.method === "GET") return Response.json({ posts: await getActivityChampions(activityId) });
  if (request.method === "DELETE") {
    const body = (await request.json().catch(() => null)) as { postId?: string } | null;
    if (!body?.postId) return jsonError("Paramètres invalides", 400);
    await deleteChampionPost(body.postId, activityId);
    return Response.json({ ok: true, posts: await getActivityChampions(activityId) });
  }
  const form = await request.formData().catch(() => null);
  if (!form) return jsonError("Paramètres invalides", 400);
  const kind = String(form.get("kind") ?? "") as ChampionKind;
  if (!CHAMPION_KINDS.some((k) => k.kind === kind)) return jsonError("Type de gagnante invalide", 400);
  let ids: string[] = [];
  try {
    ids = JSON.parse(String(form.get("registrationIds") ?? "[]"));
  } catch {
    ids = [];
  }
  if (!Array.isArray(ids) || !ids.length || ids.some((x) => typeof x !== "string")) return jsonError("Choisis au moins une fille.", 400);
  const candidates = new Map((await championCandidates(activityId)).map((c) => [c.id, c]));
  if (ids.some((x) => !candidates.get(x)?.present)) return jsonError("Une de ces filles n'était pas à cette pratique.", 422);
  const file = form.get("photo");
  let photo: { bytes: Uint8Array; contentType: string } | null = null;
  if (file && typeof file !== "string" && file.size > 0) {
    if (file.size > MAX_PHOTO) return jsonError("Photo trop lourde (8 Mo au plus).", 413);
    photo = { bytes: new Uint8Array(await file.arrayBuffer()), contentType: TYPES.includes(file.type) ? file.type : "image/jpeg" };
  }
  const clientId = String(form.get("clientId") ?? "");
  const result = await publishChampions({ activityId, kind, registrationIds: ids, title: String(form.get("title") ?? ""), specialPoints: Number(form.get("points")), coachId, photo, clientId: /^[A-Za-z0-9-]{8,64}$/.test(clientId) ? clientId : null });
  const posts = await getActivityChampions(activityId);
  if (result.error && !result.postId) return Response.json({ error: result.error, posts }, { status: 422 });
  return Response.json({ ok: true, error: result.error, posts });
}
