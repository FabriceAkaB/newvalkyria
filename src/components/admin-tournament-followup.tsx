"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { safeFetch } from "@/lib/admin-post";
import { FOLLOWUP_STEPS, followupProgress, MODES, type Followup } from "@/lib/tournament-followup";

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("fr-CA", { day: "numeric", month: "short", timeZone: "America/Toronto" });

async function send(body: Record<string, unknown>): Promise<string | null> {
  const res = await safeFetch("/api/admin/tournois", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, { timeoutMs: 110_000 }).catch(() => null);
  const data = await res?.json().catch(() => null);
  return res?.ok ? null : data?.error ?? "Pas enregistré. Réessaie.";
}

/** Les étapes d'un tournoi ou d'une compétition, de la décision au bilan. */
export function TournamentFollowup({ slug, followup }: { slug: string; followup: Followup }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const p = followupProgress(followup);
  const run = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError(await send({ action: "suivi", slug, ...body }));
    setBusy(false);
    router.refresh();
  };
  return (
    <section className="mda-card-flush">
      <div className="mda-card-head" style={{ flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 className="mda-h2">Suivi</h2>
          <p className="mda-sub" style={{ margin: 0 }}>{p.next ? `${p.done} étape${p.done > 1 ? "s" : ""} sur ${p.total}. Prochaine : ${p.next.label}.` : "Toutes les étapes sont faites."}</p>
        </div>
        <select className="admin-input" aria-label="Type de tournoi" value={followup.mode} disabled={busy} onChange={(e) => run({ mode: e.target.value })} style={{ width: "auto" }}>
          {MODES.map((m) => (
            <option key={m.key} value={m.key}>{m.label}</option>
          ))}
        </select>
      </div>
      {error ? <p role="alert" style={{ margin: 0, padding: "0 20px 12px", color: "var(--adm-bad)" }}>{error}</p> : null}
      <ul className="mda-tasks">
        {FOLLOWUP_STEPS[followup.mode].map((s) => {
          const d = followup.done[s.key];
          return (
            <li key={s.key} className="mda-task" style={{ alignItems: "flex-start" }}>
              <label style={{ display: "flex", gap: 12, alignItems: "flex-start", flex: 1, cursor: "pointer" }}>
                <input type="checkbox" checked={Boolean(d)} disabled={busy} onChange={(e) => run({ step: s.key, done: e.target.checked })} style={{ width: 20, height: 20, marginTop: 1, flex: "none" }} />
                <span className="mda-task-body">
                  <span className="mda-task-title" style={{ display: "block" }}>{s.label}</span>
                  <span className="mda-muted" style={{ display: "block", fontSize: "0.82rem" }}>{d ? `Fait le ${shortDate(d.at)} par ${d.by}` : s.hint}</span>
                </span>
              </label>
              <input key={followup.notes[s.key] ?? ""} className="admin-input" aria-label={`Note : ${s.label}`} placeholder="Note" defaultValue={followup.notes[s.key] ?? ""} disabled={busy} onBlur={(e) => e.target.value.trim() !== (followup.notes[s.key] ?? "") && run({ step: s.key, note: e.target.value })} style={{ maxWidth: 260 }} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Ouvre le suivi d'une date du sondage (brouillon, invisible des familles). */
export function FollowTournamentButton({ input }: { input: Record<string, unknown> }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span>
      <button
        type="button"
        className="admin-btn-ghost"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const e = await send({ action: "creer", ...input });
          setError(e);
          setBusy(false);
          router.refresh();
        }}
      >
        {busy ? "Création…" : "Suivre ce tournoi"}
      </button>
      {error ? <span role="alert" style={{ color: "var(--adm-bad)", fontSize: "0.82rem" }}> {error}</span> : null}
    </span>
  );
}
