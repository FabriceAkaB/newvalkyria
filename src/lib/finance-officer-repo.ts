import { CLUB_ID } from "@/lib/club";
import {
  projectRequirements,
  promisedRevenue,
  taxCollected,
  taxThreshold,
  tournamentMoney,
  type PromisedRow,
  type Requirement,
  type TaxThreshold,
  type TournamentMoney
} from "@/lib/finance-officer";
import { getBonusBoard, type BonusBoard } from "@/lib/coach-bonus-repo";
import { getDemandOverview } from "@/lib/return-intents-repo";
import { readFollowup } from "@/lib/tournament-followup";
import { listTournaments } from "@/lib/tournaments-repo";
import { torontoToday } from "@/lib/launch-scenarios-repo";
import { getProjectBoard, type ProjectRow } from "@/lib/project-pipeline-repo";
import { computeFinancialDashboard, computeRevenueSummary, getUpcomingMovements, type FinancialDashboard } from "@/lib/revenue-calc";
import { getRevenueSettings } from "@/lib/revenue-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Données du responsable financier : la santé de l'argent (trésorerie existante), ce qui est à payer, les taxes,
 *  les projets avec leurs conditions, et les dossiers d'argent en cours (comptable, subventions, Azimut) tirés des tâches de JP. */

export interface FinanceTask {
  id: string;
  title: string;
  due: string | null;
  ref: string | null;
  mandalartCode: string | null;
}

export interface FinanceOfficer {
  today: string;
  dashboard: FinancialDashboard;
  billsSoon: { date: string; amountCents: number; description: string }[];
  tax: { rate: number; from: string | null; threshold: TaxThreshold; collectedCents: number };
  projects: (ProjectRow & { requirements: Requirement[] })[];
  surveyInfo: { id: string; title: string; status: string; invited: number; responded: number } | null;
  tasks: FinanceTask[];
  /** Prévision tirée des sondages (jamais de l'encaissé) ; null si la lecture a échoué. */
  promised: PromisedRow[] | null;
  /** Tournois : encaissé, attendu, à payer à l'organisateur et au coach ; null si la lecture a échoué. */
  tournaments: TournamentMoney[] | null;
  /** Bonus de saison des coachs (JP, 20 déc. 2026) : gagné à ce jour, prévu, maximum ; null si la lecture a échoué. */
  coachBonus: Pick<BonusBoard, "cost" | "payDate" | "endsOn" | "coaches" | "settings"> | null;
}

/** Revenu promis par projet, d'après les réponses des sondages des parents (`return-intents`). */
export async function getPromisedRevenue(): Promise<PromisedRow[] | null> {
  try {
    return promisedRevenue((await getDemandOverview()).projects);
  } catch (e) {
    console.error("revenu promis", e);
    return null;
  }
}

/** L'argent de chaque tournoi (sauf les tournois d'essai) : places payées, en attente, frais à payer. */
export async function getTournamentMoney(): Promise<TournamentMoney[] | null> {
  try {
    const db = getSupabaseAdminClient() as any;
    const list = (await listTournaments()).filter((t) => !t.settings.test);
    const slugs = list.map((t) => t.slug);
    const { data: regs } = slugs.length
      ? await db.from("session_program_registrations").select("program_slug, total_due_cents, price_cents").in("program_slug", slugs).eq("status", "paid")
      : { data: [] };
    const collected = new Map<string, number>();
    for (const r of (regs ?? []) as any[]) collected.set(r.program_slug, (collected.get(r.program_slug) ?? 0) + (Number(r.total_due_cents ?? r.price_cents) || 0));
    return list
      .filter((t) => t.settings.go || t.tally.paid > 0 || t.settings.entryFeeCents > 0)
      .map((t) =>
        tournamentMoney({
          slug: t.slug,
          name: t.name,
          dates: t.dates,
          entryFeeCents: t.settings.entryFeeCents,
          coachFeeCents: t.settings.coachFeeCents,
          teams: t.settings.teams,
          goPriceCents: t.settings.go?.priceCents ?? null,
          goDeadline: t.settings.go?.deadline ?? null,
          offered: t.tally.offered,
          paid: t.tally.paid,
          collectedCents: collected.get(t.slug) ?? 0,
          organizerPaidAt: readFollowup(t.presentation).done.paiement?.at ?? null,
          test: t.settings.test
        })
      );
  } catch (e) {
    console.error("tournois dans les finances", e);
    return null;
  }
}

const FINANCE_REFS = ["azimut:%", "compta:%", "subventions:%", "projet:%", "financement:%", "lancement:%", "finances:%", "paie:%", "tournoi:%:inscription", "tournoi:%:coach"];

export async function getFinanceOfficer(): Promise<FinanceOfficer> {
  const today = torontoToday();
  const db = getSupabaseAdminClient() as any;
  const [dashboard, movements, board, summary, settings, { data: tasks }, promised, tournaments, coachBonus] = await Promise.all([
    computeFinancialDashboard(),
    getUpcomingMovements(),
    getProjectBoard(),
    computeRevenueSummary(),
    getRevenueSettings(),
    db
      .from("team_tasks")
      .select("id, title, due, ref, mandalart_code")
      .eq("club_id", CLUB_ID)
      .in("status", ["a_faire", "en_cours"])
      .or([...FINANCE_REFS.map((r) => `ref.like.${r}`), "mandalart_code.like.P7.%"].join(","))
      .order("due", { ascending: true, nullsFirst: false }),
    getPromisedRevenue(),
    getTournamentMoney(),
    getBonusBoard(today).catch(() => null)
  ]);
  const in60 = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
  // Ce qui reste à payer pour les tournois (organisateur pas encore payé, coach) s'ajoute aux sorties à venir, à la date du tournoi.
  const tournamentBills = (tournaments ?? []).flatMap((t) => [
    ...(t.organizerCents !== null && !t.organizerPaid ? [{ date: t.firstDate ?? today, amountCents: t.organizerCents, description: `${t.name} : inscription de l'équipe à l'organisateur` }] : []),
    ...(t.coachCents !== null && (!t.firstDate || t.firstDate >= today) ? [{ date: t.firstDate ?? today, amountCents: t.coachCents, description: `${t.name} : salaire du coach (par la paie)` }] : [])
  ]);
  // Le bonus des coachs sort à la paie qui suit la fin de la saison : la prévision au rythme actuel, sinon ce qui est déjà gagné.
  const bonusCents = coachBonus ? (coachBonus.cost.projected ?? coachBonus.cost.earned) : null;
  const bonusBills = coachBonus && bonusCents ? [{ date: coachBonus.payDate, amountCents: bonusCents, description: "Bonus de saison des coachs (prévision, par la paie)" }] : [];
  return {
    today,
    dashboard,
    coachBonus,
    billsSoon: [...movements.outgoing, ...tournamentBills, ...bonusBills].filter((m) => m.date <= in60).sort((a, b) => a.date.localeCompare(b.date)),
    tax: {
      rate: settings.revenue_tax_rate,
      from: settings.revenue_tax_from,
      threshold: taxThreshold(summary.months, today),
      collectedCents: taxCollected(summary.months)
    },
    projects: board.rows.map((row) => ({ ...row, requirements: projectRequirements(row.scenario, row.evaluation) })),
    surveyInfo: board.surveys[0] ?? null,
    tasks: ((tasks ?? []) as any[]).map((t) => ({ id: t.id, title: t.title, due: t.due ? String(t.due).slice(0, 10) : null, ref: t.ref ?? null, mandalartCode: t.mandalart_code ?? null })),
    promised,
    tournaments
  };
}
