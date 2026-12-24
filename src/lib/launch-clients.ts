/** Clients, premier chapitre du lancement d'une saison (JP, 23 déc. 2026 : « ceux qui vont être là, ceux qui sont pas
 *  sûrs, ceux qui seront pas là, ceux qui ont pas assez répondu »). Règles pures, testées. */

import { DEMAND_LABEL, NOTED_SOURCE, type DemandBucket, type ProjectDemand } from "@/lib/return-intents";

/** Les colonnes, dans l'ordre où JP les a dites. */
export const STATUS_COLUMNS: { key: DemandBucket; label: string }[] = [
  { key: "sure", label: "Sera là" },
  { key: "probable", label: "Pas sûre" },
  { key: "non", label: "Ne sera pas là" },
  { key: "sans-reponse", label: "Pas assez répondu" }
];

export interface GirlStatus {
  key: string;
  first: string;
  last: string;
  familyKey: string;
  bucket: DemandBucket;
  slots: string[];
  /** D'où vient la réponse ; null = la famille n'a rien dit. */
  source: string | null;
  noted: boolean;
  /** Année de naissance connue ; dans l'avancé cette saison. */
  year: number | null;
  elite: boolean;
}
/** Ce qu'on sait d'une fille par ses inscriptions. */
export interface KnownGirl {
  name: string;
  year: number | null;
  elite: boolean;
}
export interface SeasonStatus {
  project: string;
  label: string;
  girls: GirlStatus[];
}

/** « MIA TREMBLAY » → prénom « Mia », nom « Tremblay ». */
export function splitFull(name: string): { first: string; last: string } {
  const cap = (w: string) => w.toLowerCase().replace(/(^|[-'’])(\p{L})/gu, (_m, sep: string, c: string) => sep + c.toUpperCase());
  const [first = "", ...rest] = name.trim().split(/\s+/).map(cap);
  return { first, last: rest.join(" ") };
}

/** Une ligne par fille, par nom complet. `names` = clé de la fille → ce que ses inscriptions en disent. */
export function seasonStatus(demand: ProjectDemand, names: Map<string, KnownGirl>): SeasonStatus {
  const girls = demand.families.flatMap((f) =>
    f.girls.map((g): GirlStatus => {
      const known = names.get(g.key);
      const source = g.bucket === "sans-reponse" ? null : f.source;
      return { key: g.key, ...splitFull(known?.name ?? g.label), familyKey: f.familyKey, bucket: g.bucket, slots: g.slots, source, noted: source === NOTED_SOURCE, year: known?.year ?? null, elite: known?.elite ?? false };
    })
  );
  return { project: demand.key, label: demand.label, girls: girls.sort((a, b) => a.last.localeCompare(b.last, "fr") || a.first.localeCompare(b.first, "fr")) };
}

export const countStatus = (girls: Pick<GirlStatus, "bucket">[]): Record<DemandBucket, number> =>
  girls.reduce((c, g) => ({ ...c, [g.bucket]: c[g.bucket] + 1 }), { sure: 0, probable: 0, non: 0, "sans-reponse": 0 } as Record<DemandBucket, number>);

/** Le projet des sondages qui parle de cette saison ; l'autre est montré à côté. */
export function projectsForSeason(season: string): string[] {
  const summer = /été|ete/i.test(season);
  return summer ? ["valkyria-ete-2027", "saison-2027-2028"] : ["saison-2027-2028", "valkyria-ete-2027"];
}

export { DEMAND_LABEL };
