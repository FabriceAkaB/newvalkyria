"use client";

import { BookOpen, Check, ChevronDown, Pause, Play, RotateCcw, Send, ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Pill } from "@/components/mandalart/ui";
import type { KnowledgeSection } from "@/lib/academy-knowledge";
import { CATEGORY_LABEL, SENDER_LABEL, STATUS_LABEL, THEME_LABEL, type AgentSettings, type KnowledgeEntry } from "@/lib/inbox-agent";
import type { InboxRow } from "@/lib/inbox-agent-repo";

/** Écran de l'agent des courriels (Communications › Courriels à répondre). Brouillons à approuver d'un clic, courriels
 *  qui attendent JP, réponses parties, courriels lus, base de connaissances et interrupteurs (JP seulement). */

async function post(body: Record<string, unknown>): Promise<{ ok: boolean; error?: string; report?: unknown }> {
  const res = await fetch("/api/admin/courriels", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (!res) return { ok: false, error: "Pas de réseau : réessayez." };
  const json = await res.json().catch(() => ({}));
  return res.ok ? { ok: true, ...json } : { ok: false, error: json.error ?? "Erreur" };
}

const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("fr-CA", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Toronto" }) : "—");

const TONE: Record<string, "good" | "warn" | "bad" | "info" | "accent" | undefined> = { attend_jp: "bad", a_approuver: "warn", pret: "accent", envoye: "good", a_rediger: "info", nouveau: "info", erreur: "bad" };

function MessageCard({ row, isAdmin, open }: { row: InboxRow; isAdmin: boolean; open: boolean }) {
  const router = useRouter();
  const [body, setBody] = useState(row.draft_body ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const canSend = ["a_approuver", "attend_jp", "pret"].includes(row.status) && (row.route !== "jp" || isAdmin);
  const act = async (action: string, extra: Record<string, unknown> = {}) => {
    if (action === "approve" && !window.confirm(`Envoyer cette réponse à ${row.from_email} ?`)) return;
    setBusy(action);
    setError(null);
    const r = await post({ action, id: row.id, ...extra });
    setBusy(null);
    if (!r.ok) return setError(r.error ?? "Erreur");
    setDone(action === "approve" ? "Envoyé dans le fil." : action === "dismiss" ? "Retiré de la file." : "Nouveau brouillon demandé.");
    router.refresh();
  };
  const check = row.draft_check;
  return (
    <details className="mda-card" open={open} style={{ padding: 0 }}>
      <summary style={{ listStyle: "none", cursor: "pointer", padding: "14px 16px", display: "flex", gap: 12, alignItems: "flex-start", justifyContent: "space-between" }}>
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: 0, fontWeight: 600, color: "var(--adm-text)" }}>
            {row.from_name || row.from_email} <span style={{ fontWeight: 400, color: "var(--adm-text-3)" }}>· {SENDER_LABEL[row.sender_kind]}</span>
          </p>
          <p style={{ margin: "2px 0 0", color: "var(--adm-text-2)", fontSize: "0.9rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.subject || "(sans sujet)"}</p>
          <p style={{ margin: "2px 0 0", color: "var(--adm-text-3)", fontSize: "0.8rem" }}>Reçu {when(row.received_at)}{row.sent_at ? ` · répondu ${when(row.sent_at)} par ${row.sent_by}` : ""}</p>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end", flexShrink: 0 }}>
          {row.theme ? <Pill>{THEME_LABEL[row.theme]}</Pill> : null}
          {row.category && row.category !== "information" ? <Pill tone={row.route === "jp" ? "bad" : undefined}>{CATEGORY_LABEL[row.category]}</Pill> : null}
          <Pill tone={TONE[row.status]}>{STATUS_LABEL[row.status]}</Pill>
          <ChevronDown size={16} aria-hidden style={{ color: "var(--adm-text-3)", marginTop: 2 }} />
        </div>
      </summary>
      <div style={{ padding: "0 16px 16px", display: "grid", gap: 12 }}>
        {row.reason ? (
          <p style={{ margin: 0, fontSize: "0.85rem", color: row.route === "jp" ? "var(--adm-bad)" : "var(--adm-text-2)", display: "flex", gap: 6 }}>
            {row.route === "jp" ? <ShieldAlert size={16} aria-hidden style={{ flexShrink: 0, marginTop: 1 }} /> : null}
            {row.reason}
          </p>
        ) : null}
        {row.sender?.lines?.length ? (
          <details>
            <summary style={{ cursor: "pointer", fontSize: "0.85rem", color: "var(--adm-text-2)" }}>Ce que l&apos;agent sait de {row.sender.label.toLowerCase().startsWith("famille") ? "cette famille" : "cette personne"}</summary>
            <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: "0.82rem", color: "var(--adm-text-2)" }}>
              {row.sender.lines.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </details>
        ) : null}
        <div>
          <p className="mda-label" style={{ margin: "0 0 4px" }}>Leur message</p>
          <div style={{ whiteSpace: "pre-wrap", fontSize: "0.9rem", color: "var(--adm-text)", background: "var(--adm-surface-2)", border: "1px solid var(--adm-border)", borderRadius: 8, padding: "10px 12px", maxHeight: 260, overflow: "auto" }}>{row.body_text?.trim() || "(vide)"}</div>
        </div>
        {row.status === "envoye" || row.draft_body || canSend ? (
          <div>
            <p className="mda-label" style={{ margin: "0 0 4px" }}>{row.status === "envoye" ? "Réponse envoyée" : `Réponse proposée${row.drafted_by ? ` (${row.drafted_by})` : ""}`}</p>
            {row.status === "envoye" ? (
              <div style={{ whiteSpace: "pre-wrap", fontSize: "0.9rem", color: "var(--adm-text)", border: "1px solid var(--adm-border)", borderRadius: 8, padding: "10px 12px" }}>{row.draft_body}</div>
            ) : (
              <textarea className="admin-input" value={body} onChange={(e) => setBody(e.target.value)} rows={Math.min(16, Math.max(6, body.split("\n").length + 1))} style={{ width: "100%", fontFamily: "inherit", fontSize: "0.9rem", lineHeight: 1.5 }} aria-label="Réponse proposée" placeholder="Écrire la réponse ici…" />
            )}
          </div>
        ) : null}
        {check ? (
          <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--adm-text-3)" }}>
            Relecture : {check.answersQuestion ? "répond à la question" : "ne répond pas vraiment"} · {check.allFactsSupported ? "chaque fait vient de la base" : `fait non vérifié${check.unsupported.length ? ` (${check.unsupported.join(" ; ")})` : ""}`}
            {check.guard.length ? ` · garde : ${check.guard.join(" ")}` : ""}
            {check.notes ? ` · ${check.notes}` : ""}
          </p>
        ) : null}
        {row.error ? <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--adm-bad)" }}>{row.error}</p> : null}
        {done ? <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--adm-good)" }}>{done}</p> : null}
        {error ? <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--adm-bad)" }}>{error}</p> : null}
        {row.status !== "envoye" && !done ? (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {canSend ? (
              <button type="button" className="admin-btn-primary" disabled={!!busy || body.trim().length < 20} onClick={() => act("approve", { body })} style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                <Send size={15} aria-hidden /> {busy === "approve" ? "Envoi…" : "Approuver et envoyer"}
              </button>
            ) : row.route === "jp" && ["attend_jp", "a_approuver"].includes(row.status) ? (
              <span style={{ fontSize: "0.85rem", color: "var(--adm-text-3)" }}>Argent, plainte, santé ou sécurité : JP envoie lui-même.</span>
            ) : null}
            {["a_approuver", "attend_jp", "pret", "a_rediger", "nouveau", "erreur"].includes(row.status) ? (
              <button type="button" className="admin-btn-ghost" disabled={!!busy} onClick={() => act("dismiss")} style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                <Check size={15} aria-hidden /> Rien à répondre
              </button>
            ) : null}
            <button type="button" className="admin-btn-ghost" disabled={!!busy} onClick={() => act("redraft")} style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
              <RotateCcw size={15} aria-hidden /> {busy === "redraft" ? "…" : ["ignore", "sans_reponse"].includes(row.status) ? "Préparer une réponse" : "Rédiger de nouveau"}
            </button>
          </div>
        ) : null}
      </div>
    </details>
  );
}

function Switch({ on, label, disabled, onFlip }: { on: boolean; label: string; disabled?: boolean; onFlip: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onFlip} style={{ position: "relative", width: 46, height: 26, borderRadius: 999, border: "1px solid var(--adm-border)", background: on ? "var(--adm-accent)" : "var(--adm-surface-3)", cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.6 : 1, padding: 0, flexShrink: 0 }}>
      <span aria-hidden style={{ position: "absolute", top: 2, left: on ? 22 : 2, width: 20, height: 20, borderRadius: 999, background: "var(--adm-surface)", boxShadow: "0 1px 2px rgba(0,0,0,0.25)", transition: "left 0.15s" }} />
    </button>
  );
}

export function InboxAgentSettings({ settings, isAdmin, ai, lastRun }: { settings: AgentSettings; isAdmin: boolean; ai: boolean; lastRun: { ran_at: string; ok: boolean } | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const flip = async (patch: { autoSend?: boolean; paused?: boolean }) => {
    if (patch.autoSend && !window.confirm("Allumer l'envoi automatique ? Les réponses vérifiées aux familles, éducateurs et prospects partiront seules, 2 minutes après leur message, de 8 h à 20 h. Les partenaires, la sécurité, les annulations et les remboursements restent toujours pour vous.")) return;
    setBusy(true);
    const r = await post({ action: "settings", ...patch });
    setBusy(false);
    setMsg(r.ok ? null : r.error ?? "Erreur");
    router.refresh();
  };
  const runNow = async () => {
    setBusy(true);
    setMsg("Lecture de la boîte…");
    const r = await post({ action: "run" });
    setBusy(false);
    setMsg(r.ok ? "Boîte relue." : r.error ?? "Erreur");
    router.refresh();
  };
  return (
    <section className="mda-card" style={{ display: "grid", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <div>
          <p style={{ margin: 0, fontWeight: 600, color: "var(--adm-text)" }}>Envoi automatique des réponses</p>
          <p style={{ margin: "2px 0 0", color: "var(--adm-text-3)", fontSize: "0.85rem" }}>
            {settings.autoSend ? `Allumé${settings.autoSendSince ? ` depuis le ${when(settings.autoSendSince)}` : ""} : les réponses vérifiées aux familles, éducateurs et prospects partent seules, 2 minutes après leur message (tout de suite si la conversation est en cours), de 8 h à 20 h. Partenaires : votre clic.` : "Éteint (mode assistant) : chaque réponse attend votre clic."}
          </p>
        </div>
        <Switch on={settings.autoSend} label="Envoi automatique" disabled={busy || !isAdmin} onFlip={() => flip({ autoSend: !settings.autoSend })} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <div>
          <p style={{ margin: 0, fontWeight: 600, color: "var(--adm-text)" }}>Lecture de la boîte toutes les 2 minutes</p>
          <p style={{ margin: "2px 0 0", color: "var(--adm-text-3)", fontSize: "0.85rem" }}>
            {settings.paused ? "Arrêtée : la boîte n'est plus lue." : `En marche${lastRun ? ` · dernier passage ${when(lastRun.ran_at)}${lastRun.ok ? "" : " (refusé)"}` : ""}.`} Rédaction : {ai ? "Claude (clé dans Vercel), dès que le courriel arrive." : "la tâche programmée de l'app Claude sur le Mac, chaque heure : pour répondre en 2 minutes, il faut la clé ANTHROPIC_API_KEY dans Vercel."}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {isAdmin ? (
            <button type="button" className="admin-btn-ghost" disabled={busy || settings.paused} onClick={runNow}>
              Lire maintenant
            </button>
          ) : null}
          <button type="button" className="admin-btn-ghost" disabled={busy || !isAdmin} onClick={() => flip({ paused: !settings.paused })} style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
            {settings.paused ? <Play size={15} aria-hidden /> : <Pause size={15} aria-hidden />} {settings.paused ? "Reprendre" : "Arrêter"}
          </button>
        </div>
      </div>
      {msg ? <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--adm-text-2)" }}>{msg}</p> : null}
      {!isAdmin ? <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--adm-text-3)" }}>Seul JP change ces interrupteurs.</p> : null}
    </section>
  );
}

export function InboxList({ rows, isAdmin, openFirst }: { rows: InboxRow[]; isAdmin: boolean; openFirst?: boolean }) {
  return (
    <div style={{ display: "grid", gap: 10 }}>
      {rows.map((r, i) => (
        <MessageCard key={r.id} row={r} isAdmin={isAdmin} open={!!openFirst && i < 3} />
      ))}
    </div>
  );
}

export function KnowledgeBase({ sections, entries }: { sections: KnowledgeSection[]; entries: KnowledgeEntry[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<{ entryId: string | null; title: string; answer: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    if (!editing) return;
    setBusy(true);
    const r = await post({ action: "knowledge-save", ...editing });
    setBusy(false);
    if (!r.ok) return setError(r.error ?? "Erreur");
    setEditing(null);
    setError(null);
    router.refresh();
  };
  const remove = async (entryId: string) => {
    if (!window.confirm("Retirer cette réponse de la base ?")) return;
    await post({ action: "knowledge-delete", entryId });
    router.refresh();
  };
  return (
    <section id="base" style={{ display: "grid", gap: 10 }}>
      <h2 className="mda-h2" style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <BookOpen size={18} aria-hidden /> Base de connaissances de l&apos;agent
      </h2>
      <p className="mda-lead" style={{ margin: 0 }}>
        L&apos;agent ne répond qu&apos;avec ce qui est ici. Les sections du site se mettent à jour toutes seules ; ajoutez ce que le site ne sait pas (politique d&apos;annulation, quoi apporter, stationnement, règles d&apos;un gymnase…).
      </p>
      <div className="mda-card" style={{ display: "grid", gap: 10 }}>
        <p style={{ margin: 0, fontWeight: 600, color: "var(--adm-text)" }}>Vos réponses ({entries.length})</p>
        {entries.map((e) => (
          <div key={e.id} style={{ borderTop: "1px solid var(--adm-border)", paddingTop: 8 }}>
            <p style={{ margin: 0, fontWeight: 600, color: "var(--adm-text)", fontSize: "0.9rem" }}>{e.title}</p>
            <p style={{ margin: "2px 0 6px", whiteSpace: "pre-wrap", color: "var(--adm-text-2)", fontSize: "0.88rem" }}>{e.answer}</p>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="admin-btn-ghost" onClick={() => setEditing({ entryId: e.id, title: e.title, answer: e.answer })}>
                Corriger
              </button>
              <button type="button" className="admin-btn-ghost" onClick={() => remove(e.id)}>
                Retirer
              </button>
            </div>
          </div>
        ))}
        {editing ? (
          <div style={{ display: "grid", gap: 8, borderTop: "1px solid var(--adm-border)", paddingTop: 10 }}>
            <input className="admin-input" placeholder="Sujet (ex. Politique d'annulation)" value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} aria-label="Sujet" />
            <textarea className="admin-input" rows={5} placeholder="La réponse exacte que l'agent peut donner" value={editing.answer} onChange={(e) => setEditing({ ...editing, answer: e.target.value })} aria-label="Réponse" style={{ fontFamily: "inherit" }} />
            {error ? <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--adm-bad)" }}>{error}</p> : null}
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="admin-btn-primary" disabled={busy} onClick={save}>
                Enregistrer
              </button>
              <button type="button" className="admin-btn-ghost" onClick={() => setEditing(null)}>
                Annuler
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="admin-btn-primary" onClick={() => setEditing({ entryId: null, title: "", answer: "" })} style={{ justifySelf: "start" }}>
            Ajouter une réponse
          </button>
        )}
      </div>
      {sections
        .filter((s) => s.key !== "jp")
        .map((s) => (
          <details key={s.key} className="mda-card">
            <summary style={{ cursor: "pointer", fontWeight: 600, color: "var(--adm-text)" }}>
              {s.title} <span style={{ fontWeight: 400, color: "var(--adm-text-3)", fontSize: "0.82rem" }}>· {s.source}</span>
            </summary>
            <div style={{ whiteSpace: "pre-wrap", marginTop: 8, fontSize: "0.85rem", color: "var(--adm-text-2)" }}>{s.text}</div>
          </details>
        ))}
    </section>
  );
}

/** Le rapport de JP (18 déc. 2026 : « fais-moi juste quelque part un rapport de tout ce qui a été répondu ») : chaque
 *  réponse partie, jour par jour, avec le type, qui l'a envoyée, leur message et notre réponse. */
export function InboxReport({ rows, isAdmin }: { rows: InboxRow[]; isAdmin: boolean }) {
  const days = new Map<string, InboxRow[]>();
  for (const r of rows) {
    const d = new Date(r.sent_at ?? r.received_at).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Toronto" });
    days.set(d, [...(days.get(d) ?? []), r]);
  }
  const alone = rows.filter((r) => (r.sent_by ?? "").startsWith("Agent")).length;
  return (
    <section id="rapport" style={{ display: "grid", gap: 10 }}>
      <h2 className="mda-h2">
        Rapport : tout ce qui a été répondu <span style={{ color: "var(--adm-text-3)", fontWeight: 400 }}>({rows.length} en 30 jours)</span>
      </h2>
      <p className="mda-muted" style={{ margin: 0 }}>
        {alone} réponse{alone > 1 ? "s" : ""} partie{alone > 1 ? "s" : ""} seule{alone > 1 ? "s" : ""}, {rows.length - alone} envoyée{rows.length - alone > 1 ? "s" : ""} d&apos;un clic. Ouvrez une ligne pour voir leur message et notre réponse.
      </p>
      {rows.length === 0 ? <p className="mda-muted" style={{ margin: 0 }}>Aucune réponse partie depuis 30 jours.</p> : null}
      {[...days.entries()].map(([day, list]) => (
        <div key={day} style={{ display: "grid", gap: 8 }}>
          <p className="mda-label" style={{ margin: "6px 0 0", textTransform: "none" }}>
            {day.charAt(0).toUpperCase() + day.slice(1)} · {list.length}
          </p>
          <InboxList rows={list} isAdmin={isAdmin} />
        </div>
      ))}
    </section>
  );
}

/** Combien de courriels de chaque type (les mêmes que les étiquettes « NV/… » de Gmail). */
export function ThemeCounts({ rows }: { rows: InboxRow[] }) {
  const counts = new Map<string, number>();
  for (const r of rows) if (r.theme) counts.set(r.theme, (counts.get(r.theme) ?? 0) + 1);
  const list = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  if (!list.length) return null;
  return (
    <section className="mda-card" style={{ display: "grid", gap: 8 }}>
      <p style={{ margin: 0, fontWeight: 600, color: "var(--adm-text)" }}>Types de courriels reçus (30 jours)</p>
      <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--adm-text-3)" }}>Dans Gmail, chaque courriel porte l&apos;étiquette « NV/… » de son type : cliquez sur l&apos;étiquette pour tout voir d&apos;un coup.</p>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {list.map(([t, n]) => (
          <Pill key={t}>
            {THEME_LABEL[t as keyof typeof THEME_LABEL] ?? t} · {n}
          </Pill>
        ))}
      </div>
    </section>
  );
}
