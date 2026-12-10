"use client";

import { useState } from "react";

import { AcquisitionFields } from "@/components/acquisition-fields";
import { EMPTY_ACQUISITION, acquisitionErrors, firstAcquisitionError, toAcquisitionPayload, type AcquisitionValue } from "@/lib/acquisition-core";

/** Formulaire de l'aimant à prospects (/routine-maison) : le courriel du parent contre la routine de 10 minutes. */
export function RoutineMagnetForm({ initialSource, routine }: { initialSource: { source: string; detail: string } | null; routine: { gesture: string; tip: string; execution: string | null }[] }) {
  const [form, setForm] = useState({ parentName: "", parentEmail: "", girlFirstName: "", birthYear: "", site: "" });
  const [acquisition, setAcquisition] = useState<AcquisitionValue>(initialSource ? { ...EMPTY_ACQUISITION, source: initialSource.source as AcquisitionValue["source"], detail: initialSource.detail } : EMPTY_ACQUISITION);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const errs = acquisitionErrors(acquisition);
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const years = Array.from({ length: 13 }, (_, i) => 2010 + i);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    setError(null);
    const acqError = firstAcquisitionError(errs);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.parentEmail.trim())) return setError("Entrez votre courriel pour recevoir la routine.");
    if (acqError) return setError(acqError);
    setBusy(true);
    try {
      const res = await fetch("/api/routine-maison", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, acquisition: toAcquisitionPayload(acquisition) }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? "Erreur, réessayez.");
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur, réessayez.");
    } finally {
      setBusy(false);
    }
  };

  if (sent)
    return (
      <div style={{ display: "grid", gap: 10 }}>
        <p className="insc-hero-sub" role="status" style={{ margin: 0 }}>
          C&apos;est envoyé ! La routine est aussi dans votre boîte courriel. Voici les 10 gestes, une minute chacun.
        </p>
        {routine.map((r, i) => (
          <div key={i} style={{ borderTop: "1px solid rgba(255,255,255,0.1)", paddingTop: 10 }}>
            <p style={{ margin: 0, fontSize: "0.8rem", color: "#c9b3e6", fontWeight: 700 }}>
              Minute {i + 1} · {r.gesture}
            </p>
            {r.execution ? <p style={{ margin: "6px 0 0", color: "#fff" }}>{r.execution}</p> : null}
            <p style={{ margin: "6px 0 0", color: "rgba(255,255,255,0.75)" }}>{r.tip}</p>
          </div>
        ))}
      </div>
    );

  return (
    <form onSubmit={submit} className="nv27-form-fields" noValidate>
      <div className="nv27-grid2">
        <label className="insc-field">
          <span>Votre courriel *</span>
          <input type="email" className="insc-input" autoComplete="email" value={form.parentEmail} onChange={(e) => set("parentEmail", e.target.value)} />
        </label>
        <label className="insc-field">
          <span>Votre prénom</span>
          <input className="insc-input" autoComplete="given-name" value={form.parentName} onChange={(e) => set("parentName", e.target.value)} />
        </label>
      </div>
      <div className="nv27-grid2">
        <label className="insc-field">
          <span>Prénom de votre fille</span>
          <input className="insc-input" value={form.girlFirstName} onChange={(e) => set("girlFirstName", e.target.value)} />
        </label>
        <label className="insc-field">
          <span>Son année de naissance</span>
          <select className="insc-input" value={form.birthYear} onChange={(e) => set("birthYear", e.target.value)}>
            <option value="">Choisir</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
      </div>
      <input type="text" name="site" tabIndex={-1} autoComplete="off" aria-hidden="true" value={form.site} onChange={(e) => set("site", e.target.value)} style={{ position: "absolute", left: "-9999px", width: 1, height: 1 }} />
      <AcquisitionFields value={acquisition} onChange={setAcquisition} errors={tried ? errs : undefined} showBusiness={false} showFamily={false} />
      {error ? <p className="nv27-pay-error">{error}</p> : null}
      <button type="submit" className="nv27-btn-primary" disabled={busy}>
        {busy ? "Envoi…" : "Recevoir la routine gratuite"}
      </button>
      <p className="insc-hero-sub" style={{ margin: 0, fontSize: "0.8rem" }}>
        Votre courriel sert seulement à vous envoyer la routine et des nouvelles de l&apos;académie. Aucune vidéo de votre fille n&apos;est demandée.
      </p>
    </form>
  );
}
