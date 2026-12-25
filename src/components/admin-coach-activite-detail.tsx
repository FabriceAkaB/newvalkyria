"use client";

import Link from "next/link";
import { useState } from "react";

import { AdminActivityReport } from "@/components/admin-activity-report";
import { AdminBlockGuide } from "@/components/admin-block-guide";
import { AdminTopbar } from "@/components/admin-topbar";
import { SurpriseMomentEditor } from "@/components/surprise-moment";
import { EntityDocuments } from "@/components/admin-entity-documents";
import { PracticeDeckViewer } from "@/components/practice-deck-viewer";
import { MatchPanel } from "@/components/match-panel";
import { computeAssignment, computeHours, formatHours } from "@/lib/coach-payroll";
import type { AssignmentStatus, Coach, CoachActivity, CoachAssignment, CoachTypeRate } from "@/lib/coaches-repo";
import { planningLabel } from "@/lib/exercise-bank";
import type { Exercise } from "@/lib/exercises-repo";
import type { MatchConvocation, MatchDetails, MatchLineupSlot, MatchPlayerEvaluation, MatchRosterPlayer, PlaytimeSegment } from "@/lib/match-repo";
import { formatCAD } from "@/lib/season-2027";
import { SESSION_BLOCK_TYPES, type SessionBlock } from "@/lib/session-plan-repo";

type AssignmentWithCoach = CoachAssignment & { coach: Coach };

function SessionPlanEditor({ activityId, initialBlocks, exercises }: { activityId: string; initialBlocks: SessionBlock[]; exercises: Exercise[] }) {
  const [blocks, setBlocks] = useState(initialBlocks);
  const [blockType, setBlockType] = useState<string>(SESSION_BLOCK_TYPES[0]);
  const [exerciseId, setExerciseId] = useState("");
  const [customTitle, setCustomTitle] = useState("");
  const [duration, setDuration] = useState("10");
  const [saving, setSaving] = useState(false);

  const totalMinutes = blocks.reduce((sum, b) => sum + b.duration_minutes, 0);

  const addBlock = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/coach-activities/${activityId}/blocks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          blockType,
          exerciseId: exerciseId || null,
          customTitle: customTitle.trim() || null,
          durationMinutes: parseInt(duration, 10) || 10
        })
      });
      if (!res.ok) return;
      const data = await res.json();
      setBlocks((prev) => [
        ...prev,
        { id: data.id, activity_id: activityId, block_order: prev.length, block_type: blockType, exercise_id: exerciseId || null, custom_title: customTitle.trim() || null, duration_minutes: parseInt(duration, 10) || 10, notes: null }
      ]);
      setCustomTitle("");
      setDuration("10");
      setExerciseId("");
    } finally {
      setSaving(false);
    }
  };

  const move = async (id: string, direction: "up" | "down") => {
    const index = blocks.findIndex((b) => b.id === id);
    const swapIndex = direction === "up" ? index - 1 : index + 1;
    if (swapIndex < 0 || swapIndex >= blocks.length) return;
    const next = [...blocks];
    [next[index], next[swapIndex]] = [next[swapIndex], next[index]];
    setBlocks(next);
    await fetch(`/api/admin/coach-activities/${activityId}/blocks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ move: direction })
    });
  };

  const remove = async (id: string) => {
    setBlocks((prev) => prev.filter((b) => b.id !== id));
    await fetch(`/api/admin/coach-activities/${activityId}/blocks/${id}`, { method: "DELETE" });
  };

  return (
    <div style={{ marginBottom: "1.5rem" }}>
      <p className="admin-section-title" style={{ fontSize: "0.85rem", marginBottom: "0.5rem" }}>
        Plan de séance {blocks.length > 0 && <span style={{ color: "var(--adm-text-3)", fontWeight: 400 }}>· {totalMinutes} min au total</span>}
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem", marginBottom: "0.75rem" }}>
        {blocks.map((b, i) => (
          <div key={b.id} style={{ background: "var(--adm-surface)", border: "1px solid var(--adm-line)", borderRadius: "8px", padding: "0.5rem 0.8rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <span style={{ fontSize: "0.78rem", color: "var(--adm-text-2)", flex: 1 }}>
              {i + 1}. <span style={{ color: "var(--adm-accent)" }}>{b.block_type}</span>
              {(b.custom_title || exercises.find((e) => e.id === b.exercise_id)?.title) && ` — ${b.custom_title || exercises.find((e) => e.id === b.exercise_id)?.title}`}
              {" "}<span style={{ color: "var(--adm-text-3)" }}>({b.duration_minutes} min)</span>
            </span>
            <button onClick={() => move(b.id, "up")} disabled={i === 0} className="admin-btn-ghost" style={{ padding: "0.2rem 0.5rem", fontSize: "0.7rem" }}>↑</button>
            <button onClick={() => move(b.id, "down")} disabled={i === blocks.length - 1} className="admin-btn-ghost" style={{ padding: "0.2rem 0.5rem", fontSize: "0.7rem" }}>↓</button>
            <button onClick={() => remove(b.id)} style={{ fontSize: "0.7rem", color: "var(--adm-bad)", background: "none", border: "1px solid var(--adm-bad-soft)", borderRadius: "6px", padding: "0.2rem 0.5rem", cursor: "pointer" }}>×</button>
          </div>
          <div style={{ marginTop: "0.4rem" }}>
            <AdminBlockGuide activityId={activityId} block={b} exercise={exercises.find((e) => e.id === b.exercise_id) as unknown as Record<string, unknown> | undefined} />
          </div>
          </div>
        ))}
        {blocks.length === 0 && <p className="admin-empty-text">Aucun bloc de séance planifié.</p>}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
        <select className="admin-input" value={blockType} onChange={(e) => setBlockType(e.target.value)} style={{ width: "auto" }}>
          {SESSION_BLOCK_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select className="admin-input" value={exerciseId} onChange={(e) => setExerciseId(e.target.value)} style={{ flex: "1 1 160px" }}>
          <option value="">Exercice de la bibliothèque (optionnel)</option>
          {exercises.map((ex) => <option key={ex.id} value={ex.id}>{planningLabel(ex)}</option>)}
        </select>
        <input className="admin-input" placeholder="Titre libre (si pas d'exercice)" value={customTitle} onChange={(e) => setCustomTitle(e.target.value)} style={{ flex: "1 1 160px" }} />
        <input className="admin-input" type="number" min={1} value={duration} onChange={(e) => setDuration(e.target.value)} style={{ width: "5rem" }} />
        <button onClick={addBlock} disabled={saving} className="admin-btn-primary" style={{ fontSize: "0.78rem" }}>+ Ajouter</button>
      </div>
    </div>
  );
}

interface Props {
  /** Faux pour la gérante : aucun taux, aucune paie. */
  showPay?: boolean;
  activity: CoachActivity;
  initialAssignments: AssignmentWithCoach[];
  coaches: Coach[];
  typeRates: CoachTypeRate[];
  initialBlocks: SessionBlock[];
  exercises: Exercise[];
  matchRoster: MatchRosterPlayer[];
  initialMatchDetails: MatchDetails | null;
  initialMatchConvocations: MatchConvocation[];
  initialMatchLineup: MatchLineupSlot[];
  initialMatchPlaytime: PlaytimeSegment[];
  initialMatchEvaluations: MatchPlayerEvaluation[];
  /** Prise de connaissance de la pratique par éducateur (portail) : libellé et confirmation. */
  practiceReads?: Record<string, { label: string; confirmed: boolean }>;
  /** Diapos de la pratique déposées : affichées déjà ouvertes en haut de la page. */
  decks?: { id: string; fileName: string }[];
}

const STATUS_LABELS: Record<AssignmentStatus, string> = {
  present: "Présent",
  absent: "Absent",
  replaced: "Remplacé",
  cancelled: "Annulé"
};

function PaymentPanel({ assignment, onSaved }: { assignment: AssignmentWithCoach; onSaved: (patch: Partial<AssignmentWithCoach>) => void }) {
  const [open, setOpen] = useState(false);
  const [paidOn, setPaidOn] = useState(assignment.paid_on ?? new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState(assignment.payment_method ?? "");
  const [reference, setReference] = useState(assignment.payment_reference ?? "");
  const [notes, setNotes] = useState(assignment.payment_notes ?? "");
  const [saving, setSaving] = useState(false);

  const payExtra = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/coach-assignments/${assignment.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ extraPaid: true }) });
      if (res.ok) onSaved({ extra_pay_paid: true });
    } finally {
      setSaving(false);
    }
  };
  const togglePaid = async () => {
    const nextPaid = !assignment.paid;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/coach-assignments/${assignment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          nextPaid
            ? { paid: true, paidOn, paymentMethod: method || null, paymentReference: reference || null, paymentNotes: notes || null }
            : { paid: false }
        )
      });
      if (res.ok) {
        onSaved(nextPaid ? { paid: true, paid_on: paidOn, payment_method: method || null, payment_reference: reference || null, payment_notes: notes || null } : { paid: false });
        setOpen(false);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <button
        onClick={() => (assignment.paid ? togglePaid() : setOpen((o) => !o))}
        disabled={saving}
        className={assignment.paid ? "admin-btn-ghost" : "admin-btn-primary"}
        style={{ padding: "0.3rem 0.6rem", fontSize: "0.68rem" }}
      >
        {assignment.paid ? "✓ Payé — annuler" : "Marquer payé"}
      </button>
      {assignment.paid && assignment.extra_pay_paid === false && assignment.extra_pay_cents ? (
        <button type="button" className="admin-btn-primary" style={{ padding: "0.3rem 0.6rem", fontSize: "0.68rem", marginTop: "0.4rem", display: "block" }} disabled={saving} onClick={payExtra}>
          Verser : {assignment.extra_pay_label ?? "ajout"} ({(assignment.extra_pay_cents / 100).toLocaleString("fr-CA")} $)
        </button>
      ) : null}
      {open && !assignment.paid && (
        <div style={{ marginTop: "0.5rem", display: "flex", flexWrap: "wrap", gap: "0.4rem", alignItems: "center" }}>
          <input type="date" className="admin-input" style={{ fontSize: "0.7rem", padding: "0.25rem 0.4rem" }} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
          <input placeholder="Mode de paiement" className="admin-input" style={{ fontSize: "0.7rem", padding: "0.25rem 0.4rem", width: "120px" }} value={method} onChange={(e) => setMethod(e.target.value)} />
          <input placeholder="Référence" className="admin-input" style={{ fontSize: "0.7rem", padding: "0.25rem 0.4rem", width: "100px" }} value={reference} onChange={(e) => setReference(e.target.value)} />
          <input placeholder="Notes" className="admin-input" style={{ fontSize: "0.7rem", padding: "0.25rem 0.4rem", width: "120px" }} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <button className="admin-btn-primary" style={{ padding: "0.3rem 0.6rem", fontSize: "0.68rem" }} onClick={togglePaid} disabled={saving}>Confirmer</button>
        </div>
      )}
    </div>
  );
}

function AssignmentRow({
  assignment,
  activity,
  defaultRateCents,
  typeRateCents,
  onUpdate,
  onRemove,
  read,
  showPay = true
}: {
  read?: { label: string; confirmed: boolean };
  /** La gérante ne voit ni les taux ni la paie (JP, 8 déc. 2026 : la paie reste à l'admin). */
  showPay?: boolean;
  assignment: AssignmentWithCoach;
  activity: CoachActivity;
  defaultRateCents: number;
  typeRateCents: number | null;
  onUpdate: (id: string, patch: Partial<AssignmentWithCoach>) => void;
  onRemove: (id: string) => void;
}) {
  const [saving, setSaving] = useState(false);

  const patch = async (body: Record<string, unknown>, optimistic: Partial<AssignmentWithCoach>) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/coach-assignments/${assignment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      if (res.ok) onUpdate(assignment.id, optimistic);
    } finally {
      setSaving(false);
    }
  };

  const computed = computeAssignment({
    status: assignment.status,
    arrivalTime: assignment.arrival_time,
    departureTime: assignment.departure_time,
    activityStartTime: activity.start_time,
    activityEndTime: activity.end_time,
    assignmentRateCents: assignment.hourly_rate_cents,
    typeRateCents,
    defaultRateCents
  });

  return (
    <div style={{ background: "var(--adm-surface)", border: "1px solid var(--adm-line)", borderRadius: "10px", padding: "0.9rem 1.1rem", opacity: saving ? 0.6 : 1 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.6rem" }}>
        <div>
          <p style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--adm-text)", margin: 0 }}>{assignment.coach.first_name} {assignment.coach.last_name}</p>
          <p style={{ fontSize: "0.7rem", color: "var(--adm-text-3)", margin: "0.1rem 0 0" }}>{assignment.coach.role}</p>
          {read ? <p style={{ fontSize: "0.72rem", margin: "0.25rem 0 0", color: read.confirmed ? "var(--adm-good)" : "var(--adm-warn)" }}>{read.label}</p> : null}
        </div>
        <button onClick={() => onRemove(assignment.id)} className="admin-btn-danger" style={{ padding: "0.25rem 0.5rem", fontSize: "0.65rem" }}>Retirer</button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: "0.6rem", marginBottom: "0.65rem" }}>
        <label className="admin-field" style={{ gap: "0.25rem" }}>
          <span style={{ fontSize: "0.6rem" }}>Présence</span>
          <select
            className="admin-input"
            value={assignment.status}
            onChange={(e) => patch({ status: e.target.value }, { status: e.target.value as AssignmentStatus })}
          >
            {(Object.keys(STATUS_LABELS) as AssignmentStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </label>
        <label className="admin-field" style={{ gap: "0.25rem" }}>
          <span style={{ fontSize: "0.6rem" }}>Arrivée</span>
          <input type="time" className="admin-input" value={assignment.arrival_time ?? activity.start_time} onChange={(e) => patch({ arrivalTime: e.target.value }, { arrival_time: e.target.value })} />
        </label>
        <label className="admin-field" style={{ gap: "0.25rem" }}>
          <span style={{ fontSize: "0.6rem" }}>Départ</span>
          <input type="time" className="admin-input" value={assignment.departure_time ?? activity.end_time} onChange={(e) => patch({ departureTime: e.target.value }, { departure_time: e.target.value })} />
        </label>
        {showPay ? <label className="admin-field" style={{ gap: "0.25rem" }}>
          <span style={{ fontSize: "0.6rem" }}>Taux horaire $ (surcharge)</span>
          <input
            type="number" min={0} step="0.01" className="admin-input"
            placeholder={(computed.rateCents / 100).toFixed(2)}
            value={assignment.hourly_rate_cents !== null ? (assignment.hourly_rate_cents / 100).toFixed(2) : ""}
            onChange={(e) => {
              const v = e.target.value;
              const cents = v === "" ? null : Math.round(parseFloat(v) * 100);
              patch({ hourlyRateCents: cents }, { hourly_rate_cents: cents });
            }}
          />
        </label> : null}
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.6rem" }}>
        <p style={{ fontSize: "0.78rem", color: "var(--adm-text-2)", margin: 0 }}>
          {showPay ? <>{formatHours(computed.hours)} × {formatCAD(computed.rateCents / 100)} = <strong style={{ color: "var(--adm-text)" }}>{formatCAD(computed.payCents / 100)}</strong></> : formatHours(computed.hours)}
        </p>
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          <button
            onClick={() => patch({ confirmed: !assignment.confirmed }, { confirmed: !assignment.confirmed })}
            className="admin-btn-ghost"
            style={{ padding: "0.3rem 0.6rem", fontSize: "0.68rem", color: assignment.confirmed ? "var(--adm-good)" : undefined }}
          >
            {assignment.confirmed ? "✓ Présence confirmée" : "Confirmer la présence"}
          </button>
          {showPay ? <PaymentPanel assignment={assignment} onSaved={(p) => onUpdate(assignment.id, p)} /> : null}
        </div>
      </div>
    </div>
  );
}

export function AdminCoachActiviteDetail({ activity, initialAssignments, coaches, typeRates, initialBlocks, exercises, matchRoster, initialMatchDetails, initialMatchConvocations, initialMatchLineup, initialMatchPlaytime, initialMatchEvaluations, practiceReads, decks = [], showPay = true }: Props) {
  const [assignments, setAssignments] = useState(initialAssignments);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resourceLink, setResourceLink] = useState(activity.notes ?? "");
  const [savingLink, setSavingLink] = useState(false);
  const [videoLink, setVideoLink] = useState(activity.video_url ?? "");
  const [savingVideoLink, setSavingVideoLink] = useState(false);

  const saveResourceLink = async () => {
    setSavingLink(true);
    try {
      await fetch(`/api/admin/coach-activities/${activity.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: resourceLink.trim() || null })
      });
    } finally {
      setSavingLink(false);
    }
  };

  const saveVideoLink = async () => {
    setSavingVideoLink(true);
    try {
      await fetch(`/api/admin/coach-activities/${activity.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoUrl: videoLink.trim() || null })
      });
    } finally {
      setSavingVideoLink(false);
    }
  };

  const typeRateFor = (coachId: string) => typeRates.find((r) => r.coach_id === coachId && r.activity_type === activity.activity_type)?.hourly_rate_cents ?? null;

  const assignedIds = new Set(assignments.map((a) => a.coach_id));
  const availableCoaches = coaches.filter((c) => c.status === "active" && !assignedIds.has(c.id));

  const assign = async (coachId: string) => {
    const res = await fetch(`/api/admin/coach-activities/${activity.id}/assignments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ coachId })
    });
    if (!res.ok) return;
    const data = await res.json();
    const coach = coaches.find((c) => c.id === coachId)!;
    setAssignments((prev) => [...prev, { ...data.assignment, coach }]);
  };

  const updateAssignment = (id: string, patch: Partial<AssignmentWithCoach>) => {
    setAssignments((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  };

  const removeAssignment = async (id: string) => {
    const res = await fetch(`/api/admin/coach-assignments/${id}`, { method: "DELETE" });
    if (res.ok) setAssignments((prev) => prev.filter((a) => a.id !== id));
  };

  const handleDeleteActivity = async () => {
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/coach-activities/${activity.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Erreur de suppression");
      window.location.href = "/admin/entraineurs/activites";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
      setDeleting(false);
      setConfirming(false);
    }
  };

  const totals = assignments.reduce(
    (acc, a) => {
      const computed = computeAssignment({
        status: a.status,
        arrivalTime: a.arrival_time,
        departureTime: a.departure_time,
        activityStartTime: activity.start_time,
        activityEndTime: activity.end_time,
        assignmentRateCents: a.hourly_rate_cents,
        typeRateCents: typeRateFor(a.coach_id),
        defaultRateCents: a.coach.default_hourly_rate_cents
      });
      acc.hours += computed.hours;
      acc.payCents += computed.payCents;
      return acc;
    },
    { hours: 0, payCents: 0 }
  );

  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section">
          <Link href="/admin/entraineurs/activites" className="admin-btn-ghost" style={{ textDecoration: "none", display: "inline-block", marginBottom: "1rem" }}>
            ← Entraînement
          </Link>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "0.75rem", marginBottom: "0.3rem" }}>
            <div>
              <p className="admin-section-title" style={{ margin: 0 }}>
                {activity.title ? `${activity.activity_type} — ${activity.title}` : activity.activity_type}
              </p>
              <p style={{ fontSize: "0.85rem", color: "var(--adm-text-2)", margin: "0.3rem 0 0" }}>
                {new Date(activity.activity_date + "T00:00:00").toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                {" · "}{activity.start_time.slice(0, 5)}–{activity.end_time.slice(0, 5)}
                {" · "}{formatHours(computeHours(activity.start_time, activity.end_time))}
                {activity.location && ` · ${activity.location}`}
                {activity.category && ` · ${activity.category}`}
              </p>
            </div>
            <button className="admin-btn-danger" onClick={() => setConfirming(true)}>Supprimer l&apos;activité</button>
          </div>

          {error && <p className="admin-error">{error}</p>}

          <PracticeDeckViewer decks={decks} downloadUrl={(id) => `/api/admin/documents/${id}/download`} />

          <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", margin: "1.25rem 0" }}>
            <div style={{ background: "var(--adm-surface-2)", border: "1px solid var(--adm-border)", borderRadius: "10px", padding: "0.8rem 1.1rem" }}>
              <p style={{ fontSize: "0.65rem", color: "var(--adm-text-2)", textTransform: "uppercase", margin: "0 0 0.2rem" }}>Total heures assignées</p>
              <p style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--adm-text)", margin: 0 }}>{formatHours(totals.hours)}</p>
            </div>
            {showPay ? (
              <div style={{ background: "var(--adm-surface-2)", border: "1px solid var(--adm-border)", borderRadius: "10px", padding: "0.8rem 1.1rem" }}>
                <p style={{ fontSize: "0.65rem", color: "var(--adm-text-2)", textTransform: "uppercase", margin: "0 0 0.2rem" }}>Total à payer</p>
                <p style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--adm-text)", margin: 0 }}>{formatCAD(totals.payCents / 100)}</p>
              </div>
            ) : null}
          </div>

          <div style={{ background: "var(--adm-surface-2)", border: "1px solid var(--adm-border)", borderRadius: "10px", padding: "1rem 1.1rem", marginBottom: "1.5rem" }}>
            <p className="admin-section-title" style={{ fontSize: "0.85rem", marginBottom: "0.6rem" }}>Ressources</p>
            <label className="admin-field" style={{ gap: "0.3rem", marginBottom: "0.8rem" }}>
              <span style={{ fontSize: "0.68rem", color: "var(--adm-text-2)", textTransform: "uppercase" }}>Lien Google Sheet / Drive</span>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <input
                  className="admin-input"
                  placeholder="https://docs.google.com/spreadsheets/…"
                  value={resourceLink}
                  onChange={(e) => setResourceLink(e.target.value)}
                  onBlur={saveResourceLink}
                  style={{ flex: 1 }}
                />
                {resourceLink && (
                  <a href={resourceLink} target="_blank" rel="noreferrer" className="admin-btn-ghost" style={{ textDecoration: "none", whiteSpace: "nowrap" }}>
                    Ouvrir ↗
                  </a>
                )}
              </div>
              {savingLink && <span style={{ fontSize: "0.65rem", color: "var(--adm-text-3)" }}>Enregistrement...</span>}
            </label>

            <label className="admin-field" style={{ gap: "0.3rem", marginBottom: "0.8rem" }}>
              <span style={{ fontSize: "0.68rem", color: "var(--adm-text-2)", textTransform: "uppercase" }}>Lien vidéo (film de séance/match)</span>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <input
                  className="admin-input"
                  placeholder="https://youtube.com/… ou https://hudl.com/…"
                  value={videoLink}
                  onChange={(e) => setVideoLink(e.target.value)}
                  onBlur={saveVideoLink}
                  style={{ flex: 1 }}
                />
                {videoLink && (
                  <a href={videoLink} target="_blank" rel="noreferrer" className="admin-btn-ghost" style={{ textDecoration: "none", whiteSpace: "nowrap" }}>
                    Ouvrir ↗
                  </a>
                )}
              </div>
              {savingVideoLink && <span style={{ fontSize: "0.65rem", color: "var(--adm-text-3)" }}>Enregistrement...</span>}
            </label>

            <EntityDocuments entityType="coach_activity" entityId={activity.id} />
          </div>

          {activity.activity_type === "Match" && (
            <MatchPanel
              activityId={activity.id}
              roster={matchRoster}
              initialDetails={initialMatchDetails}
              initialConvocations={initialMatchConvocations}
              initialLineup={initialMatchLineup}
              initialPlaytime={initialMatchPlaytime}
              initialEvaluations={initialMatchEvaluations}
              role="admin"
            />
          )}

          <SessionPlanEditor activityId={activity.id} initialBlocks={initialBlocks} exercises={exercises} />

          {activity.activity_type !== "Match" && (
            <div style={{ marginBottom: "1.5rem" }}>
              <p className="admin-section-title" style={{ fontSize: "0.85rem", marginBottom: "0.5rem" }}>Moment surprise prévu (briefing de 5 minutes)</p>
              <SurpriseMomentEditor apiUrl={`/api/admin/coach-activities/${activity.id}/surprise`} initial={activity.surprise_moment ?? null} inputClass="admin-input" buttonClass="admin-btn-primary" />
            </div>
          )}

          <AdminActivityReport activityId={activity.id} />

          <p className="admin-section-title" style={{ fontSize: "0.85rem", marginBottom: "0.75rem" }}>Entraîneurs assignés ({assignments.length})</p>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", marginBottom: "1.5rem" }}>
            {assignments.length === 0 && <p className="admin-empty-text">Aucun entraîneur assigné à cette activité.</p>}
            {assignments.map((a) => (
              <AssignmentRow
                showPay={showPay}
                key={a.id}
                assignment={a}
                activity={activity}
                defaultRateCents={a.coach.default_hourly_rate_cents}
                typeRateCents={typeRateFor(a.coach_id)}
                onUpdate={updateAssignment}
                onRemove={removeAssignment}
                read={practiceReads?.[a.coach_id]}
              />
            ))}
          </div>

          <p className="admin-section-title" style={{ fontSize: "0.85rem", marginBottom: "0.75rem" }}>Assigner un entraîneur</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            {availableCoaches.map((c) => (
              <button key={c.id} onClick={() => assign(c.id)} className="admin-btn-ghost" style={{ padding: "0.4rem 0.8rem", fontSize: "0.75rem" }}>
                + {c.first_name} {c.last_name}
              </button>
            ))}
            {availableCoaches.length === 0 && <p className="admin-empty-text">Tous les entraîneurs actifs sont déjà assignés.</p>}
          </div>
        </div>
      </div>

      {confirming && (
        <div className="admin-modal-overlay">
          <div className="admin-modal-box">
            <p className="admin-modal-title">Supprimer cette activité ?</p>
            <p className="admin-modal-body">
              L&apos;activité et toutes ses assignations d&apos;entraîneurs seront définitivement supprimées. Cette action est irréversible.
            </p>
            <div className="admin-modal-actions">
              <button className="admin-btn-ghost" onClick={() => setConfirming(false)} disabled={deleting}>Annuler</button>
              <button className="admin-btn-danger" onClick={handleDeleteActivity} disabled={deleting}>{deleting ? "Suppression..." : "Supprimer définitivement"}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
