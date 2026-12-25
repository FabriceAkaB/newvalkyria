import "server-only";

import { getClientBook } from "@/lib/client-book-repo";
import { CLUB_ID } from "@/lib/club";
import { createDocumentUpload, deleteDocument, getDocumentsForEntity, registerDocument } from "@/lib/documents-repo";
import { venueHourlyCents } from "@/lib/launch-calculator";
import { listScenarios, torontoToday } from "@/lib/launch-scenarios-repo";
import { samePlace } from "@/lib/launch-schedule";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { cancelAlert, createBook, normalizeBook, normalizeMethod, type Method, type NewBook, type VenueBook } from "@/lib/venue-launch";
import { familiesAround, groupVenues, VENUE_FILE_GROUPS, type OpenVenue, type SectorFamily, type VenueFile } from "@/lib/venue-launch-facts";

/** Livres de lancement : une ligne de `app_settings` par livre (« livre_lieu:<id> »), et la méthode dans
 *  « methode_lancement_lieu ». Admin seulement. Les contrats, les séances et les familles sont relus dans leurs tables. */

const db = () => getSupabaseAdminClient() as any;
const BOOK = "livre_lieu:";
const METHOD = "methode_lancement_lieu";
const parse = (v: unknown) => (typeof v === "string" ? JSON.parse(v) : v);

export async function getMethod(): Promise<Method> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", METHOD).maybeSingle();
  if (error) throw new Error(error.message);
  return normalizeMethod(data?.value ? parse(data.value) : null);
}

export async function listBooks(today = torontoToday()): Promise<VenueBook[]> {
  const { data, error } = await db().from("app_settings").select("key, value").eq("club_id", CLUB_ID).like("key", `${BOOK}%`);
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map((r) => normalizeBook(parse(r.value), today)).sort((a, b) => (b.openedOn ?? b.startedOn).localeCompare(a.openedOn ?? a.startedOn) || a.name.localeCompare(b.name, "fr"));
}

export async function getBook(id: string, today = torontoToday()): Promise<VenueBook | null> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", BOOK + id).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.value ? normalizeBook(parse(data.value), today) : null;
}

/** Change une ligne sans jamais écraser ce qu'un autre appareil vient d'écrire : si elle a bougé entre-temps, on relit et
 *  on refait le changement par-dessus. */
async function change<T extends { updatedAt: string | null }>(key: string, read: (value: unknown) => T | null, f: (current: T | null) => T): Promise<T> {
  for (let i = 0; i < 4; i++) {
    const { data, error } = await db().from("app_settings").select("value, updated_at").eq("club_id", CLUB_ID).eq("key", key).maybeSingle();
    if (error) throw new Error(error.message);
    const updatedAt = new Date().toISOString();
    const next = { ...f(read(data ? parse(data.value) : null)), updatedAt };
    const row = { value: JSON.stringify(next), updated_at: updatedAt };
    if (data) {
      const res = await db().from("app_settings").update(row).eq("club_id", CLUB_ID).eq("key", key).eq("updated_at", data.updated_at).select("key");
      if (res.error) throw new Error(res.error.message);
      if (res.data?.length) return next;
    } else {
      const res = await db().from("app_settings").insert({ club_id: CLUB_ID, key, ...row });
      if (!res.error) return next;
      if (res.error.code !== "23505") throw new Error(res.error.message);
    }
  }
  throw new Error("Ce livre change sur un autre appareil. Réessaie dans un instant.");
}

export const changeMethod = (f: (m: Method) => Method) => change<Method>(METHOD, normalizeMethod, (m) => normalizeMethod(f(m!)));

export async function changeBook(id: string, f: (b: VenueBook, today: string) => VenueBook): Promise<VenueBook> {
  const today = torontoToday();
  return change<VenueBook>(BOOK + id, (v) => (v ? normalizeBook(v, today) : null), (b) => {
    if (!b) throw new Error("Livre introuvable.");
    return normalizeBook(f(b, today), today);
  });
}

/** `id` vient de l'écran : un envoi refait après une coupure ne crée jamais deux livres. */
export async function addBook(input: NewBook): Promise<VenueBook> {
  const [method, books] = await Promise.all([getMethod(), listBooks()]);
  const known = books.find((b) => b.id === input.id);
  if (known) return known;
  const today = torontoToday();
  return change<VenueBook>(BOOK + input.id, (v) => (v ? normalizeBook(v, today) : null), (b) => b ?? createBook(input, method, today));
}

// ── Ce que le site sait déjà d'un lieu ──

/** Lieux où l'académie a déjà joué ou signé un contrat, avec la première séance, le nombre de séances et les contrats. */
export async function getOpenVenues(today = torontoToday()): Promise<OpenVenue[]> {
  const sessions: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db().from("coach_activities").select("id, activity_date, location, mcs_cancelled").is("organization", null).not("location", "is", null).lte("activity_date", today).order("activity_date").order("id").range(from, from + 999);
    if (error) throw new Error(error.message);
    sessions.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  const { data: rentals, error } = await db().from("venue_rentals").select("id, venue, address, space, period, hours, total_cents, tax_included").order("created_at");
  if (error) throw new Error(error.message);
  return groupVenues(
    sessions.filter((s) => !s.mcs_cancelled).map((s) => ({ date: String(s.activity_date).slice(0, 10), location: s.location })),
    ((rentals ?? []) as any[]).map((r) => ({ id: r.id, venue: r.venue, address: r.address ?? "", space: r.space ?? "", period: r.period ?? "", hours: Number(r.hours) || 0, totalCents: r.total_cents, hourlyCents: venueHourlyCents(r.total_cents, Number(r.hours) || 0), taxIncluded: Boolean(r.tax_included) }))
  );
}
export const venueOf = (venues: OpenVenue[], name: string): OpenVenue | null => venues.find((v) => samePlace(v.name, name)) ?? null;

export const getSectorFamilies = async (city: string, radiusKm: number): Promise<SectorFamily[]> => (city ? familiesAround(await getClientBook(), city, radiusKm) : []);

export interface ScenarioChoice {
  id: string;
  name: string;
  /** Enfants pour ne rien perdre d'après la fiche ; par semaine pour un camp. */
  breakEven: number | null;
  provisional: boolean;
}
export async function getScenarioChoices(): Promise<ScenarioChoice[]> {
  return (await listScenarios()).map((s) => {
    const n = s.results.ready ? s.results.breakEvenCount : null;
    return { id: s.id, name: s.name, breakEven: n === null ? null : s.inputs.format === "camp" && s.inputs.weeks > 0 ? Math.ceil(n / s.inputs.weeks) : n, provisional: s.results.provisional };
  });
}

// ── Fichiers : table `documents`, même accès que ceux du lancement d'une saison (JP seulement) ──

const folder = (id: string) => `lancement-lieu/${id}`;
export async function getBookFiles(id: string): Promise<VenueFile[]> {
  return (await getDocumentsForEntity("season_launch", id)).map((d) => ({ id: d.id, name: d.file_name, group: d.category, addedAt: d.uploaded_at }));
}
const required = async (id: string) => {
  if (!(await getBook(id))) throw new Error("Livre introuvable.");
  return id;
};
export const startBookUpload = async (id: string, name: string) => createDocumentUpload(folder(await required(id)), name);
export async function registerBookFile(id: string, input: { name: string; group: string; path: string }): Promise<string> {
  await required(id);
  if (!input.path.startsWith(`${folder(id)}/`)) throw new Error("Fichier invalide");
  return registerDocument({ entityType: "season_launch", entityId: id, category: VENUE_FILE_GROUPS.includes(input.group) ? input.group : "Autre", fileName: input.name, storagePath: input.path, uploadedBy: "JP" });
}
/** Seulement un fichier de ce livre. */
export async function deleteBookFile(id: string, fileId: string): Promise<void> {
  if (!(await getBookFiles(id)).some((f) => f.id === fileId)) throw new Error("Fichier introuvable");
  await deleteDocument(fileId);
}

/** Pour Aujourd'hui : terrains à annuler bientôt faute de familles. */
export async function getCancelAlerts(today = torontoToday()): Promise<{ id: string; name: string; text: string; late: boolean }[]> {
  const [method, books] = await Promise.all([getMethod(), listBooks(today)]);
  return books.flatMap((b) => {
    const a = cancelAlert(b, method, today);
    return a ? [{ id: b.id, name: b.name, text: a.text, late: a.late }] : [];
  });
}
