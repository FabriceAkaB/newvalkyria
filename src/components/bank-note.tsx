"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { safeFetch } from "@/lib/admin-post";
import { dollars } from "@/lib/launch-calculator";

/** Le solde en banque, noté avec sa date : une seule valeur pour Ma paie, le dossier financier et le lancement. */
export function BankNote({ bank }: { bank: { cents: number; on: string } | null }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [state, setState] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const value = Number(text.replace(/[\s\u00a0\u202f$]/g, "").replace(",", ".").replace("−", "-"));
  const ok = text.trim() !== "" && Number.isFinite(value);
  return (
    <form
      id="banque"
      style={{ display: "grid", gap: 6, minWidth: 0, scrollMarginTop: 80 }}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!ok || busy) return;
        setBusy(true);
        const res = await safeFetch("/api/admin/mandalart", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "kpi", kpiId: "solde_bancaire", value, note: "Noté dans le dossier financier" }) });
        setBusy(false);
        if (!res.ok) return setState((await res.json().catch(() => ({}))).error ?? "Pas enregistré : réessaie.");
        setText("");
        setState("Noté.");
        router.refresh();
      }}
    >
      <label style={{ display: "grid", gap: 6, fontSize: "0.88rem", fontWeight: 500, color: "var(--adm-text-2)" }}>
        En banque aujourd&apos;hui ($)
        <span style={{ display: "flex", gap: 8 }}>
          <input className="admin-input" inputMode="decimal" style={{ flex: 1, minWidth: 0, minHeight: 44 }} value={text} placeholder={bank ? dollars(bank.cents).replace(" $", "") : "Ton solde"} onChange={(e) => (setText(e.target.value), setState(null))} />
          <button className="admin-btn-primary" style={{ minHeight: 44 }} disabled={!ok || busy}>
            Noter
          </button>
        </span>
      </label>
      <small role="status" style={{ color: "var(--adm-text-3)", fontSize: "0.8rem" }}>
        {state ?? (bank ? `Dernier solde : ${dollars(bank.cents)}, le ${new Date(`${bank.on}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}.` : "Jamais noté.")}
      </small>
    </form>
  );
}
