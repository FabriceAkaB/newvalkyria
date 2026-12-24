"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { attentionMoney, ATTENTION_IDEAS, ATTENTION_STATUS, type Attention, type AttentionBudget } from "@/lib/attentions";

export interface AttentionsView {
  budget: AttentionBudget;
  list: Attention[];
  coaches: { id: string; name: string }[];
}
const money = (c: number) => `${(c / 100).toLocaleString("fr-CA", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })} $`;
const cents = (s: string) => {
  const n = Number(s.replace(/[\s $]/g, "").replace(",", "."));
  return s.trim() && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
};
const show = (c: number | null) => (c === null ? "" : String(c / 100).replace(".", ","));

/** Petites attentions, côté JP : combien, qui y a droit, ouvert ou pas, et chaque dépense. */
export function AdminAttentions({ view, season }: { view: AttentionsView; season?: string }) {
  const router = useRouter();
  const [b, setB] = useState<AttentionBudget>(season && !view.list.length ? { ...view.budget, season } : view.budget);
  const [total, setTotal] = useState(show(view.budget.totalCents));
  const [max, setMax] = useState(show(view.budget.maxCents));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const m = attentionMoney(view.budget, view.list);

  const send = async (body: unknown, done: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/entraineurs/attentions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Pas enregistré : réessaie dans un moment.");
      setMsg({ ok: true, text: done });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" });
    } finally {
      setBusy(false);
    }
  };
  const save = (open: boolean) => {
    const next = { ...b, totalCents: cents(total), maxCents: cents(max) ?? 0, open: open && cents(total) !== null };
    setB(next);
    void send({ action: "budget", budget: next }, next.open ? "Enregistré : les coachs choisis voient leur budget." : "Enregistré. Les coachs ne voient rien.");
  };
  const field: React.CSSProperties = { display: "grid", gap: 4, fontSize: "0.82rem", color: "var(--adm-text-2)" };
  const input: React.CSSProperties = { minHeight: 44, fontSize: "1rem", width: "100%" };
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <p style={{ margin: 0 }}>
        Un responsable de terrain règle tout de suite un petit problème d&apos;une fille : {ATTENTION_IDEAS[0].toLowerCase()}, une {ATTENTION_IDEAS[1].toLowerCase()}. Il note l&apos;achat, tu le rembourses.
      </p>
      <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))" }}>
        <label style={field}>
          Saison
          <input className="admin-input" style={input} value={b.season} maxLength={40} onChange={(e) => setB({ ...b, season: e.target.value })} />
        </label>
        <label style={field}>
          Budget de la saison ($)
          <input className="admin-input" style={input} inputMode="decimal" placeholder="À choisir" value={total} onChange={(e) => setTotal(e.target.value)} />
        </label>
        <label style={field}>
          Sans demander, jusqu&apos;à ($)
          <input className="admin-input" style={input} inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} />
        </label>
      </div>
      <fieldset style={{ border: 0, margin: 0, padding: 0, display: "flex", gap: "4px 18px", flexWrap: "wrap" }}>
        <legend style={{ fontSize: "0.82rem", color: "var(--adm-text-2)" }}>Qui y a droit</legend>
        {view.coaches.map((c) => (
          <label key={c.id} style={{ display: "inline-flex", alignItems: "center", gap: 8, minHeight: 44 }}>
            <input type="checkbox" style={{ width: 20, height: 20, accentColor: "var(--adm-accent)" }} checked={b.coachIds.includes(c.id)} onChange={(e) => setB({ ...b, coachIds: e.target.checked ? [...b.coachIds, c.id] : b.coachIds.filter((x) => x !== c.id) })} />
            {c.name}
          </label>
        ))}
      </fieldset>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="admin-btn-ghost" style={{ minHeight: 44 }} disabled={busy} onClick={() => save(view.budget.open)}>
          Enregistrer
        </button>
        <button type="button" className="admin-btn-ghost" style={{ minHeight: 44 }} disabled={busy || cents(total) === null || !b.coachIds.length} onClick={() => save(!view.budget.open)}>
          {view.budget.open ? "Fermer aux coachs" : "Ouvrir aux coachs choisis"}
        </button>
      </div>
      {msg ? (
        <p role="status" style={{ margin: 0, color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>
          {msg.text}
        </p>
      ) : null}
      {view.budget.totalCents !== null ? (
        <p style={{ margin: 0 }}>
          <strong>{money(m.leftCents)}</strong> restants sur {money(view.budget.totalCents)}. À rembourser : {money(m.toRepayCents)}.
        </p>
      ) : null}
      {view.list.length ? (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {view.list.map((x) => (
            <li key={x.id} style={{ display: "flex", gap: 12, justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", padding: "10px 0", borderTop: "1px solid var(--adm-line)" }}>
              <span style={{ display: "grid", gap: 2, minWidth: 0, flex: "1 1 260px" }}>
                <strong>
                  {x.what}, {money(x.cents)}
                </strong>
                <small style={{ color: "var(--adm-text-3)" }}>
                  Pour {x.player}, par {x.coach}. {x.why}
                </small>
              </span>
              <small>{ATTENTION_STATUS[x.status]}</small>
              {x.status === "demandee" ? (
                <>
                  <button type="button" className="admin-btn-ghost" style={{ minHeight: 44 }} disabled={busy} onClick={() => send({ action: "decide", id: x.id, status: "acceptee" }, "Acceptée.")}>
                    Accepter
                  </button>
                  <button type="button" className="admin-btn-ghost" style={{ minHeight: 44 }} disabled={busy} onClick={() => send({ action: "decide", id: x.id, status: "refusee" }, "Refusée.")}>
                    Refuser
                  </button>
                </>
              ) : x.status === "acceptee" ? (
                <button type="button" className="admin-btn-ghost" style={{ minHeight: 44 }} disabled={busy} onClick={() => send({ action: "decide", id: x.id, status: "remboursee" }, "Notée comme remboursée.")}>
                  C&apos;est remboursé
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <Link href="/admin/parcours-client?pour=enfant">Voir ces attentions dans l&apos;expérience des filles</Link>
    </div>
  );
}
