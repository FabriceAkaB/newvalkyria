"use client";

import { useState } from "react";

import { safeFetch } from "@/lib/admin-post";
import { useKept } from "@/lib/kept-draft";
import { GIRLS_LEVELS, type GirlsLevel } from "@/lib/club-map-core";

const field = { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 4, fontSize: "0.8125rem", color: "var(--adm-text-2)" } as const;

export async function saveClubInfo(key: string, girls: GirlsLevel | null, info: string): Promise<void> {
  const res = await safeFetch("/api/admin/matchs/adversaires", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "club_info", key, girls, info }) });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Erreur");
}

/** Les filles du club et ce qu'il est bon de savoir. */
export function ClubInfoFields({ girls, info, onChange }: { girls: GirlsLevel | null; info: string; onChange: (v: { girls: GirlsLevel | null; info: string }) => void }) {
  return (
    <>
      <label style={field}>
        Ont-ils des filles ?
        <select className="admin-input" value={girls ?? ""} onChange={(e) => onChange({ girls: (e.target.value || null) as GirlsLevel | null, info })}>
          <option value="">On ne sait pas encore</option>
          {GIRLS_LEVELS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
        </select>
      </label>
      <label style={field}>
        Bon à savoir
        <textarea className="admin-input" rows={2} maxLength={500} value={info} placeholder="Ex. 4 ou 5 filles de 2015, pas de groupe à elles" onChange={(e) => onChange({ girls, info: e.target.value })} />
      </label>
    </>
  );
}

/** Même formulaire sur la carte et dans le carnet : une seule info par club, visible des deux côtés. */
export function ClubInfoForm({ clubKey, girls, info, onDone, onCancel }: { clubKey: string; girls: GirlsLevel | null; info: string | null; onDone: () => void; onCancel: () => void }) {
  const [d, setD, forget] = useKept(`info:${clubKey}`, { girls, info: info ?? "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 8 }}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          await saveClubInfo(clubKey, d.girls, d.info);
          forget();
          onDone();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Erreur");
          setBusy(false);
        }
      }}
    >
      <ClubInfoFields girls={d.girls} info={d.info} onChange={setD} />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="admin-btn-primary" disabled={busy}>Enregistrer</button>
        <button type="button" className="admin-btn-ghost" onClick={() => { forget(); onCancel(); }}>Annuler</button>
      </div>
      {error ? <span role="alert" style={{ color: "var(--adm-bad)", fontSize: "0.8125rem" }}>{error}</span> : null}
    </form>
  );
}
