"use client";

import { CircleSlash } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { SKIP_NOTE_MAX, SKIP_REASONS, skipReasonLabel, type SkipReason } from "@/lib/survey-skip";
import type { SkipView } from "@/lib/survey-skip-repo";

/** « Le sondage n'a pas pu être complété » (JP, 29 nov. 2026), dans l'admin et le portail : on donne la raison, chaque
 *  fille présente sans réponse reçoit une note estimée (≈, moyenne de ses réponses passées) qui ne compte pas dans les
 *  moyennes. Un éducateur le déclare, JP accepte : le rapport n'attend plus le sondage. */
export function SurveySkipCard({ activityId, url, admin = false, className = "mda-card", onView }: { activityId: string; /** GET et POST ; l'admin ajoute ?activite=… à la lecture. */ url: string; admin?: boolean; className?: string; onView?: (view: SkipView) => void }) {
  const router = useRouter();
  const [view, setView] = useState<SkipView | null>(null);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<SkipReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch(admin ? `${url}?activite=${activityId}` : url)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: SkipView | null) => d && setView(d))
      .catch(() => null);
  }, [activityId, admin, url]);
  useEffect(load, [load]);
  // Le portail coche l'étape « Sondage du jour » quand JP a accepté.
  useEffect(() => {
    if (view) onView?.(view);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  const send = async (action: "declarer" | "accepter" | "annuler") => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(admin ? { activityId } : {}), action, reason, note }) }).catch(() => null);
    const data = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok || !data) return setError(data?.error ?? "Pas enregistré. Vérifie le réseau et réessaie.");
    setView(data as SkipView);
    setOpen(false);
    router.refresh();
  };

  if (!view) return null;
  const { skip } = view;
  if (!skip && (!view.present || !view.missing)) return null;
  const muted: React.CSSProperties = { margin: 0, color: "var(--adm-text-2)", fontSize: "0.875rem" };
  const primary = admin ? "admin-btn-primary" : "coach-primary";
  const ghost = admin ? "admin-btn-ghost" : "coach-secondary";

  return (
    <section className={className} style={{ display: "grid", gap: 12 }} aria-label="Sondage pas complété">
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
        <CircleSlash size={20} strokeWidth={1.75} aria-hidden style={{ color: skip ? "var(--adm-warn)" : "var(--adm-text-3)", flex: "0 0 auto", marginTop: 2 }} />
        <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
          <strong style={{ color: "var(--adm-text)" }}>{skip ? `Sondage pas complété : ${skipReasonLabel(skip.reason).toLowerCase()}` : "Le sondage n'a pas pu être complété ?"}</strong>
          {skip ? (
            <p style={muted}>
              {skip.by ? `Déclaré par ${skip.by}. ` : ""}
              {skip.note ? `« ${skip.note} » ` : ""}
              {skip.approved ? "Accepté : le rapport n'attend plus le sondage. " : admin ? "À accepter : le rapport attend encore le sondage. " : "JP doit l'accepter. "}
              Les notes avec ≈ sont estimées et ne comptent pas dans les moyennes.
            </p>
          ) : (
            <p style={muted}>{view.missing} fille{view.missing > 1 ? "s" : ""} présente{view.missing > 1 ? "s" : ""} sur {view.present} sans réponse complète. Dis pourquoi : chacune reçoit une note estimée (≈) tirée de ses réponses passées, qui ne compte pas comme une vraie réponse.</p>
          )}
        </div>
      </div>

      {!skip && open ? (
        <div style={{ display: "grid", gap: 10 }}>
          <div role="radiogroup" aria-label="Raison" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {SKIP_REASONS.map((r) => (
              <button key={r.key} type="button" role="radio" aria-checked={reason === r.key} className={reason === r.key ? primary : ghost} style={{ minHeight: 44, width: "auto" }} onClick={() => setReason(r.key)}>
                {r.label}
              </button>
            ))}
          </div>
          <input className="admin-input" value={note} maxLength={SKIP_NOTE_MAX} onChange={(e) => setNote(e.target.value)} placeholder="Précision (facultatif)" aria-label="Précision" style={{ minHeight: 44 }} />
        </div>
      ) : null}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {!skip && !open ? <button type="button" className={ghost} style={{ minHeight: 44, width: "auto" }} onClick={() => setOpen(true)}>Sondage pas complété</button> : null}
        {!skip && open ? (
          <>
            <button type="button" className={primary} style={{ minHeight: 44, width: "auto" }} disabled={!reason || busy} onClick={() => send("declarer")}>{busy ? "Enregistrement…" : "Confirmer"}</button>
            <button type="button" className={ghost} style={{ minHeight: 44, width: "auto" }} disabled={busy} onClick={() => setOpen(false)}>Fermer</button>
          </>
        ) : null}
        {skip && admin && !skip.approved ? <button type="button" className={primary} style={{ minHeight: 44, width: "auto" }} disabled={busy} onClick={() => send("accepter")}>Accepter</button> : null}
        {skip && (admin || !skip.approved) ? <button type="button" className={ghost} style={{ minHeight: 44, width: "auto" }} disabled={busy} onClick={() => send("annuler")}>Annuler, le sondage sera fait</button> : null}
      </div>
      {error ? <p role="alert" style={{ margin: 0, color: "var(--adm-bad)", fontSize: "0.875rem" }}>{error}</p> : null}
    </section>
  );
}
