"use client";

import { Check, ExternalLink, PencilLine } from "lucide-react";
import { useState } from "react";

import { FAMILY_PAGES, type PageCheck, type ValidationState } from "@/lib/family-validation";

/** JP passe chaque page de l'espace client : il l'ouvre, la valide, ou écrit ce qui est à corriger. */
export function FamilyValidation({ initial, accounts, demoId }: { initial: Record<string, PageCheck>; accounts: { userId: string; name: string }[]; demoId: string | null }) {
  const [checks, setChecks] = useState(initial);
  const [account, setAccount] = useState(demoId ?? accounts[0]?.userId ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const save = async (page: string, state: ValidationState, note: string) => {
    setBusy(page);
    setError(null);
    const res = await fetch("/api/admin/apercu/validation", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ page, state, note }) }).catch(() => null);
    setBusy(null);
    if (!res?.ok) return setError("Pas enregistré. Réessaie.");
    setChecks((c) => ({ ...c, [page]: { state, note, at: new Date().toISOString() } }));
  };
  const done = FAMILY_PAGES.filter((p) => checks[p.key].state === "valide").length;
  const fix = FAMILY_PAGES.filter((p) => checks[p.key].state === "corriger").length;
  return (
    <>
      <header>
        <p className="mda-eyebrow">Espace client</p>
        <h1 className="mda-h1">{done} page{done > 1 ? "s" : ""} validée{done > 1 ? "s" : ""} sur {FAMILY_PAGES.length}</h1>
        <p className="mda-lead">Ouvre chaque page comme une famille la voit, puis valide-la ou écris ce qui est à corriger.{fix ? ` ${fix} à corriger.` : ""} Personne n&apos;est invité tant que tout n&apos;est pas validé.</p>
      </header>
      <section className="mda-card">
        <label style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 6, fontSize: "0.875rem", color: "var(--adm-text-2)" }}>
          Voir les pages comme
          <select className="admin-input" value={account} onChange={(e) => setAccount(e.target.value)} style={{ minHeight: 44, width: "100%", minWidth: 0 }}>
            {demoId ? <option value={demoId}>Compte de démonstration (Léa)</option> : null}
            {accounts.filter((a) => a.userId !== demoId).map((a) => <option key={a.userId} value={a.userId}>{a.name}</option>)}
          </select>
        </label>
        <p className="mda-sub" style={{ margin: "8px 0 0" }}>Avec une vraie famille, regarde seulement : ce que tu touches compte comme si elle l&apos;avait fait.</p>
      </section>
      {error ? <p role="alert" style={{ margin: 0, color: "var(--adm-bad)" }}>{error}</p> : null}
      <section className="mda-card-flush">
        <ul className="mda-tasks">
          {FAMILY_PAGES.map((p) => {
            const c = checks[p.key];
            return (
              <li key={p.key} className="mda-task" style={{ display: "grid", gap: 10 }}>
                <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                  <div className="mda-task-body" style={{ flex: "1 1 240px" }}>
                    <p className="mda-task-title" style={{ fontWeight: 600 }}>{p.label}</p>
                    <div className="mda-task-meta"><span>{p.what}</span></div>
                  </div>
                  <span className="mda-pill" data-tone={c.state === "valide" ? "good" : c.state === "corriger" ? "warn" : undefined}>{c.state === "valide" ? "Validée" : c.state === "corriger" ? "À corriger" : "À voir"}</span>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <a href={"own" in p ? "/compte" : `/api/admin/apercu/famille/${account}?page=${encodeURIComponent(p.path)}`} target="_blank" rel="noopener" className="admin-btn-ghost" style={{ textDecoration: "none", minHeight: 44, display: "inline-flex", alignItems: "center", gap: 6 }}><ExternalLink size={15} aria-hidden /> Ouvrir</a>
                  <button type="button" className={c.state === "valide" ? "admin-btn-ghost" : "admin-btn-primary"} disabled={busy === p.key} onClick={() => save(p.key, c.state === "valide" ? "a-voir" : "valide", c.note)} style={{ minHeight: 44, display: "inline-flex", alignItems: "center", gap: 6 }}><Check size={15} aria-hidden /> {c.state === "valide" ? "Annuler la validation" : "Valider"}</button>
                </div>
                <form
                  style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const note = String(new FormData(e.currentTarget).get("note") ?? "").trim();
                    void save(p.key, note ? "corriger" : "a-voir", note);
                  }}
                >
                  <input name="note" className="admin-input" defaultValue={c.note} placeholder="Ce qui est à corriger ou à ajouter" aria-label={`À corriger : ${p.label}`} style={{ flex: "1 1 220px", minHeight: 44 }} />
                  <button className="admin-btn-ghost" disabled={busy === p.key} style={{ minHeight: 44, display: "inline-flex", alignItems: "center", gap: 6 }}><PencilLine size={15} aria-hidden /> Noter</button>
                </form>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
