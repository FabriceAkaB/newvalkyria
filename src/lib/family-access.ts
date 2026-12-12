/** Ce qu'une famille a le droit de voir (JP, 30 nov. 2026) : règles pures, sans base.
 *
 *  MonClubSportif fait foi, jamais le programme payé : un match, une pratique ou une vidéo n'apparaît dans l'espace
 *  d'une famille que si sa fille est dans l'équipe (section « Joueurs »), est assignée à cette activité (joueuse
 *  invitée) ou était présente au match. Chaque chose montrée porte sa raison (« Pourquoi vous voyez ce match »). */

import { personKey } from "@/lib/mcs-rules";

export interface GirlMembership {
  teamId: string;
  teamName: string;
  /** match, pratique ou programme. */
  kind: string;
  section: "joueuse" | "remplacante";
  eventIds: number[];
  mcsName: string;
}

export interface GirlAccess {
  key: string;
  firstName: string;
  lastName: string;
  memberships: GirlMembership[];
}

export interface AccessTarget {
  teamId: string | null;
  eventId: number | null;
  /** Filles présentes au match (clés de nom). */
  participantKeys?: string[] | null;
  /** match à venir : sans assignation dans MonClubSportif, pas montré. match joué ou vidéo : l'équipe suffit. */
  when: "a-venir" | "passe";
  /** Tous les événements MonClubSportif du match. Un match entre deux de nos équipes (ex. 2016-2017 AV contre
   *  2016-2017 INT) a un événement dans chaque équipe : les filles assignées à l'un ou l'autre le voient. */
  matchEventIds?: readonly number[] | null;
}

export type AccessKind = "equipe" | "invitee" | "presente";
export interface AccessReason {
  kind: AccessKind;
  text: string;
}

/** « Équipe 2015 AV » → « l'équipe 2015 AV » (les autres noms restent tels quels). */
export const teamInText = (name: string) => (/^Équipe /.test(name) ? `l'équipe ${name.slice(7)}` : name);

/** Pourquoi cette fille voit cette activité ; null = elle ne la voit pas. `known` = activités lues dans MonClubSportif. */
export function accessReason(girl: GirlAccess, t: AccessTarget, known: ReadonlySet<number>): AccessReason | null {
  const name = girl.firstName;
  const m = t.teamId ? girl.memberships.find((x) => x.teamId === t.teamId) : undefined;
  const assigned = !!m && t.eventId !== null && m.eventIds.includes(t.eventId);
  const played = (t.participantKeys ?? []).some((k) => k === girl.key || girl.memberships.some((x) => personKey(x.mcsName, "") === k));
  if (m?.section === "joueuse") {
    const ignored = t.when === "a-venir" && t.eventId !== null && known.has(t.eventId) && !assigned;
    if (!ignored) return { kind: "equipe", text: `${name} joue dans ${teamInText(m.teamName)}` };
  }
  if (played) return { kind: "presente", text: `${name} a joué ce match${m ? ` avec ${teamInText(m.teamName)}` : ""}` };
  if (m && assigned) return { kind: "invitee", text: t.when === "a-venir" ? `${name} est invitée avec ${teamInText(m.teamName)}` : `${name} était invitée avec ${teamInText(m.teamName)}` };
  // L'autre équipe d'un match à l'interne : assignée dans MonClubSportif à un des événements du match.
  const ids = new Set(t.matchEventIds ?? []);
  if (ids.size) {
    const other = girl.memberships.filter((x) => x.eventIds.some((id) => ids.has(id)));
    const o = other.find((x) => x.section === "joueuse") ?? other[0];
    if (o?.section === "joueuse") return { kind: "equipe", text: `${name} joue dans ${teamInText(o.teamName)}` };
    if (o) return { kind: "invitee", text: t.when === "a-venir" ? `${name} est invitée avec ${teamInText(o.teamName)}` : `${name} était invitée avec ${teamInText(o.teamName)}` };
  }
  return null;
}

/** Une pratique : seulement si elle y est assignée, ou si l'activité n'a pas encore été lue et qu'elle est du groupe. */
export function seesPractice(m: Pick<GirlMembership, "section" | "eventIds">, eventId: number | null, known: ReadonlySet<number>): boolean {
  if (eventId !== null && m.eventIds.includes(eventId)) return true;
  if (m.section !== "joueuse") return false;
  return eventId === null || !known.has(eventId);
}

/** Les raisons de toutes les filles de la famille, en une phrase (deux sœurs dans la même équipe = les deux). */
export function familyReason(girls: GirlAccess[], t: AccessTarget, known: ReadonlySet<number>): AccessReason | null {
  const found = girls.map((g) => accessReason(g, t, known)).filter((r): r is AccessReason => Boolean(r));
  if (!found.length) return null;
  return { kind: found[0].kind, text: found.map((r) => r.text).join(" · ") };
}

/** « event-1983890@monclubsportif.com|1795991400000 » → 1983890. */
export function eventIdOf(key: string | null | undefined): number | null {
  const n = Number(String(key ?? "").match(/^(?:event|game)-(\d+)@/)?.[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** L'équipe de matchs où elle joue (section Joueurs), en mots : sert à l'admin et aux alertes. */
export const matchTeams = (g: Pick<GirlAccess, "memberships">) => g.memberships.filter((m) => m.kind === "match" && m.section === "joueuse").map((m) => m.teamName);

/** Écart entre le programme payé et MonClubSportif : ce qui se montrait à tort avant le 30 nov. 2026. */
export function teamMismatch(siteTeams: string[], mcsTeams: string[]): string | null {
  const extra = siteTeams.filter((t) => !mcsTeams.includes(t));
  if (!extra.length || !mcsTeams.length) return null;
  return `Le programme payé dit ${extra.join(", ")}, MonClubSportif dit ${mcsTeams.join(", ")}`;
}
