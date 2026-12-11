"use client";

import { useState } from "react";

import { earlyPriceOf } from "@/lib/private-program-pricing";
import type { PrivateProgram } from "@/lib/private-programs-repo";

/** Heure de Montréal (UTC-5 l'hiver, UTC-4 l'été) d'une date ISO, au format d'un champ datetime-local. */
function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour") === "24" ? "00" : get("hour")}:${get("minute")}`;
}

/** Champ datetime-local lu comme heure de Montréal → ISO avec le bon décalage. */
function fromLocalInput(value: string): string {
  const guess = new Date(`${value}:00Z`);
  const shown = new Date(toLocalInput(guess.toISOString()) + ":00Z");
  const offsetMs = shown.getTime() - guess.getTime();
  return new Date(guess.getTime() - offsetMs).toISOString();
}

const lines = (v: string) => v.split("\n").map((l) => l.trim()).filter(Boolean);

/** Texte et réglages de la page publique d'un programme privé (presentation) : liste d'attente, prix de lancement,
 *  introduction, ce qui est inclus, lieu, essai gratuit, première date du calendrier, nombre de pratiques et de matchs.
 *  Les autres clés de presentation (ex. marque FC Atlantic) sont gardées telles quelles. */
export function AdminProgramPageEditor({
  program,
  onSave,
  busy
}: {
  program: PrivateProgram;
  onSave: (patch: Record<string, unknown>) => Promise<void>;
  busy: boolean;
}) {
  const pres = (program.presentation ?? {}) as Record<string, unknown>;
  const early = earlyPriceOf(pres);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({
    waitlistOnly: Boolean(pres.waitlistOnly),
    intro: typeof pres.intro === "string" ? pres.intro : "",
    advantages: Array.isArray(pres.advantages) ? (pres.advantages as string[]).join("\n") : "",
    location: typeof pres.location === "string" ? pres.location : "",
    coaches: Array.isArray(pres.coaches) ? (pres.coaches as string[]).join(", ") : "",
    earlyPrice: early ? String(early.cents / 100) : "",
    earlyUntil: early ? toLocalInput(early.until) : "",
    trialDates: Array.isArray(pres.trialDates) ? (pres.trialDates as string[]).join(", ") : "",
    datesFrom: typeof pres.datesFrom === "string" ? pres.datesFrom : "",
    practices: program.practices_count != null ? String(program.practices_count) : "",
    matches: program.matches_count != null ? String(program.matches_count) : ""
  });
  const [error, setError] = useState<string | null>(null);
  const label: React.CSSProperties = { fontSize: "0.68rem", color: "var(--adm-text-2)", display: "block" };

  const save = async () => {
    setError(null);
    const next: Record<string, unknown> = { ...pres };
    const put = (key: string, value: unknown) => {
      if (value === undefined || value === "" || (Array.isArray(value) && value.length === 0)) delete next[key];
      else next[key] = value;
    };
    put("waitlistOnly", f.waitlistOnly || undefined);
    put("intro", f.intro.trim());
    put("advantages", lines(f.advantages));
    put("location", f.location.trim());
    put("coaches", f.coaches.split(",").map((c) => c.trim()).filter(Boolean));
    const trialDates = f.trialDates.split(/[ ,;]+/).filter(Boolean);
    if (trialDates.some((d) => !/^\d{4}-\d{2}-\d{2}$/.test(d))) return setError("Dates d'essai : écrire AAAA-MM-JJ, séparées par des virgules.");
    put("trialDates", trialDates);
    if (f.datesFrom && !/^\d{4}-\d{2}-\d{2}$/.test(f.datesFrom)) return setError("Première date : écrire AAAA-MM-JJ.");
    put("datesFrom", f.datesFrom);
    if (f.earlyPrice.trim()) {
      const cents = Math.round((parseFloat(f.earlyPrice.replace(",", ".")) || 0) * 100);
      if (!cents || !f.earlyUntil) return setError("Prix de lancement : indiquer le prix et la date de fin.");
      if (cents >= program.price_cents) return setError("Le prix de lancement doit être plus bas que le prix régulier.");
      put("earlyPrice", { cents, until: fromLocalInput(f.earlyUntil) });
    } else {
      delete next.earlyPrice;
    }
    const int = (v: string) => (v.trim() === "" ? undefined : Math.max(0, parseInt(v, 10) || 0));
    await onSave({ presentation: next, practicesCount: int(f.practices), matchesCount: int(f.matches) });
  };

  return (
    <div style={{ marginTop: "0.8rem", borderTop: "1px solid var(--adm-border)", paddingTop: "0.7rem" }}>
      <button className="admin-btn-ghost" style={{ fontSize: "0.72rem" }} onClick={() => setOpen((v) => !v)}>
        {open ? "Fermer la page du programme" : "Page du programme (texte, prix de lancement, essai)"}
      </button>
      {open && (
        <div style={{ display: "grid", gap: "0.55rem", marginTop: "0.7rem" }}>
          <label style={{ ...label, display: "flex", alignItems: "center", gap: "0.35rem" }}>
            <input type="checkbox" checked={f.waitlistOnly} onChange={(e) => setF({ ...f, waitlistOnly: e.target.checked })} />
            Liste d&apos;attente seulement (aucun prix ni date sur la page)
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
            <label style={label}>Prix de lancement ($)
              <input className="admin-input" style={{ width: "100%" }} placeholder="vide = aucun" value={f.earlyPrice} onChange={(e) => setF({ ...f, earlyPrice: e.target.value })} />
            </label>
            <label style={label}>Jusqu&apos;au (heure de Montréal)
              <input type="datetime-local" className="admin-input" style={{ width: "100%" }} value={f.earlyUntil} onChange={(e) => setF({ ...f, earlyUntil: e.target.value })} />
            </label>
            <label style={label}>Nombre de pratiques
              <input type="number" min={0} className="admin-input" style={{ width: "100%" }} value={f.practices} onChange={(e) => setF({ ...f, practices: e.target.value })} />
            </label>
            <label style={label}>Matchs inclus
              <input type="number" min={0} className="admin-input" style={{ width: "100%" }} value={f.matches} onChange={(e) => setF({ ...f, matches: e.target.value })} />
            </label>
            <label style={label}>Calendrier affiché à partir du (AAAA-MM-JJ)
              <input className="admin-input" style={{ width: "100%" }} placeholder="vide = toutes les séances" value={f.datesFrom} onChange={(e) => setF({ ...f, datesFrom: e.target.value })} />
            </label>
            <label style={label}>Mardis d&apos;essai gratuit (AAAA-MM-JJ)
              <input className="admin-input" style={{ width: "100%" }} placeholder="vide = tous les mardis" value={f.trialDates} onChange={(e) => setF({ ...f, trialDates: e.target.value })} />
            </label>
          </div>
          <label style={label}>Texte d&apos;introduction
            <textarea className="admin-input" rows={4} style={{ width: "100%" }} value={f.intro} onChange={(e) => setF({ ...f, intro: e.target.value })} />
          </label>
          <label style={label}>Ce qui est inclus (une ligne par avantage)
            <textarea className="admin-input" rows={5} style={{ width: "100%" }} value={f.advantages} onChange={(e) => setF({ ...f, advantages: e.target.value })} />
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
            <label style={label}>Lieu (si aucune date)
              <input className="admin-input" style={{ width: "100%" }} value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} />
            </label>
            <label style={label}>Entraîneurs (séparés par des virgules)
              <input className="admin-input" style={{ width: "100%" }} value={f.coaches} onChange={(e) => setF({ ...f, coaches: e.target.value })} />
            </label>
          </div>
          {error && <p style={{ fontSize: "0.72rem", color: "var(--adm-bad)", margin: 0 }}>{error}</p>}
          <div>
            <button className="admin-btn-primary" style={{ fontSize: "0.74rem" }} disabled={busy} onClick={save}>
              {busy ? "..." : "Enregistrer la page"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
