import { AdminTopbar } from "@/components/admin-topbar";
import { FamilyMaintenanceToggle } from "@/components/family-maintenance-toggle";
import { FamilyValidation } from "@/components/family-validation";
import { requireAdmin } from "@/lib/admin-auth";
import { getFamilyMaintenance } from "@/lib/family-maintenance-repo";
import { readChecks } from "@/lib/family-validation";
import { listFamilyAccounts } from "@/lib/portal-preview";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

export const metadata = { title: "Valider l'espace client — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** « Chaque page de l'espace client est-elle parfaite ? » JP les valide une par une avant d'inviter les familles. */
export default async function FamilyValidationPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const [{ data }, accounts, maintenance] = await Promise.all([(getSupabaseAdminClient() as any).from("app_settings").select("value").eq("key", "espace_famille_validation").maybeSingle(), listFamilyAccounts().catch(() => []), getFamilyMaintenance()]);
  const demo = accounts.find((a) => /famille-demo@/.test(a.email));
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda">
          <FamilyMaintenanceToggle initial={[...maintenance]} />
          <FamilyValidation initial={readChecks(typeof data?.value === "string" ? JSON.parse(data.value) : data?.value)} accounts={accounts.map((a) => ({ userId: a.userId, name: `${a.name} (${a.children.join(", ")})` }))} demoId={demo?.userId ?? null} />
        </div>
      </div>
    </>
  );
}
