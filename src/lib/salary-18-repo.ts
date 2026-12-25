import "server-only";

import { buildAcademySnapshot } from "@/lib/academy-history";
import { CLUB_ID } from "@/lib/club";
import { duesOf } from "@/lib/launch-pilot";
import { getSeasonSettings, listScenarios } from "@/lib/launch-scenarios-repo";
import { normalizePlan, seasonChain, type SalaryPlan } from "@/lib/salary-18";
import type { LaunchPack, SalaryInput } from "@/lib/salary-season";
import { DEFAULT_SEASON_SETTINGS, seasonOf } from "@/lib/season-budget";
import { DEFAULT_LAUNCH_SEASON } from "@/lib/season-launch";
import { getLaunchView } from "@/lib/season-launch-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Ma paie, côté base : les lancements, la dernière saison et le plan de JP (`app_settings`). Calculs : salary-18.ts et
 *  salary-season.ts, les mêmes pour Ma paie et pour le responsable financier. */

const KEY = "salaire_18_mois";
const db = () => getSupabaseAdminClient() as any;

export async function getSalaryPlan(): Promise<SalaryPlan> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  return normalizePlan(data?.value);
}
export async function saveSalaryPlan(plan: SalaryPlan): Promise<void> {
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: KEY, value: JSON.stringify(normalizePlan(plan)), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}

export async function getSalaryInput(first = DEFAULT_LAUNCH_SEASON): Promise<SalaryInput> {
  const labels = seasonChain(first);
  const [views, scenarios, settings, past, plan] = await Promise.all([
    Promise.all(labels.map((l) => getLaunchView(l, false).then((v) => (v.season === l ? v : null)))),
    listScenarios(200),
    getSeasonSettings(),
    buildAcademySnapshot().then((s) => s.margins).catch((e) => (console.error("dernière saison", e), [])),
    getSalaryPlan()
  ]);
  const packs = views.flatMap((v): LaunchPack[] => (v ? [{ season: v.season, data: v.data, settings: settings[v.season] ?? DEFAULT_SEASON_SETTINGS, weeks: v.weeks, list: scenarios.filter((s) => seasonOf(s.inputs) === v.season).map(({ id, name, inputs, results }) => ({ id, name, inputs, results })) }] : []));
  const lead = views[0];
  return {
    today: lead?.today ?? new Date().toISOString().slice(0, 10),
    labels,
    packs,
    // « automne-hiver-2026 » sert à estimer « Hiver 2027-2028 », « ete-2026 » à estimer « Été 2027 ».
    past: Object.fromEntries(
      labels.flatMap((label) => {
        const y = Number(label.match(/20\d\d/)?.[0]) - 1;
        const real = past.find((p) => p.key === (/hiver/i.test(label) ? `automne-hiver-${y}` : `ete-${y}`));
        return real && real.revenueCents > 0 ? [[label, { label: `${real.label.replace(/^Saison /, "")}, jusqu'ici`, inCents: real.revenueCents, fieldCents: real.terrainCents, coachCents: real.coachCents, otherCents: real.otherCents }]] : [];
      })
    ),
    dues: lead ? (duesOf(lead.data, lead.catchUp, lead.today) ?? []) : [],
    bank: { cents: lead?.data.cash.startCents ?? lead?.catchUp?.bank?.cents ?? 0, on: lead?.data.cash.startCents == null ? (lead?.catchUp?.bank?.on ?? null) : null },
    reserveCents: lead?.data.reserveCents ?? null,
    plan
  };
}
