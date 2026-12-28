"use client";

import { Check, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { safeFetch } from "@/lib/admin-post";
import type { PayRow, PayRun } from "@/lib/pay-ledger";

/** « J'ai fait le virement, je clique, c'est marqué payé » (JP, 24 déc. 2026) : une ligne par éducateur, une carte par
 *  paie. Le site ne verse rien ; il retient ce qui est payé, au cent près, et l'annulation reste possible. */

const money = (c: number) => `${(c / 100).toLocaleString("fr-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;
const day = (iso: string, long = true) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { ...(long ? { weekday: "long" } : {}), day: "numeric", month: "long", timeZone: "UTC" });

export function PayRuns({ runs, today }: { runs: PayRun[]; today: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ key: string; ok: boolean; text: string } | null>(null);

  async function send(key: string, body: unknown, done: string) {
    setBusy(key);
    setMsg(null);
    const res = await safeFetch("/api/admin/entraineurs/paie", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => null);
    setMsg({ key, ok: res.ok, text: res.ok ? done : (json?.error ?? "Erreur : recharge la page.") });
    setBusy(null);
    router.refresh();
  }

  const action = (run: PayRun, r: PayRow) => {
    const key = `${run.payDate}|${r.coachId}`;
    if (r.dueCents > 0)
      return (
        <button type="button" className="admin-btn-primary" style={{ minHeight: 44, whiteSpace: "nowrap" }} disabled={busy !== null} aria-label={`Marquer payé : ${r.name}, ${money(r.dueCents)}`} onClick={() => send(key, { action: "payer", coachId: r.coachId, payDate: run.payDate, expectedCents: r.dueCents }, `${r.name} : ${money(r.dueCents)} marqués payés.`)}>
          {busy === key ? "Un instant…" : "Marquer payé"}
        </button>
      );
    if (!r.paidCents) return null;
    return (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
        <span style={{ color: "var(--adm-good)", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 4 }}>
          <Check size={16} aria-hidden /> Payé{r.payment ? ` le ${day(r.payment.paidOn, false)}` : ""}
        </span>
        {r.payment ? (
          <button type="button" className="admin-btn-ghost" style={{ minHeight: 44 }} disabled={busy !== null} aria-label={`Annuler le paiement noté de ${r.name}`} onClick={() => confirm(`Remettre ${money(r.payment!.cents)} à payer pour ${r.name} ?`) && send(key, { action: "annuler", paymentId: r.payment!.id }, `${r.name} : remis à payer.`)}>
            <Undo2 size={16} aria-hidden /> Annuler
          </button>
        ) : null}
      </span>
    );
  };

  return (
    <section id="payer" aria-label="Paies à verser" style={{ display: "grid", gap: 16, margin: "16px 0 24px" }}>
      {runs.map((run) => (
        <div key={run.payDate} className="mda-card" style={{ margin: 0, padding: 20, border: "1px solid var(--adm-line)", borderRadius: 12, background: "var(--adm-surface)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "baseline" }}>
            <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 600, color: "var(--adm-text)" }}>Paie du {day(run.payDate)}</h2>
            <strong style={{ fontVariantNumeric: "tabular-nums", color: run.dueCents ? "var(--adm-text)" : "var(--adm-good)" }}>{run.dueCents ? `${money(run.dueCents)} à virer` : run.rows.some((r) => r.paidCents) ? "Tout est payé" : "Rien à virer encore"}</strong>
          </div>
          {!run.current && run.payDate < today && run.dueCents ? <p style={{ margin: "4px 0 0", fontSize: "0.85rem", color: "var(--adm-warn)" }}>Si ces virements sont déjà faits, marque-les payés pour qu&apos;ils ne soient pas comptés deux fois.</p> : null}
          <ul style={{ listStyle: "none", margin: "8px 0 0", padding: 0 }}>
            {run.rows.map((r) => (
              <li key={r.coachId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "10px 0", borderTop: "1px solid var(--adm-line)" }}>
                <span style={{ minWidth: 0, color: "var(--adm-text)" }}>
                  <strong>{r.name}</strong>
                  <span style={{ display: "block", fontSize: "0.82rem", color: "var(--adm-text-2)", fontVariantNumeric: "tabular-nums" }}>
                    {r.dueCents ? `${money(r.dueCents)} · ${r.dueHours.toLocaleString("fr-CA")} h` : r.paidCents ? money(r.paidCents) : "Rien de compté encore"}
                    {r.dueCents && r.paidCents ? ` · ${money(r.paidCents)} déjà payés` : ""}
                    {r.heldCents ? ` · ${money(r.heldCents)} en attente` : ""}
                  </span>
                  {r.changedCents ? <span style={{ display: "block", fontSize: "0.82rem", color: "var(--adm-warn)" }}>Le calcul a changé depuis ton virement : {r.changedCents > 0 ? "il manque" : "tu as versé de trop"} {money(Math.abs(r.changedCents))}.</span> : null}
                  {msg?.key === `${run.payDate}|${r.coachId}` ? <span role="status" style={{ display: "block", fontSize: "0.82rem", color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>{msg.text}</span> : null}
                </span>
                {action(run, r)}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
