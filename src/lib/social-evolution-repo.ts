import { listContacts } from "@/lib/jp-hub-repo";
import { networkLabel, type FollowerNetwork } from "@/lib/marketing-posts-core";
import { listChannelStats } from "@/lib/marketing-posts";
import { getRevenueEvents } from "@/lib/revenue-calc";
import { torontoDay, type BoardPost } from "@/lib/social-board-core";
import { listBoardPosts } from "@/lib/social-board-repo";
import { clientRows, curves, type Curve, type Touch } from "@/lib/social-evolution";
import type { SocialScope } from "@/lib/social-scope";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Évolution et clients, côté base. L'argent et la page de JP ne sont lus que pour JP. */
const db = () => getSupabaseAdminClient() as any;
const key = (email: unknown, id: string) => String(email ?? "").trim().toLowerCase() || `sans-courriel:${id}`;

async function pages(table: string, cols: string): Promise<any[]> {
  const out: any[] = [];
  for (let a = 0; ; a += 1000) {
    const { data, error } = await db().from(table).select(cols).order("id").range(a, a + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if ((data ?? []).length < 1000) return out;
  }
}

async function touches(admin: boolean): Promise<Touch[]> {
  const cols = "id, parent_email, parent_name, player_first_name, status, created_at, acquisition_source, acquisition_detail";
  const [regs, boys, sp, se, hub] = await Promise.all([
    pages("registrations", `${cols}, is_trial, season_id`),
    pages("boys_trials", cols),
    pages("session_program_registrations", cols),
    pages("sport_etudes_registrations", cols.replace("parent_name", "parent_first_name, parent_last_name")),
    admin ? listContacts() : []
  ]);
  // Un lien direct envoyé mais jamais rempli n'est pas encore une famille.
  const real = (r: any) => !/^\(à compléter/i.test(r.parent_name ?? "");
  const row = (r: any, stage: Touch["stage"]): Touch => ({ at: r.created_at, family: key(r.parent_email, r.id), name: r.parent_name ?? `${r.parent_first_name ?? ""} ${r.parent_last_name ?? ""}`.trim(), child: r.player_first_name ?? null, source: r.acquisition_source ?? null, detail: r.acquisition_detail ?? null, stage });
  const paid = (r: any): Touch["stage"] => (r.status === "paid" ? "inscrite" : "commence");
  return [
    ...regs.filter((r) => r.season_id !== "demo" && real(r)).map((r) => row(r, r.is_trial ? "essai" : paid(r))),
    ...boys.map((r) => row(r, "essai")),
    ...sp.map((r) => row(r, paid(r))),
    ...se.map((r) => row(r, paid(r))),
    ...hub
      .filter((c) => c.segment !== "collab")
      .map((c): Touch => ({ at: c.createdAt, family: key(c.email, c.id), name: c.contactName ?? c.firstName ?? "", child: c.forWhom === "enfant" ? c.firstName : null, source: "reseaux", detail: c.network ? `JP Coach · ${networkLabel(c.network as FollowerNetwork)}` : "JP Coach", stage: "page" }))
  ];
}

export async function getEvolution(admin: boolean, span: number) {
  const today = torontoDay(new Date().toISOString());
  const scopes: SocialScope[] = admin ? ["academie", "perso"] : ["academie"];
  const [t, money, ...boards] = await Promise.all([
    touches(admin),
    admin ? getRevenueEvents().catch(() => null) : null,
    ...scopes.map(async (s) => ({ scope: s, stats: await listChannelStats(s), posts: await listBoardPosts(s) }))
  ]);
  const paid = new Map<string, number>();
  for (const e of money ?? []) if (e.who?.email) paid.set(e.who.email.trim().toLowerCase(), (paid.get(e.who.email.trim().toLowerCase()) ?? 0) + e.amountCents);
  const posts: Record<SocialScope, BoardPost[]> = { academie: [], perso: [] };
  const byScope = {} as Record<SocialScope, { curves: Curve[] }>;
  for (const b of boards) {
    posts[b.scope] = b.posts;
    byScope[b.scope] = { curves: curves(b.stats, b.posts, today, span) };
  }
  return { today, posts, curves: byScope, clients: clientRows(t, paid, posts), money: admin && money !== null };
}
