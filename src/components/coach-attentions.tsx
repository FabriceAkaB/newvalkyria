"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { ATTENTION_IDEAS, ATTENTION_STATUS, type Attention } from "@/lib/attentions";

const money = (c: number) => `${(c / 100).toLocaleString("fr-CA", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })} $`;

/** Le responsable de terrain note ce qu'il a acheté pour une fille, au téléphone, en 20 secondes. */
export function CoachAttentions({ leftCents, maxCents, girls, mine }: { leftCents: number; maxCents: number; girls: string[]; mine: Attention[] }) {
  const router = useRouter();
  const [v, setV] = useState({ player: "", what: "", why: "", price: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const cents = Math.round(Number(v.price.replace(/[\s $]/g, "").replace(",", ".")) * 100);
  const over = Number.isFinite(cents) && cents > Math.min(maxCents, leftCents);
  const field: React.CSSProperties = { width: "100%", minHeight: 44, fontSize: "1rem", marginTop: 4 };
  return (
    <div style={{ display: "grid", gap: 16, marginTop: 16 }}>
      <section className="coach-card">
        <p className="coach-card__label">Il reste pour la saison</p>
        <p style={{ margin: "4px 0", fontSize: "2rem", fontWeight: 600, color: "var(--adm-text)" }}>{money(leftCents)}</p>
        <p className="coach-sub" style={{ margin: 0 }}>Jusqu&apos;à {money(maxCents)} à la fois, tu achètes sans demander. Au-dessus, tu demandes d&apos;abord ici. Garde le reçu.</p>
      </section>
      <form
        className="coach-card"
        style={{ display: "grid", gap: 12 }}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setMsg(null);
          try {
            const res = await fetch("/api/coach/attentions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ player: v.player, what: v.what, why: v.why, cents }) });
            const j = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(j.error ?? "Pas enregistré : réessaie dans un moment.");
            setV({ player: "", what: "", why: "", price: "" });
            setMsg({ ok: true, text: j.status === "demandee" ? "Demande envoyée à JP. Attends son oui avant d'acheter." : "C'est noté. Tu seras remboursé." });
            router.refresh();
          } catch (err) {
            setMsg({ ok: false, text: err instanceof Error ? err.message : "Erreur" });
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Pour qui
          <input className="admin-input" style={field} list="filles" required maxLength={120} value={v.player} onChange={(e) => setV({ ...v, player: e.target.value })} />
          <datalist id="filles">
            {girls.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </label>
        <label>
          Quoi
          <input className="admin-input" style={field} required maxLength={160} placeholder="Bouteille d'eau New Valkyria" value={v.what} onChange={(e) => setV({ ...v, what: e.target.value })} />
        </label>
        <label>
          Ce que tu as vu
          <textarea className="admin-input" style={{ ...field, minHeight: 72 }} required minLength={5} maxLength={400} placeholder="Elle oublie souvent sa bouteille et finit la pratique assoiffée." value={v.why} onChange={(e) => setV({ ...v, why: e.target.value })} />
        </label>
        <label>
          Prix ($)
          <input className="admin-input" style={field} required inputMode="decimal" value={v.price} onChange={(e) => setV({ ...v, price: e.target.value })} />
        </label>
        <button type="submit" className="admin-btn-primary" style={{ minHeight: 48 }} disabled={busy || !Number.isFinite(cents) || cents <= 0}>
          {over ? "Demander à JP" : "Noter cette attention"}
        </button>
        {msg ? (
          <p role="status" style={{ margin: 0, color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>
            {msg.text}
          </p>
        ) : null}
      </form>
      <section className="coach-card">
        <p className="coach-card__label">Des idées</p>
        <ul style={{ margin: "8px 0 0", paddingLeft: 18, display: "grid", gap: 6 }}>
          {ATTENTION_IDEAS.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </section>
      {mine.length ? (
        <section className="coach-card">
          <p className="coach-card__label">Tes attentions</p>
          {mine.map((x) => (
            <p key={x.id} style={{ margin: "8px 0 0" }}>
              <strong>{x.what}</strong> pour {x.player}, {money(x.cents)} <span className="coach-muted">· {ATTENTION_STATUS[x.status]}</span>
            </p>
          ))}
        </section>
      ) : null}
    </div>
  );
}
