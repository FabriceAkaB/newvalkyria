"use client";

import { useState } from "react";

import { DAYS, USE_LABEL, type DayUse, type TeamWeek } from "@/lib/player-clubs";

const NEXT: Record<string, DayUse | null> = { libre: "pratique", pratique: "partie", partie: "match", match: null };

/** Les soirs d'une équipe de club : toucher un jour = pratique, puis selon le niveau, puis match, puis libre ; puis l'heure. */
export function ClubWeekEditor({ label, week, onSave }: { label: string; week: TeamWeek; onSave: (week: TeamWeek) => void }) {
  // L'heure en cours de saisie reste ici tant que les deux cases ne sont pas remplies.
  const [draft, setDraft] = useState<Record<number, { start: string; end: string }>>({});
  const busy = DAYS.map((_, i) => i).filter((i) => week.days[i]);
  const setDay = (i: number) => {
    const use = NEXT[week.days[i] ?? "libre"];
    setDraft((d) => Object.fromEntries(Object.entries(d).filter(([k]) => Number(k) !== i)));
    onSave({ ...week, off: false, days: week.days.map((x, n) => (n === i ? use : x)), hours: week.hours.map((h, n) => (n === i && !use ? null : h)) });
  };
  const setHour = (i: number, part: "start" | "end", value: string) => {
    const h = { ...(draft[i] ?? week.hours[i] ?? { start: "", end: "" }), [part]: value };
    setDraft((d) => ({ ...d, [i]: h }));
    if ((h.start && h.end && h.end > h.start) || (!h.start && !h.end)) onSave({ ...week, hours: week.hours.map((x, n) => (n === i ? (h.start ? h : null) : x)) });
  };
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div role="group" aria-label={label} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(84px, 1fr))", gap: 6 }}>
        {DAYS.map((d, i) => {
          const use = week.days[i];
          return (
            <button key={d} type="button" aria-label={`${d} : ${use ? USE_LABEL[use].toLowerCase() : "libre"}`} onClick={() => setDay(i)}
              style={{ minHeight: 48, borderRadius: 8, border: `1px solid ${use ? "var(--adm-accent)" : "var(--adm-line)"}`, background: use ? "var(--adm-accent-soft)" : "var(--adm-surface)", color: "var(--adm-text)", cursor: "pointer", fontSize: "0.85rem", lineHeight: 1.25 }}>
              {d}
              <strong style={{ display: "block", color: use ? "var(--adm-accent)" : "var(--adm-text-3)", fontWeight: use ? 600 : 400 }}>{use ? USE_LABEL[use] : "—"}</strong>
            </button>
          );
        })}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 18px", color: "var(--adm-text)" }}>
        <label style={{ display: "flex", gap: 8, alignItems: "center", minHeight: 44 }}><input type="checkbox" checked={week.guess === true} onChange={(e) => onSave({ ...week, guess: e.target.checked })} /> Hypothèse, à confirmer</label>
        <label style={{ display: "flex", gap: 8, alignItems: "center", minHeight: 44 }}><input type="checkbox" checked={week.off === true} onChange={(e) => onSave(e.target.checked ? { ...week, off: true, days: week.days.map(() => null), hours: week.hours.map(() => null) } : { ...week, off: false })} /> Pas de programme pour ces filles</label>
      </div>
      {busy.length ? (
        <div style={{ display: "grid", gap: 6 }}>
          {busy.map((i) => {
            const h = draft[i] ?? week.hours[i] ?? { start: "", end: "" };
            const field: React.CSSProperties = { minHeight: 44, fontSize: "1rem", width: 116 };
            return (
              <div key={i} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", color: "var(--adm-text)" }}>
                <span style={{ width: 86 }}>{DAYS[i]}</span>
                <input type="time" className="admin-input" aria-label={`${label}, ${DAYS[i]}, début`} style={field} value={h.start} onChange={(e) => setHour(i, "start", e.target.value)} />
                <span>à</span>
                <input type="time" className="admin-input" aria-label={`${label}, ${DAYS[i]}, fin`} style={field} value={h.end} onChange={(e) => setHour(i, "end", e.target.value)} />
                {h.start && h.end && h.end <= h.start ? <span role="alert" style={{ color: "var(--adm-bad)", fontSize: "0.85rem" }}>La fin vient avant le début.</span> : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
