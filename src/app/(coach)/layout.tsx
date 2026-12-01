import { adminFont } from "@/lib/admin-font";
import { CoachRoleProvider } from "@/components/coach-role";
import { isConsultantSession } from "@/lib/coach-auth";
import { getAdminTheme } from "@/lib/admin-theme";
import "./coach.css";

export default async function CoachLayout({ children }: { children: React.ReactNode }) {
  const [theme, consultant] = await Promise.all([getAdminTheme(), isConsultantSession()]);
  return (
    <div className={`admin-shell ${adminFont.variable}`} data-theme={theme}>
      <CoachRoleProvider consultant={consultant}>{children}</CoachRoleProvider>
    </div>
  );
}
