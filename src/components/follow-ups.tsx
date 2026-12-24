"use client";

import { Check, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { safeFetch } from "@/lib/admin-post";
import type { FollowUp } from "@/lib/follow-ups-repo";

const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("fr-CA", { weekday: "short", day: "numeric", month: "short", timeZone: iso.length === 10 ? "UTC" : "America/Toronto" });

export function FollowUps({ open, done, today, mine }: { open: FollowUp[]; done: FollowUp[]; today: string; mine: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ title: "", due: "" });

  const send = async (body: Record<string, unknown>, after?: () => void) => {
    setBusy(true);
    setErr(null);
    try {
      const res = await safeFetch("/api/admin/suivis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Pas enregistré : réessaie dans un moment.");
      after?.();
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fu">
      <style>{CSS}</style>
      <header className="fu-head">
        <div>
          <h1 className="mda-h1">{mine ? "Mes suivis" : "Suivis de Christine"}</h1>
          <p className="mda-muted" style={{ margin: 0 }}>{open.length ? `${open.length} en cours` : "Rien en cours."}</p>
        </div>
        <button type="button" className="admin-btn-primary" onClick={() => setAdding(!adding)}>
          <Plus size={16} aria-hidden /> Ajouter un suivi
        </button>
      </header>
      {err ? <p role="alert" style={{ margin: 0, color: "var(--adm-bad)" }}>{err}</p> : null}
      {adding ? (
        <form
          className="mda-card"
          onSubmit={(e) => {
            e.preventDefault();
            void send({ action: "add", title: draft.title, due: draft.due || null }, () => (setDraft({ title: "", due: "" }), setAdding(false)));
          }}
        >
          <label className="fu-f">
            <span>Quoi suivre</span>
            <input className="admin-input" required maxLength={200} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </label>
          <label className="fu-f">
            <span>Relancer le</span>
            <input className="admin-input" type="date" value={draft.due} onChange={(e) => setDraft({ ...draft, due: e.target.value })} />
          </label>
          <button type="submit" className="admin-btn-primary" disabled={busy}>Enregistrer</button>
        </form>
      ) : null}

      {open.map((t) => (
        <article key={t.id} className="mda-card">
          <div>
            <h2>{t.title}</h2>
            <p className="fu-due" data-late={(t.due && t.due <= today) || undefined}>{t.due ? `${t.due < today ? "En retard, prévu" : "À relancer"} ${day(t.due)}` : "Sans date"}</p>
          </div>
          {t.details ? <p style={{ margin: 0, whiteSpace: "pre-line" }}>{t.details}</p> : null}
          {t.notes.length ? (
            <ul className="fu-notes">
              {t.notes.map((n) => (
                <li key={n.at}>
                  <small>{day(n.at)} · {n.by}</small>
                  {n.text}
                </li>
              ))}
            </ul>
          ) : null}
          <label className="fu-f">
            <span>Des nouvelles</span>
            <textarea className="admin-input" rows={2} maxLength={2000} value={notes[t.id] ?? ""} onChange={(e) => setNotes({ ...notes, [t.id]: e.target.value })} />
          </label>
          <div className="fu-act">
            {notes[t.id]?.trim() ? (
              <button type="button" className="admin-btn-primary" disabled={busy} onClick={() => send({ action: "update", id: t.id, note: notes[t.id] }, () => setNotes({ ...notes, [t.id]: "" }))}>
                Noter
              </button>
            ) : null}
            <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => send({ action: "update", id: t.id, note: notes[t.id] || undefined, done: true }, () => setNotes({ ...notes, [t.id]: "" }))}>
              <Check size={16} aria-hidden /> C&apos;est réglé
            </button>
            <label className="fu-date">
              Relancer le
              <input className="admin-input" type="date" defaultValue={t.due ?? ""} disabled={busy} onChange={(e) => e.target.value && send({ action: "update", id: t.id, due: e.target.value })} />
            </label>
          </div>
        </article>
      ))}

      {done.length ? (
        <details className="mda-card">
          <summary>Réglés récemment ({done.length})</summary>
          <ul className="fu-done">
            {done.map((t) => (
              <li key={t.id}>
                <span>
                  {t.title}
                  <small>{t.doneAt ? day(t.doneAt) : ""}{t.notes[0] ? ` · ${t.notes[0].text}` : ""}</small>
                </span>
                <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => send({ action: "update", id: t.id, done: false })}>Rouvrir</button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

const CSS = `
.admin-shell .fu { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .fu-head { display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; align-items: center; }
.admin-shell .fu .mda-card { display: grid; gap: 12px; margin: 0; grid-template-columns: minmax(0, 1fr); }
.admin-shell .fu h2 { margin: 0; font-size: 1.05rem; font-weight: 600; }
.admin-shell .fu button { min-height: 44px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
.admin-shell .fu-due { margin: 2px 0 0; color: var(--adm-text-2); font-size: 0.9rem; }
.admin-shell .fu-due[data-late] { color: var(--adm-warn); font-weight: 600; }
.admin-shell .fu-f { display: grid; gap: 4px; font-size: 0.85rem; }
.admin-shell .fu-f input, .admin-shell .fu-f textarea { width: 100%; font-size: 1rem; }
.admin-shell .fu-notes, .admin-shell .fu-done { list-style: none; margin: 0; padding: 0; }
.admin-shell .fu-notes li { padding: 8px 0; border-top: 1px solid var(--adm-line); white-space: pre-line; }
.admin-shell .fu small { display: block; color: var(--adm-text-3); font-size: 0.8rem; }
.admin-shell .fu-act { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; }
.admin-shell .fu-date { display: flex; align-items: center; gap: 8px; font-size: 0.85rem; color: var(--adm-text-2); }
.admin-shell .fu-date input { width: auto; min-height: 44px; font-size: 1rem; }
.admin-shell .fu summary { min-height: 44px; display: flex; align-items: center; cursor: pointer; }
.admin-shell .fu-done li { display: flex; justify-content: space-between; gap: 12px; align-items: center; padding: 10px 0; border-top: 1px solid var(--adm-line); }
`;
