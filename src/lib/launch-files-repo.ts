import { CLUB_ID } from "@/lib/club";
import { createDocumentUpload, deleteDocument, getDocumentsForEntity, registerDocument } from "@/lib/documents-repo";
import { LAUNCH_FILE_GROUPS } from "@/lib/launch-files";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Les fichiers d'une saison à lancer : table `documents` (`season_launch`), stockage privé, admin seulement. */

const db = () => getSupabaseAdminClient() as any;

async function launchId(season: string): Promise<string | null> {
  const { data, error } = await db().from("season_launches").select("id").eq("club_id", CLUB_ID).eq("season_label", season).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.id ?? null;
}

export interface LaunchFile {
  id: string;
  name: string;
  group: string;
  addedAt: string;
}

export async function getLaunchFiles(season: string): Promise<LaunchFile[]> {
  const id = await launchId(season);
  if (!id) return [];
  return (await getDocumentsForEntity("season_launch", id)).map((d) => ({ id: d.id, name: d.file_name, group: d.category, addedAt: d.uploaded_at }));
}

const folder = (id: string) => `lancement/${id}`;
const required = async (season: string) => {
  const id = await launchId(season);
  if (!id) throw new Error("Change d'abord quelque chose dans la page pour créer le lancement de cette saison.");
  return id;
};

export const startLaunchUpload = async (season: string, name: string) => createDocumentUpload(folder(await required(season)), name);

export async function registerLaunchFile(season: string, input: { name: string; group: string; path: string }): Promise<string> {
  const id = await required(season);
  if (!input.path.startsWith(`${folder(id)}/`)) throw new Error("Fichier invalide");
  return registerDocument({ entityType: "season_launch", entityId: id, category: LAUNCH_FILE_GROUPS.includes(input.group) ? input.group : "Autre", fileName: input.name, storagePath: input.path, uploadedBy: "JP" });
}

/** Seulement un fichier de cette saison : jamais le document d'une joueuse ou d'un coach. */
export async function deleteLaunchFile(season: string, id: string): Promise<void> {
  if (!(await getLaunchFiles(season)).some((f) => f.id === id)) throw new Error("Fichier introuvable");
  await deleteDocument(id);
}
