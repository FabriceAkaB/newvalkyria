import { randomUUID } from "node:crypto";

import { playerKey } from "@/lib/acquisition-core";
import { CLUB_ID } from "@/lib/club";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Galerie photo de chaque joueuse (JP, 21 déc. 2026) : photos de la saison et affiches. Une famille ne voit que ses
 *  filles, et seulement quand la galerie de sa fille est ouverte ; sinon aucune adresse d'image ne quitte le serveur. */

const db = () => getSupabaseAdminClient() as any;
const BUCKET = "galerie-joueuses";
const LINK_SECONDS = 3600;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export interface GalleryPhoto {
  id: string;
  kind: "photo" | "affiche";
  season: string | null;
  at: string;
  url: string | null;
}
export interface GalleryGirl {
  key: string;
  name: string;
  group: string;
  photos: number;
  open: boolean;
}

export async function listGalleryGirls(): Promise<GalleryGirl[]> {
  const { data: season } = await db().from("seasons").select("id").eq("is_active", true).limit(1).maybeSingle();
  const [{ data: regs, error }, { data: photos }, { data: access }] = await Promise.all([
    db().from("registrations").select("player_first_name, player_last_name, category_id").eq("season_id", season?.id ?? "").eq("status", "paid"),
    db().from("gallery_photos").select("player_key, player_name").eq("club_id", CLUB_ID).limit(5000),
    db().from("gallery_access").select("player_key").eq("club_id", CLUB_ID)
  ]);
  if (error) throw new Error(error.message);
  const count = new Map<string, number>();
  const out = new Map<string, GalleryGirl>();
  const opened = new Set(((access ?? []) as any[]).map((a) => a.player_key));
  for (const p of (photos ?? []) as any[]) {
    count.set(p.player_key, (count.get(p.player_key) ?? 0) + 1);
    out.set(p.player_key, { key: p.player_key, name: p.player_name, group: "Ancienne", photos: 0, open: opened.has(p.player_key) });
  }
  for (const r of (regs ?? []) as any[]) {
    const key = playerKey(r.player_first_name, r.player_last_name);
    if (key) out.set(key, { key, name: `${String(r.player_first_name ?? "").trim()} ${String(r.player_last_name ?? "").trim()}`.trim(), group: r.category_id ?? "", photos: 0, open: opened.has(key) });
  }
  return [...out.values()].map((g) => ({ ...g, photos: count.get(g.key) ?? 0 })).sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

async function photosOf(key: string): Promise<GalleryPhoto[]> {
  const { data, error } = await db().from("gallery_photos").select("id, kind, season_label, storage_path, created_at").eq("club_id", CLUB_ID).eq("player_key", key).order("created_at", { ascending: false }).limit(300);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as any[];
  if (!rows.length) return [];
  const { data: signed } = await db().storage.from(BUCKET).createSignedUrls(rows.map((r) => r.storage_path), LINK_SECONDS);
  const url = new Map(((signed ?? []) as any[]).map((s) => [s.path, s.signedUrl]));
  return rows.map((r) => ({ id: r.id, kind: r.kind, season: r.season_label ?? null, at: String(r.created_at), url: url.get(r.storage_path) ?? null }));
}
export const getAdminGallery = photosOf;

/** Ce que voit la famille : verrouillée = seulement le nombre de photos qui l'attendent. */
export async function getFamilyGallery(girls: { firstName: string; lastName: string }[]): Promise<{ firstName: string; open: boolean; count: number; photos: GalleryPhoto[] }[]> {
  return Promise.all(
    girls.map(async (g) => {
      const key = playerKey(g.firstName, g.lastName);
      const [{ data: access }, { count }] = await Promise.all([
        db().from("gallery_access").select("player_key").eq("club_id", CLUB_ID).eq("player_key", key).maybeSingle(),
        db().from("gallery_photos").select("id", { count: "exact", head: true }).eq("club_id", CLUB_ID).eq("player_key", key)
      ]);
      const open = Boolean(access);
      return { firstName: g.firstName, open, count: count ?? 0, photos: open ? await photosOf(key) : [] };
    })
  );
}

export async function prepareUpload(key: string, type: string): Promise<{ path: string; url: string }> {
  const ext = EXT[type];
  if (!ext) throw new Error("Photo JPG, PNG ou WebP seulement.");
  if (!(await listGalleryGirls()).some((g) => g.key === key)) throw new Error("Joueuse introuvable.");
  const path = `${key.replace(/[^a-z0-9]+/gi, "-")}/${randomUUID()}.${ext}`;
  const { data, error } = await db().storage.from(BUCKET).createSignedUploadUrl(path);
  if (error) throw new Error(error.message);
  return { path, url: data.signedUrl };
}

export async function addPhoto(input: { key: string; path: string; kind: "photo" | "affiche"; by: string }): Promise<void> {
  const girl = (await listGalleryGirls()).find((g) => g.key === input.key);
  if (!girl || !input.path.startsWith(`${input.key.replace(/[^a-z0-9]+/gi, "-")}/`) || input.path.includes("..")) throw new Error("Photo refusée.");
  const { data: season } = await db().from("seasons").select("label").eq("is_active", true).limit(1).maybeSingle();
  const { error } = await db().from("gallery_photos").insert({ club_id: CLUB_ID, player_key: girl.key, player_name: girl.name, season_label: season?.label ?? null, kind: input.kind, storage_path: input.path, created_by: input.by });
  if (error) throw new Error(error.message);
}

export async function removePhoto(id: string): Promise<void> {
  const { data } = await db().from("gallery_photos").select("storage_path").eq("club_id", CLUB_ID).eq("id", id).maybeSingle();
  if (!data) throw new Error("Photo introuvable.");
  const { error } = await db().storage.from(BUCKET).remove([data.storage_path]);
  if (error) throw new Error(error.message);
  await db().from("gallery_photos").delete().eq("id", id);
}

export async function setGalleryOpen(key: string, open: boolean, by: string): Promise<void> {
  const q = open ? db().from("gallery_access").upsert({ club_id: CLUB_ID, player_key: key, opened_by: by }, { onConflict: "club_id,player_key" }) : db().from("gallery_access").delete().eq("club_id", CLUB_ID).eq("player_key", key);
  const { error } = await q;
  if (error) throw new Error(error.message);
}
