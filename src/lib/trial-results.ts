import { addDays, FUNNEL_START, type FunnelRow } from "@/lib/trial-funnel";

/** Ce que donnent les essais des filles (JP, 24 déc. 2026, d'après la vidéo de Pierre Richet : présents, absents, reportés,
 *  acheté, pas acheté). Pur. Un essai dont personne n'a rien noté est « à noter », jamais deviné. */
export interface TrialResults {
  from: string;
  /** Essais dont la date est passée ou aujourd'hui. */
  held: number;
  came: number;
  missed: number;
  /** Date passée, personne n'a noté si elle est venue. */
  unknown: { id: string; name: string; date: string }[];
  moved: number;
  /** Parmi celles dont la date est passée. */
  signed: number;
  notSigned: number;
  thinking: number;
}

export function trialResults(rows: FunnelRow[], today: string, days = 90): TrialResults {
  const start = addDays(today, -days);
  const from = start > FUNNEL_START ? start : FUNNEL_START;
  const girls = rows.filter((r) => r.table === "registrations");
  const held = girls.filter((r) => r.trialDate && r.trialDate >= from && r.trialDate <= today);
  const came = held.filter((r) => r.came === "venue");
  const signed = held.filter((r) => r.stage === "inscrite");
  const notSigned = came.filter((r) => r.stage === "perdue" || r.stage === "liste-chaude");
  return {
    from,
    held: held.length,
    came: came.length,
    missed: held.filter((r) => r.came === "absente").length,
    unknown: held.filter((r) => r.came === null && r.stage !== "perdue" && r.stage !== "a-planifier" && r.trialDate! < today).map((r) => ({ id: r.id, name: r.playerName, date: r.trialDate! })),
    moved: girls.filter((r) => r.steps.reportee && r.steps.reportee >= from).length,
    signed: signed.length,
    notSigned: notSigned.length,
    thinking: came.filter((r) => r.stage !== "inscrite" && r.stage !== "perdue" && r.stage !== "liste-chaude").length
  };
}

/** Par jour, pour le tableau de performance : venues, absentes, reportées. */
export function trialDays(rows: FunnelRow[], from: string, today: string): { day: string; came: number; missed: number; moved: number }[] {
  const girls = rows.filter((r) => r.table === "registrations");
  const out: { day: string; came: number; missed: number; moved: number }[] = [];
  for (let d = from > FUNNEL_START ? from : FUNNEL_START; d <= today; d = addDays(d, 1))
    out.push({ day: d, came: girls.filter((r) => r.trialDate === d && r.came === "venue").length, missed: girls.filter((r) => r.trialDate === d && r.came === "absente").length, moved: girls.filter((r) => r.steps.reportee === d).length });
  return out;
}
