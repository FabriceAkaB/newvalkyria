import { CLUB_ID } from "@/lib/club";
import { normalizeBoxCosts, type BoxCosts, type BoxInfo } from "@/lib/jersey-box";
import { getAllLeads } from "@/lib/repositories";
import { ETE_SEASON_KEY, ETE_SEASON_LABEL } from "@/lib/revenue-calc";
import { getSeasonRegistrations, getSeasons } from "@/lib/season-admin-repo";
import { jerseyLabel, jerseySeasonEnded, jerseySeasonOf } from "@/lib/season-jersey";
import { getJerseySettings } from "@/lib/season-jersey-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

function db() {
  return getSupabaseAdminClient() as any;
}

/** Nombre de sacs offerts aux premiers payants d'une saison "hiver" — même
 *  seuil que l'offre boutique existante (voir /api/inscription/offre-sac). */
const FREE_BAG_THRESHOLD = 30;

export type UniformKitSourceType = "lead" | "registration";

export interface UniformKitRow {
  sourceType: UniformKitSourceType;
  sourceId: string;
  seasonKey: string;
  seasonLabel: string;
  playerName: string;
  ageLabel: string;
  parentName: string;
  parentPhone: string;
  items: string[];
  includesSac: boolean;
  delivered: boolean;
  deliveredAt: string | null;
  deliveredBy: string | null;
  registeredAt: string;
  /** La boîte livrée à la maison : mesures, nom, numéro, tournée. */
  box: BoxInfo;
}

const boxOf = (k: any): BoxInfo => ({
  shirtSize: k?.shirt_size ?? "",
  shortSize: k?.short_size ?? "",
  sockSize: k?.sock_size ?? "",
  shirtName: k?.shirt_name ?? "",
  shirtNumber: k?.shirt_number === null || k?.shirt_number === undefined ? "" : String(k.shirt_number),
  address: k?.address ?? "",
  note: k?.box_note ?? "",
  ready: Boolean(k?.box_ready_at),
  deliverOn: k?.deliver_on ? String(k.deliver_on).slice(0, 10) : null,
  videoReceived: Boolean(k?.video_received_at),
  carrier: k?.carrier ?? "",
  tracking: k?.tracking_number ?? ""
});

function childNameFromGoal(goal: string): string {
  const match = goal.match(/Joueuse:\s*([^·]+)/);
  return match?.[1]?.trim() || "";
}

/** Le kit de base (maillot + short + bas) est inclus avec toute inscription
 *  payée — jamais un achat boutique séparé. Le maillot est celui de la saison
 *  (JP, 4 déc. 2026) : une couleur l'été, une autre l'hiver, offert à chaque
 *  fille à chaque saison (réglages dans Inventaire du matériel) ; une saison
 *  terminée garde « Chandail ». La saison Été
 *  n'offre pas de sac ; les saisons du système multi-saisons (hiver et
 *  suivantes) offrent un sac gratuit aux 30 premiers payants, selon leur ordre
 *  d'inscription. */
export async function getBaseUniformList(filterSeasonKey?: string): Promise<UniformKitRow[]> {
  const [seasons, kitRows, jerseys] = await Promise.all([
    getSeasons(),
    db().from("registration_uniform_kits").select("*"),
    getJerseySettings()
  ]);
  if (kitRows.error) throw new Error(kitRows.error.message);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

  const kitBySource = new Map<string, any>();
  for (const k of kitRows.data ?? []) kitBySource.set(`${k.source_type}:${k.source_id}`, k);

  const rows: UniformKitRow[] = [];

  if (!filterSeasonKey || filterSeasonKey === ETE_SEASON_KEY) {
    const leads = await getAllLeads();
    const paidLeads = leads.filter((l) => l.status === "paid" && !l.is_waitlist).sort((a, b) => a.created_at.localeCompare(b.created_at));
    for (const lead of paidLeads) {
      const kit = kitBySource.get(`lead:${lead.id}`);
      rows.push({
        sourceType: "lead",
        sourceId: lead.id,
        seasonKey: ETE_SEASON_KEY,
        seasonLabel: ETE_SEASON_LABEL,
        playerName: childNameFromGoal(lead.goal) || "Sans nom",
        ageLabel: lead.player_age,
        parentName: lead.parent_name,
        parentPhone: lead.phone,
        // L'été 2026 est terminé : son chandail garde son nom, la couleur réglée sert les saisons à venir.
        items: [jerseyLabel("ete", jerseys, { ended: true }), "Short", "Bas"],
        includesSac: false,
        delivered: Boolean(kit?.delivered),
        deliveredAt: kit?.delivered_at ?? null,
        deliveredBy: kit?.delivered_by ?? null,
        registeredAt: lead.created_at,
        box: boxOf(kit)
      });
    }
  }

  for (const season of seasons.filter((s) => s.id !== ETE_SEASON_KEY)) {
    if (filterSeasonKey && season.id !== filterSeasonKey) continue;
    const registrations = await getSeasonRegistrations(season.id);
    const jersey = jerseyLabel(jerseySeasonOf(season.id, season.label), jerseys, { ended: jerseySeasonEnded(season.ends_on, today) });
    const paid = registrations.filter((r) => r.status === "paid" && !r.is_trial).sort((a, b) => a.created_at.localeCompare(b.created_at));
    paid.forEach((r, index) => {
      const kit = kitBySource.get(`registration:${r.id}`);
      const includesSac = index < FREE_BAG_THRESHOLD;
      rows.push({
        sourceType: "registration",
        sourceId: r.id,
        seasonKey: season.id,
        seasonLabel: season.label,
        playerName: `${r.player_first_name ?? ""} ${r.player_last_name ?? ""}`.trim() || "Sans nom",
        ageLabel: r.category_id ?? "—",
        parentName: r.parent_name,
        parentPhone: r.parent_phone,
        items: includesSac ? [jersey, "Short", "Bas", "Sac"] : [jersey, "Short", "Bas"],
        includesSac,
        delivered: Boolean(kit?.delivered),
        deliveredAt: kit?.delivered_at ?? null,
        deliveredBy: kit?.delivered_by ?? null,
        registeredAt: r.created_at,
        box: boxOf(kit)
      });
    });
  }

  return rows.sort((a, b) => (a.delivered === b.delivered ? a.registeredAt.localeCompare(b.registeredAt) : a.delivered ? 1 : -1));
}

export async function setUniformKitDelivered(
  seasonKey: string,
  sourceType: UniformKitSourceType,
  sourceId: string,
  delivered: boolean,
  deliveredBy: string | null
): Promise<void> {
  const supabase = db();
  const { error } = await supabase.from("registration_uniform_kits").upsert(
    {
      season_key: seasonKey,
      source_type: sourceType,
      source_id: sourceId,
      delivered,
      delivered_at: delivered ? new Date().toISOString() : null,
      delivered_by: delivered ? deliveredBy : null,
      updated_at: new Date().toISOString()
    },
    { onConflict: "season_key,source_type,source_id" }
  );
  if (error) throw new Error(error.message);
}

/** Enregistre la boîte d'une fille (mesures, nom, numéro, adresse, boîte prête, tournée, vidéo reçue) sans toucher à la remise. */
export async function saveBox(seasonKey: string, sourceType: UniformKitSourceType, sourceId: string, b: BoxInfo): Promise<void> {
  const { data: before, error: e1 } = await db().from("registration_uniform_kits").select("box_ready_at, video_received_at, shipped_at").eq("season_key", seasonKey).eq("source_type", sourceType).eq("source_id", sourceId).maybeSingle();
  if (e1) throw new Error(e1.message);
  const now = new Date().toISOString();
  const text = (v: string) => v.trim() || null;
  const { error } = await db().from("registration_uniform_kits").upsert(
    {
      season_key: seasonKey,
      source_type: sourceType,
      source_id: sourceId,
      shirt_size: text(b.shirtSize),
      short_size: text(b.shortSize),
      sock_size: text(b.sockSize),
      shirt_name: text(b.shirtName),
      shirt_number: text(b.shirtNumber),
      address: text(b.address),
      box_note: text(b.note),
      box_ready_at: b.ready ? (before?.box_ready_at ?? now) : null,
      deliver_on: b.deliverOn || null,
      carrier: text(b.carrier),
      tracking_number: text(b.tracking),
      shipped_at: b.tracking.trim() ? (before?.shipped_at ?? now) : null,
      video_received_at: b.videoReceived ? (before?.video_received_at ?? now) : null,
      updated_at: now
    },
    { onConflict: "season_key,source_type,source_id" }
  );
  if (error) throw new Error(error.message);
}

const COSTS_KEY = "boite_chandail_couts";

export async function getBoxCosts(): Promise<BoxCosts> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", COSTS_KEY).maybeSingle();
  if (error) throw new Error(error.message);
  try {
    return normalizeBoxCosts(typeof data?.value === "string" ? JSON.parse(data.value) : data?.value);
  } catch {
    return normalizeBoxCosts(null);
  }
}

export async function saveBoxCosts(input: unknown): Promise<void> {
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: COSTS_KEY, value: JSON.stringify(normalizeBoxCosts(input)), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}

/** Les boîtes des filles d'une famille (inscriptions déjà vérifiées par l'appelant). */
export async function getFamilyBoxes(registrationIds: string[]): Promise<Map<string, { box: BoxInfo; delivered: boolean }>> {
  if (!registrationIds.length) return new Map();
  const { data, error } = await db().from("registration_uniform_kits").select("*").eq("source_type", "registration").in("source_id", registrationIds);
  if (error) throw new Error(error.message);
  // Une boîte n'existe que si on l'a montée ou envoyée : un kit remis à la pratique n'en est pas une.
  return new Map(((data ?? []) as any[]).filter((k) => k.box_ready_at || k.tracking_number || k.deliver_on).map((k) => [String(k.source_id), { box: boxOf(k), delivered: Boolean(k.delivered) }]));
}
