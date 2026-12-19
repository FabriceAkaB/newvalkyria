"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Page d'offre d'une académie partenaire : sa réponse (oui en argent, oui en crédit, non) et ses textes à copier. */

const button: React.CSSProperties = { minHeight: 48, padding: "12px 20px", borderRadius: 10, border: "1px solid #5b2a86", background: "#5b2a86", color: "#fff", fontWeight: 700, fontSize: "1rem", cursor: "pointer" };
const ghost: React.CSSProperties = { ...button, background: "#fff", color: "#5b2a86" };
const input: React.CSSProperties = { width: "100%", minHeight: 44, padding: "10px 12px", borderRadius: 10, border: "1px solid #b9aeca", fontSize: "1rem", color: "#1d1730", background: "#fff", boxSizing: "border-box" };

async function send(token: string, body: Record<string, unknown>) {
  const res = await fetch(`/api/partenaire-club/${token}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Une erreur est survenue. Réessayez.");
}

export function PartnerAnswer({ token, club, cash, credit, messageDay, today }: { token: string; club: string; cash: string; credit: string; messageDay: string; today: string }) {
  const router = useRouter();
  const [reward, setReward] = useState<"argent" | "credit">("argent");
  const [messageOn, setMessageOn] = useState(messageDay);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void send(token, { action: "view" }).catch(() => null);
  }, [token]);

  const answer = async (accept: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await send(token, { action: "answer", accept, reward, name, note, messageOn: messageOn || null });
      router.refresh();
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Une erreur est survenue. Réessayez.");
      setBusy(false);
    }
  };

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <fieldset style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 8 }}>
        <legend style={{ fontWeight: 700, padding: 0, marginBottom: 8 }}>Votre part, comment la voulez-vous ?</legend>
        {([["argent", cash], ["credit", credit]] as const).map(([id, label]) => (
          <label key={id} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "12px 14px", borderRadius: 10, border: `1px solid ${reward === id ? "#5b2a86" : "#d9d1e4"}`, background: reward === id ? "#f5effc" : "#fff", cursor: "pointer", lineHeight: 1.45 }}>
            <input type="radio" name="reward" checked={reward === id} onChange={() => setReward(id)} style={{ marginTop: 4 }} />
            {label}
          </label>
        ))}
      </fieldset>
      <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>
        Quel jour envoyez-vous le message à vos familles ?
        <input style={input} type="date" min={today} value={messageOn} onChange={(e) => setMessageOn(e.target.value)} />
      </label>
      <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>
        Votre nom
        <input style={input} value={name} maxLength={120} autoComplete="name" onChange={(e) => setName(e.target.value)} />
      </label>
      <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>
        Un mot ou une question (facultatif)
        <textarea style={{ ...input, minHeight: 80 }} value={note} maxLength={1000} placeholder="Ex. Nous avons 6 filles, de 2014 à 2016." onChange={(e) => setNote(e.target.value)} />
      </label>
      <p style={{ margin: 0, color: "#5d566b", fontSize: "0.9rem", lineHeight: 1.5 }}>En acceptant, vous confirmez que vous pouvez répondre au nom de {club}. Vous pouvez arrêter quand vous voulez.</p>
      {error ? <p role="alert" style={{ margin: 0, color: "#b3261e", fontWeight: 600 }}>{error}</p> : null}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button type="button" style={button} disabled={busy} onClick={() => answer(true)}>{busy ? "Un instant…" : "Oui, je veux mon programme filles"}</button>
        <button type="button" style={ghost} disabled={busy} onClick={() => answer(false)}>Pas pour nous</button>
      </div>
    </div>
  );
}

export function CopyBlock({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div style={{ display: "grid", gap: 10, justifyItems: "start" }}>
      <p style={{ margin: 0, padding: "12px 14px", borderRadius: 10, background: "#f5f3f8", whiteSpace: "pre-line", overflowWrap: "anywhere", lineHeight: 1.5, width: "100%", boxSizing: "border-box", userSelect: "all" }}>{text}</p>
      <button type="button" style={button} onClick={() => navigator.clipboard?.writeText(text).then(() => setCopied(true), () => setCopied(false))}>{copied ? "Copié" : label}</button>
    </div>
  );
}

/** « C'est envoyé » : le jour où le message est vraiment parti. Modifiable, au cas où la date est mauvaise. */
export function MessageSent({ token, sentOn, today }: { token: string; sentOn: string | null; today: string }) {
  const router = useRouter();
  const [on, setOn] = useState(sentOn ?? today);
  const [state, setState] = useState<"idle" | "busy" | "ok">("idle");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      style={{ display: "grid", gap: 10 }}
      onSubmit={async (e) => {
        e.preventDefault();
        setState("busy");
        setError(null);
        try {
          await send(token, { action: "sent", on });
          setState("ok");
          router.refresh();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Une erreur est survenue. Réessayez.");
          setState("idle");
        }
      }}
    >
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
        <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>
          Envoyé le
          <input style={{ ...input, width: 180 }} type="date" required max={today} value={on} onChange={(e) => setOn(e.target.value)} />
        </label>
        <button style={sentOn ? ghost : button} disabled={state === "busy"}>{sentOn ? "Changer la date" : "C'est envoyé"}</button>
      </div>
      {state === "ok" ? <p role="status" style={{ margin: 0, color: "#1f6b3a", fontWeight: 600 }}>C&apos;est noté, merci !</p> : null}
      {error ? <p role="alert" style={{ margin: 0, color: "#b3261e", fontWeight: 600 }}>{error}</p> : null}
    </form>
  );
}
