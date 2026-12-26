"use client";

import { useState } from "react";

/** Page du parent : le jour où on fête sa fille, et un mot (allergie). Rien n'est perdu si l'envoi rate. */
export function PartyChoiceForm({ token, firstName, options, current, note: savedNote, answered }: { token: string; firstName: string; options: { id: string; day: string; hour: string; around: string }[]; current: string | null; note: string; answered: boolean }) {
  const [choice, setChoice] = useState<string | null>(current);
  const [note, setNote] = useState(savedNote);
  const [state, setState] = useState<"idle" | "busy" | "done">(answered ? "done" : "idle");
  const [error, setError] = useState("");

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!choice) return setError("Choisissez un jour.");
    setState("busy");
    setError("");
    const res = await fetch(`/api/fete/${encodeURIComponent(token)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ practiceId: choice === "aucune" ? null : choice, note }), signal: AbortSignal.timeout(20_000) }).catch(() => null);
    if (res?.ok) return setState("done");
    const json = await res?.json().catch(() => null);
    setError(json?.error ?? "L'envoi n'a pas fonctionné. Vérifiez votre connexion et réessayez.");
    setState("idle");
  }

  if (state === "done") {
    const o = options.find((x) => x.id === choice);
    return (
      <div style={{ display: "grid", gap: 12 }}>
        <p role="status" style={{ background: "#e8f6ee", color: "#17603a", padding: "14px 16px", borderRadius: 10, fontWeight: 600, margin: 0 }}>
          {o ? `Merci ! On fête ${firstName} le ${o.day}, à la pratique de ${o.hour}.` : `Merci, c'est noté : on ne la fêtera pas devant le groupe.`}
        </p>
        <button type="button" onClick={() => setState("idle")} style={{ justifySelf: "start", background: "none", border: 0, color: "#5b2a86", textDecoration: "underline", fontSize: "1rem", padding: 0, minHeight: 44, cursor: "pointer" }}>
          Changer ma réponse
        </button>
      </div>
    );
  }

  const row = (id: string, title: string, hint: string) => (
    <label key={id} style={{ display: "flex", gap: 12, alignItems: "center", minHeight: 56, padding: "10px 14px", borderRadius: 10, border: `2px solid ${choice === id ? "#5b2a86" : "#ddd6e8"}`, background: choice === id ? "#f6f1fb" : "#fff", cursor: "pointer" }}>
      <input type="radio" name="jour" checked={choice === id} onChange={() => setChoice(id)} style={{ width: 20, height: 20, flex: "none", accentColor: "#5b2a86" }} />
      <span>
        <b style={{ display: "block" }}>{title}</b>
        {hint ? <span style={{ color: "#6b6478", fontSize: "0.9rem" }}>{hint}</span> : null}
      </span>
    </label>
  );
  return (
    <form onSubmit={send} style={{ display: "grid", gap: 14 }}>
      <fieldset style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 10 }}>
        <legend style={{ fontWeight: 700, marginBottom: 8, padding: 0 }}>Le jour</legend>
        {options.map((o) => row(o.id, `${o.day.charAt(0).toUpperCase()}${o.day.slice(1)}, ${o.hour}`, o.around))}
        {row("aucune", "Elle préfère ne pas être fêtée devant le groupe", "")}
      </fieldset>
      <label style={{ display: "grid", gap: 6 }}>
        <b>Une allergie, ou un mot pour nous ? (facultatif)</b>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={3} style={{ fontSize: "1rem", padding: 12, borderRadius: 10, border: "1px solid #b9b0c8", width: "100%", boxSizing: "border-box", fontFamily: "inherit" }} />
      </label>
      {error ? <p role="alert" style={{ color: "#a3261d", margin: 0 }}>{error}</p> : null}
      <button type="submit" disabled={state === "busy"} style={{ background: "#5b2a86", color: "#fff", border: 0, borderRadius: 10, padding: "14px 24px", fontWeight: 700, fontSize: "1rem", cursor: "pointer", minHeight: 48 }}>
        {state === "busy" ? "Un instant…" : "Confirmer"}
      </button>
    </form>
  );
}
