"use client";

import { useState } from "react";

/** Envoie au consultant le lien (7 jours) pour choisir son mot de passe. */
export function InviteConsultant({ id, again }: { id: string; again: boolean }) {
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  return (
    <span>
      <button
        type="button"
        className="admin-btn-primary"
        disabled={state !== "idle"}
        onClick={async () => {
          setState("busy");
          setError(null);
          const res = await fetch(`/api/admin/coaches/${id}/invitation`, { method: "POST" }).catch(() => null);
          const d = await res?.json().catch(() => null);
          setState(res?.ok ? "sent" : "idle");
          if (!res?.ok) setError(d?.error ?? "Pas envoyé. Réessaie.");
        }}
      >
        {state === "busy" ? "Envoi…" : state === "sent" ? "Lien envoyé" : again ? "Renvoyer un lien" : "Envoyer son lien d'accès"}
      </button>
      {error ? <span role="alert" style={{ color: "var(--adm-bad)", fontSize: "0.82rem" }}> {error}</span> : null}
    </span>
  );
}
