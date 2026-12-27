import { PlanMaitreEte2027 } from "@/components/plan-maitre-ete-2027";
import { requireAdmin } from "@/lib/admin-auth";
import { getClientValue } from "@/lib/client-value-repo";
import { hiddenTax } from "@/lib/finance-file";
import { taxThreshold } from "@/lib/finance-officer";
import { SALES_TAX_RATE } from "@/lib/launch-calculator";
import { computeRevenueSummary } from "@/lib/revenue-calc";
import { getRevenueSettings } from "@/lib/revenue-repo";
import { isHeld, STATUSES } from "@/lib/field-contracts";
import { listScenarios, torontoToday } from "@/lib/launch-scenarios-repo";
import { playerRows } from "@/lib/market-players";
import { getMarketPage } from "@/lib/market-repo";
import { mergeLiveScenarios, type MarketClub } from "@/lib/plan-maitre-ete-2027";
import { getSalaryInput } from "@/lib/salary-18-repo";
import { chargeForSeason, isPercent } from "@/lib/season-launch";
import { getLaunchView } from "@/lib/season-launch-repo";
import { getSeasonYear } from "@/lib/season-year-repo";

export const metadata = { title: "Plan maître Été 2027 — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SEASON = "Été 2027";
const PLACE: Record<string, string> = { "st-jerome": "jer", rosemere: "rosem", academie: "rosem", montreal: "montr", lsl: "louis", vendredi: "finition", roses: "roses", camp: "camp" };
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Une lecture qui échoue se dit à l'écran, elle ne devient jamais un zéro. */
const read = <T,>(name: string, p: Promise<T>): Promise<T | null> => p.catch((e) => (console.error(`plan maître, ${name}`, e), null));

/** L'accueil de « Lancer un projet » (JP, 27 déc. 2026) : tout l'été sur une page, sa paie comprise, chaque chiffre s'ouvre. */
export default async function PlanMaitreEte2027Page() {
  await requireAdmin({ roles: ["admin"] });
  const [scenarios, year, launch, value, salary, market, revenue, settings] = await Promise.all([
    read("fiches", listScenarios(500, torontoToday())),
    read("terrains", getSeasonYear(SEASON, true)),
    read("lancement", getLaunchView(SEASON, false)),
    read("valeur à vie", getClientValue()),
    read("ma paie", getSalaryInput()),
    read("marché", getMarketPage()),
    read("revenus", computeRevenueSummary()),
    read("taxes", getRevenueSettings())
  ]);

  // Les vrais montants viennent du lancement : jamais écrits dans le code.
  const months = launch?.data.months ?? 0;
  const charges = launch
    ? launch.data.charges.filter((c) => !isPercent(c.every) || c.every === "ventes").map((c) => ({ label: c.label, note: c.note, winter: c.cents === null ? 0 : ((c.every === "mois" ? c.cents : c.every === "an" ? c.cents / 12 : 0) * (12 - months)) / 100, share: c.every === "ventes" ? (c.cents ?? 0) / 10_000 : null, amount: c.cents === null ? null : c.every === "ventes" ? 0 : (chargeForSeason(c, months, { ventes: 0, coachs: 0, jp: 0 }) ?? 0) / 100 }))
    : null;
  const skip = new Set(launch?.data.catchUp.skip ?? []);
  const catchUp = launch?.catchUp ? { total: launch.money.catchUp.totalCents / 100, lines: launch.catchUp.lines.filter((l) => !skip.has(l.key)).map((l) => ({ label: l.label, detail: l.detail, due: l.due, incoming: l.kind === "entree", amount: l.cents === null ? null : l.cents / 100 })) } : null;

  // Les taxes de 2026, peut-être dues : même calcul que le Dossier financier.
  const today = torontoToday();
  const past$ = revenue && settings ? hiddenTax(revenue.months, taxThreshold(revenue.months, today).firstOver, Number(settings.revenue_tax_rate) > 0, today, SALES_TAX_RATE) : null;

  const summer = year?.find((y) => y.season === SEASON) ?? null;
  const contracts = Object.fromEntries(
    Object.entries(PLACE).map(([id, word]) => {
      const mine = summer?.needs.filter((n) => plain(`${n.place} ${n.programs.map((p) => p.name).join(" ")}`).includes(word)) ?? [];
      const held = mine.filter((n) => summer!.records[n.key] && isHeld(summer!.records[n.key])).length;
      const first = mine[0] ? summer!.records[mine[0].key] : undefined;
      return [id, { label: !mine.length ? "Pas dans tes contrats" : held === mine.length ? "Réservé" : first ? (STATUSES.find((s) => s.id === first.status)?.label ?? "À trouver") : "À trouver", held: mine.length > 0 && held === mine.length, venue: first?.venue ?? "" }];
    })
  );
  const past = [...new Map((summer?.needs ?? []).flatMap((n) => n.past).map((p) => [p.id, p])).values()].map((p) => ({ id: p.id, name: [p.venue, p.space].filter(Boolean).join(", "), hours: p.hours, total: p.totalCents / 100 }));

  const at = new Map((market?.map.cities ?? []).map((c) => [c.name, c]));
  const clubs: MarketClub[] = market?.report ? playerRows(market.report, market.map.cities, market.care).flatMap((r) => { const c = r.at ? at.get(r.at) : undefined; return c ? [{ name: r.name, lat: c.lat, lng: c.lng, girls: r.range[0], counted: r.how === "compte", note: r.note }] : []; }) : [];

  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <PlanMaitreEte2027
          {...mergeLiveScenarios(scenarios ?? [])}
          scenariosRead={scenarios !== null}
          charges={charges}
          catchUp={catchUp}
          lifetime={value?.avgChildCents && value.avgCents ? { child: value.avgChildCents / 100, family: value.avgCents / 100 } : null}
          taxMode={launch?.data.taxes ?? "ajoutees"}
          oldTax={past$ ? { amount: past$.cents / 100, from: past$.from } : null}
          contracts={contracts}
          past={past}
          clubs={clubs}
          salary={salary}
        />
      </div>
    </div>
  );
}
