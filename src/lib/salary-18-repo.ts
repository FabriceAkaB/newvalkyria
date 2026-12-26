import "server-only";

import { logAudit } from "@/lib/audit-repo";
import { buildAcademySnapshot } from "@/lib/academy-history";
import { CLUB_ID } from "@/lib/club";
import { duesOf } from "@/lib/launch-pilot";
import { getSeasonSettings, listScenarios } from "@/lib/launch-scenarios-repo";
import { seasonsNeeded } from "@/lib/pay-by-year";
import type { PaidMonth } from "@/lib/pay-plan";
import { activeOf, checkPayment, normalizePaid, normalizeStore, type PayStore } from "@/lib/pay-store";
import { seasonChain } from "@/lib/salary-18";
import type { LaunchPack, SalaryInput } from "@/lib/salary-season";
import { DEFAULT_SEASON_SETTINGS, seasonOf } from "@/lib/season-budget";
import { DEFAULT_LAUNCH_SEASON } from "@/lib/season-launch";
import { getLaunchView } from "@/lib/season-launch-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Ma paie, côté base : les lancements, la dernière saison et le plan de JP (`app_settings`). Calculs : salary-18.ts et
 *  salary-season.ts, les mêmes pour Ma paie et pour le responsable financier. */

const KEY = "salaire_18_mois";
const db = () => getSupabaseAdminClient() as any;

/** Quelqu'un a changé le plan ailleurs depuis : on n'écrase jamais. */
export class PayConflict extends Error {
  constructor() {
    super("Ton plan a changé sur un autre appareil. Recharge la page pour voir la dernière version.");
  }
}

export async function getPayStore(): Promise<{ store: PayStore; at: string | null }> {
  const { data, error } = await db().from("app_settings").select("value, updated_at").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  return { store: normalizeStore(data?.value), at: data?.updated_at ?? null };
}
/** Enregistre tout le plan. `next.rev` = la version que l'écran a lue ; rend la nouvelle. */
export async function savePayStore(next: PayStore): Promise<number> {
  const { store: before, at } = await getPayStore();
  if (before.rev !== next.rev) throw new PayConflict();
  const clean = normalizeStore({ ...next, rev: next.rev + 1 });
  const row = { club_id: CLUB_ID, key: KEY, value: JSON.stringify(clean), updated_at: new Date().toISOString() };
  // Deux envois au même instant : seul le premier trouve encore la date qu'il a lue.
  const { data, error } = at ? await db().from("app_settings").update(row).eq("club_id", CLUB_ID).eq("key", KEY).eq("updated_at", at).select("key") : await db().from("app_settings").insert(row).select("key");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new PayConflict();
  const [a, b] = [activeOf(before), activeOf(clean)];
  if (JSON.stringify({ ...a, plan: { ...a.plan, hypo: null } }) !== JSON.stringify({ ...b, plan: { ...b.plan, hypo: null } })) {
    await logAudit({ actorRole: "admin", actorLabel: "JP", action: "pay_plan_change", entityType: "pay_plan", entityId: b.id, entityLabel: b.name, before: a, after: b }).catch((e) => console.error("journal de paie", e));
  }
  return clean.rev;
}

/* ── Paies vraiment versées ────────────────────────────────── */

const PAID_KEY = "paies_jp_versees";
export async function getPaid(): Promise<PaidMonth[]> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", PAID_KEY).maybeSingle();
  if (error) throw new Error(error.message);
  return normalizePaid(data?.value);
}
async function writePaid(list: PaidMonth[]): Promise<void> {
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: PAID_KEY, value: JSON.stringify(list), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}
/** Note une paie déjà versée ; un même envoi reçu deux fois ne compte qu'une fois. Le site ne verse jamais rien. */
export async function addPaid(x: PaidMonth, today: string): Promise<void> {
  const problem = checkPayment(x, today);
  if (problem) throw new Error(problem);
  const list = await getPaid();
  if (list.some((p) => p.id === x.id)) return;
  await writePaid([...list, x].sort((a, b) => a.paidOn.localeCompare(b.paidOn)));
  await logAudit({ actorRole: "admin", actorLabel: "JP", action: "pay_recorded", entityType: "pay", entityId: x.id, entityLabel: x.month, after: x });
}
/** Une paie notée par erreur se retire avec sa raison, gardée au journal. */
export async function removePaid(id: string, reason: string): Promise<void> {
  const list = await getPaid();
  const x = list.find((p) => p.id === id);
  if (!x) return;
  await writePaid(list.filter((p) => p.id !== id));
  await logAudit({ actorRole: "admin", actorLabel: "JP", action: "pay_corrected", entityType: "pay", entityId: id, entityLabel: x.month, before: x, after: { reason } });
}

/** `count` : combien de saisons lire à partir de la prochaine ; plus si le plan de JP va plus loin. Une saison lointaine sans
 *  aucun programme n'est pas lue : elle s'estime d'après la même saison, un an plus tôt. */
export async function getSalaryInput(count = 3): Promise<SalaryInput & { store: PayStore; paid: PaidMonth[] }> {
  const [{ store }, scenarios] = await Promise.all([getPayStore(), listScenarios(200)]);
  const to = activeOf(store).plan.payTo;
  const labels = seasonChain(DEFAULT_LAUNCH_SEASON, Math.min(12, Math.max(count, to ? seasonsNeeded(Number(to.slice(0, 4)) - (to.slice(5) <= "04" ? 1 : 0)) : 3)));
  const busy = new Set(scenarios.map((s) => seasonOf(s.inputs)));
  const [views, settings, past, paid] = await Promise.all([
    Promise.all(labels.map((l, i) => (i < 3 || busy.has(l) ? getLaunchView(l, false).then((v) => (v.season === l ? v : null)) : null))),
    getSeasonSettings(),
    buildAcademySnapshot().then((s) => s.margins).catch((e) => (console.error("dernière saison", e), [])),
    getPaid()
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
    plan: activeOf(store).plan,
    paid,
    store
  };
}
