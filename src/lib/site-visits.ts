/** Compteur de visites du site public (JP, 24 déc. 2026 : « le temps que les gens passent sur notre site, comme un pixel »).
 *  Rien de personnel : la page, la provenance, les secondes où la page est vraiment à l'écran. Fichier PUR, testé. */

const PUBLIC = /^\/($|inscription|soccer-filles|programmes|programme|trouver-son-groupe|blogue|methode|equipe|contact|boutique|avis-des-parents|sport-etudes|location-terrains|routine-maison|academie-soccer-rive-nord|camp-soccer-filles|avec\/)/;
/** La page à compter, sans ce qui pourrait identifier quelqu'un ; null = page privée ou d'administration. */
export function countedPath(path: string): string | null {
  const p = path.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  return p.length <= 120 && PUBLIC.test(p) && !/[A-Za-z0-9_-]{24,}/.test(p.replace(/[a-z]+(-[a-z0-9]+)+/g, "")) ? p : null;
}

export const SOURCES = { google: "Google", instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", youtube: "YouTube", ia: "Une IA (ChatGPT…)", partenaire: "Une académie partenaire", autre: "Un autre site", direct: "Lien direct" } as const;
export type VisitSource = keyof typeof SOURCES;
/** ?source= du lien de la bio d'abord, puis le site d'où la personne arrive. */
export function sourceOf(url: string, referrer: string): VisitSource {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return "direct";
  }
  if (u.pathname.startsWith("/avec/")) return "partenaire";
  const tag = `${u.searchParams.get("source") ?? ""} ${u.searchParams.get("utm_source") ?? ""}`.toLowerCase();
  let host = "";
  try {
    host = referrer ? new URL(referrer).hostname.toLowerCase() : "";
  } catch {
    host = "";
  }
  if (host.endsWith("newvalkyria.com")) host = "";
  const find = (s: string): VisitSource | null =>
    /instagram/.test(s) ? "instagram" : /facebook|fb\.|messenger/.test(s) ? "facebook" : /tiktok/.test(s) ? "tiktok" : /youtu/.test(s) ? "youtube" : /chatgpt|openai|perplexity|gemini|claude|copilot/.test(s) ? "ia" : /google|bing|duckduckgo|yahoo|ecosia/.test(s) ? "google" : null;
  return (tag.trim() ? find(tag) : null) ?? (u.searchParams.has("gclid") ? "google" : u.searchParams.has("fbclid") ? find(host) ?? "facebook" : null) ?? find(host) ?? (host ? "autre" : "direct");
}
export const isBot = (ua: string) => !ua || /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|whatsapp|curl|python|monitor|uptime/i.test(ua);

export interface ViewRow {
  visit: string;
  day: string;
  path: string;
  source: string;
  seconds: number;
  at: string;
}
export interface VisitStats {
  visits: number;
  /** Temps moyen d'une visite, toutes ses pages. */
  avgSeconds: number | null;
  /** Une seule page, moins de 10 secondes. */
  quickPct: number | null;
  sources: { id: VisitSource; label: string; visits: number; avgSeconds: number }[];
  pages: { path: string; views: number; avgSeconds: number }[];
}
export function visitStats(rows: ViewRow[]): VisitStats {
  const by = new Map<string, ViewRow[]>();
  for (const r of [...rows].sort((a, b) => a.at.localeCompare(b.at))) by.set(r.visit, [...(by.get(r.visit) ?? []), r]);
  const visits = [...by.values()].map((v) => ({ source: (v[0].source in SOURCES ? v[0].source : "autre") as VisitSource, seconds: v.reduce((s, r) => s + r.seconds, 0), pages: v.length }));
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);
  const pages = new Map<string, number[]>();
  for (const r of rows) pages.set(r.path, [...(pages.get(r.path) ?? []), r.seconds]);
  return {
    visits: visits.length,
    avgSeconds: visits.length ? avg(visits.map((v) => v.seconds)) : null,
    quickPct: visits.length ? Math.round((visits.filter((v) => v.pages === 1 && v.seconds < 10).length / visits.length) * 100) : null,
    sources: (Object.keys(SOURCES) as VisitSource[]).map((id) => ({ id, label: SOURCES[id], visits: visits.filter((v) => v.source === id).length, avgSeconds: avg(visits.filter((v) => v.source === id).map((v) => v.seconds)) })).filter((s) => s.visits).sort((a, b) => b.visits - a.visits),
    pages: [...pages].map(([path, s]) => ({ path, views: s.length, avgSeconds: avg(s) })).sort((a, b) => b.views - a.views)
  };
}
export const clock = (s: number | null) => (s === null ? "—" : s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`);
