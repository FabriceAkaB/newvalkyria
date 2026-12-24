"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { safeFetch } from "@/lib/admin-post";
import type { BudgetSettings } from "@/lib/pay-budget";

/** Les trois montants que seul JP connaît, et l'interrupteur du rappel des rapports. */

async function post(body: unknown): Promise<string | null> {
  const res = await safeFetch("/api/admin/entraineurs/paie", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (res.ok) return null;
  return (await res.json().catch(() => null))?.error ?? "Erreur : réessaie dans un instant.";
}
const parse = (s: string): number | null | undefined => {
  const t = s.replace(",", ".").replace(/[\s $%]/g, "");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};
const show = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

export function PayBudgetForm({ settings, potNowCents }: { settings: BudgetSettings; potNowCents: number | null }) {
  const router = useRouter();
  const [pot, setPot] = useState(show(potNowCents === null ? null : potNowCents / 100));
  const [jp, setJp] = useState(show(settings.jpCents === null ? null : settings.jpCents / 100));
  const [pct, setPct] = useState(show(settings.employerPct));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const start = show(potNowCents === null ? null : potNowCents / 100);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const [a, b, c] = [parse(pot), parse(jp), parse(pct)];
    if (a === undefined || b === undefined || c === undefined || (c !== null && c > 100)) return setMsg({ ok: false, text: "Écris des montants en chiffres, ou laisse vide." });
    setBusy(true);
    setMsg(null);
    // Montant pas touché : le solde d'origine garde sa date, sinon ce qui a été payé depuis serait enlevé deux fois.
    const changed = pot === start ? {} : { potCents: a === null ? null : Math.round(a * 100) };
    const error = await post({ action: "budget", ...changed, jpCents: b === null ? null : Math.round(b * 100), employerPct: c });
    setBusy(false);
    setMsg(error ? { ok: false, text: error } : { ok: true, text: "Enregistré." });
    if (!error) router.refresh();
  }
  const field = (label: string, hint: string, value: string, set: (s: string) => void, suffix: string) => (
    <label style={{ display: "grid", gap: 4, alignContent: "start" }}>
      <span style={{ fontWeight: 600 }}>{label}</span>
      <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <input className="admin-input" style={{ width: "100%", minHeight: 44, fontSize: "1rem" }} inputMode="decimal" placeholder="pas noté" value={value} onChange={(e) => set(e.target.value)} />
        {suffix}
      </span>
      <small className="mda-muted">{hint}</small>
    </label>
  );
  return (
    <form onSubmit={save} style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))" }}>
        {field("Argent mis de côté pour la paie", "Ce qu'il y a aujourd'hui. Les paies marquées payées, et la tienne une fois sa date passée, s'en enlèvent toutes seules.", pot, setPot, "$")}
        {field("Ta paie, toutes les 2 semaines", "Comptée dans chaque paie jusqu'à la fin de la saison.", jp, setJp, "$")}
        {field("Charges de l'employeur", "RRQ, AE, RQAP, FSS, CNESST et vacances. Ton comptable a le bon pourcentage.", pct, setPct, "%")}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <button type="submit" className="admin-btn-primary" style={{ minHeight: 44 }} disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer"}</button>
        {msg ? <span role="status" style={{ color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>{msg.text}</span> : null}
      </div>
    </form>
  );
}

export function ReportReminderToggle({ on }: { on: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span style={{ display: "inline-grid", gap: 4 }}>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        className={on ? "admin-btn-ghost" : "admin-btn-primary"}
        style={{ minHeight: 44 }}
        disabled={busy}
        onClick={async () => {
          if (!on && !confirm("Envoyer un courriel à chaque coach dont un rapport arrive à sa limite de 3 jours ? Un seul rappel par rapport.")) return;
          setBusy(true);
          setError(await post({ action: "rappel", on: !on }));
          setBusy(false);
          router.refresh();
        }}
      >
        {on ? "Éteindre le rappel" : "Allumer le rappel aux coachs"}
      </button>
      {error ? <small role="status" style={{ color: "var(--adm-bad)" }}>{error}</small> : null}
    </span>
  );
}
