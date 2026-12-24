import "server-only";

import { CLUB_ID } from "@/lib/club";
import { satisfactionParts, seasonSatisfaction, surveyLabel, type Satisfaction, type SurveyAnswerRow } from "@/lib/launch-glance";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Satisfaction des parents (sondages de saison) et des filles (borne), lue telle quelle. */
export async function getSatisfaction(): Promise<Satisfaction> {
  const db = getSupabaseAdminClient() as any;
  const { data: surveys, error } = await db.from("surveys").select("id, title, kind").eq("club_id", CLUB_ID).in("kind", ["bulletin", "fin-saison", "mi-saison"]);
  if (error) throw new Error(error.message);
  const list = (surveys ?? []) as { id: string; title: string }[];
  const [answers, girls] = await Promise.all([
    list.length ? db.from("survey_responses").select("survey_id, recommend_score, answers, created_at").in("survey_id", list.map((s) => s.id)).order("created_at").limit(5000) : { data: [], error: null },
    db.from("activity_player_attendance").select("practice_rating, activity:coach_activities!inner(activity_date, organization)").not("practice_rating", "is", null).is("activity.organization", null).order("id").limit(5000)
  ]);
  if (answers.error) throw new Error(answers.error.message);
  if (girls.error) throw new Error(girls.error.message);
  const by = new Map<string, { rows: SurveyAnswerRow[]; first: string }>();
  for (const r of answers.data as any[]) {
    const s = by.get(r.survey_id) ?? { rows: [], first: String(r.created_at) };
    s.rows.push({ recommend: r.recommend_score === null ? null : Number(r.recommend_score), answers: r.answers ?? {} });
    by.set(r.survey_id, s);
  }
  // L'été d'abord : le Google Forms de juillet a été importé plus tard, son titre dit sa vraie saison.
  const when = (title: string, first: string) => (/(20\d\d)-20\d\d/.test(title) ? `${title.match(/(20\d\d)-20\d\d/)![1]}-${/fin de saison/i.test(title) ? "2" : "1"}` : `${title.match(/20\d\d/)?.[0] ?? first.slice(0, 4)}-0`);
  const ordered = list.filter((s) => by.has(s.id)).sort((a, b) => when(a.title, by.get(a.id)!.first).localeCompare(when(b.title, by.get(b.id)!.first)));
  const withParts = [...ordered].reverse().find((s) => satisfactionParts(by.get(s.id)!.rows).length);
  const months = new Map<string, number[]>();
  for (const g of girls.data as any[]) {
    const m = String(g.activity.activity_date).slice(0, 7);
    months.set(m, [...(months.get(m) ?? []), Number(g.practice_rating)]);
  }
  return {
    seasons: ordered.map((s) => seasonSatisfaction(surveyLabel(s.title), by.get(s.id)!.rows)).filter((s) => s !== null),
    parts: withParts ? satisfactionParts(by.get(withParts.id)!.rows) : [],
    partsFrom: withParts ? surveyLabel(withParts.title) : null,
    girls: [...months].sort(([a], [b]) => a.localeCompare(b)).map(([month, xs]) => ({ month, average: xs.reduce((a, b) => a + b, 0) / xs.length, responses: xs.length }))
  };
}
