"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Copy, ExternalLink, ImagePlus, Plus, Trash2 } from "lucide-react";

import { safeFetch } from "@/lib/admin-post";
import { CityInput } from "@/components/city-input";
import { girlsLabel } from "@/lib/club-map-core";
import { ANSWERS, CALL_SCRIPT, dollars, effectiveTerms, DOWNSELLS, familyLink, followUpText, askText, nextAskOn, offerLink, PARTNER_STATUS_LABEL, PARTNER_STATUSES, pitchEmail, shareSentence, type PartnerStatus } from "@/lib/club-partners";
import { draftGaps, draftLine, partnerButton, unfinishedMessage } from "@/lib/partner-trial";
import { channelLink } from "@/lib/partner-kit";
import type { PartnerClub } from "@/lib/club-partners-repo";

/** Académies partenaires (JP, 18 déc. 2026) : l'offre à chaque académie voisine, sa réponse, les filles arrivées par son
 *  lien et ce que ça rapporte. Jetons --adm-*, icônes Lucide. */

export type PartnerView = PartnerClub & { followUp: boolean };
interface Known {
  name: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
}

const TONE: Record<PartnerStatus, string> = { "a-proposer": "info", propose: "warn", accepte: "good", refuse: "bad", termine: "info" };
const field = { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0, gap: 4, fontSize: "0.8125rem", color: "var(--adm-text-2)" } as const;
const row = { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" } as const;
const small = { margin: 0, fontSize: "0.8125rem", color: "var(--adm-text-2)", lineHeight: 1.5 } as const;
const day = (iso: string) => (iso.length > 10 ? new Date(iso) : new Date(`${iso}T12:00:00`)).toLocaleDateString("fr-CA", { day: "numeric", month: "short", year: "numeric" });

async function post(body: Record<string, unknown>): Promise<any> {
  const res = await safeFetch("/api/admin/matchs/partenaires", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error ?? "Erreur");
  return json;
}

function CopyButton({ text, label, primary }: { text: string; label: string; primary?: boolean }) {
  const [state, setState] = useState<"idle" | "ok" | "ko">("idle");
  return (
    <>
      <button
        type="button"
        className={primary ? "admin-btn-primary" : "admin-btn-ghost"}
        style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setState("ok");
            setTimeout(() => setState("idle"), 2000);
          } catch {
            setState("ko");
          }
        }}
      >
        {state === "ok" ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} {state === "ok" ? "Copié" : label}
      </button>
      {state === "ko" ? <textarea className="admin-input" readOnly rows={4} value={text} aria-label={label} style={{ width: "100%" }} /> : null}
    </>
  );
}

function AddForm({ known, onDone, onCancel }: { known: Known[]; onDone: (text: string) => void; onCancel: () => void }) {
  const [d, setD] = useState({ orgName: "", contactName: "", contactEmail: "", contactPhone: "", city: "" });
  const [logo, setLogo] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <form
      className="mda-card"
      style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12, background: "var(--adm-surface-2)" }}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        try {
          const r = await post({ action: "create", ...d });
          let extra = "";
          if (logo) {
            const form = new FormData();
            form.set("orgKey", r.key);
            form.set("file", logo);
            const res = await safeFetch("/api/admin/matchs/logo", { method: "POST", body: form });
            if (!res.ok) extra = ` Le logo n'est pas passé : ${(await res.json().catch(() => null))?.error ?? "réessaie"}`;
          }
          onDone((r.existed ? `${r.name} a déjà son offre.` : `L'offre de ${r.name} est prête. Rien n'est envoyé : copie le courriel quand tu veux.`) + extra);
        } catch (err) {
          setMsg(err instanceof Error ? err.message : "Erreur");
        } finally {
          setBusy(false);
        }
      }}
    >
      <strong style={{ color: "var(--adm-text)" }}>Préparer l&apos;offre d&apos;une académie</strong>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 12 }}>
        <label style={field}>
          Académie *
          <input
            className="admin-input"
            required
            list="nv-known-clubs"
            value={d.orgName}
            placeholder="Du carnet, ou une nouvelle"
            onChange={(e) => {
              const k = known.find((c) => c.name === e.target.value);
              setD(k ? { ...d, orgName: k.name, contactName: k.contactName, contactEmail: k.contactEmail, contactPhone: k.contactPhone } : { ...d, orgName: e.target.value });
            }}
          />
          <datalist id="nv-known-clubs">{known.map((c) => <option key={c.name} value={c.name} />)}</datalist>
        </label>
        <label style={field}>Ville (pour la carte)<CityInput value={d.city} onChange={(city) => setD({ ...d, city })} /></label>
        <label style={field}>Responsable<input className="admin-input" value={d.contactName} onChange={(e) => setD({ ...d, contactName: e.target.value })} /></label>
        <label style={field}>Courriel<input className="admin-input" type="email" value={d.contactEmail} onChange={(e) => setD({ ...d, contactEmail: e.target.value })} /></label>
        <label style={field}>Téléphone<input className="admin-input" type="tel" value={d.contactPhone} onChange={(e) => setD({ ...d, contactPhone: e.target.value })} /></label>
        <label style={field}>Logo (facultatif)<input className="admin-input" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setLogo(e.target.files?.[0] ?? null)} /></label>
      </div>
      <div style={row}>
        <button className="admin-btn-primary" disabled={busy}>{busy ? "Un instant…" : "Préparer l'offre"}</button>
        <button type="button" className="admin-btn-ghost" onClick={onCancel}>Annuler</button>
        {msg ? <span role="alert" style={{ color: "var(--adm-bad)", fontSize: "0.8125rem" }}>{msg}</span> : null}
      </div>
    </form>
  );
}

function TermsForm({ p, run }: { p: PartnerView; run: (body: Record<string, unknown>, done: string) => Promise<void> }) {
  const t = p.partner.terms;
  const [d, setD] = useState({ rateFirst: String(Math.round(t.rateFirst * 100)), rateNext: String(Math.round(t.rateNext * 100)), months: String(t.months), cap: String(t.capCents / 100), creditRate: String(Math.round(t.creditRate * 100)), heldPlaces: String(t.heldPlaces), heldUntil: t.heldUntil, extras: p.partner.extras.join("\n") });
  const n = (v: string) => Number(v.replace(",", ".")) || 0;
  const input = (k: keyof typeof d, label: string) => (
    <label style={field}>{label}<input className="admin-input" inputMode="decimal" value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} /></label>
  );
  return (
    <form
      style={{ display: "grid", gap: 10, marginTop: 10 }}
      onSubmit={(e) => {
        e.preventDefault();
        void run(
          { action: "terms", key: p.key, reward: p.partner.reward, terms: { rateFirst: n(d.rateFirst) / 100, rateNext: n(d.rateNext) / 100, months: Math.round(n(d.months)), capCents: Math.round(n(d.cap) * 100), creditRate: n(d.creditRate) / 100, heldPlaces: Math.round(n(d.heldPlaces)), heldUntil: d.heldUntil }, extras: d.extras.split("\n").map((x) => x.trim()).filter(Boolean) },
          "Conditions enregistrées : la page de l'académie est à jour."
        );
      }}
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 130px), 1fr))", gap: 10 }}>
        {input("rateFirst", "1er programme (%)")}
        {input("rateNext", "Programmes suivants (%)")}
        {input("months", "Durée (mois)")}
        {input("cap", "Maximum par programme ($)")}
        {input("creditRate", "En crédit, 1er programme (%)")}
        {input("heldPlaces", "Places d'été gardées")}
        <label style={field}>Gardées jusqu&apos;au<input className="admin-input" type="date" required value={d.heldUntil} onChange={(e) => setD({ ...d, heldUntil: e.target.value })} /></label>
      </div>
      <label style={field}>En plus, une ligne par avantage<textarea className="admin-input" rows={4} value={d.extras} onChange={(e) => setD({ ...d, extras: e.target.value })} /></label>
      <div style={row}><button className="admin-btn-ghost">Enregistrer les conditions</button></div>
    </form>
  );
}

function PayoutForm({ p, today, run }: { p: PartnerView; today: string; run: (body: Record<string, unknown>, done: string) => Promise<void> }) {
  const [amount, setAmount] = useState(p.results.dueCents ? String(p.results.dueCents / 100) : "");
  const [on, setOn] = useState(today);
  return (
    <form
      style={{ ...row, alignItems: "end" }}
      onSubmit={(e) => {
        e.preventDefault();
        void run({ action: "payout", key: p.key, cents: Math.round(Number(amount.replace(",", ".")) * 100), on }, "Versement noté.");
      }}
    >
      <label style={field}>Montant versé ($)<input className="admin-input" required inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} style={{ width: 120 }} /></label>
      <label style={field}>Le<input className="admin-input" type="date" required max={today} value={on} onChange={(e) => setOn(e.target.value)} /></label>
      <button className="admin-btn-ghost">Noter le versement</button>
    </form>
  );
}

function PartnerCard({ p, girls, origin, isAdmin, today }: { p: PartnerView; girls: GirlOption[]; origin: string; isAdmin: boolean; today: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const { partner, results: r } = p;
  const offer = offerLink(origin, p.token);
  const link = familyLink(origin, p.code);
  const mail = pitchEmail(p.name, p.contactName || null, partner.terms, offer, today, partner.before.length, partner.transfer);

  const run = async (body: Record<string, unknown>, done: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await post(body);
      setMsg({ ok: true, text: done });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id={`partenaire-${p.key}`} className="mda-card" style={{ display: "grid", gap: 12, minWidth: 0, scrollMarginTop: 80 }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center", minWidth: 0 }}>
        <label title={p.logo ? "Changer le logo" : "Ajouter le logo"} style={{ cursor: "pointer", flexShrink: 0 }}>
          {p.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.logo} alt={`Logo de ${p.name}`} width={48} height={48} style={{ borderRadius: 10, objectFit: "contain", background: "var(--adm-surface-2)", display: "block" }} />
          ) : (
            <span style={{ width: 48, height: 48, borderRadius: 10, display: "grid", placeItems: "center", background: "var(--adm-accent-soft)", color: "var(--adm-accent)" }}><ImagePlus size={20} aria-hidden /></span>
          )}
          <input
            type="file"
            aria-label={`Logo de ${p.name}`}
            accept="image/png,image/jpeg,image/webp"
            style={{ position: "absolute", width: 1, height: 1, opacity: 0 }}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              const form = new FormData();
              form.set("orgKey", p.key);
              form.set("file", file);
              const res = await safeFetch("/api/admin/matchs/logo", { method: "POST", body: form });
              setMsg(res.ok ? { ok: true, text: "Logo ajouté." } : { ok: false, text: (await res.json().catch(() => null))?.error ?? "Erreur" });
              router.refresh();
            }}
          />
        </label>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h2 className="mda-h2" style={{ margin: 0, overflowWrap: "anywhere" }}>{p.name}</h2>
          <p style={small}>{[p.contactName, p.contactEmail, p.contactPhone].filter(Boolean).join(" · ") || "Aucun contact : ajoute-le dans le carnet des clubs"}</p>
          <p style={small}>{[p.city, girlsLabel(p.girls), p.info].filter(Boolean).join(" · ")} <Link href={`/admin/matchs/carte?club=${encodeURIComponent(p.key)}`} style={{ color: "var(--adm-accent)" }}>{p.city ? "Voir sur la carte" : "Placer sur la carte"}</Link></p>
        </div>
        <span className="mda-pill" data-tone={TONE[partner.status]} style={{ flexShrink: 0 }}>{PARTNER_STATUS_LABEL[partner.status]}</span>
      </div>

      <p style={small}>
        Pour chaque fille : {shareSentence(partner.status === "accepte" ? effectiveTerms(partner) : partner.terms)}
        {partner.status === "accepte" ? (partner.reward === "credit" ? ", en crédit chez nous" : ", en argent") : ""}.
        {partner.proposedOn ? ` Proposé le ${day(partner.proposedOn)}.` : ""}
        {partner.status === "propose" ? (partner.viewedAt ? ` Page ouverte le ${day(partner.viewedAt)}.` : " Page pas encore ouverte.") : ""}
        {partner.answeredOn ? ` Réponse le ${day(partner.answeredOn)}${partner.answeredBy ? ` par ${partner.answeredBy}` : ""}.` : ""}
      </p>
      {partner.status === "accepte" ? (
        <div style={{ ...row, padding: "10px 12px", borderRadius: 10, background: partner.messageSentOn ? "var(--adm-good-soft)" : "var(--adm-warn-soft)" }}>
          <span style={{ ...small, color: "var(--adm-text)", flex: "1 1 200px" }}>
            {partner.messageSentOn ? `Son message est parti aux familles le ${day(partner.messageSentOn)}.` : `Son message n'est pas encore parti${partner.messageOn ? ` : prévu le ${day(partner.messageOn)}` : ""}. Sans lui, aucune fille ne vient.`}
          </span>
          {partner.messageSentOn ? null : <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => run({ action: "message_sent", key: p.key, on: today }, "Noté : message parti aujourd'hui. La garantie de 60 jours commence.")}>Il est parti aujourd&apos;hui</button>}
        </div>
      ) : null}
      {partner.answerNote ? <p style={{ ...small, color: "var(--adm-text)" }}>« {partner.answerNote} »</p> : null}

      {partner.status === "accepte" || partner.status === "termine" || r.sent ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(90px, 1fr))", gap: 10 }}>
          {[
            ["Filles envoyées", String(r.sent)],
            ["Inscrites", String(r.registered)],
            ...(isAdmin ? [["Reçu", dollars(r.receivedCents)], ["Sa part", dollars(r.shareCents)], ["Reste à nous", dollars(r.netCents)]] : [])
          ].map(([label, value]) => (
            <div key={label}>
              <span style={{ display: "block", fontSize: "0.75rem", color: "var(--adm-text-3)" }}>{label}</span>
              <strong style={{ fontSize: "1.0625rem", color: "var(--adm-text)", fontVariantNumeric: "tabular-nums" }}>{value}</strong>
            </div>
          ))}
        </div>
      ) : null}

      {partner.status === "accepte" || p.funnel.leads ? <Funnel p={p} link={link} /> : null}

      {p.potential ? <Potential p={p} /> : null}
      {partner.status === "accepte" ? (
        <FollowUp p={p} offer={offer} run={run} busy={busy} />
      ) : null}
      {p.kit ? <Kit p={p} run={run} busy={busy} isAdmin={isAdmin} /> : null}

      <div style={row}>
        {partner.status === "a-proposer" ? (
          <>
            <CopyButton primary text={`${mail.subject}\n\n${mail.body}`} label="Copier le courriel" />
            <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => run({ action: "status", key: p.key, status: "propose" }, "Noté : offre envoyée aujourd'hui. Sans réponse dans 4 jours, une tâche de relance arrive.")}>C&apos;est envoyé</button>
          </>
        ) : null}
        {partner.status === "propose" ? <CopyButton primary={p.followUp} text={followUpText(p.name, p.contactName || null, offer)} label={p.followUp ? "Copier la relance" : "Copier un texto de suivi"} /> : null}
        {partner.status === "accepte" ? (
          <>
            <CopyButton text={link} label="Copier son lien" />
            <CopyButton text={partnerButton(channelLink(link, "site"))} label="Copier le bouton pour son site" />
          </>
        ) : null}
        <a className="admin-btn-ghost" href={offer} target="_blank" rel="noreferrer" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6 }}><ExternalLink size={15} aria-hidden /> La page de l&apos;académie</a>
        {partner.status === "accepte" ? <a className="admin-btn-ghost" href={link} target="_blank" rel="noreferrer" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6 }}><ExternalLink size={15} aria-hidden /> La page des familles</a> : null}
        <select
          className="admin-input"
          aria-label={`Statut de ${p.name}`}
          value={partner.status}
          disabled={busy}
          style={{ width: "auto", maxWidth: "100%" }}
          onChange={(e) => run({ action: "status", key: p.key, status: e.target.value }, "Statut changé.")}
        >
          {PARTNER_STATUSES.map((s) => <option key={s} value={s}>{PARTNER_STATUS_LABEL[s]}</option>)}
        </select>
      </div>

      <label style={{ ...small, display: "flex", gap: 10, alignItems: "center", minHeight: 40 }}>
        <input type="checkbox" checked={partner.transfer} disabled={busy} onChange={(e) => run({ action: "transfer", key: p.key, transfer: e.target.checked }, e.target.checked ? "Sa page dit qu'elle nous recommande ses filles." : "Sa page dit que les filles restent ses joueuses.")} style={{ width: 20, height: 20, accentColor: "var(--adm-accent)" }} />
        <span>Une fille qui s&apos;inscrit quitte {p.name} (sinon, elle y reste et vient chez nous en plus)</span>
      </label>
      {partner.status === "accepte" ? (
        <label style={{ ...small, display: "flex", gap: 10, alignItems: "center", minHeight: 40 }}>
          <input type="checkbox" checked={partner.notify} disabled={busy} onChange={(e) => run({ action: "notify", key: p.key, notify: e.target.checked }, e.target.checked ? "Un courriel lui part à chaque essai." : "Plus de courriel à l'académie.")} style={{ width: 20, height: 20, accentColor: "var(--adm-accent)" }} />
          Lui écrire à chaque essai réservé par sa page{p.contactEmail ? ` (${p.contactEmail})` : " : ajoute son courriel dans le carnet"}
        </label>
      ) : null}

      {msg ? <p role={msg.ok ? "status" : "alert"} style={{ ...small, color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>{msg.text}</p> : null}

      {partner.status === "refuse" ? (
        <div style={{ ...small, display: "grid", gap: 4 }}>
          <strong style={{ color: "var(--adm-text)" }}>Propose plus petit, dans cet ordre :</strong>
          {DOWNSELLS.map((x) => <span key={x}>{x}</span>)}
        </div>
      ) : null}

      <Credit p={p} girls={girls} run={run} busy={busy} />

      {r.girls.length ? (
        <details>
          <summary style={{ cursor: "pointer", fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>Les filles qu&apos;elle nous a envoyées · {r.girls.length}</summary>
          <div className="mda-scroll" style={{ marginTop: 10 }}>
            <table className="mda-table" style={{ minWidth: isAdmin ? 520 : 360 }}>
              <thead><tr><th>Fille</th><th>Depuis</th><th>Programme</th>{isAdmin ? <><th className="r">Reçu</th><th className="r">Sa part</th></> : null}</tr></thead>
              <tbody>
                {r.girls.map((g) => (
                  <tr key={`${g.name}-${g.since}`}>
                    <td style={{ fontWeight: 600 }}>{g.name}</td>
                    <td>{day(g.since)}</td>
                    <td>{g.knownBefore ? "Déjà connue : ne compte pas" : g.programs.join(", ") || "Pas encore inscrite"}</td>
                    {isAdmin ? <><td className="r">{g.knownBefore ? "—" : dollars(g.receivedCents)}</td><td className="r">{g.knownBefore ? "—" : dollars(g.shareCents)}</td></> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ) : null}

      {isAdmin ? (
        <details open={r.dueCents > 0}>
          <summary style={{ cursor: "pointer", fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>
            {partner.reward === "credit" ? "Crédits" : "Versements"} · {r.dueCents ? `${dollars(r.dueCents)} à verser` : "rien à verser"}{r.waitingCents ? `, ${dollars(r.waitingCents)} dans le délai de 30 jours` : ""}
          </summary>
          <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
            {partner.payouts.map((x) => (
              <div key={x.id} style={{ ...row, justifyContent: "space-between", fontSize: "0.8125rem" }}>
                <span>{day(x.on)} · {dollars(x.cents)}{x.note ? ` · ${x.note}` : ""}</span>
                <button type="button" className="admin-btn-ghost" aria-label={`Retirer le versement du ${day(x.on)}`} disabled={busy} onClick={() => window.confirm("Retirer ce versement de la liste ?") && run({ action: "payout_remove", key: p.key, id: x.id }, "Versement retiré.")}><Trash2 size={14} aria-hidden /></button>
              </div>
            ))}
            <PayoutForm key={r.dueCents} p={p} today={today} run={run} />
            <p style={small}>Le site note seulement : c&apos;est toi qui fais le virement.</p>
          </div>
        </details>
      ) : null}

      {isAdmin && partner.status !== "accepte" ? (
        <details>
          <summary style={{ cursor: "pointer", fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>Changer les conditions</summary>
          <TermsForm p={p} run={run} />
        </details>
      ) : null}
    </section>
  );
}

/** Où les familles s'arrêtent, et qui rappeler. */
function Funnel({ p, link }: { p: PartnerView; link: string }) {
  const f = p.funnel;
  const steps: [string, number][] = [["Visites", f.visits], ["Coordonnées", f.leads], ["Essais", f.trials], ["Inscrites", f.signed]];
  const top = Math.max(1, ...steps.map(([, n]) => n));
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <strong style={{ fontSize: "0.875rem", color: "var(--adm-text)" }}>Sa page, cette saison</strong>
      <div style={{ display: "grid", gap: 6 }}>
        {steps.map(([label, n], i) => (
          <div key={label} style={{ display: "grid", gridTemplateColumns: "92px minmax(0, 1fr) 40px", gap: 10, alignItems: "center", fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>
            <span>{label}</span>
            <span style={{ height: 10, borderRadius: 4, background: "var(--adm-surface-3)", overflow: "hidden" }}><span style={{ display: "block", height: "100%", width: `${(n / top) * 100}%`, background: `color-mix(in srgb, var(--adm-accent) ${55 + i * 15}%, var(--adm-surface))` }} /></span>
            <b style={{ textAlign: "right", color: "var(--adm-text)", fontVariantNumeric: "tabular-nums" }}>{n}</b>
          </div>
        ))}
      </div>
      {p.channels.length ? (
        <div className="mda-scroll">
          <table className="mda-table" style={{ minWidth: 340 }}>
            <thead><tr><th>Ce qui marche</th><th className="r">Visites</th><th className="r">Coord.</th><th className="r">Essais</th><th className="r">Inscrites</th></tr></thead>
            <tbody>
              {p.channels.map((c) => (
                <tr key={c.id}><td style={{ fontWeight: 600 }}>{c.label}</td><td className="r">{c.visits}</td><td className="r">{c.leads}</td><td className="r">{c.trials}</td><td className="r">{c.signed}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {f.unfinished.length ? (
        <details open>
          <summary style={{ cursor: "pointer", fontSize: "0.875rem", fontWeight: 600, color: "var(--adm-warn)", minHeight: 32 }}>À rappeler : {f.unfinished.length} famille{f.unfinished.length > 1 ? "s n'ont" : " n'a"} pas fini</summary>
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {f.unfinished.map((l) => (
              <li key={l.id} style={{ display: "grid", gap: 6, padding: "12px 0", borderTop: "1px solid var(--adm-line)", minWidth: 0 }}>
                <strong style={{ color: "var(--adm-text)" }}>{l.parentName || l.email}</strong>
                <span style={small}><a href={`tel:${l.phone.replace(/[^\d+]/g, "")}`} style={{ color: "var(--adm-accent)" }}>{l.phone}</a> · <a href={`mailto:${l.email}`} style={{ color: "var(--adm-accent)", overflowWrap: "anywhere" }}>{l.email}</a> · {day(l.at)}</span>
                <span style={{ ...small, color: "var(--adm-text)" }}>{draftLine(l.draft) || "Seulement ses coordonnées."}</span>
                <span style={small}>Il manque {draftGaps(l.draft).join(", ") || "seulement l'envoi"}.</span>
                <span><CopyButton text={unfinishedMessage(l.parentName, l.draft, p.name, link)} label="Copier le texto" /></span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

interface GirlOption {
  id: string;
  name: string;
}
/** L'origine : les filles recommandées avant toute entente. On s'en souvient, elles ne comptent pas. */
function Credit({ p, girls, run, busy }: { p: PartnerView; girls: GirlOption[]; run: (body: Record<string, unknown>, done: string) => Promise<void>; busy: boolean }) {
  const [id, setId] = useState("");
  const mine = p.partner.before;
  return (
    <details>
      <summary style={{ cursor: "pointer", fontSize: "0.8125rem", color: mine.length ? "var(--adm-text)" : "var(--adm-text-2)", fontWeight: mine.length ? 600 : 400 }}>{mine.length ? `À l'origine : nous a recommandé ${mine.length} fille${mine.length > 1 ? "s" : ""}, avant l'entente` : "Filles recommandées avant l'entente"}</summary>
      <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
        <p style={small}>Gardé en mémoire seulement : elles ne comptent pas dans ses chiffres, et aucune part à verser.</p>
        {mine.map((x) => <div key={x} style={{ ...row, justifyContent: "space-between" }}><span style={{ ...small, color: "var(--adm-text)" }}>{girls.find((g) => g.id === x)?.name ?? "Fille retirée"}</span><button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => run({ action: "credit", key: p.key, registrationId: x, on: false }, "Retirée.")}>Retirer</button></div>)}
        <div style={row}>
          <select className="admin-input" aria-label="Choisir une fille" value={id} onChange={(e) => setId(e.target.value)} style={{ flex: "1 1 180px" }}><option value="">Choisir une fille…</option>{girls.filter((g) => !mine.includes(g.id)).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
          <button type="button" className="admin-btn-ghost" disabled={busy || !id} onClick={() => run({ action: "credit", key: p.key, registrationId: id, on: true }, "C'est noté.").then(() => setId(""))}>Ajouter</button>
        </div>
      </div>
    </details>
  );
}

const REASONS = ["Trop loin", "L'horaire", "Le prix", "Les parents n'ont pas vu le message", "Pas intéressée", "Déjà ailleurs"];
/** Le suivi aux 2 semaines : la question prête, puis sa réponse gardée dans le carnet. */
function FollowUp({ p, offer, run, busy }: { p: PartnerView; offer: string; run: (body: Record<string, unknown>, done: string) => Promise<void>; busy: boolean }) {
  const [why, setWhy] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const girls = p.potential?.girls ?? [];
  const expected = girls.reduce((n, g) => n + g.count, 0);
  const came = girls.reduce((n, g) => n + Math.min(g.count, g.came), 0);
  const save = async () => {
    setErr(null);
    const note = [why.length ? `Pourquoi elles ne sont pas venues : ${why.join(", ").toLowerCase()}.` : "", text.trim()].filter(Boolean).join(" ");
    if (note) {
      const res = await safeFetch("/api/admin/matchs/adversaires", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "club_note", key: p.key, withWho: p.contactName, text: note, noteId: crypto.randomUUID() }) });
      if (!res.ok) return setErr((await res.json().catch(() => null))?.error ?? "Pas enregistré. Réessaie.");
    }
    setWhy([]);
    setText("");
    await run({ action: "asked", key: p.key }, note ? "Réponse notée. On lui redemande dans 2 semaines." : "Noté. On lui redemande dans 2 semaines.");
  };
  return (
    <div style={{ display: "grid", gap: 8, minWidth: 0 }}>
      <strong style={{ fontSize: "0.875rem", color: "var(--adm-text)" }}>Le suivi aux 2 semaines{expected > came ? ` : ${expected - came} pas encore venue${expected - came > 1 ? "s" : ""}` : ""}</strong>
      <p style={small}>{p.partner.askedOn ? `Demandé le ${day(p.partner.askedOn)}. ` : ""}Prochaine fois : {day(nextAskOn(p.partner)!)}. Une tâche arrive ce jour-là.</p>
      <p style={{ ...small, color: "var(--adm-text)", overflowWrap: "anywhere" }}>{askText(p.contactName || null, offer, expected, came)}</p>
      <div style={row}><CopyButton text={askText(p.contactName || null, offer, expected, came)} label="Copier la question" /></div>
      <details>
        <summary style={{ cursor: "pointer", fontSize: "0.8125rem", color: "var(--adm-text)", minHeight: 28 }}>Noter sa réponse</summary>
        <div style={{ display: "grid", gap: 10, marginTop: 8 }}>
          <div style={row}>{REASONS.map((r) => <button key={r} type="button" className={why.includes(r) ? "admin-btn-primary" : "admin-btn-ghost"} aria-pressed={why.includes(r)} onClick={() => setWhy((w) => (w.includes(r) ? w.filter((x) => x !== r) : [...w, r]))}>{r}</button>)}</div>
          <textarea className="admin-input" rows={2} aria-label="Ce qu'il a répondu" value={text} placeholder="Ex. La fille U12 a déjà une équipe. Une nouvelle fille U9." onChange={(e) => setText(e.target.value)} />
          <div style={row}><button type="button" className="admin-btn-primary" disabled={busy} onClick={save}>C&apos;est demandé</button></div>
          {err ? <p role="alert" style={{ ...small, color: "var(--adm-bad)" }}>{err}</p> : null}
        </div>
      </details>
    </div>
  );
}

/** Interne : les filles dont l'académie nous a parlé, lues dans les notes du carnet. Jamais montré à l'académie. */
function Potential({ p }: { p: PartnerView }) {
  const g = p.potential!;
  const total = g.girls.reduce((s, x) => s + x.count, 0);
  const came = g.girls.reduce((s, x) => s + Math.min(x.count, x.came), 0);
  return (
    <div style={{ display: "grid", gap: 8, padding: "12px 14px", borderRadius: 10, background: "var(--adm-surface-2)", minWidth: 0 }}>
      <strong style={{ fontSize: "0.875rem", color: "var(--adm-text)" }}>{total} fille{total > 1 ? "s" : ""} à aller chercher{came ? `, ${came} déjà venue${came > 1 ? "s" : ""}` : ""}</strong>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>
        {g.girls.map((x) => (
          <li key={x.year} style={{ display: "grid", gridTemplateColumns: "28px minmax(0, 1fr)", gap: 8, fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>
            <b style={{ color: "var(--adm-text)", fontVariantNumeric: "tabular-nums" }}>{x.count}</b>
            <span><b style={{ color: "var(--adm-text)" }}>{x.label.startsWith("U") ? `${x.label}, née${x.count > 1 ? "s" : ""} vers ${x.year}` : `Née${x.count > 1 ? "s" : ""} en ${x.year}`}</b> · {x.group}{x.came ? ` · ${x.came} venue${x.came > 1 ? "s" : ""} à l'essai` : ""}</span>
          </li>
        ))}
      </ul>
      <p style={small}>D&apos;après la note du {day(g.on)}. Visible par nous seulement. <Link href="/admin/matchs/adversaires" style={{ color: "var(--adm-accent)" }}>Ajouter une note</Link></p>
    </div>
  );
}

/** Les messages prêts : les 2 courriels partent au clic de JP, les textos et la photo se copient. */
function Kit({ p, run, busy, isAdmin }: { p: PartnerView; run: (body: Record<string, unknown>, done: string) => Promise<void>; busy: boolean; isAdmin: boolean }) {
  const k = p.kit!;
  const sent = p.partner.kitSentAt;
  const mails = [["1. L'entente, pour l'académie", k.welcome], ["2. Le courriel à transférer aux parents", k.family]] as const;
  return (
    <div style={{ display: "grid", gap: 10, minWidth: 0 }}>
      <strong style={{ fontSize: "0.875rem", color: "var(--adm-text)" }}>Les messages prêts</strong>
      <details open={!sent}>
        <summary style={{ cursor: "pointer", fontSize: "0.8125rem", color: "var(--adm-text)", minHeight: 28 }}>Ton texto au responsable, avec le lien de sa page</summary>
        <p style={{ ...small, margin: "6px 0 10px", overflowWrap: "anywhere" }}>{k.toPartner}</p>
        <CopyButton text={k.toPartner} label="Copier" />
      </details>
      {mails.map(([title, m]) => (
        <details key={title}>
          <summary style={{ cursor: "pointer", fontSize: "0.8125rem", color: "var(--adm-text)", minHeight: 28 }}>{title}</summary>
          <p style={{ ...small, margin: "6px 0" }}>Objet : <b style={{ color: "var(--adm-text)" }}>{m.subject}</b></p>
          <iframe title={title} sandbox="" loading="lazy" srcDoc={`<body style="margin:16px;background:#fff">${m.html}</body>`} style={{ width: "100%", height: 460, border: "1px solid var(--adm-line)", borderRadius: 10, background: "white" }} />
        </details>
      ))}
      {([["3. Le texto", k.sms], ["4. Le rappel, 3 jours plus tard", k.smsReminder], ["5. Le texte de la photo", k.photoText]] as const).map(([title, t]) => (
        <details key={title}>
          <summary style={{ cursor: "pointer", fontSize: "0.8125rem", color: "var(--adm-text)", minHeight: 28 }}>{title}</summary>
          <p style={{ ...small, margin: "6px 0 10px", overflowWrap: "anywhere" }}>{t}</p>
          <div style={row}>
            <CopyButton text={t} label="Copier" />
            {title.startsWith("5") ? <a className="admin-btn-ghost" href={`/api/avec/${p.code}/photo`} target="_blank" rel="noreferrer" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6 }}><ExternalLink size={15} aria-hidden /> Ouvrir la photo</a> : null}
          </div>
        </details>
      ))}
      {isAdmin ? (
        <div style={row}>
          <button type="button" className={sent ? "admin-btn-ghost" : "admin-btn-primary"} disabled={busy || !p.contactEmail} onClick={() => window.confirm(`Envoyer les 2 courriels à ${p.contactEmail} ? Christine est en copie.`) && run({ action: "kit_send", key: p.key }, "Les 2 courriels sont partis.")}>{sent ? "Renvoyer les 2 courriels" : "Envoyer les 2 courriels à l'académie"}</button>
          <span style={small}>{sent ? `Partis le ${day(sent)}.` : p.contactEmail ? "Pas encore envoyés." : "Ajoute son courriel dans le carnet."}</span>
        </div>
      ) : null}
    </div>
  );
}

/** Qui rapporte vraiment : une ligne par académie, la plus rentable d'abord. */
function Ranking({ partners, isAdmin }: { partners: PartnerView[]; isAdmin: boolean }) {
  return (
    <section className="mda-card" style={{ minWidth: 0 }}>
      <h2 className="mda-h2" style={{ margin: "0 0 10px" }}>Qui nous rapporte des clientes, cette saison</h2>
      <div className="mda-scroll">
        <table className="mda-table" style={{ minWidth: isAdmin ? 720 : 480 }}>
          <thead><tr><th>Académie</th><th className="r">Visites</th><th className="r">Coordonnées</th><th className="r">Essais</th><th className="r">Inscrites</th>{isAdmin ? <><th className="r">Reçu</th><th className="r">Sa part</th><th className="r">Reste à nous</th></> : null}</tr></thead>
          <tbody>
            {partners.map((p) => (
              <tr key={p.key}>
                <td style={{ fontWeight: 600 }}><a href={`#partenaire-${p.key}`} style={{ color: "var(--adm-accent)" }}>{p.name}</a></td>
                <td className="r">{p.funnel.visits}</td>
                <td className="r">{p.funnel.leads}</td>
                <td className="r">{p.funnel.trials}</td>
                <td className="r">{p.funnel.signed}</td>
                {isAdmin ? <><td className="r">{dollars(p.results.receivedCents)}</td><td className="r">{dollars(p.results.shareCents)}</td><td className="r" style={{ fontWeight: 600 }}>{dollars(p.results.netCents)}</td></> : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {isAdmin ? <p style={{ ...small, marginTop: 8 }}>L&apos;argent compte depuis le début de chaque entente.</p> : null}
    </section>
  );
}

export function AdminClubPartners({ partners, known, girls, origin, isAdmin, today }: { partners: PartnerView[]; known: Known[]; girls: GirlOption[]; origin: string; isAdmin: boolean; today: string }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const sum = (f: (p: PartnerView) => number) => partners.reduce((s, p) => s + f(p), 0);
  const accepted = partners.filter((p) => p.partner.status === "accepte").length;
  const stats: [string, string][] = [
    ["Ont accepté", `${accepted} sur ${partners.length}`],
    ["À rappeler", String(sum((p) => p.funnel.unfinished.length))],
    ["Filles à aller chercher", String(sum((p) => p.potential?.girls.reduce((s, x) => s + Math.max(0, x.count - x.came), 0) ?? 0))],
    ["Filles envoyées", String(sum((p) => p.results.sent))],
    ["Inscrites", String(sum((p) => p.results.registered))],
    ...(isAdmin ? ([["Reste à nous", dollars(sum((p) => p.results.netCents))]] as [string, string][]) : [])
  ];
  return (
    <div className="admin-section mda" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16 }}>
      <header style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "end" }}>
        <div style={{ minWidth: 0, maxWidth: 680 }}>
          <h1 className="mda-h1" style={{ margin: 0 }}>Quelles académies nous envoient des filles&nbsp;?</h1>
          <p className="mda-lead" style={{ margin: "4px 0 0" }}>Une académie voisine a des filles, mais pas assez pour un groupe. Elle nous les réfère par son lien et garde une part de l&apos;inscription. Les plus rentables sont en haut.</p>
        </div>
        <button type="button" className="admin-btn-primary" onClick={() => setAdding((a) => !a)} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Plus size={16} aria-hidden /> Ajouter une académie</button>
      </header>

      {adding ? <AddForm known={known} onCancel={() => setAdding(false)} onDone={(t) => { setAdding(false); setDone(t); router.refresh(); }} /> : null}
      {done ? <p role="status" style={{ margin: 0, padding: "10px 12px", borderRadius: 10, background: "var(--adm-good-soft)", color: "var(--adm-good)", fontSize: "0.875rem" }}>{done}</p> : null}

      {partners.length ? (
        <>
          <div className="mda-card" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 16 }}>
            {stats.map(([label, value]) => (
              <div key={label}>
                <span style={{ display: "block", fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>{label}</span>
                <strong style={{ fontSize: "1.5rem", color: "var(--adm-text)", fontVariantNumeric: "tabular-nums" }}>{value}</strong>
              </div>
            ))}
            {isAdmin ? <p style={{ ...small, gridColumn: "1 / -1" }}>« Reste à nous » : l&apos;argent reçu, moins la part de l&apos;académie et les frais Stripe (environ 3 %). Le terrain et les éducateurs ne sont pas enlevés.</p> : null}
          </div>
          <Ranking partners={partners} isAdmin={isAdmin} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 400px), 1fr))", gap: 16, alignItems: "start" }}>
            {partners.map((p) => <PartnerCard key={p.key} p={p} girls={girls} origin={origin} isAdmin={isAdmin} today={today} />)}
          </div>
        </>
      ) : (
        <div className="mda-card"><p style={{ margin: 0, color: "var(--adm-text-2)" }}>Aucune académie pour l&apos;instant. Commence par une que tu connais déjà : le site prépare son offre, son lien et le courriel à copier.</p></div>
      )}

      <details className="mda-card">
        <summary style={{ cursor: "pointer", fontWeight: 600, color: "var(--adm-text)" }}>Au téléphone : quoi dire, et quoi répondre s&apos;ils hésitent</summary>
        <dl style={{ display: "grid", gap: 12, margin: "12px 0 0" }}>
          {[...CALL_SCRIPT.map((c) => ({ no: c.step, say: c.say })), ...ANSWERS].map((a) => (
            <div key={a.no}>
              <dt style={{ fontWeight: 600, color: "var(--adm-text)", fontSize: "0.875rem" }}>{a.no}</dt>
              <dd style={{ ...small, margin: "2px 0 0" }}>{a.say}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}
