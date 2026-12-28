import type { Venue } from "@/lib/practice-venue";

/** Dimensions estimées des terrains et espace réel par joueuse (JP, 27 déc. 2026). Un site pas confirmé reste « Terrain inconnu ». Pur, testé. */

export type FieldKind = "interieur7" | "exterieur5" | "gym" | "local" | "inconnu";
export interface FieldSize {
  id: string;
  name: string;
  kind: FieldKind;
  venue: Venue;
  label: string;
  lengthM: number;
  widthM: number;
}

export const FIELD_SIZES: Record<string, FieldSize> = {
  cmr: { id: "cmr", name: "CMR Rosemère · Terrain 2", kind: "interieur7", venue: "synthetique", label: "7v7 intérieur synthétique", lengthM: 58, widthM: 35 },
  beaulieu: { id: "beaulieu", name: "Saint-Jérôme · Complexe Claude-Beaulieu", kind: "interieur7", venue: "synthetique", label: "7v7 intérieur synthétique", lengthM: 58, widthM: 35 },
  terrebonne: { id: "terrebonne", name: "Terrebonne · Terrain 4", kind: "interieur7", venue: "synthetique", label: "7v7 intérieur synthétique", lengthM: 50, widthM: 30 },
  rosemere5: { id: "rosemere5", name: "Rosemère · 5v5 extérieur", kind: "exterieur5", venue: "autre", label: "5v5 extérieur", lengthM: 35, widthM: 22 },
  gym: { id: "gym", name: "Gymnase", kind: "gym", venue: "gym-double", label: "Gymnase · futsal 5v5", lengthM: 28, widthM: 15 },
  local108: { id: "local108", name: "Club des Recrues · Local 108", kind: "local", venue: "autre", label: "Petit local", lengthM: 18, widthM: 10 },
  garcons7: { id: "garcons7", name: "Terrain inconnu · site à confirmer", kind: "interieur7", venue: "synthetique", label: "7v7 intérieur synthétique", lengthM: 58, widthM: 35 },
  inconnu: { id: "inconnu", name: "Terrain inconnu", kind: "inconnu", venue: "autre", label: "Terrain inconnu", lengthM: 0, widthM: 0 }
};

export interface FieldUse {
  size: FieldSize;
  name: string;
  /** Joueurs présents en même temps. */
  players: number;
  coaches: number;
  note: string;
}
export interface FieldGroup {
  id: string;
  title: string;
  caption: string;
  fields: FieldUse[];
}

export const fieldUse = (id: string, players: number, coaches: number, note: string, name?: string): FieldUse => {
  const size = FIELD_SIZES[id] ?? FIELD_SIZES.inconnu;
  return { size, name: name ?? size.name, players: Math.max(0, Math.round(players)), coaches, note };
};

export const areaOf = (s: FieldSize) => s.lengthM * s.widthM;
export const perPlayer = (u: FieldUse): number | null => (areaOf(u.size) > 0 && u.players > 0 ? areaOf(u.size) / u.players : null);

export function comfortOf(m2: number): { label: string; tone: "good" | "warn" | "bad" } {
  if (m2 >= 65) return { label: "Spacieux", tone: "good" };
  if (m2 >= 45) return { label: "Confortable", tone: "good" };
  if (m2 >= 35) return { label: "Dense", tone: "warn" };
  return { label: "Serré", tone: "bad" };
}
/** Part du terrain que les joueurs occupent si chacun garde l'espace confortable de 45 m². */
export const COMFORT_M2 = 45;
export const occupancyOf = (u: FieldUse) => (areaOf(u.size) > 0 ? (u.players * COMFORT_M2) / areaOf(u.size) : 0);

export const perBlock = (players: number, blocks: number) => (blocks > 0 ? Math.ceil(players / blocks) : players);

const SUMMER_SITE: Record<string, string> = { rosemere: "cmr", "st-jerome": "beaulieu", vendredi: "rosemere5" };

export function summerFields(rows: { def: { id: string; name: string; cap: number; blocks: number; coachRates: number[]; kind: string }; players: number }[]): FieldGroup[] {
  return rows.map(({ def, players }) => {
    const site = SUMMER_SITE[def.id] ?? "inconnu";
    const here = perBlock(players, def.blocks);
    const when = def.kind === "camp" ? "Une semaine à la fois" : def.blocks > 1 ? "Un bloc à la fois" : "Un seul bloc";
    return {
      id: def.id,
      title: def.name,
      caption: `${players} inscrites sur ${def.cap} · ${here} sur le terrain en même temps`,
      fields: [fieldUse(site, here, def.coachRates.length, site === "inconnu" ? `${when} · dimensions à confirmer` : when, site === "inconnu" ? "Terrain inconnu" : undefined)]
    };
  });
}
