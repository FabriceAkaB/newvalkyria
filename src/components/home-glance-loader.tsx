import { HomeGlance } from "@/components/home-glance";
import { getClientValue, getGlance } from "@/lib/client-value-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Lu à part, pour que les suivis du jour s'affichent sans attendre. */
export async function HomeGlanceLoader({ admin }: { admin: boolean }) {
  const sums = async () => {
    const db = getSupabaseAdminClient() as any;
    const [a, b] = await Promise.all(["registration_payment_plan_installments", "session_program_payment_plan_installments"].map((t) => db.from(t).select("amount_cents, status").limit(5000)));
    if (a.error || b.error) throw new Error("versements");
    const all = [...a.data, ...b.data] as { amount_cents: number; status: string }[];
    const of = (ok: (s: string) => boolean) => all.filter((i) => ok(i.status)).reduce((s, i) => s + i.amount_cents, 0);
    return { paid: of((s) => s === "paid"), coming: of((s) => s === "pending"), failed: of((s) => s === "failed") };
  };
  const [g, v, payments] = await Promise.all([getGlance(admin).catch((e) => (console.error("accueil", e), null)), admin ? getClientValue().catch(() => null) : null, admin ? sums().catch(() => null) : null]);
  if (!g) return <p style={{ color: "var(--adm-text-2)" }}>Les chiffres ne se sont pas affichés. Recharge la page.</p>;
  return <HomeGlance g={g} families={v ? v.families.slice(0, 4).map((f) => ({ parent: f.parent || f.email, children: f.children.join(", "), cents: f.cents })) : null} avgCents={v?.avgCents ?? null} avgChildCents={v?.avgChildCents ?? null} payments={payments} />;
}
