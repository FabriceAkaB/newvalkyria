import { clubPart, teamKey } from "@/lib/match-faces-core";
import { hasScore, outcomeOf, parseVideoLink, phaseOf, shortPlace, timeLabel, type MatchCard } from "@/lib/match-results-core";

/** Chercher un match par équipe et savoir tout de suite s'il est filmé (JP, 1er déc. 2026). Règles pures. */

export type VideoState = "oui" | "preparation" | "non" | "a-venir" | "jamais";

export interface BrowserMatch {
  id: string;
  activityId: string | null;
  href: string | null;
  date: string;
  time: string;
  /** Regroupe « Équipe 2015 avancé (filles) » et « Équipe 2015 AV ». */
  teamId: string;
  team: string;
  ourName: string;
  opponent: string | null;
  logo: string | null;
  place: string | null;
  scoreUs: number | null;
  scoreThem: number | null;
  outcome: "V" | "N" | "D" | null;
  phase: "joue" | "aujourdhui" | "a_venir" | "annule";
  missing: string[];
  video: VideoState;
  /** Lien direct vers la vidéo (la fiche du match à la vidéo, ou le lien du site où elle est). */
  videoHref: string | null;
  videoOutside: boolean;
}

/** « Équipe 2016-2017 intermédiaire (filles) » → « 2016-2017 INT » ; « Programme intensif Garçons 2015 » → « Garçons 2015 ». */
export function shortTeam(label: string | null | undefined): string {
  const s = String(label ?? "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/^\s*équipe\s+/i, "")
    .replace(/^\s*programme intensif( spécial)?\s+/i, "")
    .replace(/avancée?(?=\s|$)/i, "AV")
    .replace(/\bintermédiaire\b/i, "INT")
    .replace(/\s+/g, " ")
    .trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "Équipe à préciser";
}

const isBoys = (label: string | null | undefined) => /gar[cç]on/i.test(String(label ?? ""));

export function videoOf(m: Pick<MatchCard, "date" | "start" | "status" | "videoUrl" | "videoPath" | "activityVideoUrl" | "filmed" | "filmPending" | "category">, phase: BrowserMatch["phase"], href: string | null): { video: VideoState; videoHref: string | null; videoOutside: boolean } {
  const film = m.filmed ?? [];
  if ((film.length || m.videoPath) && href) return { video: "oui", videoHref: `${href}#video`, videoOutside: false };
  const link = parseVideoLink(m.videoUrl ?? m.activityVideoUrl ?? null);
  if (link) return { video: "oui", videoHref: link.href, videoOutside: true };
  if (film.length || m.videoPath) return { video: "oui", videoHref: null, videoOutside: false };
  if (m.filmPending) return { video: "preparation", videoHref: null, videoOutside: false };
  if (phase === "a_venir" || phase === "aujourdhui" || phase === "annule") return { video: "a-venir", videoHref: null, videoOutside: false };
  return { video: isBoys(m.category) ? "jamais" : "non", videoHref: null, videoOutside: false };
}

export function toBrowserMatch(m: MatchCard, today: string, href: (m: MatchCard) => string | null, missing: string[] = []): BrowserMatch {
  const phase = phaseOf(m, today) as BrowserMatch["phase"];
  const url = href(m);
  const team = shortTeam(m.category ?? m.ourName);
  return {
    id: m.id,
    activityId: m.activityId,
    href: url,
    date: m.date,
    time: m.start ? timeLabel(m.start) : "",
    teamId: teamKey(team),
    team,
    ourName: m.ourName,
    opponent: m.opponent ? clubPart(m.opponent) : null,
    logo: m.opponentLogo,
    place: shortPlace(m.location),
    scoreUs: hasScore(m) ? m.scoreUs : null,
    scoreThem: hasScore(m) ? m.scoreThem : null,
    outcome: outcomeOf(m.scoreUs, m.scoreThem),
    phase,
    missing: missing.filter((x) => x !== "vidéo"),
    ...videoOf(m, phase, url)
  };
}

/** Les équipes, chacune une fois, dans l'ordre (2015 AV, 2015 INT, 2016-2017 AV…), avec leur nombre de matchs. */
export function teamsOf(list: BrowserMatch[]): { id: string; label: string; count: number }[] {
  const by = new Map<string, { id: string; label: string; count: number }>();
  for (const m of list) {
    const t = by.get(m.teamId) ?? { id: m.teamId, label: m.team, count: 0 };
    t.count += 1;
    by.set(m.teamId, t);
  }
  return [...by.values()].sort((a, b) => a.label.localeCompare(b.label, "fr", { numeric: true }));
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Le match répond à la recherche : équipe touchée, vidéo ou pas, et chaque mot tapé (équipe, adversaire, lieu, date). */
export function matchesFilter(m: BrowserMatch, f: { team: string | null; video: "tous" | "avec" | "sans"; query: string }, dateText: string): boolean {
  if (f.team && m.teamId !== f.team) return false;
  if (f.video === "avec" && m.video !== "oui") return false;
  if (f.video === "sans" && m.video !== "non" && m.video !== "preparation" && m.video !== "jamais") return false;
  const hay = norm([m.team, m.ourName, m.opponent ?? "", m.place ?? "", dateText].join(" "));
  return norm(f.query).split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}
