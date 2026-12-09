"use client";

import { useState } from "react";

import { deFr } from "@/lib/trial-schedule";

/** Bouton de la page famille : confirme la présence de sa fille à l'essai. */
export function TrialConfirmButton({ token, firstName, confirmed }: { token: string; firstName: string; confirmed: boolean }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">(confirmed ? "done" : "idle");
  const confirm = async () => {
    setState("busy");
    const res = await fetch(`/api/essai/${encodeURIComponent(token)}`, { method: "POST" }).catch(() => null);
    setState(res?.ok ? "done" : "error");
  };
  if (state === "done") return <p style={{ background: "#e8f6ee", color: "#17603a", padding: "14px 16px", borderRadius: 10, fontWeight: 600, margin: 0 }}>Merci ! La présence {deFr(firstName)} est confirmée. À bientôt sur le terrain.</p>;
  return (
    <div>
      <button type="button" onClick={confirm} disabled={state === "busy"} style={{ background: "#5b2a86", color: "#fff", border: 0, borderRadius: 10, padding: "14px 24px", fontWeight: 700, fontSize: "1rem", cursor: "pointer", minHeight: 48 }}>
        {state === "busy" ? "Un instant…" : "Je confirme sa présence"}
      </button>
      {state === "error" ? <p style={{ color: "#a3261d", marginTop: 10 }}>La confirmation n&apos;a pas fonctionné. Réessayez ou répondez au courriel reçu.</p> : null}
    </div>
  );
}
