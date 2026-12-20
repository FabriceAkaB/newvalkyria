"use client";

import { useState } from "react";

const field: React.CSSProperties = { width: "100%", boxSizing: "border-box", minHeight: 48, padding: "10px 12px", borderRadius: 10, border: "1px solid #8d84a0", fontSize: 16, color: "#1d1730", background: "#fff" };

/** Un seul champ, qu'on peut afficher pour se relire, puis on entre directement dans l'admin. */
export function AccessLinkForm({ token }: { token: string }) {
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      style={{ display: "grid", gap: 14, marginTop: 12 }}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const res = await fetch("/api/acces", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password: pw }) }).catch(() => null);
        if (res?.ok) return window.location.assign("/admin/aujourdhui");
        const json = res ? await res.json().catch(() => null) : null;
        setError(json?.error ?? "Pas enregistré. Réessaie.");
        setBusy(false);
      }}
    >
      <p id="aide-mdp" style={{ margin: 0, lineHeight: 1.55 }}>Au moins 8 caractères. Deux ou trois mots collés avec un chiffre, c&apos;est facile à retenir.</p>
      <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>
        Nouveau mot de passe
        <input style={field} type={show ? "text" : "password"} autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-describedby="aide-mdp" value={pw} onChange={(e) => setPw(e.target.value)} required />
      </label>
      <label style={{ display: "flex", gap: 10, alignItems: "center", minHeight: 44 }}>
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} style={{ width: 20, height: 20 }} /> Afficher ce que j&apos;écris
      </label>
      {error ? <p role="alert" style={{ margin: 0, color: "#b42318", fontWeight: 600 }}>{error}</p> : null}
      <button type="submit" disabled={busy} style={{ minHeight: 48, border: 0, borderRadius: 10, background: "#5b2a86", color: "#fff", fontWeight: 700, fontSize: 16, cursor: "pointer" }}>{busy ? "Un instant…" : "Enregistrer et entrer"}</button>
    </form>
  );
}
