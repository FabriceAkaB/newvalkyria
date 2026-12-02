import { AdminChrome } from "@/components/admin-topbar";
import { getSessionAdminRole } from "@/lib/admin-auth";
import { adminFont } from "@/lib/admin-font";
import { getAdminTheme } from "@/lib/admin-theme";

/** Le menu de l'admin est rendu une seule fois ici : il reste en place d'une page à l'autre.
 *  Il ne part jamais vers un navigateur sans session valide (JP, 2 déc. 2026) : sans session, seule la page
 *  (connexion, ou renvoi vers elle) est rendue, sans menu ni nom de section. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const [theme, role] = await Promise.all([getAdminTheme(), getSessionAdminRole()]);
  return (
    <div className={`admin-shell ${adminFont.variable}`} data-theme={theme}>
      {role ? <AdminChrome /> : null}
      {children}
    </div>
  );
}
