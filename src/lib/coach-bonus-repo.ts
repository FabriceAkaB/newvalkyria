import { getAdminCoachId } from "@/lib/admin-my-practices";
import { CLUB_ID } from "@/lib/club";
import { BONUS_FROM, bonusCost, computeBonuses, normalizeBonusSettings, tierProblem, type BonusSettings, type BonusTier, type CoachBonus } from "@/lib/coach-bonus";
import { getCoaches } from "@/lib/coaches-repo";
import { nextPayPeriod } from "@/lib/pay-periods";
import { coachNames } from "@/lib/practice-survey-results-core";
import { getSurveyResults, type SurveyBlock } from "@/lib/practice-survey-results-repo";
import { getActiveSeasonId, getSeasons } from "@/lib/season-admin-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Bonus des coachs : barème et versements dans `app_settings` « bonus_coachs », compte lu dans le sondage de la borne. */

const KEY = "bonus_coachs";
const db = () => getSupabaseAdminClient() as any;
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export async function getBonusSettings(): Promise<BonusSettings> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  let raw: unknown = data?.value ?? null;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      raw = null;
    }
  }
  return normalizeBonusSettings(raw);
}

async function save(next: BonusSettings): Promise<void> {
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: KEY, value: JSON.stringify(next), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}

export async function saveBonusTiers(tiers: BonusTier[]): Promise<{ before: BonusTier[]; after: BonusTier[] }> {
  const problem = tierProblem(tiers);
  if (problem) throw new Error(problem);
  const current = await getBonusSettings();
  const next = normalizeBonusSettings({ ...current, tiers });
  await save(next);
  return { before: current.tiers, after: next.tiers };
}

/** JP note qu'un bonus a été versé dans la paie (ou l'annule). Le site ne verse jamais d'argent. */
export async function setBonusPaid(seasonId: string, coachId: string, cents: number | null): Promise<void> {
  const current = await getBonusSettings();
  const season = { ...(current.paid[seasonId] ?? {}) };
  if (cents === null) delete season[coachId];
  else season[coachId] = { cents, at: new Date().toISOString().slice(0, 10) };
  await save({ ...current, paid: { ...current.paid, [seasonId]: season } });
}

export interface BonusBoard {
  seasonId: string;
  seasonLabel: string;
  from: string;
  endsOn: string;
  /** Vendredi de paie où le bonus est versé : la paie qui suit la fin de la saison. */
  payDate: string;
  settings: BonusSettings;
  coaches: CoachBonus[];
  cost: { earned: number | null; projected: number | null; max: number | null };
}

/** Les réponses de toute la saison, par tranches de 3 semaines : la base ne rend que 1000 réponses à la fois, et un
 *  bonus ne doit jamais en perdre une. */
async function blocksBetween(from: string, to: string): Promise<SurveyBlock[]> {
  const chunks: [string, string][] = [];
  for (let d = from; d <= to; d = addDays(d, 21)) chunks.push([d, addDays(d, 20) < to ? addDays(d, 20) : to]);
  return (await Promise.all(chunks.map(([a, b]) => getSurveyResults({ from: a, to: b })))).flatMap((r) => r.blocks);
}

export async function getBonusBoard(today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" })): Promise<BonusBoard | null> {
  const [seasonId, seasons, settings, coaches, jp] = await Promise.all([getActiveSeasonId(), getSeasons(), getBonusSettings(), getCoaches(), getAdminCoachId().catch(() => null)]);
  const season = seasons.find((s) => s.id === seasonId);
  if (!season?.ends_on) return null;
  const startsOn = String(season.starts_on ?? BONUS_FROM).slice(0, 10);
  const from = startsOn > BONUS_FROM ? startsOn : BONUS_FROM;
  const endsOn = String(season.ends_on).slice(0, 10);
  const blocks = await blocksBetween(from, today < endsOn ? today : endsOn);
  // JP paie le bonus, il ne le gagne pas ; le compte de démonstration n'est pas un employé.
  const team = coaches.filter((c) => c.id !== jp && c.status === "active" && !/démo|demo/i.test(`${c.first_name} ${c.last_name}`));
  const names = coachNames(team.map((c) => ({ id: c.id, first: c.first_name, last: c.last_name })));
  const list = computeBonuses({ blocks, coaches: team.map((c) => ({ id: c.id, name: names.get(c.id) ?? c.first_name })), settings, seasonId: season.id, from, today, endsOn });
  return { seasonId: season.id, seasonLabel: season.label, from, endsOn, payDate: nextPayPeriod(addDays(endsOn, 1)).payDate, settings, coaches: list, cost: bonusCost(list, settings.tiers) };
}
