"use client";

import { Wrench } from "lucide-react";
import { useState } from "react";

import { MAINTENANCE_SECTIONS, type MaintenanceSection } from "@/lib/family-maintenance";

/** Admin › Valider l'espace client : chaque section « en maintenance » se rouvre ou se referme d'un clic. */
export function FamilyMaintenanceToggle({ initial }: { initial: MaintenanceSection[] }) {
  const [on, setOn] = useState<Set<MaintenanceSection>>(new Set(initial));
  const [busy, setBusy] = useState<MaintenanceSection | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function flip(id: MaintenanceSection) {
    setBusy(id);
    setError(null);
    const res = await fetch("/api/admin/apercu/maintenance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ section: id, on: !on.has(id) }) }).catch(() => null);
    const json = res ? await res.json().catch(() => null) : null;
    if (res?.ok && Array.isArray(json?.sections)) setOn(new Set(json.sections));
    else setError(json?.error ?? "Pas enregistré : réessayez.");
    setBusy(null);
  }

  return (
    <section className="mda-card" style={{ marginBottom: 16 }}>
      <h2 style={{ display: "flex", alignItems: "center", gap: 8, margin: "0 0 4px", fontSize: 16 }}>
        <Wrench aria-hidden size={18} strokeWidth={1.75} /> Sections en maintenance
      </h2>
      <p style={{ margin: "0 0 12px", color: "var(--adm-text-2)", fontSize: 13 }}>
        Visibles dans le menu des familles, mais bloquées avec un message tant qu&apos;on y travaille.
      </p>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
        {MAINTENANCE_SECTIONS.map((s) => {
          const paused = on.has(s.id);
          return (
            <li key={s.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <span>
                <strong>{s.label}</strong>{" "}
                <span className={paused ? "admin-badge admin-badge-pending" : "admin-badge admin-badge-paid"}>{paused ? "En maintenance" : "Ouvert aux familles"}</span>
              </span>
              <button type="button" className="admin-btn-ghost" disabled={busy === s.id} onClick={() => flip(s.id)}>
                {busy === s.id ? "…" : paused ? "Rouvrir aux familles" : "Mettre en maintenance"}
              </button>
            </li>
          );
        })}
      </ul>
      {error ? <p role="alert" style={{ color: "var(--adm-bad)", margin: "8px 0 0" }}>{error}</p> : null}
    </section>
  );
}
