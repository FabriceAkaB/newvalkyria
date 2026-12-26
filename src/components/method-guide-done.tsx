"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { safeFetch } from "@/lib/admin-post";

/** « C'est en place » : la nouveauté passe dans « On continue ». */
export function GuideDone({ id }: { id: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState("");
  const done = async () => {
    setState("busy");
    setError("");
    const res = await safeFetch("/api/admin/voix-parents", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "pick", id, choice: "deja" }) });
    if (!res.ok) {
      setState("idle");
      return setError("Pas enregistré. Réessaie.");
    }
    setState("done");
    router.refresh();
  };
  return (
    <span className="no-print" style={{ display: "block" }}>
      <button type="button" className="mda-link" onClick={done} disabled={state !== "idle"} style={{ background: "none", border: 0, padding: 0, minHeight: 32, cursor: "pointer", color: "var(--adm-accent)", fontSize: "0.85rem", textDecoration: "underline" }}>
        {state === "idle" ? "C'est en place" : state === "busy" ? "Un instant…" : "Noté"}
      </button>
      {error ? <span role="alert" style={{ marginLeft: 8, color: "var(--adm-bad)", fontSize: "0.85rem" }}>{error}</span> : null}
    </span>
  );
}
