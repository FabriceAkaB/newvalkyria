import { CoachTopbar } from "@/components/coach-topbar";
import { getCoach } from "@/lib/coaches-repo";

/** Le cadre des pages du consultant : menu, titre, contenu. */
export async function ConsultantShell({ coachId, eyebrow, title, sub, children, wide = true }: { coachId: string; eyebrow: React.ReactNode; title: string; sub?: React.ReactNode; children: React.ReactNode; wide?: boolean }) {
  const coach = await getCoach(coachId);
  return (
    <>
      <CoachTopbar coachName={coach ? `${coach.first_name} ${coach.last_name}` : "Consultant"} />
      <div className="admin-content">
        <div className={`coach-page${wide ? " coach-page--wide" : ""} mda`} style={{ display: "grid", gap: 16 }}>
          <header>
            <p className="coach-eyebrow" style={{ textTransform: "none" }}>{eyebrow}</p>
            <h1 className="coach-title coach-title--xl" style={{ margin: 0 }}>{title}</h1>
            {sub ? <p className="coach-sub" style={{ maxWidth: 720 }}>{sub}</p> : null}
          </header>
          {children}
        </div>
      </div>
    </>
  );
}

export const frDay = (iso: string, o: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { ...o, timeZone: "UTC" });
export const frTime = (t: string) => `${Number(t.slice(0, 2))} h${t.slice(3, 5) === "00" ? "" : ` ${t.slice(3, 5)}`}`;
export const todayMontreal = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
