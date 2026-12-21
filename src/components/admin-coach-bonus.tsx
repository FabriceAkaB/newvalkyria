"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import type { BonusTier } from "@/lib/coach-bonus";

/** Admin : le barème du bonus (nombre de fois et montant de chaque palier) et « Versé » par coach. */

async function post(body: unknown) {
  const res = await fetch("/api/admin/entraineurs/bonus", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error ?? "Erreur : réessayez dans un instant.");
}

const toNumber = (s: string) => {
  const t = s.replace(",", ".").replace(/[\s $]/g, "");
  return t ? Number(t) : null;
};

export function BonusTiersForm({ tiers }: { tiers: BonusTier[] }) {
  const router = useRouter();
  const [rows, setRows] = useState(tiers.map((t) => ({ helps: String(t.helps), money: t.cents === null ? "" : String(t.cents / 100).replace(".", ",") })));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (i: number, patch: Partial<(typeof rows)[number]>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const parsed = rows.filter((r) => r.helps.trim()).map((r) => ({ helps: toNumber(r.helps), dollars: toNumber(r.money) }));
    if (!parsed.length || parsed.some((t) => t.helps === null || !Number.isInteger(t.helps) || t.helps < 1 || (t.dollars !== null && !(t.dollars >= 0)))) {
      return setMsg({ ok: false, text: "Écrivez un nombre de fois entier et un montant en dollars." });
    }
    setBusy(true);
    setMsg(null);
    try {
      await post({ action: "tiers", tiers: parsed.map((t) => ({ helps: t.helps, cents: t.dollars === null ? null : Math.round(t.dollars * 100) })) });
      setMsg({ ok: true, text: "Barème enregistré : chaque coach le voit sous « Ma paie »." });
      router.refresh();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Erreur" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} style={{ display: "grid", gap: 10 }}>
      {rows.map((r, i) => (
        <div key={i} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <input className="admin-input" aria-label={`Palier ${i + 1} : nombre de fois`} style={{ width: 90, minHeight: 44, fontSize: "1rem" }} inputMode="numeric" value={r.helps} onChange={(e) => set(i, { helps: e.target.value })} />
          <span>fois aidé =</span>
          <input className="admin-input" aria-label={`Palier ${i + 1} : montant en dollars`} style={{ width: 120, minHeight: 44, fontSize: "1rem" }} inputMode="decimal" placeholder="à fixer" value={r.money} onChange={(e) => set(i, { money: e.target.value })} />
          <span>$</span>
          {rows.length > 1 ? (
            <button type="button" className="admin-btn-ghost" style={{ minHeight: 44 }} onClick={() => setRows(rows.filter((_, j) => j !== i))}>
              Retirer
            </button>
          ) : null}
        </div>
      ))}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="submit" className="admin-btn-primary" style={{ minHeight: 44 }} disabled={busy}>
          {busy ? "Enregistrement…" : "Enregistrer le barème"}
        </button>
        {rows.length < 6 ? (
          <button type="button" className="admin-btn-ghost" style={{ minHeight: 44 }} onClick={() => setRows([...rows, { helps: "", money: "" }])}>
            Ajouter un palier
          </button>
        ) : null}
      </div>
      {msg ? (
        <p role="status" style={{ margin: 0, color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>
          {msg.text}
        </p>
      ) : null}
    </form>
  );
}

export function BonusPaidButton({ seasonId, coachId, name, cents, paid }: { seasonId: string; coachId: string; name: string; cents: number; paid: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const label = `${(cents / 100).toLocaleString("fr-CA")} $`;
  return (
    <button
      type="button"
      className="admin-btn-ghost"
      style={{ minHeight: 44, whiteSpace: "nowrap" }}
      disabled={busy}
      onClick={async () => {
        if (!confirm(paid ? `Annuler le versement noté pour ${name} ?` : `Noter que le bonus de ${label} a été versé à ${name} dans sa paie ? (Le site ne verse rien lui-même.)`)) return;
        setBusy(true);
        try {
          await post({ action: "paid", seasonId, coachId, cents: paid ? null : cents });
          router.refresh();
        } catch (err) {
          alert(err instanceof Error ? err.message : "Erreur");
        } finally {
          setBusy(false);
        }
      }}
    >
      {paid ? "Annuler" : "Noter versé"}
    </button>
  );
}
