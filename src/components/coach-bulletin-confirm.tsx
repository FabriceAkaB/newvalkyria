"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Pour JP seulement : le bulletin de cette joueuse est retenu ; il le relit, ajoute les derniers détails, puis le remet
 *  à la famille d'un clic (la famille répond d'abord au sondage de 2 minutes). Réversible. */
export function CoachBulletinConfirm({ registrationId, period, firstName, confirmed, ready }: { registrationId: string; period: "mi-saison" | "fin-saison"; firstName: string; confirmed: boolean; ready: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toggle = async (next: boolean) => {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/coach/bulletin-confirmation", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ registrationId, period, confirmed: next }) }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return setError(data?.error ?? "Pas enregistré : réessaie.");
    router.refresh();
  };
  const label = period === "mi-saison" ? "bulletin de mi-saison" : "bulletin de fin de saison";
  return (
    <div className="coach-card" style={{ marginBottom: 16, borderColor: confirmed ? "var(--adm-success, #16a34a)" : "var(--adm-warning, #d97706)" }}>
      <p className="coach-card__label">{confirmed ? `Remis à la famille · ${label}` : `Retenu · ${label}`}</p>
      <p className="coach-sub" style={{ marginTop: 0 }}>
        {confirmed
          ? `La famille de ${firstName} le voit dans son espace, après le sondage de 2 minutes.`
          : ready
            ? `La famille de ${firstName} ne le voit pas encore. Relis-le, ajoute les derniers détails, puis confirme.`
            : `Pas encore assez de pratiques évaluées : même confirmé, la famille ne le verra qu'avec 4 pratiques évaluées.`}
      </p>
      {confirmed ? (
        <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => toggle(false)}>
          {busy ? "…" : "Retirer : le garder fermé"}
        </button>
      ) : (
        <button type="button" className="admin-btn-primary" disabled={busy} onClick={() => toggle(true)}>
          {busy ? "…" : `Confirmer et remettre à la famille`}
        </button>
      )}
      {error ? <p style={{ color: "var(--adm-danger, #dc2626)", marginTop: 8 }}>{error}</p> : null}
    </div>
  );
}
