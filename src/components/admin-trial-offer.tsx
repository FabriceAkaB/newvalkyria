"use client";

import { Copy, Gift, Video } from "lucide-react";
import { useState } from "react";

import { safeFetch } from "@/lib/admin-post";
import type { TrialOfferContext } from "@/lib/trial-offer-repo";
import { offerPrice, trialFollowUpMessages } from "@/lib/trial-offer";

const money = (c: number) => `${(c / 100).toLocaleString("fr-CA", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })} $`;

type Made = { url: string; amountCents: number; regularCents: number; deadline: string; videos: number; messages: { subject: string; email: string; sms: string } };

function CopyBox({ label, text, rows }: { label: string; text: string; rows: number }) {
  const [copied, setCopied] = useState(false);
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <strong style={{ fontSize: "0.85rem" }}>{label}</strong>
        <button
          type="button"
          className="admin-btn-ghost"
          style={{ minHeight: 36, display: "inline-flex", alignItems: "center", gap: 6 }}
          onClick={async () => {
            await navigator.clipboard.writeText(text).catch(() => null);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          <Copy size={14} aria-hidden /> {copied ? "Copié" : "Copier"}
        </button>
      </div>
      <textarea className="admin-input" readOnly value={text} rows={rows} style={{ width: "100%", fontSize: "0.85rem", lineHeight: 1.45 }} />
    </div>
  );
}

/** « Préparer l'offre » d'une fille qui a fait son essai : programme, groupe, pratiques déjà passées déduites,
 *  lien de paiement personnel, puis le courriel et le texto à copier-coller. Rien ne part tout seul. */
export function TrialOfferPanel({ registrationId, onSent, followUp, onFollowUpSent }: { registrationId: string; onSent: () => void; followUp?: 3 | 7 | 14 | null; onFollowUpSent?: () => void }) {
  const [ctx, setCtx] = useState<TrialOfferContext | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [program, setProgram] = useState("");
  const [slot, setSlot] = useState("");
  const [passed, setPassed] = useState(0);
  const [note, setNote] = useState("");
  const [made, setMade] = useState<Made | null>(null);
  const [open, setOpen] = useState(false);

  async function load() {
    setOpen(true);
    if (ctx) return;
    setLoading(true);
    setError(null);
    const res = await safeFetch(`/api/admin/essais/offre?id=${registrationId}`).catch(() => null);
    const json = res ? await res.json().catch(() => null) : null;
    setLoading(false);
    if (!res?.ok) return setError(json?.error ?? "Impossible de préparer l'offre");
    const c = json as TrialOfferContext;
    setCtx(c);
    const p = c.programs.find((x) => x.code === c.openOffer?.programId) ?? c.programs[0];
    if (p) {
      setProgram(p.code);
      setSlot(c.openOffer?.slotId || p.slots.find((s) => s.remaining > 0)?.id || "");
      setPassed(c.passed[p.code] ?? 0);
    }
    setNote(c.coachNote ?? "");
  }

  async function create() {
    setLoading(true);
    setError(null);
    const res = await safeFetch("/api/admin/essais/offre", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ registrationId, program, slotId: slot, passed, coachNote: note.trim() || null }) }).catch(() => null);
    const json = res ? await res.json().catch(() => null) : null;
    setLoading(false);
    if (!res?.ok) return setError(json?.error ?? "L'offre n'a pas été créée");
    setMade(json as Made);
  }

  if (!open)
    return (
      <button type="button" className="admin-btn-ghost" onClick={load} style={{ minHeight: 40, display: "inline-flex", alignItems: "center", gap: 6 }}>
        <Gift size={15} aria-hidden /> {followUp ? `Préparer la relance du jour ${followUp}` : "Préparer l'offre"}
      </button>
    );

  const p = ctx?.programs.find((x) => x.code === program);
  const price = p ? offerPrice(p.priceCents, p.total, passed) : 0;

  return (
    <div className="mda-task-edit" style={{ display: "grid", gap: 12 }}>
      {loading && !ctx ? <p className="mda-muted">Préparation…</p> : null}
      {ctx && followUp && !made ? (
        (() => {
          const f = trialFollowUpMessages({ parentFirstName: ctx.parentFirstName, girlFirstName: ctx.girlFirstName, url: ctx.openOffer?.url ?? "", day: followUp, expired: !ctx.openOffer });
          return (
            <div style={{ display: "grid", gap: 10, paddingBottom: 12, borderBottom: "1px solid var(--adm-line)" }}>
              <strong style={{ fontSize: "0.9rem" }}>Relance du jour {followUp}, prête à copier</strong>
              {!ctx.openOffer && followUp !== 14 ? <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--adm-warn)" }}>L&apos;offre n&apos;est plus ouverte : créez-en une nouvelle plus bas, puis revenez ici.</p> : null}
              <CopyBox label="Courriel" text={f.email} rows={6} />
              <CopyBox label={`Texto${ctx.parentPhone ? ` (${ctx.parentPhone})` : ""}`} text={f.sms} rows={3} />
              {onFollowUpSent ? (
                <button type="button" className="admin-btn-primary" onClick={onFollowUpSent} style={{ minHeight: 44, justifySelf: "start" }}>
                  C&apos;est envoyé : noter la relance du jour {followUp}
                </button>
              ) : null}
            </div>
          );
        })()
      ) : null}
      {ctx && !made ? (
        <>
          {ctx.openOffer ? (
            <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--adm-warn)" }}>
              Une offre est déjà ouverte ({money(ctx.openOffer.amountCents)}) : en créer une nouvelle ferme l&apos;ancienne.
            </p>
          ) : null}
          <label style={{ display: "grid", gap: 4, fontSize: "0.85rem" }}>
            Programme
            <select
              className="admin-input"
              value={program}
              onChange={(e) => {
                const np = ctx.programs.find((x) => x.code === e.target.value);
                setProgram(e.target.value);
                setSlot(np?.slots.find((s) => s.remaining > 0)?.id ?? "");
                setPassed(ctx.passed[e.target.value] ?? 0);
              }}
              style={{ minHeight: 44 }}
            >
              {ctx.programs.map((x) => (
                <option key={x.code} value={x.code}>
                  {x.name} · {money(x.priceCents)}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: "0.85rem" }}>
            Groupe
            <select className="admin-input" value={slot} onChange={(e) => setSlot(e.target.value)} style={{ minHeight: 44 }}>
              <option value="">Choisir</option>
              {(p?.slots ?? []).map((s) => (
                <option key={s.id} value={s.id} disabled={s.remaining <= 0}>
                  {s.label.split(" · ").slice(2).join(" · ")} · {s.remaining > 0 ? `${s.remaining} place${s.remaining > 1 ? "s" : ""}` : "complet"}
                </option>
              ))}
            </select>
          </label>
          {!p?.slots.length ? <p className="mda-muted" style={{ margin: 0, fontSize: "0.8rem" }}>Pas de catégorie d&apos;âge pour elle : corrige-la dans Inscriptions.</p> : null}
          <label style={{ display: "grid", gap: 4, fontSize: "0.85rem" }}>
            Pratiques déjà passées (déduites du prix)
            <input className="admin-input" type="number" min={0} max={p?.total ?? 0} value={passed} onChange={(e) => setPassed(Number(e.target.value) || 0)} style={{ minHeight: 44, maxWidth: 120 }} />
            <span className="mda-muted" style={{ fontSize: "0.78rem" }}>
              Estimé d&apos;après la part de la saison écoulée, sur {p?.total ?? 0} pratiques. Corrige au besoin.
            </span>
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: "0.85rem" }}>
            Mot de l&apos;éducatrice (facultatif)
            <textarea className="admin-input" rows={2} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <p style={{ margin: 0, display: "flex", alignItems: "center", gap: 6, fontSize: "0.82rem", color: ctx.videos.length ? "var(--adm-text-2)" : "var(--adm-warn)" }}>
            <Video size={14} aria-hidden />
            {ctx.videos.length
              ? `${ctx.videos.length} extrait${ctx.videos.length > 1 ? "s" : ""} vidéo de ${ctx.girlFirstName} ajouté${ctx.videos.length > 1 ? "s" : ""} au message (lien valide 7 jours).`
              : `Aucun extrait vidéo de ${ctx.girlFirstName} : dépose-le dans Progression en vidéo, puis rouvre l'offre.`}
          </p>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <span style={{ fontSize: "1.1rem", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
              {money(price)}
              {p && price < p.priceCents ? <span className="mda-muted" style={{ fontWeight: 400, fontSize: "0.85rem" }}> au lieu de {money(p.priceCents)}</span> : null}
            </span>
            <button type="button" className="admin-btn-primary" disabled={loading || !slot} onClick={create} style={{ minHeight: 44 }}>
              {loading ? "…" : "Créer le lien et les messages"}
            </button>
          </div>
        </>
      ) : null}
      {made ? (
        <>
          <p style={{ margin: 0, fontSize: "0.85rem" }}>
            Lien créé : <a href={made.url} target="_blank" rel="noreferrer" style={{ color: "var(--adm-accent)" }}>{made.url}</a> · {money(made.amountCents)}, valide jusqu&apos;au {made.deadline.slice(8, 10)}/{made.deadline.slice(5, 7)} à 23 h 59.
          </p>
          {ctx?.parentEmail ? <p className="mda-muted" style={{ margin: 0, fontSize: "0.8rem" }}>Courriel : {ctx.parentEmail} · Objet : {made.messages.subject}</p> : null}
          <CopyBox label="Courriel" text={made.messages.email} rows={12} />
          <CopyBox label={`Texto${ctx?.parentPhone ? ` (${ctx.parentPhone})` : ""}`} text={made.messages.sms} rows={4} />
          <button type="button" className="admin-btn-primary" onClick={onSent} style={{ minHeight: 44, justifySelf: "start" }}>
            C&apos;est envoyé : noter « Offre envoyée »
          </button>
        </>
      ) : null}
      {error ? <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--adm-bad)" }}>{error}</p> : null}
    </div>
  );
}
