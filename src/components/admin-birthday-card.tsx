"use client";

import { Pause, Pencil, Play, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { BirthdayRow } from "@/lib/birthday-messages-repo";

const RELATION: Record<BirthdayRow["relation"], string> = { membre: "Inscrite", ancienne: "Ancienne", essai: "Venue à l'essai", contact: "Formulaire sans inscription" };

const dayLabel = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** Un message d'anniversaire : le texte qui partira, et les gestes de JP (modifier, pause, remettre automatique). */
export function BirthdayCard({ row, today }: { row: BirthdayRow; today: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(row.body);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (payload: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/admin/anniversaires", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: row.id, ...payload }) }).catch(() => null);
    const json = (await res?.json().catch(() => null)) as { error?: string } | null;
    setBusy(false);
    if (!res?.ok) return setError(json?.error ?? "Enregistrement impossible.");
    setEditing(false);
    router.refresh();
  };

  const isToday = row.next === today;
  return (
    <section className="mda-card" style={{ display: "grid", gap: 8, opacity: row.paused ? 0.6 : 1 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: 0, fontWeight: 600, color: "var(--adm-text)" }}>
            {row.firstName} {row.lastName ?? ""}
            {row.ageNext ? <span style={{ fontWeight: 400, color: "var(--adm-text-2)" }}> · {row.ageNext} ans</span> : null}
          </p>
          <p style={{ margin: "2px 0 0", fontSize: "0.8125rem", color: isToday ? "var(--adm-accent)" : "var(--adm-text-2)", fontWeight: isToday ? 600 : 400 }}>
            {isToday ? "Aujourd'hui" : dayLabel(row.next)} · {RELATION[row.relation]} · à {row.parentName ? `${row.parentName}, ` : ""}{row.parentEmail}
          </p>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {row.sentThisYear ? <span style={{ background: "var(--adm-good-soft)", color: "var(--adm-good)", borderRadius: 999, padding: "2px 10px", fontSize: "0.75rem" }}>Envoyé cette année</span> : null}
          {row.personalized ? <span style={{ background: "var(--adm-surface-2)", color: "var(--adm-text-2)", borderRadius: 999, padding: "2px 10px", fontSize: "0.75rem" }}>Personnalisé</span> : null}
          {row.edited ? <span style={{ background: "var(--adm-surface-2)", color: "var(--adm-text-2)", borderRadius: 999, padding: "2px 10px", fontSize: "0.75rem" }}>Modifié à la main</span> : null}
          {row.paused ? <span style={{ background: "var(--adm-warn-soft)", color: "var(--adm-warn)", borderRadius: 999, padding: "2px 10px", fontSize: "0.75rem" }}>En pause</span> : null}
        </div>
      </div>

      {editing ? (
        <textarea className="admin-input" value={text} onChange={(e) => setText(e.target.value)} rows={8} style={{ width: "100%", fontFamily: "inherit", lineHeight: 1.5 }} />
      ) : (
        <div style={{ background: "var(--adm-surface-2)", borderRadius: 10, padding: "12px 14px", fontSize: "0.875rem", color: "var(--adm-text)", whiteSpace: "pre-wrap", lineHeight: 1.55 }}>{row.body}</div>
      )}
      {row.lastError ? <p style={{ margin: 0, fontSize: "0.8125rem", color: "var(--adm-bad)" }}>Dernier envoi refusé : {row.lastError}</p> : null}
      {error ? <p style={{ margin: 0, fontSize: "0.8125rem", color: "var(--adm-bad)" }}>{error}</p> : null}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {editing ? (
          <>
            <button type="button" className="admin-btn-primary" disabled={busy} onClick={() => send({ body: text })}>Enregistrer ce texte</button>
            <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => { setEditing(false); setText(row.body); }}>Annuler</button>
          </>
        ) : (
          <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => setEditing(true)} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Pencil size={14} aria-hidden /> Modifier
          </button>
        )}
        <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => send({ paused: !row.paused })} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          {row.paused ? <Play size={14} aria-hidden /> : <Pause size={14} aria-hidden />} {row.paused ? "Reprendre" : "Mettre en pause"}
        </button>
        {row.edited ? (
          <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => send({ reset: true })} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <RotateCcw size={14} aria-hidden /> Remettre le texte automatique
          </button>
        ) : null}
      </div>
    </section>
  );
}
