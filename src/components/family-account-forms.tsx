"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { openFamilyPage } from "@/lib/open-family-page";

/** Mot de passe oublié, choisir ou changer son mot de passe, nom, autorisation photo (espace famille). */

const post = async (url: string, body: unknown): Promise<string | null> => {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (res?.ok) return null;
  const j = await res?.json().catch(() => null);
  return j?.error ?? "Pas enregistré. Vérifiez votre connexion et réessayez.";
};

function Field({ label, type = "text", value, onChange, autoComplete, help }: { label: string; type?: string; value: string; onChange: (v: string) => void; autoComplete?: string; help?: string }) {
  return (
    <label className="insc-field">
      <span>{label}</span>
      <input className="insc-input" type={type} required value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} />
      {help ? <small className="parent-muted" style={{ fontSize: "0.82rem" }}>{help}</small> : null}
    </label>
  );
}
const err = (t: string | null) => (t ? <p role="alert" style={{ margin: 0, color: "var(--adm-bad)", fontSize: "0.9rem" }}>{t}</p> : null);

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  if (state === "sent")
    return (
      <div className="parent-card" role="status">
        <h2 style={{ marginTop: 0 }}>Regardez vos courriels</h2>
        <p className="parent-muted" style={{ margin: 0 }}>Si un compte existe avec {email}, un lien vient d&apos;y être envoyé. Il est valide 2 heures. Rien reçu après quelques minutes ? Regardez dans les indésirables.</p>
      </div>
    );
  return (
    <form
      style={{ display: "grid", gap: 16 }}
      onSubmit={async (e) => {
        e.preventDefault();
        setState("busy");
        const p = await post("/api/compte/oubli", { email });
        setError(p);
        setState(p ? "idle" : "sent");
      }}
    >
      <Field label="Courriel de votre compte" type="email" value={email} onChange={setEmail} autoComplete="email" />
      {err(error)}
      <button className="nv27-btn-primary" disabled={state === "busy"}>{state === "busy" ? "Envoi…" : "Recevoir un lien"}</button>
    </form>
  );
}

export function NewPasswordForm({ token }: { token: string }) {
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      style={{ display: "grid", gap: 16 }}
      onSubmit={async (e) => {
        e.preventDefault();
        if (pw !== again) return setError("Les deux mots de passe ne sont pas pareils.");
        setBusy(true);
        const p = await post("/api/compte/mot-de-passe", { token, password: pw });
        if (p) {
          setError(p);
          setBusy(false);
          return;
        }
        openFamilyPage("/compte/espace");
      }}
    >
      <Field label="Nouveau mot de passe" type="password" value={pw} onChange={setPw} autoComplete="new-password" help="Au moins 8 caractères, avec une lettre et un chiffre." />
      <Field label="Encore une fois" type="password" value={again} onChange={setAgain} autoComplete="new-password" />
      {err(error)}
      {error?.includes("nouveau") ? <Link href="/compte/mot-de-passe-oublie" className="parent-link">Demander un nouveau lien</Link> : null}
      <button className="nv27-btn-primary" disabled={busy}>{busy ? "Un instant…" : "Enregistrer et entrer"}</button>
    </form>
  );
}

export function ProfileForm({ fullName }: { fullName: string }) {
  const router = useRouter();
  const [name, setName] = useState(fullName);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      style={{ display: "grid", gap: 12 }}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const p = await post("/api/compte/profil", { fullName: name });
        setMsg(p ? { ok: false, text: p } : { ok: true, text: "Enregistré." });
        setBusy(false);
        if (!p) router.refresh();
      }}
    >
      <Field label="Votre nom" value={name} onChange={setName} autoComplete="name" />
      {msg ? <p role="status" style={{ margin: 0, color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)", fontSize: "0.9rem" }}>{msg.text}</p> : null}
      <button className="nv27-btn-ghost" style={{ justifySelf: "start", minHeight: 44 }} disabled={busy || name.trim() === fullName.trim()}>Enregistrer mon nom</button>
    </form>
  );
}

export function ChangePasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      style={{ display: "grid", gap: 12 }}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const p = await post("/api/compte/mot-de-passe", { current, password: next });
        setMsg(p ? { ok: false, text: p } : { ok: true, text: "Mot de passe changé. Vos autres appareils ont été déconnectés." });
        if (!p) {
          setCurrent("");
          setNext("");
        }
        setBusy(false);
      }}
    >
      <Field label="Mot de passe actuel" type="password" value={current} onChange={setCurrent} autoComplete="current-password" />
      <Field label="Nouveau mot de passe" type="password" value={next} onChange={setNext} autoComplete="new-password" help="Au moins 8 caractères, avec une lettre et un chiffre." />
      {msg ? <p role="status" style={{ margin: 0, color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)", fontSize: "0.9rem" }}>{msg.text}</p> : null}
      <button className="nv27-btn-ghost" style={{ justifySelf: "start", minHeight: 44 }} disabled={busy}>Changer mon mot de passe</button>
    </form>
  );
}

export function ImageConsentForm({ registrationId, firstName, initial }: { registrationId: string; firstName: string; initial: "oui" | "non" | "sans-reponse" }) {
  const router = useRouter();
  const [state, setState] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const answer = async (consent: boolean) => {
    setBusy(true);
    const p = await post("/api/compte/autorisation", { registrationId, consent });
    setBusy(false);
    setError(p);
    if (p) return;
    setState(consent ? "oui" : "non");
    router.refresh();
  };
  const b = (on: boolean): React.CSSProperties => ({ minHeight: 44, padding: "0 16px", borderRadius: 8, fontWeight: 600, cursor: "pointer", border: `1px solid ${on ? "var(--adm-accent-strong)" : "var(--adm-border)"}`, background: on ? "var(--adm-accent-strong)" : "var(--adm-surface)", color: on ? "var(--adm-on-accent)" : "var(--adm-text)" });
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <p style={{ margin: 0, fontWeight: 600 }}>{firstName}</p>
      <div role="group" aria-label={`Photos et vidéos de ${firstName}`} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" style={b(state === "oui")} aria-pressed={state === "oui"} disabled={busy} onClick={() => answer(true)}>J&apos;autorise</button>
        <button type="button" style={b(state === "non")} aria-pressed={state === "non"} disabled={busy} onClick={() => answer(false)}>Je n&apos;autorise pas</button>
      </div>
      <p className="parent-muted" style={{ margin: 0, fontSize: "0.85rem" }}>{state === "oui" ? "Autorisé. Vous pouvez changer d'avis en tout temps." : state === "non" ? "Pas autorisé. Vous pouvez changer d'avis en tout temps." : "Pas encore répondu : aucune photo d'elle n'est publiée."}</p>
      {err(error)}
    </div>
  );
}
