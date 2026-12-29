"use client";

import { useState } from "react";

type Mode = "complet" | "versements";

/** Bouton « Payer » d'une offre spéciale : crée la session Stripe au clic (jamais à l'ouverture du courriel).
 *  `plan` ajoute le 2e choix : payer en versements. */
export function SpecialOfferPay({ token, label, plan }: { token: string; label: string; plan?: { label: string; details: string } }) {
  const [busy, setBusy] = useState<Mode | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pay = async (mode: Mode) => {
    setBusy(mode);
    setError(null);
    try {
      const res = await fetch(`/api/offre/${token}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode }) });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.url) throw new Error(json?.error ?? "Erreur. Réessayez.");
      window.location.href = json.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
      setBusy(null);
    }
  };

  return (
    <div>
      <button
        type="button"
        onClick={() => pay("complet")}
        disabled={busy !== null}
        style={{ width: "100%", background: "#5b2a86", color: "#fff", border: "none", borderRadius: 12, padding: "1rem", fontSize: "1.05rem", fontWeight: 700, cursor: "pointer", opacity: busy ? 0.6 : 1 }}
      >
        {busy === "complet" ? "Ouverture du paiement sécurisé…" : label}
      </button>
      {plan && (
        <>
          <button
            type="button"
            onClick={() => pay("versements")}
            disabled={busy !== null}
            style={{ width: "100%", background: "#fff", color: "#5b2a86", border: "2px solid #5b2a86", borderRadius: 12, padding: "1rem", fontSize: "1.05rem", fontWeight: 700, cursor: "pointer", opacity: busy ? 0.6 : 1, marginTop: ".7rem" }}
          >
            {busy === "versements" ? "Ouverture du paiement sécurisé…" : plan.label}
          </button>
          <p style={{ color: "#5d566b", fontSize: ".9rem", lineHeight: 1.55, margin: ".6rem 0 0" }}>{plan.details}</p>
        </>
      )}
      {error && <p style={{ color: "#9b1c1c", background: "#fff0f0", borderRadius: 10, padding: ".7rem .9rem", marginTop: ".8rem" }}>{error}</p>}
    </div>
  );
}
