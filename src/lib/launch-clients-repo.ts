import "server-only";

import { birthYear, familiesByCity, type BookFamily, type CityGroup } from "@/lib/client-book";
import { getClientBook } from "@/lib/client-book-repo";
import { projectsForSeason, seasonStatus, type KnownGirl, type SeasonStatus } from "@/lib/launch-clients";
import { getIrritantState, getParentComments } from "@/lib/parent-irritants-repo";
import type { IrritantState, ParentComment } from "@/lib/parent-irritants";
import { girlKey } from "@/lib/return-intents";
import type { DemandOverview } from "@/lib/return-intents-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Le chapitre Clients du lancement : problèmes des parents, statut de chaque fille, familles et leur ville. */
export interface LaunchClients {
  voices: { state: IrritantState; comments: ParentComment[] };
  status: SeasonStatus[];
  families: { total: number; now: number; before: number; cities: CityGroup[]; noCity: BookFamily[]; withAddress: number };
}

export async function getLaunchClients(season: string, demand: DemandOverview | null): Promise<LaunchClients> {
  const db = getSupabaseAdminClient() as any;
  const [state, comments, book, regs, programs, prospects] = await Promise.all([
    getIrritantState(),
    getParentComments(),
    getClientBook(),
    db.from("registrations").select("player_first_name, player_last_name, player_dob, category_id, program_id, status").neq("season_id", "demo").order("created_at").limit(5000),
    db.from("programs").select("id, name"),
    db.from("trial_prospects").select("first_name, last_name, birth_year")
  ]);
  if (regs.error) throw new Error(regs.error.message);
  const elite = new Set(((programs.data ?? []) as any[]).filter((p) => /avanc/i.test(String(p.name))).map((p) => p.id));
  const names = new Map<string, KnownGirl>();
  const add = (first: unknown, last: unknown, birth: unknown, isElite: boolean) => {
    const name = `${String(first ?? "").trim()} ${String(last ?? "").trim()}`.trim();
    const key = girlKey(name);
    if (!key) return;
    const year = birthYear(birth ? String(birth) : null);
    const before = names.get(key);
    // Une année impossible (faute de frappe) ne remplace jamais une bonne.
    names.set(key, { name, year: year && year < new Date().getFullYear() - 4 ? year : (before?.year ?? null), elite: isElite || (before?.elite ?? false) });
  };
  for (const r of (prospects.data ?? []) as any[]) add(r.first_name, r.last_name, r.birth_year, false);
  for (const r of regs.data as any[]) add(r.player_first_name, r.player_last_name, r.player_dob ?? r.category_id, r.status === "paid" && elite.has(r.program_id));
  const status = projectsForSeason(season)
    .map((k) => demand?.projects.find((p) => p.key === k))
    .filter((p) => p !== undefined)
    .map((p) => seasonStatus(p, names));
  // Les simples demandes d'information ne sont pas des clientes.
  const clients = book.filter((f) => f.status === "inscrite" || f.status === "ancienne");
  return {
    voices: { state, comments },
    status,
    families: { total: clients.length, now: clients.filter((f) => f.status === "inscrite").length, before: clients.filter((f) => f.status === "ancienne").length, ...familiesByCity(clients) }
  };
}
