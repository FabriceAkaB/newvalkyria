import { PlanMaitreEte2027, type TerrainSyncRow } from "@/components/plan-maitre-ete-2027";
import { requireAdmin } from "@/lib/admin-auth";
import { getClientValue } from "@/lib/client-value-repo";
import { isHeld } from "@/lib/field-contracts";
import { listScenarios, torontoToday } from "@/lib/launch-scenarios-repo";
import { mergeLiveScenarios } from "@/lib/plan-maitre-ete-2027";
import { chargeForSeason, isPercent } from "@/lib/season-launch";
import { getLaunchView } from "@/lib/season-launch-repo";
import { getSeasonYear } from "@/lib/season-year-repo";

export const metadata = { title: "Plan maître Été 2027 — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const DEFAULT_TERRAIN_ROWS: TerrainSyncRow[] = [
  {
    program: "Pré-académie Rosemère (Hubert-Maisonneuve)",
    rateLabel: "42–50 $/h (viser 42 $/h)",
    budgetLabel: "2 250 $ (2 blocs × 18 × 1h15)",
    strategy: "Verrouiller avant le 1er février 2027 (Core)",
  },
  {
    program: "Pré-académie St-Jérôme",
    rateLabel: "50 $/h budgété",
    budgetLabel: "1 125 $ (1 bloc × 18 × 1h15)",
    strategy: "Verrouiller 1 bloc avant le 1er février 2027",
  },
  {
    program: "Académie Élite (samedi)",
    rateLabel: "50 $/h budgété",
    budgetLabel: "2 550 $ (2 blocs × 18 × 1h25)",
    strategy: "Verrouiller avant le 1er février 2027 (Core)",
  },
  {
    program: "Clinique du vendredi",
    rateLabel: "48 $/h budgété",
    budgetLabel: "480 $ (8 × 1h15)",
    strategy: "Demander disponibilités, signer après pré-ventes",
  },
  {
    program: "Clinique avec les Roses",
    rateLabel: "25 $/h budgété (à valider)",
    budgetLabel: "1 000 $ (40 h en 4 h/j)",
    strategy: "Réserver sans dépôt, signer au seuil GO",
  },
  {
    program: "Lac-Saint-Louis & Montréal",
    rateLabel: "50 $/h budgété",
    budgetLabel: "2 250 $ chacun (en 2 blocs)",
    strategy: "Ne rien signer avant le bilan pré-ventes du 17 avr",
  },
  {
    program: "Camp de jour Valkyria (6 sem × 3 h/j)",
    rateLabel: "25 $/h budgété (à valider)",
    budgetLabel: "2 250 $ (90 h en 1/2-j)",
    strategy: "Valider tarif municipal/école avant signature",
  },
  {
    program: "Repères Hiver (pour mémoire)",
    rateLabel: "Voir tes contrats de terrain",
    budgetLabel: "—",
    strategy: "Les taux de cette saison sont dans Contrats de terrain",
  },
];

export default async function PlanMaitreEte2027Page() {
  await requireAdmin({ roles: ["admin"] });
  const today = torontoToday();
  const [scenarios, yearSeasons, launch, value] = await Promise.all([
    listScenarios(500, today).catch((e) => (console.error("plan-maitre scenarios", e), [])),
    getSeasonYear("Été 2027", true).catch((e) => (console.error("plan-maitre terrains", e), [])),
    getLaunchView("Été 2027", false).catch((e) => (console.error("plan-maitre lancement", e), null)),
    getClientValue().catch((e) => (console.error("plan-maitre valeur à vie", e), null))
  ]);

  const { programs, extraScenarios, syncedCount } = mergeLiveScenarios(scenarios);

  // Les vrais montants viennent du lancement : jamais écrits dans le code.
  const charges = launch?.data.charges ?? [];
  const fixedOverhead = launch ? charges.filter((c) => !isPercent(c.every)).reduce((n, c) => n + (chargeForSeason(c, launch.data.months, { ventes: 0, coachs: 0, jp: 0 }) ?? 0), 0) / 100 : null;
  // Remboursements aux familles : une part des ventes. Les charges des coachs sont déjà dans leur coût, celles de JP dépendent de sa paie.
  const salesShare = charges.filter((c) => c.every === "ventes").reduce((n, c) => n + (c.cents ?? 0), 0) / 10_000;
  const pastCatchUp = launch?.catchUp ? launch.money.catchUp.totalCents / 100 : null;
  const lifetime = value?.avgChildCents && value.avgCents ? { child: value.avgChildCents / 100, family: value.avgCents / 100 } : null;

  // Enrichit le tableau des terrains avec le statut réel des contrats si disponible
  const summerYear = yearSeasons[0] ?? null;
  const terrainRows: TerrainSyncRow[] = DEFAULT_TERRAIN_ROWS.map((row) => {
    if (!summerYear || row.program.startsWith("Repères Hiver")) return row;
    const keyWord = row.program.toLowerCase();
    const matched = summerYear.needs.filter((n) => {
      const p = n.place.toLowerCase();
      return (
        (keyWord.includes("rosemère") && p.includes("rosem")) ||
        (keyWord.includes("jérôme") && p.includes("jér")) ||
        (keyWord.includes("montréal") && p.includes("montr")) ||
        (keyWord.includes("lac-saint-louis") && (p.includes("lac") || p.includes("lsl")))
      );
    });
    if (!matched.length) return { ...row, statusLabel: "À planifier", statusTone: "neutral" };
    const held = matched.filter((n) => summerYear.records[n.key] && isHeld(summerYear.records[n.key])).length;
    if (held === matched.length) {
      return { ...row, statusLabel: `Confirmé (${held}/${matched.length})`, statusTone: "good" };
    }
    return {
      ...row,
      statusLabel: held > 0 ? `En cours (${held}/${matched.length})` : `À réserver (${matched.length})`,
      statusTone: "warn",
    };
  });

  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <PlanMaitreEte2027
          programs={programs}
          extraScenarios={extraScenarios}
          syncedCount={syncedCount}
          fixedOverhead={fixedOverhead}
          salesShare={salesShare}
          pastCatchUp={pastCatchUp}
          missingCharges={charges.filter((c) => c.cents === null).map((c) => c.label)}
          lifetime={lifetime}
          terrainRows={terrainRows}
        />
      </div>
    </div>
  );
}
