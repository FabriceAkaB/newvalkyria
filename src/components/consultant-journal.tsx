import type { JournalRow, PracticeDebrief } from "@/lib/practice-debriefs-repo";
import { JOURNAL_FIELDS } from "@/lib/practice-journal";

/** Le rapport d'un éducateur sur une pratique, en lecture seule (déroulement, échelles, retour 2 + 2). */
export function JournalView({ r }: { r: PracticeDebrief | JournalRow }) {
  const line = (key: string, label: string, text: string, color = "var(--adm-text-2)") => (
    <p key={key} style={{ margin: 0, color: "var(--adm-text)", whiteSpace: "pre-line" }}><strong style={{ color }}>{label} :</strong> {text}</p>
  );
  const j = (r.journal ?? {}) as Record<string, any>;
  const scales = JOURNAL_FIELDS.filter((f) => f.kind === "scale" && typeof j[f.key] === "number");
  return (
    <div style={{ display: "grid", gap: 8 }}>
      {scales.length ? <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{scales.map((f) => <span key={f.key} className="mda-pill" data-tone={j[f.key] >= 4 ? "good" : j[f.key] <= 2 ? "bad" : "warn"}>{f.label} : {j[f.key]}/5</span>)}</div> : null}
      {scales.filter((f) => j[`${f.key}_note`]).map((f) => line(`${f.key}n`, f.label, String(j[`${f.key}_note`])))}
      {JOURNAL_FIELDS.filter((f) => f.kind === "text" && j[f.key]).map((f) => line(f.key, f.label, String(j[f.key])))}
      {r.wentWell ? line("w", "Réussites", r.wentWell, "var(--adm-good)") : null}
      {r.toImprove ? line("i", "À améliorer", r.toImprove, "var(--adm-warn)") : null}
      {r.nextTime ? line("n", "On change la prochaine fois", r.nextTime) : null}
    </div>
  );
}
