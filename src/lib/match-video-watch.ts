/** Vidéo du match chez les parents (JP, 15 déc. 2026 : « dis-nous si 6 h après le match la vidéo n'est toujours pas
 *  disponible ») : chaque jour de match des filles, autant de vidéos de match publiées que de matchs ; sinon, 6 h après
 *  la fin du dernier match du jour, une tâche pour JP `video-match:<date>`, cochée toute seule quand la vidéo arrive.
 *  Les garçons ne sont jamais filmés. Pur. */

export interface WatchedMatch {
  date: string;
  start: string;
  end: string | null;
  label: string;
}

export const VIDEO_DELAY_HOURS = 6;
export const WATCH_DAYS = 7;

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** Heure (ms, heure du club passée en `offsetMs`) où l'alerte devient due : fin du dernier match du jour + 6 h. */
export function dueAt(matches: WatchedMatch[], dayStartMs: number): number {
  const ends = matches.map((m) => (m.end ? toMin(m.end) : toMin(m.start) + 90));
  return dayStartMs + (Math.max(...ends) + VIDEO_DELAY_HOURS * 60) * 60_000;
}

/** Une seule fois par match : un match du site et sa plage vendue à la même heure ne comptent qu'une fois. */
export function uniqueMatches(list: WatchedMatch[]): WatchedMatch[] {
  const seen = new Map<string, WatchedMatch>();
  for (const m of list) {
    const k = `${m.date}|${m.start.slice(0, 5)}`;
    if (!seen.has(k)) seen.set(k, m);
  }
  return [...seen.values()];
}

export function videoTask(date: string, matches: WatchedMatch[], videos: number): { title: string; details: string } {
  const missing = matches.length - videos;
  const d = new Date(`${date}T12:00:00`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long" });
  return {
    title: `Vidéo du match du ${d} pas encore chez les parents`,
    details: [
      `${matches.length} match${matches.length > 1 ? "s" : ""} ce jour-là, ${videos} vidéo${videos > 1 ? "s" : ""} publiée${videos > 1 ? "s" : ""} dans l'espace famille : il en manque ${missing}.`,
      ...matches.map((m) => `• ${m.start.slice(0, 5)} : ${m.label}`),
      "Coller le lien Veo dans Matchs › Vidéos (/admin/matchs/videos), ou vérifier que le robot Veo a toujours accès au club. Cette tâche se coche toute seule quand la vidéo est publiée."
    ].join("\n")
  };
}
