import "server-only";

import { buildAcademySnapshot } from "@/lib/academy-history";
import { CLUB_ID } from "@/lib/club";
import { cashMonths, monthsBetween } from "@/lib/launch-cash";
import { duesOf, seasonCash } from "@/lib/launch-pilot";
import { normalizePlan, roughFlows, sameKindBefore, seasonChain, shiftFlows, trimFlows, usualDates, type SalaryPlan, type SalarySeason, type SeasonNumbers } from "@/lib/salary-18";
import { DEFAULT_LAUNCH_SEASON, launchMoney } from "@/lib/season-launch";
import { getLaunchView, type LaunchView } from "@/lib/season-launch-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Le salaire de JP sur 18 mois, côté base. Les chiffres viennent des lancements ; une saison pas encore montée reprend la
 *  dernière de la même sorte, toujours marquée « estimation » ; le plan de JP vit dans `app_settings`. */

const KEY = "salaire_18_mois";
const db = () => getSupabaseAdminClient() as any;
/** Assez gros pour mesurer les charges de l'employeur sur le salaire de JP. */
const PROBE = 10_000_000;

export async function getSalaryPlan(): Promise<SalaryPlan> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  return normalizePlan(data?.value);
}
export async function saveSalaryPlan(plan: SalaryPlan): Promise<void> {
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: KEY, value: JSON.stringify(normalizePlan(plan)), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}

function fromLaunch(v: LaunchView): SalarySeason {
  const usual = usualDates(v.season);
  const own = v.data.opensOn && v.data.startsOn && v.data.endsOn && v.data.opensOn <= v.data.startsOn && v.data.startsOn < v.data.endsOn;
  const dates = own ? { opensOn: v.data.opensOn!, startsOn: v.data.startsOn!, endsOn: v.data.endsOn! } : usual;
  // Sans le salaire de JP : c'est justement ce qu'on cherche. Ses charges d'employeur se comptent sur chaque dollar versé.
  const at = (jp: number) => launchMoney({ ...v.totals, jpSalaryCents: jp }, v.data, v.weeks, null);
  const m = at(0);
  const post = (...keys: string[]) => m.posts.filter((p) => keys.includes(p.key)).reduce((s, p) => s + p.cents, 0);
  const fieldCents = post("terrain");
  const coachCents = post("coachs", "equipe");
  const open = dates.opensOn.slice(0, 7);
  // Les camps d'été se paient dans l'été, les boîtes de Noël en décembre : 18 mois couvrent tout.
  const flows = trimFlows(cashMonths(seasonCash({ ...v.data, ...dates }, m, v.totals, v.season, []), open, 18));
  return { label: v.season, ...dates, source: v.totals.included ? "lancement" : "vide", from: "", inCents: m.revenueCents, fieldCents, coachCents, otherCents: m.costCents + m.taxOutCents - fieldCents - coachCents, flows, payLoad: Math.max(0, (at(PROBE).costCents - m.costCents) / PROBE) };
}

const EMPTY: SeasonNumbers = { inCents: 0, fieldCents: 0, coachCents: 0, otherCents: 0 };

export interface SalaryInput {
  today: string;
  /** Les saisons de la base, avant ce que JP écrit à la main. */
  seasons: SalarySeason[];
  dues: { month: string; cents: number }[];
  bank: { cents: number; on: string | null };
  /** Réserve choisie dans le lancement ; null = pas choisie. */
  reserveCents: number | null;
  /** Salaire visé dans chaque lancement, et s'il a des programmes. */
  targets: Record<string, { cents: number; ready: boolean }>;
  plan: SalaryPlan;
}

export async function getSalaryInput(first = DEFAULT_LAUNCH_SEASON): Promise<SalaryInput> {
  const labels = seasonChain(first);
  const [views, past, plan] = await Promise.all([
    Promise.all(labels.map((l) => getLaunchView(l, false).then((v) => (v.season === l ? v : null)))),
    buildAcademySnapshot().then((s) => s.margins).catch((e) => (console.error("dernière saison", e), [])),
    getSalaryPlan()
  ]);
  const seasons: SalarySeason[] = [];
  labels.forEach((label, i) => {
    const v = views[i];
    const own = v ? fromLaunch(v) : null;
    if (own?.source === "lancement") return void seasons.push(own);
    const dates = own ?? usualDates(label);
    const base = { label, opensOn: dates.opensOn, startsOn: dates.startsOn, endsOn: dates.endsOn, payLoad: own?.payLoad ?? 0 };
    const twin = seasons.find((s) => s.label === sameKindBefore(label) && s.source === "lancement");
    if (twin) return void seasons.push({ ...twin, ...base, source: "estimation", from: twin.label, flows: shiftFlows(twin.flows, monthsBetween(twin.opensOn.slice(0, 7), base.opensOn.slice(0, 7))) });
    // L'hiver : les vrais chiffres de l'hiver en cours (« automne-hiver-2026 »).
    const y = Number(label.match(/20\d\d/)?.[0]) - 1;
    const real = past.find((p) => p.key === (/hiver/i.test(label) ? `automne-hiver-${y}` : `ete-${y}`));
    if (real && real.revenueCents > 0) {
      const n = { inCents: real.revenueCents, fieldCents: real.terrainCents, coachCents: real.coachCents, otherCents: real.otherCents };
      return void seasons.push({ ...base, ...n, source: "estimation", from: `${real.label.replace(/^Saison /, "")}, jusqu'ici`, flows: roughFlows(n, base) });
    }
    seasons.push({ ...base, ...EMPTY, source: "vide", from: "", flows: [] });
  });
  const lead = views[0];
  return {
    today: lead?.today ?? new Date().toISOString().slice(0, 10),
    seasons,
    dues: lead ? (duesOf(lead.data, lead.catchUp, lead.today) ?? []) : [],
    bank: { cents: lead?.data.cash.startCents ?? lead?.catchUp?.bank?.cents ?? 0, on: lead?.data.cash.startCents == null ? (lead?.catchUp?.bank?.on ?? null) : null },
    reserveCents: lead?.data.reserveCents ?? null,
    targets: Object.fromEntries(views.flatMap((v) => (v ? [[v.season, { cents: v.money.jpSalaryCents, ready: v.totals.included > 0 }]] : []))),
    plan
  };
}
