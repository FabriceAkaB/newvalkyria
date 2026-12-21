"use client";

import { AlertTriangle, CalendarClock, CheckCircle2, Shirt, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { JERSEY_RULE, JERSEY_SEASONS, JERSEY_TASK_LEAD_DAYS, jerseyName, type JerseySeason, type JerseySettings } from "@/lib/season-jersey";

/** Maillot de la saison (JP, 4 déc. 2026, « hyper important ») : la règle, la couleur de chaque saison, ce qui reste
 *  à donner cette saison et la prochaine commande. En haut de l'Inventaire du matériel. */

export interface JerseyCardData {
  settings: JerseySettings;
  current: { seasonLabel: string; kind: JerseySeason; girls: number; delivered: number } | null;
  orders: { kind: JerseySeason; seasonLabel: string; orderBy: string; taskFrom: string; quantity: number }[];
}

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const monthDayLabel = (md: string) => `${Number(md.slice(3, 5)) === 1 ? "1er" : Number(md.slice(3, 5))} ${MONTHS[Number(md.slice(0, 2)) - 1]}`;
const dateLabel = (iso: string) => `${monthDayLabel(iso.slice(5))} ${iso.slice(0, 4)}`;
const money = (cents: number) => `${Math.round(cents / 100).toLocaleString("fr-CA")} $`;
/** Prix d'un seul maillot : au cent près (24,50 $), sans décimales quand le montant est rond (25 $). */
const unitMoney = (cents: number) =>
  `${(cents / 100).toLocaleString("fr-CA", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })} $`;
const plural = (n: number, w: string) => `${n.toLocaleString("fr-CA")} ${w}${n > 1 ? "s" : ""}`;

const inputStyle: React.CSSProperties = { width: "100%", minHeight: 44, padding: "10px 12px", fontSize: "1rem", boxSizing: "border-box" };
const labelStyle: React.CSSProperties = { fontSize: "0.8rem", fontWeight: 500, color: "var(--adm-text-2)" };

const toCents = (s: string): number | null => {
  const t = s.replace(",", ".").replace(/\s|\$/g, "");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
};

export function SeasonJerseyCard({ data, error }: { data: JerseyCardData | null; error: string | null }) {
  const [editing, setEditing] = useState(false);
  if (!data) {
    return (
      <section className="mda-card" role="alert" style={{ color: "var(--adm-bad)" }}>
        Le maillot de la saison n’a pas pu être chargé ({error ?? "erreur"}). Rechargez la page dans un moment.
      </section>
    );
  }
  const { settings: s, current, orders } = data;
  const sameColor = !!s.colors.ete && s.colors.ete.toLowerCase() === s.colors.hiver.toLowerCase();
  const missingColor = JERSEY_SEASONS.filter((x) => !s.colors[x.kind]);
  const next = orders[0];
  const left = current ? Math.max(0, current.girls - current.delivered) : 0;

  return (
    <section className="mda-card" aria-labelledby="maillot-saison" style={{ boxShadow: "inset 3px 0 0 var(--adm-accent)", display: "grid", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0, flex: "1 1 320px" }}>
          <p className="mda-eyebrow">Règle de l’Académie</p>
          <h2 className="mda-h2" id="maillot-saison" style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 2 }}>
            <Shirt size={18} aria-hidden="true" /> Un maillot offert à chaque saison
          </h2>
          <p className="mda-sub" style={{ margin: 0, maxWidth: 640 }}>{JERSEY_RULE}</p>
        </div>
        {!editing ? (
          <button type="button" className="admin-btn-ghost" style={{ minHeight: 44 }} onClick={() => setEditing(true)}>
            Modifier
          </button>
        ) : null}
      </div>

      {editing ? (
        <JerseyForm settings={s} onDone={() => setEditing(false)} />
      ) : (
        <>
          <div className="mda-cols-2">
            {JERSEY_SEASONS.map((x) => {
              const color = s.colors[x.kind];
              const isNow = current?.kind === x.kind;
              return (
                <div key={x.kind} style={{ border: "1px solid var(--adm-line)", borderRadius: 10, padding: "12px 14px", display: "grid", gap: 4 }}>
                  <p className="mda-label" style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
                    {x.label}
                    {isNow ? <span className="mda-pill" data-tone="accent">Saison en cours</span> : null}
                  </p>
                  <p style={{ margin: 0, fontWeight: 600, fontSize: "1.05rem", color: color ? "var(--adm-text)" : "var(--adm-warn)", display: "flex", alignItems: "center", gap: 6 }}>
                    {color ? null : <AlertTriangle size={16} aria-hidden="true" />}
                    {color ? `${jerseyName(x.kind)} ${color}` : "Couleur à choisir"}
                  </p>
                  <p style={{ margin: 0, fontSize: "0.9rem", color: s.coachColors[x.kind] ? "var(--adm-text-2)" : "var(--adm-warn)" }}>
                    Coachs : {s.coachColors[x.kind] || "couleur à choisir"}
                  </p>
                  <p className="mda-muted" style={{ margin: 0, fontSize: "0.8rem" }}>Commander avant le {monthDayLabel(s.orderBy[x.kind])}</p>
                </div>
              );
            })}
          </div>

          {sameColor ? (
            <p style={{ margin: 0, color: "var(--adm-warn)", display: "flex", gap: 6, alignItems: "flex-start", fontSize: "0.9rem" }}>
              <AlertTriangle size={16} aria-hidden="true" style={{ flex: "none", marginTop: 2 }} /> Les deux saisons ont la même couleur : la règle demande une autre couleur pour l’hiver.
            </p>
          ) : missingColor.length ? (
            <p style={{ margin: 0, color: "var(--adm-warn)", display: "flex", gap: 6, alignItems: "flex-start", fontSize: "0.9rem" }}>
              <AlertTriangle size={16} aria-hidden="true" style={{ flex: "none", marginTop: 2 }} /> Choisissez la couleur {missingColor.length === 2 ? "de l’été et de l’hiver" : missingColor[0].kind === "ete" ? "de l’été" : "de l’hiver"} avec « Modifier » : elle s’affiche ensuite dans le kit d’inscription et dans la tâche de commande.
            </p>
          ) : null}

          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
            {current ? (
              <li style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                {left ? <Shirt size={16} aria-hidden="true" style={{ flex: "none", marginTop: 3, color: "var(--adm-text-2)" }} /> : <CheckCircle2 size={16} aria-hidden="true" style={{ flex: "none", marginTop: 3, color: "var(--adm-good)" }} />}
                <span>
                  <strong>{current.seasonLabel}</strong> : {plural(current.girls, "fille")} inscrite{current.girls > 1 ? "s" : ""}, donc {plural(current.girls, "maillot")} à donner ;{" "}
                  <span className="mda-tnum">{current.delivered.toLocaleString("fr-CA")}</span> remis{left ? `, ${left.toLocaleString("fr-CA")} à remettre` : ", tous remis"}.{" "}
                  <Link href="/admin/uniformes/kit-inscription" style={{ color: "var(--adm-accent)" }}>
                    Voir qui l’a reçu
                  </Link>
                </span>
              </li>
            ) : null}
            {next ? (
              <li style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                <CalendarClock size={16} aria-hidden="true" style={{ flex: "none", marginTop: 3, color: "var(--adm-text-2)" }} />
                <span>
                  Prochaine commande : <strong>{next.kind === "ete" ? "maillots d’été" : "maillots d’hiver"} de la saison {next.seasonLabel}</strong>
                  {next.quantity ? `, environ ${next.quantity.toLocaleString("fr-CA")}` : ""}, avant le {dateLabel(next.orderBy)}. La tâche arrive dans ta journée {JERSEY_TASK_LEAD_DAYS} jours avant, le {dateLabel(next.taskFrom)}.
                </span>
              </li>
            ) : null}
            <li style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
              <Wallet size={16} aria-hidden="true" style={{ flex: "none", marginTop: 3, color: "var(--adm-text-2)" }} />
              <span>
                {s.unitCostCents !== null ? (
                  <>
                    {unitMoney(s.unitCostCents)} par maillot, soit {unitMoney(s.unitCostCents * 2)} par fille par année
                    {current ? `, environ ${money(s.unitCostCents * current.girls)} pour la saison en cours` : ""}. Payé par l’académie, jamais facturé aux parents : à compter dans ce qui est inclus pour chaque inscrite, dans le calculateur de lancement.
                  </>
                ) : (
                  <span style={{ color: "var(--adm-text-2)" }}>Coût d’un maillot à préciser avec « Modifier » : il sert au budget de chaque saison.</span>
                )}
              </span>
            </li>
          </ul>
        </>
      )}
    </section>
  );
}

function MonthDay({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const m = value.slice(0, 2);
  const d = Number(value.slice(3, 5));
  const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][Number(m) - 1] ?? 31;
  return (
    <span style={{ display: "flex", gap: 8 }}>
      <select id={id} aria-label="Jour" className="admin-input" style={{ ...inputStyle, width: 88 }} value={d} onChange={(e) => onChange(`${m}-${String(e.target.value).padStart(2, "0")}`)}>
        {Array.from({ length: days }, (_, i) => i + 1).map((n) => (
          <option key={n} value={n}>
            {n === 1 ? "1er" : n}
          </option>
        ))}
      </select>
      <select
        aria-label="Mois"
        className="admin-input"
        style={inputStyle}
        value={m}
        onChange={(e) => {
          const nm = e.target.value;
          const max = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][Number(nm) - 1];
          onChange(`${nm}-${String(Math.min(d, max)).padStart(2, "0")}`);
        }}
      >
        {MONTHS.map((name, i) => (
          <option key={name} value={String(i + 1).padStart(2, "0")}>
            {name}
          </option>
        ))}
      </select>
    </span>
  );
}

function JerseyForm({ settings, onDone }: { settings: JerseySettings; onDone: () => void }) {
  const router = useRouter();
  const [ete, setEte] = useState(settings.colors.ete);
  const [hiver, setHiver] = useState(settings.colors.hiver);
  const [coachColors, setCoachColors] = useState(settings.coachColors);
  const [cost, setCost] = useState(settings.unitCostCents === null ? "" : String(settings.unitCostCents / 100).replace(".", ","));
  const [orderBy, setOrderBy] = useState(settings.orderBy);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const unitCostCents = toCents(cost);
    if (cost.trim() && unitCostCents === null) {
      setMsg("Coût invalide : un montant en dollars, par exemple 24,50.");
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/inventaire", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "jersey-settings", colors: { ete: ete.trim(), hiver: hiver.trim() }, coachColors: { ete: coachColors.ete.trim(), hiver: coachColors.hiver.trim() }, unitCostCents, orderBy })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? "Erreur : réessayez dans un instant.");
      router.refresh();
      onDone();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} style={{ display: "grid", gap: 14 }}>
      <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
        <label style={{ display: "grid", gap: 6 }}>
          <span style={labelStyle}>Couleur du maillot d’été</span>
          <input className="admin-input" style={inputStyle} value={ete} onChange={(e) => setEte(e.target.value)} placeholder="Ex. bleu royal" maxLength={40} autoComplete="off" />
        </label>
        <label style={{ display: "grid", gap: 6 }}>
          <span style={labelStyle}>Couleur du maillot d’hiver</span>
          <input className="admin-input" style={inputStyle} value={hiver} onChange={(e) => setHiver(e.target.value)} placeholder="Ex. noir" maxLength={40} autoComplete="off" />
        </label>
        <label style={{ display: "grid", gap: 6 }}>
          <span style={labelStyle}>Couleur des coachs l’été</span>
          <input className="admin-input" style={inputStyle} value={coachColors.ete} onChange={(e) => setCoachColors({ ...coachColors, ete: e.target.value })} maxLength={40} autoComplete="off" />
        </label>
        <label style={{ display: "grid", gap: 6 }}>
          <span style={labelStyle}>Couleur des coachs l’hiver</span>
          <input className="admin-input" style={inputStyle} value={coachColors.hiver} onChange={(e) => setCoachColors({ ...coachColors, hiver: e.target.value })} maxLength={40} autoComplete="off" />
        </label>
        <label style={{ display: "grid", gap: 6 }}>
          <span style={labelStyle}>Coût d’un maillot pour l’académie ($)</span>
          <input className="admin-input" style={inputStyle} inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="Ex. 24,50" />
        </label>
        <div style={{ display: "grid", gap: 6 }}>
          <label htmlFor="jersey-ete-date" style={labelStyle}>
            Commander les maillots d’été avant le
          </label>
          <MonthDay id="jersey-ete-date" value={orderBy.ete} onChange={(v) => setOrderBy({ ...orderBy, ete: v })} />
        </div>
        <div style={{ display: "grid", gap: 6 }}>
          <label htmlFor="jersey-hiver-date" style={labelStyle}>
            Commander les maillots d’hiver avant le
          </label>
          <MonthDay id="jersey-hiver-date" value={orderBy.hiver} onChange={(v) => setOrderBy({ ...orderBy, hiver: v })} />
        </div>
      </div>
      <p className="mda-muted" style={{ margin: 0, fontSize: "0.8rem" }}>
        La tâche « Commander les maillots » arrive dans ta journée {JERSEY_TASK_LEAD_DAYS} jours avant chaque date, avec la couleur et la quantité.
      </p>
      {msg ? (
        <p role="alert" style={{ margin: 0, color: "var(--adm-bad)" }}>
          {msg}
        </p>
      ) : null}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="submit" className="admin-btn-primary" style={{ minHeight: 44 }} disabled={busy}>
          {busy ? "Enregistrement…" : "Enregistrer"}
        </button>
        <button type="button" className="admin-btn-ghost" style={{ minHeight: 44 }} onClick={onDone} disabled={busy}>
          Annuler
        </button>
      </div>
    </form>
  );
}
