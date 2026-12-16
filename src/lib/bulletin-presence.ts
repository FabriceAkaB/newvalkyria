/** Présence du bulletin lue dans MonClubSportif (JP, 15 déc. 2026 : « scrolle tout MonClubSportif pour avoir le chiffre
 *  exact ») : toutes les pratiques de la période où la fille est assignée dans MCS, sans les matchs ni les pratiques
 *  annulées. MCS fait foi : absente = absente ; présente, en retard ou sans réponse = présente (règle du 26 nov. 2026).
 *  Pur : la lecture de MCS est dans `bulletin-presence-repo.ts`. */

export interface McsPresenceCell {
  eventId: number;
  date: string;
  game: boolean;
  cancelled: boolean;
  state: string | undefined;
}

export interface BulletinPresence {
  present: number;
  total: number;
  absent: number;
  /** Sans réponse dans MCS (comptées présentes). */
  noAnswer: number;
}

export function presenceFromMcs(cells: McsPresenceCell[], from: string, to: string): BulletinPresence {
  const seen = new Set<number>();
  const out: BulletinPresence = { present: 0, total: 0, absent: 0, noAnswer: 0 };
  for (const c of cells) {
    if (c.game || c.cancelled || c.date < from || c.date > to || seen.has(c.eventId)) continue;
    seen.add(c.eventId);
    out.total++;
    if (c.state === "absent") out.absent++;
    else {
      out.present++;
      if (c.state !== "present" && c.state !== "late") out.noAnswer++;
    }
  }
  return out;
}

export const BULLETIN_PRESENCE_KEY = "bulletin_presences_mcs";

/** app_settings « bulletin_presences_mcs » : { "<inscription>:<période>": { present, total, absent, noAnswer } }. */
export function parseBulletinPresences(value: unknown): Record<string, BulletinPresence> {
  let v = value;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return {};
    }
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: Record<string, BulletinPresence> = {};
  for (const [k, p] of Object.entries((v as { rows?: unknown }).rows ?? v)) {
    const r = p as Partial<BulletinPresence>;
    if (r && typeof r.present === "number" && typeof r.total === "number" && r.total > 0) out[k] = { present: r.present, total: r.total, absent: r.absent ?? 0, noAnswer: r.noAnswer ?? 0 };
  }
  return out;
}
