import { clubPart, isUnknownOpponent, teamKey } from "@/lib/match-faces-core";
import { listMatchCards } from "@/lib/match-results";

export interface MatchFace {
  opponent: string | null;
  logo: string | null;
}

/** Contre qui on a joué, et son logo, pour n'importe quel match du site : par son activité, ou (une vidéo) par le jour
 *  et l'équipe. Seulement quand un seul match correspond. */
export async function getMatchFaces(): Promise<{ byActivity: (id: string | null | undefined) => MatchFace | null; byDay: (date: string | null | undefined, team: string | null | undefined) => MatchFace | null }> {
  const cards = await listMatchCards();
  const face = (c: (typeof cards)[number]): MatchFace | null => (isUnknownOpponent(c.opponent) ? null : { opponent: clubPart(c.opponent), logo: c.opponentLogo });
  const byId = new Map(cards.filter((c) => c.activityId).map((c) => [c.activityId!, c]));
  return {
    byActivity: (id) => {
      const c = id ? byId.get(id) : undefined;
      return c ? face(c) : null;
    },
    byDay: (date, team) => {
      if (!date || !team) return null;
      const k = teamKey(team);
      const hits = cards.filter((c) => c.date === date.slice(0, 10) && teamKey(c.category) === k).map(face).filter((f): f is MatchFace => Boolean(f));
      const names = new Set(hits.map((h) => h.opponent));
      return names.size === 1 ? hits[0] : null;
    }
  };
}
