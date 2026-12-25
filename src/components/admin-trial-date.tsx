"use client";

import { CalendarCheck, CheckCircle2, Clock, Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { safeFetch } from "@/lib/admin-post";
import { dayFr, deFr, hourFr, type TrialActivity, type TrialState } from "@/lib/trial-schedule";

type Choice = TrialActivity & { suggested: boolean };
interface Preview { kind: "confirmation" | "changement" | "aucun"; to: string | null; subject: string; text: string }

const STATE_COLOR: Record<TrialState, string> = { "sans-date": "var(--adm-text-3)", "a-envoyer": "var(--adm-warn)", envoye: "var(--adm-info)", confirme: "var(--adm-good)" };

/** L'état de l'essai sur une ligne : activité, courriel envoyé, présence confirmée par la famille. */
export function TrialStateLine({ activity, state, label, partner }: { partner?: string | null; activity: TrialActivity | null; state: TrialState; label: string }) {
  const Icon = state === "confirme" ? CheckCircle2 : state === "envoye" ? Mail : Clock;
  return (
    <span style={{ display: "flex", alignItems: "flex-start", gap: 6, fontSize: "0.8rem", color: STATE_COLOR[state], minWidth: 0 }}>
      <Icon size={14} strokeWidth={1.75} aria-hidden style={{ flexShrink: 0, marginTop: 2 }} />
      <span>
        {activity ? <strong style={{ color: "var(--adm-text)" }}>{`${dayFr(activity.date)}, ${hourFr(activity.start)} · ${activity.title}`}</strong> : null}
        {activity ? " · " : ""}
        {label}
        {partner ? <strong style={{ color: "var(--adm-accent)" }}>{` · Envoyée par ${partner}`}</strong> : null}
      </span>
    </span>
  );
}

/** « Donner une date d'essai » / « Changer la date » : choisir la pratique ou le match, relire le courriel, confirmer
 *  l'envoi. Un changement renvoie un courriel à la famille. */
export function TrialDateButton({ registrationId, playerName, hasDate }: { registrationId: string; playerName: string; hasDate: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<Choice[] | null>(null);
  const [picked, setPicked] = useState<string>("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const start = async () => {
    setOpen(true);
    setError(null);
    setDone(null);
    setPreview(null);
    const res = await safeFetch(`/api/admin/essais/date?registrationId=${registrationId}`);
    const j = await res.json().catch(() => null);
    if (!res.ok) return setError(j?.error ?? "Impossible de lire les activités.");
    setChoices(j.choices);
    setPicked(j.currentId ?? "");
  };
  const post = async (action: "preview" | "send" | "save") => {
    setBusy(true);
    setError(null);
    const res = await safeFetch("/api/admin/essais/date", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, registrationId, activityId: picked }) });
    const j = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(j?.error ?? "Erreur");
      return null;
    }
    return j;
  };
  const showPreview = async () => {
    const j = await post("preview");
    if (j) setPreview(j.preview);
  };
  const commit = async (action: "send" | "save") => {
    const j = await post(action);
    if (!j) return;
    setDone(j.sent ? (j.kind === "changement" ? "Date changée : le courriel de changement est parti." : "Date donnée : le courriel est parti à la famille.") : "Date enregistrée, sans courriel.");
    setPreview(null);
    router.refresh();
  };

  if (!open) {
    return (
      <button type="button" className={hasDate ? "admin-btn-ghost" : "admin-btn-primary"} onClick={start} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        <CalendarCheck size={16} strokeWidth={1.75} aria-hidden />
        {hasDate ? "Changer la date" : "Donner une date d'essai"}
      </button>
    );
  }

  const suggested = (choices ?? []).filter((c) => c.suggested);
  const others = (choices ?? []).filter((c) => !c.suggested);
  const option = (c: Choice) => <option key={c.id} value={c.id}>{`${dayFr(c.date)} · ${hourFr(c.start)}${c.end ? ` à ${hourFr(c.end)}` : ""} · ${c.title}`}</option>;

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 10, padding: 14, border: "1px solid var(--adm-line)", borderRadius: 12, background: "var(--adm-surface)", width: "100%", minWidth: 0, boxSizing: "border-box" }}>
      <p style={{ margin: 0, fontWeight: 600, color: "var(--adm-text)" }}>Essai {deFr(playerName.trim())}</p>
      {done ? <p style={{ margin: 0, color: "var(--adm-good)", fontSize: "0.85rem" }}>{done}</p> : null}
      {choices === null && !error ? <p className="admin-empty-text" style={{ margin: 0 }}>Lecture des pratiques et des matchs…</p> : null}
      {choices ? (
        <label className="admin-field" style={{ gap: 4, minWidth: 0 }}>
          <span style={{ fontSize: "0.75rem" }}>Pratique ou match (28 prochains jours)</span>
          <select className="admin-input" style={{ width: "100%", maxWidth: "100%", minWidth: 0 }} value={picked} onChange={(e) => { setPicked(e.target.value); setPreview(null); }}>
            <option value="">Choisir l&apos;activité…</option>
            {suggested.length ? <optgroup label="Son groupe d'âge">{suggested.map(option)}</optgroup> : null}
            {others.length ? <optgroup label="Autres groupes">{others.map(option)}</optgroup> : null}
          </select>
        </label>
      ) : null}
      {preview ? (
        <div style={{ display: "grid", gap: 6, padding: 12, borderRadius: 10, background: "var(--adm-surface-2)", fontSize: "0.85rem", color: "var(--adm-text)" }}>
          {preview.kind === "aucun" ? (
            <p style={{ margin: 0 }}>Même activité que celle déjà annoncée : aucun nouveau courriel.</p>
          ) : !preview.to ? (
            <p style={{ margin: 0, color: "var(--adm-warn)" }}>Pas de courriel de parent : la date sera notée, à annoncer par téléphone.</p>
          ) : (
            <>
              <p style={{ margin: 0, color: "var(--adm-text-3)" }}>À {preview.to} (Christine en copie){preview.kind === "changement" ? " · courriel de changement" : ""}</p>
              <p style={{ margin: 0, fontWeight: 600 }}>{preview.subject}</p>
              <p style={{ margin: 0, whiteSpace: "pre-wrap", lineHeight: 1.5 }}>{preview.text}</p>
            </>
          )}
        </div>
      ) : null}
      {error ? <p style={{ margin: 0, color: "var(--adm-bad)", fontSize: "0.85rem" }}>{error}</p> : null}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {!preview ? (
          <button type="button" className="admin-btn-primary" disabled={!picked || busy} onClick={showPreview}>Voir le courriel</button>
        ) : preview.kind !== "aucun" && preview.to ? (
          <button type="button" className="admin-btn-primary" disabled={busy} onClick={() => commit("send")}>{preview.kind === "changement" ? "Confirmer le changement et envoyer" : "Confirmer l'essai et envoyer"}</button>
        ) : (
          <button type="button" className="admin-btn-primary" disabled={busy} onClick={() => commit("save")}>Enregistrer la date</button>
        )}
        {preview && preview.kind !== "aucun" && preview.to ? <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => commit("save")}>Enregistrer sans courriel (famille déjà prévenue)</button> : null}
        <button type="button" className="admin-btn-ghost" onClick={() => setOpen(false)}>Fermer</button>
      </div>
    </div>
  );
}
