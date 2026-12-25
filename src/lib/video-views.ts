/** Combien de fois les parents ont regardé nos vidéos (JP, 24 déc. 2026). Pur. Le même parent qui rouvre la même vidéo
 *  dans les 30 minutes (page rechargée, connexion coupée) compte une seule fois. Les aperçus de JP ne sont jamais notés. */
export interface RawView {
  video: string;
  user: string;
  at: string;
}
export interface VideoViewers {
  count: number;
  viewers: { user: string; count: number; last: string }[];
}

const GAP_MS = 30 * 60_000;
/** Une ligne par vrai visionnement, de la plus vieille à la plus récente. */
export function realViews(list: RawView[]): RawView[] {
  const last = new Map<string, number>();
  return [...list]
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .filter((v) => {
      const k = `${v.video}|${v.user}`;
      const t = Date.parse(v.at);
      const again = last.has(k) && t - last.get(k)! < GAP_MS;
      last.set(k, t);
      return !again;
    });
}

export function viewsByVideo(list: RawView[]): Map<string, VideoViewers> {
  const out = new Map<string, VideoViewers>();
  for (const v of realViews(list)) {
    const x = out.get(v.video) ?? { count: 0, viewers: [] };
    x.count++;
    const who = x.viewers.find((y) => y.user === v.user);
    if (who) Object.assign(who, { count: who.count + 1, last: v.at });
    else x.viewers.push({ user: v.user, count: 1, last: v.at });
    out.set(v.video, x);
  }
  for (const x of out.values()) x.viewers.sort((a, b) => b.count - a.count || b.last.localeCompare(a.last));
  return out;
}

export function viewTotals(list: RawView[], now: Date): { total: number; parents: number; videos: number; last28: number; since: string | null } {
  const real = realViews(list);
  const from = now.getTime() - 28 * 86_400_000;
  return { total: real.length, parents: new Set(real.map((v) => v.user)).size, videos: new Set(real.map((v) => v.video)).size, last28: real.filter((v) => Date.parse(v.at) >= from).length, since: real[0]?.at ?? null };
}
