import { sourceLabel } from "@/lib/acquisition-core";
import { FOLLOWER_NETWORKS, networkLabel, type ChannelStatRow, type FollowerNetwork } from "@/lib/marketing-posts-core";
import { addDaysIso, postTitle, type BoardPost } from "@/lib/social-board-core";
import { isJpCoachDetail, networkOfFamily } from "@/lib/social-publications";
import type { SocialScope } from "@/lib/social-scope";

/** Évolution et clients (JP, 25 déc. 2026 : « la courbe d'évolution de mes comptes et le suivi de quel client est venu
 *  d'où, pour analyser le contenu »). Un jour sans relevé garde le dernier chiffre lu ; rien avant le premier relevé.
 *  Une vidéo publiée juste avant un client est un indice, jamais une preuve : c'est dit à l'écran. Fichier pur. */

export const PERIODS = [
  { id: "30", label: "30 jours", days: 30 },
  { id: "90", label: "90 jours", days: 90 },
  { id: "365", label: "1 an", days: 365 }
] as const;
export const periodOf = (raw: unknown) => PERIODS.find((p) => p.id === raw) ?? PERIODS[1];

export interface Curve {
  network: FollowerNetwork;
  days: string[];
  followers: number[];
  /** Publications sorties ce jour-là sur ce réseau. */
  posts: number[];
  now: number | null;
  gained: number | null;
  /** Premier relevé que nous avons. */
  since: string | null;
}

export function curves(stats: ChannelStatRow[], posts: Pick<BoardPost, "network" | "posted_on">[], today: string, span: number): Curve[] {
  const from = addDaysIso(today, -(span - 1));
  return FOLLOWER_NETWORKS.map((network) => {
    const read = new Map<string, number>();
    for (const s of stats) if (s.channel === network && s.followers !== null) read.set(s.measured_at.slice(0, 10), Number(s.followers));
    const all = [...read.keys()].sort();
    const since = all[0] ?? null;
    if (!since) return { network, days: [], followers: [], posts: [], now: null, gained: null, since };
    let last = read.get(all.filter((d) => d <= from).at(-1) ?? "") ?? null;
    const out: Curve = { network, days: [], followers: [], posts: [], now: read.get(all.at(-1)!)!, gained: null, since };
    for (let d = since > from ? since : from; d <= today; d = addDaysIso(d, 1)) {
      last = read.get(d) ?? last;
      if (last === null) continue;
      out.days.push(d);
      out.followers.push(last);
      out.posts.push(posts.filter((p) => p.network === network && p.posted_on === d).length);
    }
    out.gained = out.followers.length > 1 ? out.followers.at(-1)! - out.followers[0] : null;
    return out;
  });
}

export type Stage = "page" | "commence" | "essai" | "inscrite";
export const STAGES: { id: Stage; label: string }[] = [
  { id: "page", label: "A répondu sur la page de JP" },
  { id: "commence", label: "A commencé un formulaire" },
  { id: "essai", label: "Essai demandé" },
  { id: "inscrite", label: "Inscrite et payée" }
];
const rank = (s: Stage) => STAGES.findIndex((x) => x.id === s);

/** Un passage quelque part : la page de JP, un formulaire, un essai, une inscription. */
export interface Touch {
  at: string;
  family: string;
  name: string;
  child: string | null;
  source: string | null;
  detail: string | null;
  stage: Stage;
}
export interface ClientRow {
  family: string;
  name: string;
  children: string[];
  day: string;
  source: string | null;
  detail: string | null;
  network: FollowerNetwork | null;
  scope: SocialScope;
  stage: Stage;
  cents: number;
  /** Dernière vidéo sortie sur ce réseau dans les 3 jours d'avant. */
  hint: { title: string; url: string | null; day: string } | null;
}

/** Une ligne par famille : la première provenance connue ne change plus jamais, l'étape la plus loin compte. */
export function clientRows(touches: Touch[], paid: Map<string, number>, posts: Record<SocialScope, BoardPost[]>): ClientRow[] {
  const by = new Map<string, Touch[]>();
  for (const t of touches) by.set(t.family, [...(by.get(t.family) ?? []), t]);
  return [...by.entries()]
    .map(([family, list]): ClientRow => {
      const l = [...list].sort((a, b) => a.at.localeCompare(b.at));
      const from = l.find((t) => t.source) ?? l[0];
      const network = networkOfFamily(from.source, from.detail);
      const scope: SocialScope = isJpCoachDetail(from.detail) ? "perso" : "academie";
      const day = from.at.slice(0, 10);
      const near = network ? posts[scope].filter((p) => p.network === network && p.posted_on <= day && p.posted_on >= addDaysIso(day, -3)).sort((a, b) => b.posted_on.localeCompare(a.posted_on))[0] : undefined;
      return {
        family,
        name: l.find((t) => t.name)?.name ?? "Sans nom",
        children: [...new Map(l.flatMap((t) => (t.child?.trim() ? [[t.child.trim().toLowerCase(), t.child.trim()] as const] : []))).values()],
        day,
        source: from.source,
        detail: from.detail,
        network,
        scope,
        stage: l.reduce<Stage>((s, t) => (rank(t.stage) > rank(s) ? t.stage : s), l[0].stage),
        cents: paid.get(family) ?? 0,
        hint: near ? { title: postTitle(near), url: near.url, day: near.posted_on } : null
      };
    })
    .sort((a, b) => b.day.localeCompare(a.day));
}

export const originOf = (r: Pick<ClientRow, "source" | "detail" | "network" | "scope">) =>
  r.network ? `${r.scope === "perso" ? "JP Coach · " : ""}${networkLabel(r.network)}` : r.scope === "perso" ? "JP Coach" : sourceLabel(r.source);

export interface OriginRow {
  origin: string;
  clients: number;
  trials: number;
  registered: number;
  cents: number;
}
/** Chaque provenance : combien de familles, d'essais, d'inscrites, et l'argent vraiment reçu. */
export function byOrigin(rows: ClientRow[]): OriginRow[] {
  const m = new Map<string, OriginRow>();
  for (const r of rows) {
    const o = originOf(r);
    const c = m.get(o) ?? { origin: o, clients: 0, trials: 0, registered: 0, cents: 0 };
    c.clients++;
    if (r.stage === "essai") c.trials++;
    if (r.stage === "inscrite") c.registered++;
    c.cents += r.cents;
    m.set(o, c);
  }
  return [...m.values()].sort((a, b) => b.registered - a.registered || b.clients - a.clients);
}

export interface WeekRow {
  monday: string;
  posts: number;
  views: number | null;
  gained: number | null;
  clients: number;
  registered: number;
  best: { title: string; views: number; url: string | null } | null;
}
const mondayOf = (d: string) => addDaysIso(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7));
/** Le contenu d'une semaine en face de ce qu'elle a amené par les réseaux. Les semaines d'avant le début ne sont pas là. */
export function weeks(posts: BoardPost[], cs: Curve[], rows: ClientRow[], today: string, count: number): WeekRow[] {
  const all = Array.from({ length: count }, (_, i): WeekRow => {
    const monday = addDaysIso(mondayOf(today), -7 * i);
    const end = addDaysIso(monday, 6);
    const inWeek = (d: string) => d >= monday && d <= end;
    const mine = posts.filter((p) => inWeek(p.posted_on));
    const seen = mine.filter((p) => p.views !== null);
    let gained: number | null = null;
    for (const c of cs) {
      const first = c.days.findIndex(inWeek);
      if (first < 0) continue;
      const lastDay = c.days.findLastIndex(inWeek);
      const base = first > 0 ? first - 1 : first;
      if (lastDay > base) gained = (gained ?? 0) + c.followers[lastDay] - c.followers[base];
    }
    const top = [...seen].sort((a, b) => Number(b.views) - Number(a.views))[0];
    const came = rows.filter((r) => r.network && inWeek(r.day));
    return {
      monday,
      posts: new Set(mine.map((p) => p.group_id)).size,
      views: seen.length ? seen.reduce((s, p) => s + Number(p.views), 0) : null,
      gained,
      clients: came.length,
      registered: came.filter((r) => r.stage === "inscrite").length,
      best: top ? { title: postTitle(top), views: Number(top.views), url: top.url } : null
    };
  });
  return all.slice(0, all.findLastIndex((w) => w.posts || w.clients || w.gained !== null) + 1);
}
