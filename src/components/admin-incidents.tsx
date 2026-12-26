"use client";

import { useState } from "react";

import { Pill } from "@/components/mandalart/ui";
import { CHECKIN_SOURCES, CHECKIN_STATES, checkMessage, INCIDENT_STATUS, kindLabel, statusLabel } from "@/lib/player-incidents";
import type { PlayerIncident } from "@/lib/player-incidents-repo";

const fr = (iso: string) => new Date(iso.length > 10 ? iso : `${iso}T12:00:00`).toLocaleDateString("fr-CA", { weekday: "short", day: "numeric", month: "short", timeZone: "America/Toronto" });
const tone = (s: string) => (s === "ouverte" ? "bad" : s === "suivi" ? "warn" : "good") as "bad" | "warn" | "good";

/** Les nouvelles, de la première à la dernière, et l'ajout d'une nouvelle. */
function Checkins({ i, busy, save }: { i: PlayerIncident; busy: boolean; save: (patch: Record<string, unknown>) => Promise<boolean> }) {
  const [source, setSource] = useState("parent");
  const [state, setState] = useState("");
  const [pain, setPain] = useState("");
  const [note, setNote] = useState("");
  const [report, setReport] = useState(false);
  const [copied, setCopied] = useState(false);
  const label = (list: readonly { value: string; label: string }[], v: string) => list.find((x) => x.value === v)?.label ?? v;
  const field: React.CSSProperties = { width: "100%", minHeight: 44, fontSize: "1rem", boxSizing: "border-box" };
  return (
    <div style={{ display: "grid", gap: 10, background: "var(--adm-surface-2)", borderRadius: 10, padding: 12 }}>
      <p style={{ margin: 0, fontWeight: 600, color: "var(--adm-text)" }}>
        {i.nextCheckOn ? `Prendre des nouvelles : ${fr(i.nextCheckOn)}` : "Son évolution"}
      </p>
      {i.checkins.length ? (
        <ol style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4, color: "var(--adm-text-2)", fontSize: "0.9rem" }}>
          {i.checkins.map((c, n) => (
            <li key={n}>
              <strong style={{ color: "var(--adm-text)" }}>{fr(c.on)}</strong> : {label(CHECKIN_STATES, c.state)}{c.pain !== null ? `, douleur ${c.pain} sur 10` : ""} ({label(CHECKIN_SOURCES, c.source).toLowerCase()}{c.report ? ", rapport reçu" : ""}){c.note ? `. ${c.note}` : ""}
            </li>
          ))}
        </ol>
      ) : (
        <p style={{ margin: 0, fontSize: "0.9rem", color: "var(--adm-text-2)" }}>Aucune nouvelle notée pour le moment.</p>
      )}
      {i.status !== "fermee" ? (
        <details>
          <summary style={{ cursor: "pointer", minHeight: 32, color: "var(--adm-text)" }}>Ajouter une nouvelle</summary>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (await save({ checkin: { source, state, pain: pain === "" ? null : Number(pain), note, report } })) {
                setState("");
                setPain("");
                setNote("");
                setReport(false);
              }
            }}
            style={{ display: "grid", gap: 10, marginTop: 8 }}
          >
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 160px), 1fr))" }}>
              <label>Qui le dit ?
                <select className="admin-input" style={field} value={source} onChange={(e) => setSource(e.target.value)}>{CHECKIN_SOURCES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
              </label>
              <label>Où en est-elle ?
                <select className="admin-input" style={field} required value={state} onChange={(e) => setState(e.target.value)}><option value="">Choisir</option>{CHECKIN_STATES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
              </label>
              <label>Douleur (0 à 10)
                <select className="admin-input" style={field} value={pain} onChange={(e) => setPain(e.target.value)}><option value="">Pas demandée</option>{Array.from({ length: 11 }, (_, n) => <option key={n} value={n}>{n}</option>)}</select>
              </label>
            </div>
            {source === "physio" ? (
              <label style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                <input type="checkbox" checked={report} onChange={(e) => setReport(e.target.checked)} style={{ marginTop: 4 }} /> Rapport reçu, avec l&apos;accord écrit du parent
              </label>
            ) : null}
            <label>Ce qu&apos;on retient
              <textarea className="admin-input" rows={2} maxLength={600} style={{ ...field, resize: "vertical" }} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="submit" className="admin-btn-primary" style={{ minHeight: 44 }} disabled={busy}>Ajouter la nouvelle</button>
              <button type="button" className="admin-btn-ghost" style={{ minHeight: 44 }} onClick={() => navigator.clipboard.writeText(checkMessage(i)).then(() => setCopied(true), () => setCopied(false))}>{copied ? "Message copié" : "Copier le message au parent"}</button>
            </div>
          </form>
        </details>
      ) : null}
    </div>
  );
}

/** Une fiche de blessure et son suivi : appel à la famille, notes, date de retour au jeu. */
export function IncidentRow({ initial }: { initial: PlayerIncident }) {
  const [i, setI] = useState(initial);
  const [followUp, setFollowUp] = useState(initial.followUp ?? "");
  const [returnOn, setReturnOn] = useState(initial.returnOn ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (patch: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/admin/coaching/blessures", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: i.id, followUp, returnOn, ...patch }) }).catch(() => null);
    const json = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    if (res?.ok && json?.incident) {
      setI(json.incident);
      return true;
    }
    setError(json?.error ?? "Pas enregistré. Réessaie.");
    return false;
  };

  return (
    <li style={{ display: "grid", gap: 8, padding: "14px 16px", borderTop: "1px solid var(--adm-line)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "baseline" }}>
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: 0, fontWeight: 600, color: "var(--adm-text)" }}>
            {i.playerName} · {kindLabel(i.kind)}{i.bodyPart ? ` (${i.bodyPart})` : ""}
          </p>
          <p style={{ margin: "2px 0 0", fontSize: "0.85rem", color: "var(--adm-text-2)" }}>
            {fr(i.activityDate ?? i.createdAt)}{i.activityLabel ? ` · ${i.activityLabel}` : ""} · signalée par {i.reportedBy ?? "un éducateur"}
          </p>
        </div>
        <Pill tone={tone(i.status)}>{statusLabel(i.status)}</Pill>
      </div>
      <p style={{ margin: 0, color: "var(--adm-text)", whiteSpace: "pre-line" }}>{i.description}</p>
      <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--adm-text-2)" }}>
        {i.firstAid ? `Premiers soins : ${i.firstAid} · ` : ""}
        {i.stoppedPlaying ? "a arrêté de jouer" : "a continué"} · {i.parentNotified ? "parent avisé" : <strong style={{ color: "var(--adm-bad)" }}>parent pas encore avisé</strong>}
      </p>
      <Checkins i={i} busy={busy} save={save} />
      <div style={{ display: "grid", gap: 8, gridTemplateColumns: "minmax(0, 1fr) auto", alignItems: "start" }}>
        <textarea className="admin-input" rows={2} placeholder="Suivi : appel à la famille, avis du médecin, ce qu'elle peut faire en attendant…" value={followUp} onChange={(e) => setFollowUp(e.target.value)} />
        <label style={{ display: "grid", gap: 2, fontSize: "0.8rem", color: "var(--adm-text-2)" }}>
          Retour au jeu
          <input type="date" className="admin-input" value={returnOn} onChange={(e) => setReturnOn(e.target.value)} />
        </label>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {!i.parentNotified && (
          <button type="button" className="admin-btn-primary" disabled={busy} onClick={() => save({ parentNotified: true, status: "suivi" })}>
            Famille appelée
          </button>
        )}
        {INCIDENT_STATUS.filter((s) => s.value !== i.status).map((s) => (
          <button key={s.value} type="button" className="admin-btn-ghost" disabled={busy} onClick={() => save({ status: s.value })}>
            {s.label}
          </button>
        ))}
        <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => save({})}>Enregistrer le suivi</button>
      </div>
      {error && <p style={{ margin: 0, color: "var(--adm-bad)" }}>{error}</p>}
    </li>
  );
}
