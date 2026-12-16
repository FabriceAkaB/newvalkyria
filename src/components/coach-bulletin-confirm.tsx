"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Pour JP seulement : le bulletin de cette joueuse est retenu ; il le relit, ajoute les derniers détails, puis le remet
 *  à la famille d'un clic (la famille répond d'abord au sondage de 2 minutes). Réversible. */
type Nav = { total: number; done: number; left: number; position: number | null; next: { id: string; name: string } | null; prev: { id: string; name: string } | null };

export function CoachBulletinConfirm({
  registrationId,
  period,
  firstName,
  confirmed,
  ready,
  nav
}: {
  registrationId: string;
  period: "mi-saison" | "fin-saison";
  firstName: string;
  confirmed: boolean;
  ready: boolean;
  /** La file des bulletins à remettre (JP, 15 déc. 2026) : progression et joueuse suivante. */
  nav?: Nav | null;
}) {
  const router = useRouter();
  const go = (id: string) => router.push(`/entraineur/joueuses/${id}/bulletin?bulletin=${period}`);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toggle = async (next: boolean, thenGo?: string) => {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/coach/bulletin-confirmation", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ registrationId, period, confirmed: next }) }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return setError(data?.error ?? "Pas enregistré : réessaie.");
    if (thenGo) return go(thenGo);
    router.refresh();
  };
  const label = period === "mi-saison" ? "bulletin de mi-saison" : "bulletin de fin de saison";
  const pct = nav && nav.total ? Math.round((nav.done / nav.total) * 100) : 0;
  return (
    <div className="coach-card" style={{ marginBottom: 16, borderColor: confirmed ? "var(--adm-success, #16a34a)" : "var(--adm-warning, #d97706)" }}>
      {nav ? (
        <div style={{ marginBottom: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13, color: "var(--adm-text-2, inherit)", marginBottom: 6 }}>
            <span>
              <strong style={{ color: "var(--adm-text, inherit)" }}>{nav.done} sur {nav.total}</strong> bulletins confirmés
              {nav.position ? ` · ${firstName} est la ${nav.position}${nav.position === 1 ? "re" : "e"}` : ""}
            </span>
            <span style={{ fontVariantNumeric: "tabular-nums" }}>{nav.left ? `Il en reste ${nav.left}` : "Tous confirmés"}</span>
          </div>
          <div role="progressbar" aria-valuemin={0} aria-valuemax={nav.total} aria-valuenow={nav.done} style={{ height: 8, borderRadius: 999, background: "var(--adm-surface-2, rgba(127,127,127,.18))", overflow: "hidden" }}>
            <div style={{ width: `${pct}%`, height: "100%", borderRadius: 999, background: "var(--adm-accent, #5b2a86)", transition: "width .3s" }} />
          </div>
        </div>
      ) : null}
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
      {nav ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
          {nav.prev ? (
            <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => go(nav.prev!.id)}>
              ← {nav.prev.name}
            </button>
          ) : null}
          {!confirmed && nav.next ? (
            <button type="button" className="admin-btn-primary" disabled={busy} onClick={() => toggle(true, nav.next!.id)}>
              {busy ? "…" : `Confirmer et passer à ${nav.next.name.split(" ")[0]} →`}
            </button>
          ) : null}
          {nav.next ? (
            <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => go(nav.next!.id)}>
              {confirmed ? `Suivante : ${nav.next.name} →` : `Passer sans confirmer →`}
            </button>
          ) : null}
        </div>
      ) : null}
      {error ? <p style={{ color: "var(--adm-danger, #dc2626)", marginTop: 8 }}>{error}</p> : null}
    </div>
  );
}
