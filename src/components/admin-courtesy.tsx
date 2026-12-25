"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { safeFetch } from "@/lib/admin-post";
import { personalize, type ThanksState, type VenueContract } from "@/lib/courtesy";
import type { WishBoard } from "@/lib/courtesy-repo";

/** Admin : valider les vœux (texte, destinataires, heure), noter le contact d'un terrain, déposer la photo du merci. */

async function post(body: unknown): Promise<{ count?: number }> {
  const res = await safeFetch("/api/admin/courtoisie", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, { timeoutMs: 110_000 });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error ?? "Erreur : réessayez dans un instant.");
  return json;
}

const field: React.CSSProperties = { width: "100%", minHeight: 44, fontSize: "1rem", boxSizing: "border-box" };
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export function WishCard({ board: b, canSend }: { board: WishBoard; canSend: boolean }) {
  const router = useRouter();
  const [subject, setSubject] = useState(b.subject);
  const [body, setBody] = useState(b.body);
  const [at, setAt] = useState(b.proposedAt);
  const [out, setOut] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const chosen = b.recipients.filter((r) => !out.has(r.email));
  const status = b.pending ? `${b.pending} programmé${b.pending > 1 ? "s" : ""}` : b.sent ? `${b.sent} envoyé${b.sent > 1 ? "s" : ""}` : b.recipients.length ? "à valider" : "aucun courriel connu";

  async function run(fn: () => Promise<string>) {
    setBusy(true);
    setMsg(null);
    try {
      setMsg({ ok: true, text: await fn() });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="mda-card" style={{ margin: 0 }}>
      <summary style={{ cursor: "pointer", minHeight: 28 }}>
        <strong>{b.label}</strong> <span className="mda-muted">· {b.recipients.length} personne{b.recipients.length > 1 ? "s" : ""} · {day(b.date)} · {status}</span>
      </summary>
      <div style={{ display: "grid", gap: 12, marginTop: 12 }}>
        <label>
          <span className="mda-label">Sujet</span>
          <input className="admin-input" style={field} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} />
        </label>
        <label>
          <span className="mda-label">Message ({"{prénom}"} est remplacé pour chacun ; la signature s&apos;ajoute toute seule)</span>
          <textarea className="admin-input" style={{ ...field, minHeight: 220, lineHeight: 1.5 }} value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} />
        </label>
        {b.recipients.length ? (
          <fieldset style={{ border: "1px solid var(--adm-line)", borderRadius: 10, padding: "8px 14px", margin: 0 }}>
            <legend className="mda-label" style={{ padding: "0 6px" }}>Qui le reçoit ({chosen.length} sur {b.recipients.length})</legend>
            <div style={{ maxHeight: 260, overflow: "auto" }}>
              {b.recipients.map((r) => (
                <label key={r.email} style={{ display: "flex", gap: 10, alignItems: "baseline", padding: "6px 0" }}>
                  <input
                    type="checkbox"
                    checked={!out.has(r.email)}
                    onChange={(e) => {
                      const next = new Set(out);
                      if (e.target.checked) next.delete(r.email);
                      else next.add(r.email);
                      setOut(next);
                    }}
                  />
                  <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                    {r.name || r.email} <span className="mda-muted">· {r.why} · {r.email}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <p className="mda-muted" style={{ margin: 0 }}>Aucun courriel connu dans ce groupe pour l&apos;instant.</p>
        )}
        {chosen[0] ? <p className="mda-muted" style={{ margin: 0 }}>Début pour la première personne : « {personalize(body, chosen[0].name).split("\n")[0]} »</p> : null}
        {canSend ? (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
            <label>
              <span className="mda-label">Envoi le</span>
              <input className="admin-input" type="datetime-local" style={field} value={at} onChange={(e) => setAt(e.target.value)} />
            </label>
            <button
              type="button"
              className="admin-btn-primary"
              style={{ minHeight: 44 }}
              disabled={busy || !chosen.length}
              onClick={() => {
                const when = new Date(at);
                if (Number.isNaN(when.getTime())) return setMsg({ ok: false, text: "Choisissez une date et une heure." });
                if (!confirm(`Programmer ce message pour ${chosen.length} personne${chosen.length > 1 ? "s" : ""}, le ${when.toLocaleString("fr-CA", { dateStyle: "long", timeStyle: "short" })} ?`)) return;
                void run(async () => {
                  const r = await post({ action: "wishes", kind: b.kind, group: b.group, emails: chosen.map((x) => x.email), subject, body, sendAt: when.toISOString() });
                  return r.count ? `${r.count} message${r.count > 1 ? "s" : ""} programmé${r.count > 1 ? "s" : ""}.` : "Ces personnes ont déjà ce message.";
                });
              }}
            >
              Valider et programmer
            </button>
            {b.pending ? (
              <button type="button" className="admin-btn-ghost" style={{ minHeight: 44 }} disabled={busy} onClick={() => run(async () => (await post({ action: "wishes-cancel", kind: b.kind, group: b.group }), "Envoi annulé."))}>
                Annuler l&apos;envoi
              </button>
            ) : null}
          </div>
        ) : (
          <p className="mda-muted" style={{ margin: 0 }}>JP valide l&apos;envoi.</p>
        )}
        {msg ? <p role="status" style={{ margin: 0, color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>{msg.text}</p> : null}
      </div>
    </details>
  );
}

/** Un seul bouton pour tous les vœux des Fêtes pas encore validés, chacun avec le texte de son groupe. */
export function SendAllWishes({ boards }: { boards: WishBoard[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const todo = boards.filter((b) => b.recipients.length && !b.pending && !b.sent);
  const total = todo.reduce((n, b) => n + b.recipients.length, 0);
  if (!todo.length && !msg) return null;

  async function send() {
    const list = todo.map((b) => `• ${b.label.split(" · ")[1]} : ${b.recipients.length}`).join("\n");
    if (!confirm(`Envoyer maintenant les vœux à ${total} personne${total > 1 ? "s" : ""} ?\n\n${list}\n\nChaque groupe reçoit son propre message.`)) return;
    setBusy(true);
    setMsg(null);
    let done = 0;
    try {
      for (const b of todo) {
        const r = await post({ action: "wishes", kind: b.kind, group: b.group, emails: b.recipients.map((x) => x.email), subject: b.subject, body: b.body, sendAt: new Date(Date.now() + 2 * 60_000).toISOString() });
        done += r.count ?? 0;
      }
      setMsg({ ok: true, text: `${done} message${done > 1 ? "s" : ""} en route : ils partent au prochain passage, dans l'heure, 60 à la fois.` });
    } catch (e) {
      setMsg({ ok: false, text: `${done} message${done > 1 ? "s" : ""} en route, puis un problème : ${e instanceof Error ? e.message : "erreur"} Touchez encore le bouton : personne ne le recevra deux fois.` });
    } finally {
      setBusy(false);
      router.refresh();
    }
  }

  return (
    <div className="mda-card" style={{ margin: "0 0 12px", display: "grid", gap: 10 }}>
      {todo.length ? (
        <>
          <p style={{ margin: 0 }}>
            <strong>Joyeuses fêtes : {total} personne{total > 1 ? "s" : ""}</strong> <span className="mda-muted">· {todo.map((b) => `${b.label.split(" · ")[1]} ${b.recipients.length}`).join(", ")}</span>
          </p>
          <p className="mda-muted" style={{ margin: 0 }}>Chaque groupe a son message. Pour changer un texte ou retirer quelqu&apos;un, ouvrez plutôt le groupe plus bas.</p>
          <button type="button" className="admin-btn-primary" style={{ minHeight: 48, justifySelf: "start" }} disabled={busy} onClick={() => void send()}>
            {busy ? "Un instant…" : "Envoyer à tout le monde maintenant"}
          </button>
        </>
      ) : null}
      {msg ? <p role="status" style={{ margin: 0, color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>{msg.text}</p> : null}
    </div>
  );
}

const STATE: Record<ThanksState, string> = {
  envoye: "Merci envoyé",
  "a-envoyer": "Part au prochain passage de 10 h",
  "sans-contact": "Terminé : il manque le courriel",
  "a-venir": "Merci prêt",
  "sans-date": "Date de fin à noter",
  ancien: "Terminé avant la mise en place, rien n'est envoyé"
};

export function VenueContactForm({ venue: v }: { venue: VenueContract & { state: ThanksState } }) {
  const router = useRouter();
  const [name, setName] = useState(v.contactName ?? "");
  const [email, setEmail] = useState(v.contactEmail ?? "");
  const [ends, setEnds] = useState(v.endsOn ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const missing = !v.contactEmail && (v.state === "a-venir" || v.state === "sans-contact");
  return (
    <form
      className="mda-card"
      style={{ margin: 0 }}
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await post({ action: "venue", id: v.id, contactName: name, contactEmail: email.trim(), endsOn: ends || null });
          setMsg({ ok: true, text: "Enregistré." });
          router.refresh();
        } catch (x) {
          setMsg({ ok: false, text: x instanceof Error ? x.message : "Erreur" });
        }
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <strong>{v.venue}</strong>
        <span style={{ fontSize: "0.85rem", color: missing ? "var(--adm-warn)" : "var(--adm-text-2)" }}>
          {missing ? "Courriel du responsable à trouver" : STATE[v.state]}{v.thanksSentAt ? ` le ${day(v.thanksSentAt.slice(0, 10))}` : ""}
        </span>
      </div>
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", alignItems: "end", marginTop: 8 }}>
        <label>
          <span className="mda-label">Responsable</span>
          <input className="admin-input" style={field} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="off" />
        </label>
        <label>
          <span className="mda-label">Courriel</span>
          <input className="admin-input" type="email" style={field} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
        </label>
        <label>
          <span className="mda-label">Fin du contrat</span>
          <input className="admin-input" type="date" style={field} value={ends} onChange={(e) => setEnds(e.target.value)} />
        </label>
        <button type="submit" className="admin-btn-ghost" style={{ minHeight: 44 }}>Enregistrer</button>
      </div>
      {msg ? <p role="status" style={{ margin: "8px 0 0", color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>{msg.text}</p> : null}
    </form>
  );
}

/** L'image est réduite sur l'appareil (1600 px) avant l'envoi. */
async function toJpeg(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}

export function ThanksPhoto({ url }: { url: string | null }) {
  const router = useRouter();
  const [consent, setConsent] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      setMsg({ ok: true, text: ok });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" });
    }
  };
  return (
    <div style={{ display: "grid", gap: 10 }}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="Photo de groupe jointe au merci" style={{ width: "100%", borderRadius: 10 }} />
      ) : (
        <p className="mda-muted" style={{ margin: 0 }}>Aucune photo : le merci part sans pièce jointe.</p>
      )}
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ marginTop: 4 }} />
        <span>Chaque fille reconnaissable sur la photo a l&apos;autorisation photo de sa famille.</span>
      </label>
      <input
        type="file"
        accept="image/*"
        aria-label="Choisir la photo de groupe"
        disabled={!consent}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void run(async () => post({ action: "photo", data: await toJpeg(f), consent }), "Photo enregistrée.");
        }}
      />
      {url ? (
        <button type="button" className="admin-btn-ghost" style={{ minHeight: 44, justifySelf: "start" }} onClick={() => run(() => post({ action: "photo-remove" }), "Photo retirée.")}>
          Retirer la photo
        </button>
      ) : null}
      {msg ? <p role="status" style={{ margin: 0, color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>{msg.text}</p> : null}
    </div>
  );
}
