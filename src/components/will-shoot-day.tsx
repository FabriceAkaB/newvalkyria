import { LABO_FORMATS } from "@/lib/labo-formats";
import { shotLabel, WILL_PLAN_B } from "@/lib/shooting-guide-core";
import type { ShootDay } from "@/lib/before-after-repo";

const dayLabel = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** « Ce que Will filme à chaque pratique » : la liste du jour tirée du plan de chaque pratique (portail et admin). */
export function WillShootDay({ days }: { days: ShootDay[] }) {
  return (
    <section className="mda-card">
      <h2 className="mda-h2" style={{ marginTop: 0 }}>Ce que Will filme à chaque pratique</h2>
      <div style={{ border: "1px solid var(--adm-line)", borderRadius: 10, padding: "10px 12px", margin: "0 0 14px", fontSize: "0.86rem", lineHeight: 1.5 }}>
        <strong>Plan B si Will est absent</strong>
        <ul style={{ margin: "6px 0 0", paddingLeft: 18, display: "grid", gap: 3, color: "var(--adm-text-2)" }}>
          {WILL_PLAN_B.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>
      {!days.length ? (
        <p style={{ margin: 0, color: "var(--adm-text-2)", fontSize: "0.9rem" }}>Pas de pratique de l&apos;Académie aujourd&apos;hui ni dans les 3 prochains jours.</p>
      ) : (
        <div style={{ display: "grid", gap: 18 }}>
          {days.map((d) => (
            <div key={`${d.date}-${d.start}-${d.label}`} style={{ display: "grid", gap: 8 }}>
              <p style={{ margin: 0, fontWeight: 600 }}>
                {d.label} · {dayLabel(d.date)} à {d.start.replace(":", " h ")} · {d.location}
                {d.theme ? <span style={{ color: "var(--adm-text-2)", fontWeight: 400 }}> · thème : {d.theme}</span> : null}
              </p>
              {LABO_FORMATS.some((f) => f.shotBy === "Will" && f.shootOn === d.date) && !d.boys ? (
                <p style={{ margin: 0, fontSize: "0.86rem" }}>
                  <strong>Labo des formats, à tourner aujourd&apos;hui :</strong>{" "}
                  {LABO_FORMATS.filter((f) => f.shotBy === "Will" && f.shootOn === d.date)
                    .map((f) => `${f.id} ${f.name} (${f.what})`)
                    .join(" ; ")}
                  . Assez de matière pour 3 reels par format, pieds et ballon ou de dos.
                </p>
              ) : null}
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: "0.86rem", display: "grid", gap: 4, color: "var(--adm-text-2)" }}>
                {d.plan.reminders.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              {d.plan.shots.length ? (
                <ol style={{ margin: 0, paddingLeft: 18, fontSize: "0.88rem", display: "grid", gap: 5, lineHeight: 1.5 }}>
                  {d.plan.shots.map((s, i) => (
                    <li key={i}>
                      <strong>{s.at}</strong> · {s.block} : {s.what} <span style={{ color: "var(--adm-text-3)" }}>({shotLabel(s.shot)}, {s.count} clip{s.count > 1 ? "s" : ""})</span>
                    </li>
                  ))}
                </ol>
              ) : d.boys ? null : (
                <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--adm-text-2)" }}>Le plan de cette pratique n&apos;est pas encore entré : suis la liste générale plus bas.</p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
