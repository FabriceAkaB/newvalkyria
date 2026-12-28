"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { BonusPlanRules } from "@/components/coach-bonus-plan";
import type { BonusTier } from "@/lib/coach-bonus";
import { DEFAULT_MAX_LATE, type BonusPlan } from "@/lib/coach-bonus-plan";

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

/** Le plan d'une saison à venir : montants à ajuster, puis « Approuver » de JP avant que les coachs le voient. */
export function BonusPlanEditor({ plan, coaches, noting }: { plan: BonusPlan; coaches: { id: string; name: string }[]; noting: boolean }) {
  const router = useRouter();
  const [p, setP] = useState(plan);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = JSON.stringify(p) !== JSON.stringify(plan);
  const send = async (body: unknown, text: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await post(body);
      setMsg({ ok: true, text });
      router.refresh();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Erreur" });
    } finally {
      setBusy(false);
    }
  };
  const field = (label: string, value: number | null, onChange: (n: number) => void) => (
    <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "6px 0" }}>
      <span>{label}</span>
      <span style={{ whiteSpace: "nowrap" }}>
        <input
          className="admin-input"
          style={{ width: 96, minHeight: 44, fontSize: "1rem" }}
          inputMode="decimal"
          defaultValue={value === null ? "" : String(value / 100).replace(".", ",")}
          onChange={(e) => {
            const n = toNumber(e.target.value);
            if (n !== null && Number.isFinite(n) && n >= 0) onChange(Math.round(n * 100));
          }}
        />{" "}
        $
      </span>
    </label>
  );
  return (
    <div className="mda-card" style={{ marginTop: 12, display: "grid", gap: 16, gridTemplateColumns: "minmax(0, 1fr)" }}>
      <BonusPlanRules plan={p} />
      <details>
        <summary style={{ cursor: "pointer", minHeight: 44, display: "flex", alignItems: "center" }}>Changer les montants</summary>
        {p.tiers.map((t, i) => (
          <div key={t.helps}>{field(`${t.helps} fois aidé`, t.cents, (cents) => setP({ ...p, tiers: p.tiers.map((x, j) => (j === i ? { ...x, cents } : x)) }))}</div>
        ))}
        {p.extras.map((e, i) => (
          <div key={e.id}>{field(e.label, e.cents, (cents) => setP({ ...p, extras: p.extras.map((x, j) => (j === i ? { ...x, cents } : x)) }))}</div>
        ))}
      </details>
      <div style={{ display: "grid", gap: 6 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44 }}>
          <input type="checkbox" checked={p.reports !== null} onChange={(e) => setP({ ...p, reports: e.target.checked ? { maxLate: DEFAULT_MAX_LATE } : null })} />
          <span>Trop de rapports en retard = pas de bonus</span>
        </label>
        {p.reports ? (
          <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <span>Rapports en retard permis dans la saison</span>
            <input className="admin-input" type="number" min={0} max={50} style={{ width: 80, minHeight: 44, fontSize: "1rem" }} value={p.reports.maxLate} onChange={(e) => setP({ ...p, reports: { maxLate: Math.min(50, Math.max(0, Math.round(Number(e.target.value) || 0))) } })} />
          </label>
        ) : null}
      </div>
      {noting ? (
        <details>
          <summary style={{ cursor: "pointer", minHeight: 44, display: "flex", alignItems: "center" }}>Noter les autres gains de chaque coach</summary>
          {coaches.map((c) => (
            <fieldset key={c.id} style={{ border: 0, padding: 0, margin: "0 0 12px" }}>
              <legend style={{ fontWeight: 600 }}>{c.name}</legend>
              {p.extras.map((e) => (
                <label key={e.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "4px 0" }}>
                  <span>{e.label}</span>
                  <input
                    className="admin-input"
                    type="number"
                    min={0}
                    max={e.max}
                    style={{ width: 80, minHeight: 44, fontSize: "1rem" }}
                    value={p.counts[c.id]?.[e.id] ?? 0}
                    onChange={(ev) => setP({ ...p, counts: { ...p.counts, [c.id]: { ...p.counts[c.id], [e.id]: Math.min(e.max, Math.max(0, Math.round(Number(ev.target.value) || 0))) } } })}
                  />
                </label>
              ))}
            </fieldset>
          ))}
        </details>
      ) : null}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {dirty ? (
          <button type="button" className="admin-btn-primary" style={{ minHeight: 44 }} disabled={busy} onClick={() => send({ action: "plan", plan: p }, "Enregistré.")}>
            Enregistrer
          </button>
        ) : plan.approvedAt ? (
          <button type="button" className="admin-btn-ghost" style={{ minHeight: 44 }} disabled={busy} onClick={() => confirm("Cacher ce plan aux coachs ?") && send({ action: "approve", on: false }, "Les coachs ne le voient plus.")}>
            Cacher aux coachs
          </button>
        ) : (
          <button type="button" className="admin-btn-primary" style={{ minHeight: 44 }} disabled={busy} onClick={() => confirm(`Montrer ce plan aux coachs ? C'est une promesse de paie pour ${plan.season}.`) && send({ action: "approve", on: true }, "Approuvé : chaque coach le voit sous « Ma paie ».")}>
            Approuver et montrer aux coachs
          </button>
        )}
      </div>
      {msg ? <p role="status" style={{ margin: 0, color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>{msg.text}</p> : null}
    </div>
  );
}
