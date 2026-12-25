"use client";

import { useState } from "react";

/** La liste du camp d'été : un courriel, une année, une ville. Rien à payer, aucun courriel automatique. */
export function CampInterestForm() {
  const [f, setF] = useState({ parentName: "", email: "", birthYear: "", city: "", site: "" });
  const [state, setState] = useState<"idle" | "busy" | "ok">("idle");
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  if (state === "ok") return <p role="status" style={{ fontSize: "1.1rem", color: "#fff" }}>C&apos;est noté, merci ! On vous écrit dès que les dates et les prix sont prêts.</p>;
  return (
    <form
      className="nv27-form nv27-form-fields"
      style={{ maxWidth: "40rem", marginTop: "1.25rem" }}
      onSubmit={async (e) => {
        e.preventDefault();
        setState("busy");
        setErr(null);
        const r = await fetch("/api/camp-interet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f), signal: AbortSignal.timeout(20_000) }).catch(() => null);
        const j = await r?.json().catch(() => null);
        if (r?.ok) return setState("ok");
        setErr(j?.error ?? "La connexion a coupé. Réessayez.");
        setState("idle");
      }}
    >
      <div className="nv27-grid2">
        <label className="insc-field"><span>Votre nom</span><input className="insc-input" required autoComplete="name" maxLength={120} value={f.parentName} onChange={set("parentName")} /></label>
        <label className="insc-field"><span>Courriel</span><input className="insc-input" type="email" required autoComplete="email" maxLength={160} value={f.email} onChange={set("email")} /></label>
      </div>
      <div className="nv27-grid2">
        <label className="insc-field"><span>Année de naissance de votre fille</span><select className="insc-input" required value={f.birthYear} onChange={set("birthYear")}><option value="">Choisir</option>{Array.from({ length: 11 }, (_, i) => 2022 - i).map((y) => <option key={y}>{y}</option>)}</select></label>
        <label className="insc-field"><span>Votre ville</span><input className="insc-input" required autoComplete="address-level2" maxLength={60} value={f.city} onChange={set("city")} /></label>
      </div>
      <input aria-hidden tabIndex={-1} autoComplete="off" value={f.site} onChange={set("site")} style={{ position: "absolute", left: -9999 }} />
      {err ? <p role="alert" style={{ color: "#ffb4c0", fontWeight: 600 }}>{err}</p> : null}
      <button disabled={state === "busy"} className="inline-flex items-center justify-center rounded-lg bg-accent px-6 py-3 text-sm font-bold uppercase" style={{ minHeight: 52, justifySelf: "start" }}>{state === "busy" ? "Un instant…" : "M'avertir en premier"}</button>
      <p style={{ fontSize: "0.9rem", color: "rgba(255,255,255,0.65)" }}>On vous écrit seulement pour les camps et nos programmes de filles. Vous pouvez nous demander de vous retirer en tout temps.</p>
    </form>
  );
}
