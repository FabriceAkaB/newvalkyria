"use client";

import { Check, Copy, Eye, EyeOff, ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import type { VaultRow } from "@/lib/password-vault";

interface Draft {
  id: string;
  service: string;
  url: string;
  login: string;
  password: string;
  note: string;
}

const blank = (): Draft => ({ id: "", service: "", url: "", login: "", password: "", note: "" });

async function call(body: object): Promise<{ entries?: VaultRow[]; password?: string; error?: string } | null> {
  const res = await fetch("/api/admin/coffre", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (!res) return { error: "Pas de réseau." };
  const json = await res.json().catch(() => null);
  return res.ok ? json : { error: json?.error ?? "Erreur" };
}

/** Coffre des mots de passe de JP : la liste sans les mots de passe ; « Afficher » ou « Copier » va le chercher
 *  au serveur (noté au journal) et le cache de nouveau après 20 secondes. */
export function PasswordVault({ initial }: { initial: VaultRow[] }) {
  const [rows, setRows] = useState(initial);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [shown, setShown] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const fetchPassword = async (id: string) => {
    if (shown[id]) return shown[id];
    const r = await call({ action: "reveal", id });
    if (!r?.password && r?.password !== "") {
      setMsg({ ok: false, text: r?.error ?? "Impossible de lire ce mot de passe." });
      return null;
    }
    return r.password;
  };

  const reveal = async (id: string) => {
    if (shown[id]) {
      setShown(({ [id]: _drop, ...rest }) => rest);
      return;
    }
    const p = await fetchPassword(id);
    if (p == null) return;
    setShown((s) => ({ ...s, [id]: p }));
    setTimeout(() => setShown(({ [id]: _drop, ...rest }) => rest), 20000);
  };

  const copy = async (key: string, text: string | null) => {
    if (text == null) return;
    await navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 1800);
  };

  const save = async () => {
    if (!draft) return;
    setBusy(true);
    const r = await call({ action: "save", entry: draft });
    setBusy(false);
    if (r?.entries) {
      setRows(r.entries);
      setDraft(null);
      setShown({});
      setMsg({ ok: true, text: "Enregistré, chiffré." });
    } else setMsg({ ok: false, text: r?.error ?? "Erreur" });
  };

  const remove = async (row: VaultRow) => {
    if (!window.confirm(`Retirer « ${row.service} » du coffre ? Le mot de passe sera effacé pour de bon.`)) return;
    const r = await call({ action: "delete", id: row.id });
    if (r?.entries) setRows(r.entries);
  };

  const field = (k: keyof Draft, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label style={{ display: "grid", gap: 4, fontSize: 13, color: "var(--adm-text-2)" }}>
      {label}
      <input className="admin-input" value={draft?.[k] ?? ""} onChange={(e) => setDraft((d) => (d ? { ...d, [k]: e.target.value } : d))} {...props} />
    </label>
  );

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <span style={{ fontSize: 13, color: "var(--adm-text-3)" }}>
          {rows.length} compte{rows.length > 1 ? "s" : ""}
        </span>
        <button type="button" className="admin-btn-primary" style={{ display: "inline-flex", alignItems: "center", gap: 6, minHeight: 44 }} onClick={() => setDraft(blank())}>
          <Plus size={16} aria-hidden /> Ajouter un compte
        </button>
      </div>

      {msg ? <p style={{ margin: 0, fontSize: 14, color: msg.ok ? "var(--adm-good)" : "var(--adm-bad, #d9534f)" }}>{msg.text}</p> : null}

      {draft ? (
        <div className="mda-card" style={{ display: "grid", gap: 12 }}>
          <strong style={{ color: "var(--adm-text)" }}>{draft.id ? "Modifier le compte" : "Nouveau compte"}</strong>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: 12 }}>
            {field("service", "Service (ex. Instagram)", { autoComplete: "off" })}
            {field("url", "Adresse de connexion", { autoComplete: "off", placeholder: "instagram.com" })}
            {field("login", "Courriel ou identifiant", { autoComplete: "off" })}
            {field("password", draft.id ? "Nouveau mot de passe (vide = garder l'ancien)" : "Mot de passe", { type: "password", autoComplete: "new-password" })}
          </div>
          <label style={{ display: "grid", gap: 4, fontSize: 13, color: "var(--adm-text-2)" }}>
            Note (questions de sécurité, double authentification, qui a accès…)
            <textarea className="admin-input" rows={3} value={draft.note} onChange={(e) => setDraft((d) => (d ? { ...d, note: e.target.value } : d))} />
          </label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="admin-btn-primary" disabled={busy || !draft.service.trim()} onClick={save} style={{ minHeight: 44 }}>
              {busy ? "Enregistrement…" : "Enregistrer"}
            </button>
            <button type="button" className="admin-btn-ghost" onClick={() => setDraft(null)} style={{ minHeight: 44 }}>
              Annuler
            </button>
          </div>
        </div>
      ) : null}

      {rows.length === 0 && !draft ? (
        <div className="mda-card" style={{ fontSize: 14, color: "var(--adm-text-2)" }}>
          Le coffre est vide. « Ajouter un compte » pour y ranger ton premier mot de passe.
        </div>
      ) : null}

      <div style={{ display: "grid", gap: 10 }}>
        {rows.map((r) => (
          <article key={r.id} className="mda-card" style={{ display: "grid", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <strong style={{ fontSize: 15, color: "var(--adm-text)" }}>{r.service}</strong>
              <div style={{ display: "flex", gap: 6 }}>
                {r.url ? (
                  <a href={r.url} target="_blank" rel="noreferrer" className="admin-btn-ghost" aria-label={`Ouvrir ${r.service}`} style={{ minHeight: 36, display: "inline-flex", alignItems: "center", padding: "6px 10px" }}>
                    <ExternalLink size={15} aria-hidden />
                  </a>
                ) : null}
                <button type="button" className="admin-btn-ghost" aria-label="Modifier" style={{ minHeight: 36, padding: "6px 10px" }} onClick={() => setDraft({ id: r.id, service: r.service, url: r.url, login: r.login, password: "", note: r.note })}>
                  <Pencil size={15} aria-hidden />
                </button>
                <button type="button" className="admin-btn-ghost" aria-label="Retirer" style={{ minHeight: 36, padding: "6px 10px" }} onClick={() => remove(r)}>
                  <Trash2 size={15} aria-hidden />
                </button>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                <span style={{ fontSize: 13, color: "var(--adm-text-3)", flex: "0 0 auto" }}>Identifiant</span>
                <span style={{ fontSize: 14, color: "var(--adm-text)", overflowWrap: "anywhere" }}>{r.login || "—"}</span>
                {r.login ? (
                  <button type="button" className="admin-btn-ghost" aria-label="Copier l'identifiant" style={{ minHeight: 32, padding: "4px 8px" }} onClick={() => copy(`l-${r.id}`, r.login)}>
                    {copied === `l-${r.id}` ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
                  </button>
                ) : null}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                <span style={{ fontSize: 13, color: "var(--adm-text-3)", flex: "0 0 auto" }}>Mot de passe</span>
                <span style={{ fontSize: 14, color: "var(--adm-text)", fontFamily: shown[r.id] ? "ui-monospace, monospace" : undefined, overflowWrap: "anywhere" }}>
                  {!r.hasPassword ? "—" : shown[r.id] ?? "••••••••••"}
                </span>
                {r.hasPassword ? (
                  <>
                    <button type="button" className="admin-btn-ghost" aria-label={shown[r.id] ? "Cacher" : "Afficher"} style={{ minHeight: 32, padding: "4px 8px" }} onClick={() => reveal(r.id)}>
                      {shown[r.id] ? <EyeOff size={14} aria-hidden /> : <Eye size={14} aria-hidden />}
                    </button>
                    <button type="button" className="admin-btn-ghost" aria-label="Copier le mot de passe" style={{ minHeight: 32, padding: "4px 8px" }} onClick={async () => copy(`p-${r.id}`, await fetchPassword(r.id))}>
                      {copied === `p-${r.id}` ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
                    </button>
                  </>
                ) : null}
              </div>
            </div>
            {r.note ? <p style={{ margin: 0, fontSize: 13, color: "var(--adm-text-2)", whiteSpace: "pre-line" }}>{r.note}</p> : null}
          </article>
        ))}
      </div>
    </div>
  );
}
