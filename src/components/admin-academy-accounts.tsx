"use client";

import { Check, Copy, ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { ACCOUNT_GROUPS, platformLogoUrl, type AcademyAccount, type AccountGroup } from "@/lib/academy-accounts";

const blank = (): AcademyAccount => ({ id: "", group: "autre", service: "", usage: "", url: "", handle: "", ids: "", note: "" });

/** Logo de la plateforme (icône de son site), l'initiale du service si l'image ne vient pas. */
function PlatformLogo({ account }: { account: AcademyAccount }) {
  const [failed, setFailed] = useState(false);
  const src = platformLogoUrl(account.url);
  return (
    <span aria-hidden style={{ flex: "0 0 auto", width: 44, height: 44, borderRadius: 12, display: "grid", placeItems: "center", background: "var(--adm-surface-2, var(--adm-bg))", border: "1px solid var(--adm-border)", color: "var(--adm-text-2)", fontWeight: 600, fontSize: "1.05rem" }}>
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" width={28} height={28} style={{ borderRadius: 6 }} onError={() => setFailed(true)} />
      ) : (
        account.service.charAt(0).toUpperCase()
      )}
    </span>
  );
}

/** Liste des comptes de l'académie, rangés par famille ; chaque fiche se corrige sur place. */
export function AcademyAccounts({ initial }: { initial: AcademyAccount[] }) {
  const [accounts, setAccounts] = useState(initial);
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState<AcademyAccount>(blank());
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (next: AcademyAccount[]) => {
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/admin/comptes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accounts: next }) }).catch(() => null);
    const json = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    if (!res?.ok) return setMsg({ ok: false, text: json?.error ?? "Pas enregistré. Réessaie." });
    setAccounts(json.accounts);
    setEditing(null);
    setMsg({ ok: true, text: "Enregistré." });
  };

  const startEdit = (i: number) => {
    setDraft(i === -1 ? blank() : { ...accounts[i] });
    setEditing(i);
    setMsg(null);
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.service.trim()) return setMsg({ ok: false, text: "Donne au moins le nom du service." });
    const next = editing === -1 ? [...accounts, draft] : accounts.map((a, i) => (i === editing ? draft : a));
    void save(next);
  };
  const remove = (i: number) => {
    if (!window.confirm(`Retirer « ${accounts[i].service} » de la liste ? (Le compte lui-même n'est pas touché.)`)) return;
    void save(accounts.filter((_, j) => j !== i));
  };
  const copy = async (text: string, key: string) => {
    await navigator.clipboard.writeText(text).catch(() => null);
    setCopied(key);
    setTimeout(() => setCopied(null), 1500);
  };

  const field = (label: string, key: keyof AcademyAccount, multiline = false, help?: string) => (
    <label style={{ display: "grid", gap: 4, fontSize: "0.85rem", color: "var(--adm-text-2)" }}>
      {label}
      {multiline ? (
        <textarea className="admin-input" rows={3} value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
      ) : (
        <input className="admin-input" value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
      )}
      {help ? <span style={{ fontSize: "0.78rem", color: "var(--adm-text-3)" }}>{help}</span> : null}
    </label>
  );

  const form = (
    <form onSubmit={submit} style={{ display: "grid", gap: 12, padding: "16px 20px", borderTop: "1px solid var(--adm-border)" }}>
      <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
        {field("Service", "service")}
        <label style={{ display: "grid", gap: 4, fontSize: "0.85rem", color: "var(--adm-text-2)" }}>
          Famille
          <select className="admin-input" value={draft.group} onChange={(e) => setDraft({ ...draft, group: e.target.value as AccountGroup })}>
            {ACCOUNT_GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
          </select>
        </label>
        {field("Lien", "url")}
        {field("Identifiant (@, courriel de connexion)", "handle")}
      </div>
      {field("À quoi il sert", "usage")}
      {field("Numéros (un par ligne)", "ids", true)}
      {field("Note", "note", true, "Jamais de mot de passe ici : il serait effacé. Garde-les dans ton gestionnaire de mots de passe.")}
      <div style={{ display: "flex", gap: 8 }}>
        <button type="submit" className="admin-btn-primary" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer"}</button>
        <button type="button" className="admin-btn-ghost" onClick={() => setEditing(null)}>Annuler</button>
      </div>
    </form>
  );

  return (
    <div style={{ display: "grid", gap: 24 }}>
      {msg ? <p style={{ margin: 0, color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)", fontSize: "0.9rem" }}>{msg.text}</p> : null}
      {ACCOUNT_GROUPS.map((g) => {
        const rows = accounts.map((a, i) => ({ a, i })).filter(({ a }) => a.group === g.id);
        if (!rows.length) return null;
        return (
          <section key={g.id} style={{ display: "grid", gap: 8 }}>
            <h2 style={{ margin: 0, fontSize: "1rem", fontWeight: 600, color: "var(--adm-text)" }}>{g.label}</h2>
            <div className="mda-card-flush">
              {rows.map(({ a, i }, k) => (
                <div key={a.id || i} style={{ borderTop: k ? "1px solid var(--adm-border)" : undefined }}>
                  <div style={{ display: "flex", gap: 12, padding: "14px 20px", alignItems: "flex-start" }}>
                    <PlatformLogo account={a} />
                    <div style={{ flex: 1, minWidth: 0, display: "grid", gap: 4 }}>
                      <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
                        <strong style={{ color: "var(--adm-text)" }}>{a.service}</strong>
                        {a.handle ? <span style={{ color: "var(--adm-text-2)", fontSize: "0.88rem" }}>{a.handle}</span> : null}
                      </div>
                      {a.usage ? <p style={{ margin: 0, color: "var(--adm-text-2)", fontSize: "0.88rem" }}>{a.usage}</p> : null}
                      {a.url ? (
                        <a href={a.url} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", gap: 4, alignItems: "center", fontSize: "0.85rem", color: "var(--adm-accent)", wordBreak: "break-all" }}>
                          {a.url} <ExternalLink size={13} aria-hidden />
                        </a>
                      ) : null}
                      {a.ids ? (
                        <div style={{ display: "grid", gap: 2 }}>
                          {a.ids.split("\n").filter(Boolean).map((line, j) => {
                            const key = `${a.id}-${j}`;
                            const value = line.includes(" : ") ? line.split(" : ").slice(1).join(" : ") : line;
                            return (
                              <button key={key} type="button" onClick={() => copy(value, key)} title="Copier"
                                style={{ display: "inline-flex", gap: 6, alignItems: "center", background: "none", border: 0, padding: 0, cursor: "pointer", fontSize: "0.82rem", color: "var(--adm-text-2)", fontVariantNumeric: "tabular-nums", textAlign: "left" }}>
                                <span>{line}</span>
                                {copied === key ? <Check size={13} aria-label="Copié" /> : <Copy size={13} aria-hidden />}
                              </button>
                            );
                          })}
                        </div>
                      ) : null}
                      {a.note ? <p style={{ margin: 0, color: "var(--adm-text-3)", fontSize: "0.8rem", whiteSpace: "pre-line" }}>{a.note}</p> : null}
                    </div>
                    <div style={{ display: "flex", gap: 4 }}>
                      <button type="button" className="admin-btn-ghost" onClick={() => startEdit(i)} aria-label={`Modifier ${a.service}`}><Pencil size={15} /></button>
                      <button type="button" className="admin-btn-ghost" onClick={() => remove(i)} aria-label={`Retirer ${a.service}`}><Trash2 size={15} /></button>
                    </div>
                  </div>
                  {editing === i ? form : null}
                </div>
              ))}
            </div>
          </section>
        );
      })}
      <div className="mda-card-flush">
        {editing === -1 ? form : (
          <button type="button" className="admin-btn-ghost" style={{ margin: "12px 20px", display: "inline-flex", gap: 6, alignItems: "center" }} onClick={() => startEdit(-1)}>
            <Plus size={15} /> Ajouter un compte
          </button>
        )}
      </div>
    </div>
  );
}
