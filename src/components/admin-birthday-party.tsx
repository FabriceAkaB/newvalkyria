"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import type { PartySettings } from "@/lib/birthday-party";

/** Admin : les réglages de la fête (gâteau, commerce, avis au parent), les anniversaires des éducateurs et les cases
 *  « gâteau commandé » et « fêtée ». */

async function post(body: unknown) {
  const res = await fetch("/api/admin/anniversaires", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error ?? "Erreur : réessayez dans un instant.");
}

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const field: React.CSSProperties = { width: "100%", minHeight: 44, fontSize: "1rem", boxSizing: "border-box" };
const check: React.CSSProperties = { display: "flex", gap: 10, alignItems: "flex-start", minHeight: 32 };

export function PartySettingsForm({ settings }: { settings: PartySettings }) {
  const router = useRouter();
  const [s, setS] = useState(settings);
  const [price, setPrice] = useState(settings.unitCents === null ? "" : String(settings.unitCents / 100).replace(".", ","));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const n = price.trim() ? Number(price.replace(",", ".").replace(/[\s $]/g, "")) : null;
    if (n !== null && !(n >= 0)) return setMsg({ ok: false, text: "Le prix n'est pas un nombre." });
    setBusy(true);
    setMsg(null);
    try {
      await post({ action: "settings", settings: { ...s, unitCents: n === null ? null : Math.round(n * 100) } });
      setMsg({ ok: true, text: "Enregistré." });
      router.refresh();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Erreur" });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} style={{ display: "grid", gap: 14 }}>
      <label style={check}>
        <input type="checkbox" checked={s.parentNotice} onChange={(e) => setS({ ...s, parentNotice: e.target.checked })} style={{ marginTop: 4 }} />
        <span>Prévenir le parent 10 jours avant : il confirme le jour, en choisit un autre (avant ou après) et signale une allergie</span>
      </label>
      <label style={check}>
        <input type="checkbox" checked={s.cakeOn} onChange={(e) => setS({ ...s, cakeOn: e.target.checked, autoOrder: e.target.checked && s.autoOrder })} style={{ marginTop: 4 }} />
        <span>Offrir un gâteau à chaque fille fêtée (une tâche avec la liste arrive 7 jours avant)</span>
      </label>
      {s.cakeOn ? (
        <>
          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))" }}>
            <label>
              Commerce
              <input className="admin-input" style={field} value={s.supplierName} onChange={(e) => setS({ ...s, supplierName: e.target.value })} maxLength={80} />
            </label>
            <label>
              Courriel des commandes
              <input className="admin-input" type="email" style={field} value={s.supplierEmail} onChange={(e) => setS({ ...s, supplierEmail: e.target.value })} />
            </label>
            <label>
              Prix d&apos;un gâteau ($)
              <input className="admin-input" inputMode="decimal" style={field} value={price} onChange={(e) => setPrice(e.target.value)} />
            </label>
          </div>
          <label style={check}>
            <input type="checkbox" disabled={!s.supplierEmail.includes("@")} checked={s.autoOrder} onChange={(e) => setS({ ...s, autoOrder: e.target.checked })} style={{ marginTop: 4 }} />
            <span>Envoyer la commande toute seule au commerce, 7 jours avant (prénom, âge et date seulement). À cocher une fois l&apos;entente conclue.</span>
          </label>
          <details>
            <summary style={{ cursor: "pointer", minHeight: 32 }}>Le type de gâteau de chaque mois (le même pour toutes les filles du mois)</summary>
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", marginTop: 8 }}>
              {MONTHS.map((m, i) => {
                const k = String(i + 1).padStart(2, "0");
                return (
                  <label key={k} style={{ textTransform: "capitalize" }}>
                    {m}
                    <input className="admin-input" style={field} value={s.kinds[k] ?? ""} maxLength={80} onChange={(e) => setS({ ...s, kinds: { ...s.kinds, [k]: e.target.value } })} />
                  </label>
                );
              })}
            </div>
          </details>
        </>
      ) : null}
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <button type="submit" className="admin-btn-primary" style={{ minHeight: 44 }} disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer"}</button>
        {msg ? <span role="status" style={{ color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>{msg.text}</span> : null}
      </div>
    </form>
  );
}

export function PartyChecks({ id, cakeOn, cakeOrdered, celebrated }: { id: string; cakeOn: boolean; cakeOrdered: boolean; celebrated: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const mark = async (patch: Record<string, boolean>) => {
    setBusy(true);
    try {
      await post({ action: "mark", id, ...patch });
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Erreur");
    } finally {
      setBusy(false);
    }
  };
  return (
    <span style={{ display: "inline-flex", gap: 16, flexWrap: "wrap" }}>
      {cakeOn ? (
        <label style={{ display: "inline-flex", gap: 6, alignItems: "center", minHeight: 32 }}>
          <input type="checkbox" disabled={busy} checked={cakeOrdered} onChange={(e) => mark({ cakeOrdered: e.target.checked })} /> Gâteau commandé
        </label>
      ) : null}
      <label style={{ display: "inline-flex", gap: 6, alignItems: "center", minHeight: 32 }}>
        <input type="checkbox" disabled={busy} checked={celebrated} onChange={(e) => mark({ celebrated: e.target.checked })} /> Fêtée
      </label>
    </span>
  );
}

export function CoachBirthdayField({ id, name, birthday }: { id: string; name: string; birthday: string | null }) {
  const router = useRouter();
  const [month, setMonth] = useState(birthday?.slice(0, 2) ?? "");
  const [day, setDay] = useState(birthday?.slice(3) ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const save = async (m: string, d: string) => {
    setMonth(m);
    setDay(d);
    if (Boolean(m) !== Boolean(d)) return;
    try {
      await post({ action: "coach", id, birthday: m && d ? `${m}-${d}` : null });
      setMsg("Enregistré");
      router.refresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erreur");
    }
  };
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", padding: "6px 0" }}>
      <span style={{ flex: "1 1 160px" }}>{name}</span>
      <select className="admin-input" aria-label={`Jour de fête de ${name}`} style={{ width: 80, minHeight: 44, fontSize: "1rem" }} value={day} onChange={(e) => save(month, e.target.value)}>
        <option value="">Jour</option>
        {Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0")).map((d) => (
          <option key={d} value={d}>{Number(d)}</option>
        ))}
      </select>
      <select className="admin-input" aria-label={`Mois de fête de ${name}`} style={{ width: 130, minHeight: 44, fontSize: "1rem" }} value={month} onChange={(e) => save(e.target.value, day)}>
        <option value="">Mois</option>
        {MONTHS.map((m, i) => (
          <option key={m} value={String(i + 1).padStart(2, "0")}>{m}</option>
        ))}
      </select>
      {msg ? <span role="status" className="mda-muted" style={{ fontSize: "0.8rem" }}>{msg}</span> : null}
    </div>
  );
}
