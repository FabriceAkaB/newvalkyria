import "server-only";

import { CLUB_ID } from "@/lib/club";
import { DEBTS_TASK_REF, DEBTS_TASK_TITLE, normalizeItems, recurringExpensesPerMonth, summarizeSide, upsertItem, type MoneyItem, type SideSummary } from "@/lib/debts-charges";
import { torontoToday } from "@/lib/launch-scenarios-repo";
import { computeFinancialDashboard, getUpcomingMovements } from "@/lib/revenue-calc";
import { getRevenueExpenses } from "@/lib/revenue-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { syncRefTask } from "@/lib/team-tasks-repo";

/** Dettes, charges et revenus de JP (perso et entreprise), dans `app_settings` « dettes_charges ». Admin seulement. */
const KEY = "dettes_charges";
const db = () => getSupabaseAdminClient() as any;

export async function getMoneyItems(): Promise<MoneyItem[]> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data?.value) return [];
  try {
    return normalizeItems(typeof data.value === "string" ? JSON.parse(data.value) : data.value);
  } catch {
    return [];
  }
}

async function write(items: MoneyItem[]): Promise<MoneyItem[]> {
  const { error } = await db()
    .from("app_settings")
    .upsert({ club_id: CLUB_ID, key: KEY, value: JSON.stringify(items), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
  // Dès que les deux côtés ont au moins une ligne, la tâche « Envoyer la liste » se coche toute seule.
  if (items.some((i) => i.side === "perso") && items.some((i) => i.side === "entreprise")) {
    await syncRefTask(DEBTS_TASK_REF, { title: DEBTS_TASK_TITLE, done: true, doneNote: "Dettes et charges notées dans le site" }).catch(() => null);
  }
  return items;
}

export async function saveMoneyItem(raw: unknown): Promise<MoneyItem[]> {
  return write(upsertItem(await getMoneyItems(), raw));
}

export async function deleteMoneyItem(id: string): Promise<MoneyItem[]> {
  return write((await getMoneyItems()).filter((i) => i.id !== id));
}

/** La tâche de JP « Envoyer la liste des dettes et charges », tant que les deux côtés ne sont pas remplis. */
export async function syncDebtsTask(items?: MoneyItem[]): Promise<void> {
  const list = items ?? (await getMoneyItems());
  const done = list.some((i) => i.side === "perso") && list.some((i) => i.side === "entreprise");
  await syncRefTask(DEBTS_TASK_REF, {
    title: DEBTS_TASK_TITLE,
    details:
      "Pour la vue d'ensemble perso et entreprise (séparées) : chaque dette (à qui, solde, paiement par mois, taux), chaque charge (loyer, abonnements, assurance, téléphone…) et tes revenus réguliers. Dicte-la à Claude Code ou entre-la dans Espace JP → Mes finances (perso) et Finances → Dettes et charges (entreprise).",
    due: null,
    done,
    doneNote: done ? "Dettes et charges notées dans le site" : null,
    skipIfDone: true
  });
}

export interface MoneyOverview {
  items: MoneyItem[];
  perso: SideSummary;
  entreprise: SideSummary;
  /** Lu dans Finances (jamais saisi ici) : encaisse, à payer d'ici 60 jours, charges récurrentes déjà dans les dépenses. */
  business: { cashCents: number | null; billsSoonCents: number | null; recurringPerMonthCents: number };
}

export async function getMoneyOverview(): Promise<MoneyOverview> {
  const today = torontoToday();
  const [items, dashboard, movements, expenses] = await Promise.all([
    getMoneyItems(),
    computeFinancialDashboard().catch(() => null),
    getUpcomingMovements().catch(() => null),
    getRevenueExpenses().catch(() => [])
  ]);
  const in60 = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
  const recurringPerMonthCents = recurringExpensesPerMonth(expenses, today);
  return {
    items,
    perso: summarizeSide(items, "perso"),
    entreprise: summarizeSide(items, "entreprise", recurringPerMonthCents),
    business: {
      cashCents: dashboard ? dashboard.cashAvailableCents : null,
      billsSoonCents: movements ? movements.outgoing.filter((m) => m.date <= in60).reduce((s, m) => s + m.amountCents, 0) : null,
      recurringPerMonthCents
    }
  };
}
