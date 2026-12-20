"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { MANUAL_METHOD_LABEL, MANUAL_PAYMENT_METHODS, type ManualPaymentMethod } from "@/lib/manual-registration";

/** « Inscrire à la main » : un parent a payé hors ligne (comptant, virement…). La fiche est créée « Payée », sans courriel. */
export function ManualRegistrationForm({ slug, priceCents, eligibleYears, remaining }: { slug: string; priceCents: number; eligibleYears: number[]; remaining: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [f, setF] = useState({ playerFirstName: "", playerLastName: "", birthYear: "", parentName: "", parentEmail: "", parentPhone: "", city: "", amount: (priceCents / 100).toFixed(2), method: "comptant" as ManualPaymentMethod, note: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const amountCents = Math.round(Number(f.amount.replace(",", ".")) * 100);
    const res = await fetch(`/api/admin/session-programs/${slug}/registrations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...f, amountCents })
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    if (!res.ok) return setMsg({ ok: false, text: data.error ?? "L'inscription n'a pas été enregistrée." });
    setMsg({ ok: true, text: `${f.playerFirstName} ${f.playerLastName} est inscrit et marqué payé. Aucun courriel n'est parti.` });
    setF({ ...f, playerFirstName: "", playerLastName: "", birthYear: "", note: "" });
    router.refresh();
  };

  const input = { width: "100%", padding: "0.45rem 0.55rem", borderRadius: "8px", border: "1px solid var(--adm-border)", background: "var(--adm-surface)", color: "var(--adm-text)", fontSize: "0.8rem" } as const;
  const label = { display: "grid", gap: "0.25rem", fontSize: "0.72rem", color: "var(--adm-text-2)" } as const;

  return (
    <div style={{ background: "var(--adm-surface)", border: "1px solid var(--adm-border)", borderRadius: "12px", padding: "1rem", marginBottom: "1.4rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
        <div>
          <p style={{ fontWeight: 700, color: "var(--adm-text)", margin: 0, fontSize: "0.85rem" }}>Inscrire à la main (payé comptant)</p>
          <p style={{ fontSize: "0.72rem", color: "var(--adm-text-3)", margin: "0.2rem 0 0" }}>Pour un parent qui a payé hors ligne. La fiche est créée « Payée » et aucun courriel ne part.</p>
        </div>
        <button type="button" className="admin-btn-ghost" onClick={() => setOpen(!open)} disabled={remaining <= 0}>{remaining <= 0 ? "Groupe complet" : open ? "Fermer" : "Inscrire un joueur"}</button>
      </div>
      {open && (
        <form onSubmit={submit} style={{ display: "grid", gap: "0.6rem", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", marginTop: "0.9rem" }}>
          <label style={label}>Prénom du joueur<input style={input} required value={f.playerFirstName} onChange={set("playerFirstName")} /></label>
          <label style={label}>Nom du joueur<input style={input} required value={f.playerLastName} onChange={set("playerLastName")} /></label>
          <label style={label}>Année de naissance
            <select style={input} value={f.birthYear} onChange={set("birthYear")}>
              <option value="">Pas connue</option>
              {(eligibleYears.length ? eligibleYears : Array.from({ length: 12 }, (_, i) => new Date().getFullYear() - 4 - i)).map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </label>
          <label style={label}>Nom du parent<input style={input} required value={f.parentName} onChange={set("parentName")} /></label>
          <label style={label}>Courriel du parent<input style={input} type="email" required value={f.parentEmail} onChange={set("parentEmail")} /></label>
          <label style={label}>Téléphone du parent<input style={input} value={f.parentPhone} onChange={set("parentPhone")} /></label>
          <label style={label}>Ville<input style={input} value={f.city} onChange={set("city")} /></label>
          <label style={label}>Montant reçu ($)<input style={input} inputMode="decimal" required value={f.amount} onChange={set("amount")} /></label>
          <label style={label}>Payé
            <select style={input} value={f.method} onChange={set("method")}>
              {MANUAL_PAYMENT_METHODS.map((m) => <option key={m} value={m}>{MANUAL_METHOD_LABEL[m]}</option>)}
            </select>
          </label>
          <label style={{ ...label, gridColumn: "1 / -1" }}>Note (facultatif)<input style={input} value={f.note} onChange={set("note")} placeholder="Ex. : frère de …, reçu de la main de …" /></label>
          <div style={{ gridColumn: "1 / -1", display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap" }}>
            <button type="submit" className="admin-btn-primary" disabled={busy}>{busy ? "Enregistrement…" : "Inscrire et marquer payé"}</button>
            {msg && <span style={{ fontSize: "0.75rem", color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>{msg.text}</span>}
          </div>
        </form>
      )}
      {!open && msg && <p style={{ fontSize: "0.75rem", color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)", margin: "0.6rem 0 0" }}>{msg.text}</p>}
    </div>
  );
}
