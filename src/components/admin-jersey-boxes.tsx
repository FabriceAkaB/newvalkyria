"use client";

import { MapPin, Phone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { BOX_COST_ITEMS, BOX_STEPS, boxCost, boxStep, countSteps, duplicateNumbers, sizeCounts, type BoxCosts, type BoxInfo, type BoxStep } from "@/lib/jersey-box";
import type { UniformKitRow } from "@/lib/uniform-kits-repo";

/** Admin : la boîte de chaque fille. On filtre par la prochaine étape ; la tournée du jour se coche au téléphone. */

async function call(method: "POST" | "PUT", body: unknown) {
  const res = await fetch("/api/admin/uniform-kits", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error ?? "Erreur : réessayez dans un instant.");
}

const field: React.CSSProperties = { width: "100%", minHeight: 44, fontSize: "1rem", boxSizing: "border-box" };
const money = (c: number) => `${(c / 100).toLocaleString("fr-CA", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })} $`;
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const idOf = (r: UniformKitRow) => `${r.sourceType}:${r.sourceId}`;

function BoxForm({ row, onDone }: { row: UniformKitRow; onDone: () => void }) {
  const router = useRouter();
  const [b, setB] = useState<BoxInfo>(row.box);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const input = (k: "shirtSize" | "shortSize" | "sockSize" | "shirtName" | "shirtNumber" | "address" | "note" | "carrier" | "tracking", label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label>
      <span className="mda-label">{label}</span>
      <input className="admin-input" style={field} value={b[k]} onChange={(e) => setB({ ...b, [k]: e.target.value })} autoComplete="off" {...extra} />
    </label>
  );
  return (
    <form
      style={{ display: "grid", gap: 12, padding: "12px 0" }}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(null);
        try {
          await call("POST", { action: "box", seasonKey: row.seasonKey, sourceType: row.sourceType, sourceId: row.sourceId, box: b });
          router.refresh();
          onDone();
        } catch (x) {
          setErr(x instanceof Error ? x.message : "Erreur");
        } finally {
          setBusy(false);
        }
      }}
    >
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))" }}>
        {input("shirtSize", "Taille du chandail", { maxLength: 20 })}
        {input("shortSize", "Taille du short", { maxLength: 20 })}
        {input("sockSize", "Taille des bas", { maxLength: 20 })}
        {input("shirtName", "Nom dans le dos", { maxLength: 30 })}
        {input("shirtNumber", "Numéro", { inputMode: "numeric", maxLength: 3 })}
      </div>
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))" }}>
        {input("address", "Adresse de livraison", { maxLength: 200 })}
        {input("note", "Note pour la tournée", { maxLength: 300 })}
        {input("carrier", "Transporteur (si envoyée)", { maxLength: 40, placeholder: "Postes Canada" })}
        {input("tracking", "Numéro de suivi", { maxLength: 40 })}
        <label>
          <span className="mda-label">Livrée le</span>
          <input className="admin-input" type="date" style={field} value={b.deliverOn ?? ""} onChange={(e) => setB({ ...b, deliverOn: e.target.value || null })} />
        </label>
      </div>
      <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
        <label style={{ display: "inline-flex", gap: 8, alignItems: "center", minHeight: 44 }}>
          <input type="checkbox" checked={b.ready} onChange={(e) => setB({ ...b, ready: e.target.checked })} /> Boîte montée et étiquetée
        </label>
        <label style={{ display: "inline-flex", gap: 8, alignItems: "center", minHeight: 44 }}>
          <input type="checkbox" checked={b.videoReceived} onChange={(e) => setB({ ...b, videoReceived: e.target.checked })} /> Vidéo de l&apos;ouverture reçue
        </label>
      </div>
      {err ? <p role="alert" style={{ margin: 0, color: "var(--adm-bad)" }}>{err}</p> : null}
      <div style={{ display: "flex", gap: 8 }}>
        <button type="submit" className="admin-btn-primary" style={{ minHeight: 44 }} disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer"}</button>
        <button type="button" className="admin-btn-ghost" style={{ minHeight: 44 }} onClick={onDone}>Fermer</button>
      </div>
    </form>
  );
}

function CostCard({ costs, girls }: { costs: BoxCosts; girls: number }) {
  const router = useRouter();
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(BOX_COST_ITEMS.map(({ id }) => [id, costs[id] === null ? "" : String(costs[id]! / 100).replace(".", ",")])));
  const [msg, setMsg] = useState<string | null>(null);
  const parsed = Object.fromEntries(BOX_COST_ITEMS.map(({ id }) => {
    const t = v[id].replace(",", ".").replace(/[\s $]/g, "");
    return [id, t && Number(t) >= 0 ? Math.round(Number(t) * 100) : null];
  })) as BoxCosts;
  const c = boxCost(parsed, girls);
  return (
    <details className="mda-card" style={{ marginTop: 16 }}>
      <summary style={{ cursor: "pointer", fontWeight: 600, minHeight: 28 }}>
        Ce que coûte une boîte : {c.missing.length === BOX_COST_ITEMS.length ? "— (prix à entrer)" : `${c.missing.length ? "au moins " : ""}${money(c.unitCents)}, soit ${money(c.totalCents)} pour ${girls} filles`}
      </summary>
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 200px), 1fr))", marginTop: 12 }}>
        {BOX_COST_ITEMS.map(({ id, label }) => (
          <label key={id}>
            <span className="mda-label">{label} ($)</span>
            <input className="admin-input" style={field} inputMode="decimal" value={v[id]} onChange={(e) => setV({ ...v, [id]: e.target.value })} />
          </label>
        ))}
      </div>
      {c.missing.length ? <p className="mda-muted" style={{ margin: "10px 0 0" }}>Il manque : {c.missing.join(", ").toLowerCase()}. Un article qu&apos;on n&apos;offre pas : écrire 0.</p> : null}
      <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 12 }}>
        <button
          type="button"
          className="admin-btn-primary"
          style={{ minHeight: 44 }}
          onClick={async () => {
            try {
              await call("POST", { action: "costs", costs: parsed });
              setMsg("Enregistré.");
              router.refresh();
            } catch (e) {
              setMsg(e instanceof Error ? e.message : "Erreur");
            }
          }}
        >
          Enregistrer les prix
        </button>
        {msg ? <span role="status">{msg}</span> : null}
      </div>
    </details>
  );
}

export function AdminJerseyBoxes({ rows, seasonId, seasons, costs, today }: { rows: UniformKitRow[]; seasonId: string; seasons: { id: string; label: string }[]; costs: BoxCosts | null; today: string }) {
  const router = useRouter();
  const [step, setStep] = useState<BoxStep | "toutes">("toutes");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const counts = useMemo(() => countSteps(rows), [rows]);
  const twins = useMemo(() => duplicateNumbers(rows), [rows]);
  const tours = useMemo(() => [...new Set(rows.filter((r) => !r.delivered && r.box.deliverOn).map((r) => r.box.deliverOn!))].sort(), [rows]);
  const shown = rows.filter((r) => (step === "toutes" || boxStep(r.box, r.delivered) === step) && `${r.playerName} ${r.parentName}`.toLowerCase().includes(query.trim().toLowerCase()));

  async function deliver(r: UniformKitRow) {
    const by = window.prompt("Remise en main propre par qui ?");
    if (!by?.trim()) return;
    setBusy(idOf(r));
    try {
      await call("PUT", { seasonKey: r.seasonKey, sourceType: r.sourceType, sourceId: r.sourceId, delivered: true, deliveredBy: by.trim() });
      router.refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(null);
    }
  }

  const chip = (id: BoxStep | "toutes", label: string, n: number) => (
    <button key={id} type="button" aria-pressed={step === id} className={step === id ? "admin-btn-primary" : "admin-btn-ghost"} style={{ minHeight: 44 }} onClick={() => setStep(id)}>
      {label} · {n}
    </button>
  );

  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <header>
          <p className="mda-eyebrow">Uniformes livrés à la maison</p>
          <h1 className="mda-h1">Boîtes à livrer</h1>
          <p className="mda-lead">
            Mesurer, choisir le nom et le numéro, monter la boîte, la livrer en main propre, recevoir la vidéo de l&apos;ouverture. Elle ne voit son chandail qu&apos;en ouvrant la boîte.
          </p>
        </header>

        <label style={{ display: "block", maxWidth: 320, marginTop: 12 }}>
          <span className="mda-label">Saison</span>
          <select className="admin-input" style={field} value={seasonId} onChange={(e) => router.push(`/admin/uniformes/boites?saison=${encodeURIComponent(e.target.value)}`)}>
            {seasons.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </label>

        {costs ? <CostCard costs={costs} girls={rows.length} /> : null}

        {tours.map((d) => {
          const list = rows.filter((r) => !r.delivered && r.box.deliverOn === d);
          return (
            <details key={d} open={d <= today} className="mda-card" style={{ marginTop: 16 }}>
              <summary style={{ cursor: "pointer", fontWeight: 600, minHeight: 28 }}>
                Tournée du {day(d)} : {list.length} boîte{list.length > 1 ? "s" : ""}
              </summary>
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {list.map((r) => (
                  <li key={idOf(r)} style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center", padding: "12px 0", borderTop: "1px solid var(--adm-line)" }}>
                    <span style={{ minWidth: 0, flex: "1 1 220px" }}>
                      <strong>{r.playerName}</strong> · {r.parentName}
                      <span className="mda-muted" style={{ display: "block" }}>{r.box.address || "Adresse à demander"}{r.box.note ? ` · ${r.box.note}` : ""}</span>
                    </span>
                    <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {r.box.address ? (
                        <a className="admin-btn-ghost" style={{ minHeight: 44, display: "inline-flex", alignItems: "center", gap: 6 }} href={`https://maps.apple.com/?daddr=${encodeURIComponent(r.box.address)}`} target="_blank" rel="noreferrer">
                          <MapPin size={16} aria-hidden /> Itinéraire
                        </a>
                      ) : null}
                      {r.parentPhone ? (
                        <a className="admin-btn-ghost" style={{ minHeight: 44, display: "inline-flex", alignItems: "center", gap: 6 }} href={`tel:${r.parentPhone.replace(/[^\d+]/g, "")}`}>
                          <Phone size={16} aria-hidden /> Appeler
                        </a>
                      ) : null}
                      <button type="button" className="admin-btn-primary" style={{ minHeight: 44 }} disabled={busy === idOf(r)} onClick={() => deliver(r)}>Remise</button>
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          );
        })}

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 20 }}>
          {chip("toutes", "Toutes", rows.length)}
          {BOX_STEPS.filter((s) => counts[s.id]).map((s) => chip(s.id, s.label, counts[s.id]))}
        </div>
        {twins.length ? <p style={{ color: "var(--adm-warn)" }}>Même numéro dans le même groupe, à corriger avant l&apos;impression : {twins.join(" ; ")}.</p> : null}
        {counts.mesurer < rows.length ? (
          <p className="mda-muted">
            À commander : chandails {sizeCounts(rows, "shirtSize").map((x) => `${x.size} × ${x.count}`).join(", ") || "—"} ; shorts {sizeCounts(rows, "shortSize").map((x) => `${x.size} × ${x.count}`).join(", ") || "—"} ; bas {sizeCounts(rows, "sockSize").map((x) => `${x.size} × ${x.count}`).join(", ") || "—"}.
          </p>
        ) : null}
        <input className="admin-input" type="search" aria-label="Chercher une joueuse ou un parent" placeholder="Chercher une joueuse ou un parent" style={{ ...field, maxWidth: 360, margin: "12px 0" }} value={query} onChange={(e) => setQuery(e.target.value)} />

        <ul className="mda-card" style={{ listStyle: "none", margin: 0 }}>
          {shown.length === 0 ? <li className="mda-muted">Aucune fille ici.</li> : null}
          {shown.map((r, i) => {
            const id = idOf(r);
            const st = BOX_STEPS.find((s) => s.id === boxStep(r.box, r.delivered))!;
            return (
              <li key={id} style={{ borderTop: i ? "1px solid var(--adm-line)" : undefined }}>
                <button type="button" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)} style={{ width: "100%", minHeight: 52, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, border: "none", background: "transparent", color: "var(--adm-text)", font: "inherit", textAlign: "left", cursor: "pointer", padding: "8px 0" }}>
                  <span style={{ minWidth: 0 }}>
                    <strong>{r.playerName}</strong>
                    <span className="mda-muted" style={{ display: "block", fontSize: "0.82rem" }}>
                      {r.ageLabel}
                      {r.box.shirtName || r.box.shirtNumber ? ` · ${r.box.shirtName} ${r.box.shirtNumber}` : ""}
                      {r.box.shirtSize ? ` · chandail ${r.box.shirtSize}` : ""}
                    </span>
                  </span>
                  <span className="mda-pill" data-tone={st.id === "fait" ? "good" : undefined}>{st.todo}</span>
                </button>
                {open === id ? <BoxForm row={r} onDone={() => setOpen(null)} /> : null}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
