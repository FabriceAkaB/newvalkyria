"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { safeFetch } from "@/lib/admin-post";
import { ACCOUNTS, KEYWORDS, NETWORK_LABEL, NETWORKS } from "@/lib/visibility";

/** Corriger ou ajouter un chiffre du jour, sans attendre le relevé du lundi. */
export function VisibilityForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"compte" | "mot">("compte");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const field = { display: "grid", gap: 4, fontSize: "0.8125rem", color: "var(--adm-text-2)", minWidth: 0 } as const;
  return (
    <form
      style={{ display: "grid", gap: 12 }}
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const n = String(f.get("n") ?? "").replace(/[^\d]/g, "");
        const body = mode === "compte" ? { social: [{ account: f.get("account"), network: f.get("network"), followers: n === "" ? NaN : Number(n) }] } : { ranks: [{ q: f.get("q"), position: n === "" ? null : Number(n), sites: [] }] };
        setBusy(true);
        setMsg(null);
        try {
          const res = await safeFetch("/api/admin/visibilite", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
          const j = await res.json().catch(() => null);
          setMsg(res.ok ? { ok: true, text: "C'est noté pour aujourd'hui." } : { ok: false, text: j?.error ?? "Pas enregistré. Réessaie." });
          if (res.ok) router.refresh();
        } finally {
          setBusy(false);
        }
      }}
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 170px), 1fr))", gap: 12, alignItems: "end" }}>
        <label style={field}>Quoi<select className="admin-input" value={mode} onChange={(e) => setMode(e.target.value as "compte" | "mot")}><option value="compte">Les abonnés d&apos;un compte</option><option value="mot">Notre rang sur un mot</option></select></label>
        {mode === "compte" ? (
          <>
            <label style={field}>Compte<select className="admin-input" name="account">{ACCOUNTS.map((a) => <option key={a.name}>{a.name}</option>)}</select></label>
            <label style={field}>Réseau<select className="admin-input" name="network">{NETWORKS.map((x) => <option key={x} value={x}>{NETWORK_LABEL[x]}</option>)}</select></label>
          </>
        ) : (
          <label style={field}>Mot-clé<select className="admin-input" name="q">{KEYWORDS.map((k) => <option key={k.q}>{k.q}</option>)}</select></label>
        )}
        <label style={field}>{mode === "compte" ? "Abonnés" : "Rang (vide = absents)"}<input className="admin-input" name="n" inputMode="numeric" required={mode === "compte"} /></label>
        <button className="admin-btn-ghost" disabled={busy} style={{ minHeight: 44 }}>{busy ? "Un instant…" : "Noter"}</button>
      </div>
      {msg ? <p role={msg.ok ? "status" : "alert"} style={{ margin: 0, fontSize: "0.875rem", color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>{msg.text}</p> : null}
    </form>
  );
}
