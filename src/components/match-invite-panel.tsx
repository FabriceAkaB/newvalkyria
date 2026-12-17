"use client";

import { useMemo, useState } from "react";

import { categoryChips } from "@/lib/match-opponents";
import { REMINDER_HOURS, STATUS_LABEL, type InviteRow } from "@/lib/match-invites";

/** Invitations directes des clubs pour une plage (JP, 8 déc. 2026) et suivi « le mois en cours et le suivant vendus
 *  au complet ». Règles : match-invites.ts ; cycle automatique : runMatchInvites (cron horaire). */

type Profile = { org_key: string; org_name: string; contact_email: string; logo_url?: string | null; archived_at?: string | null; team_gender: string | null; team_birth_year: number | null; team_birth_year_to: number | null; team_level: string; team_count?: number | null };
type SlotLite = { id: string; slot_date: string; start_time: string; end_time: string; double_group: string | null; active: boolean; on_hold?: boolean; allowed_gender?: string | null; birth_year_min?: number | null; birth_year_max?: number | null; opponent?: string | null };
type BookingLite = { slot_id: string; org_key: string; status: string; slot?: { slot_date?: string } | null };
type Call = (body: Record<string, unknown>, ok: string) => Promise<boolean>;

const TZ = "America/Toronto";
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("fr-CA", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: TZ }) : "");
const dayShort = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const monthOf = (d: string) => d.slice(0, 7);
const MONTH = (ym: string) => new Date(`${ym}-15T12:00:00Z`).toLocaleDateString("fr-CA", { month: "long", year: "numeric", timeZone: "UTC" });

const TONE: Record<string, string> = { envoyee: "var(--adm-accent)", "en-attente": "var(--adm-text-2)", payee: "var(--adm-good)", expiree: "var(--adm-text-3)", refusee: "var(--adm-bad)", annulee: "var(--adm-text-3)" };

/** Le logo du club (les initiales tant qu'il manque). */
function ClubLogo({ src, name, size = 28 }: { src: string | null; name: string; size?: number }) {
  if (src)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" width={size} height={size} style={{ width: size, height: size, objectFit: "contain", borderRadius: 6, background: "var(--adm-surface)", flexShrink: 0 }} />;
  const ini = name.replace(/^(académie|academie|club)\s+/i, "").trim().charAt(0).toUpperCase() || "?";
  return (
    <span aria-hidden style={{ width: size, height: size, borderRadius: 6, flexShrink: 0, display: "inline-grid", placeItems: "center", background: "var(--adm-accent-soft)", color: "var(--adm-accent-strong)", fontWeight: 700, fontSize: size * 0.45 }}>
      {ini}
    </span>
  );
}

/** Où en est chaque plage des 2 mois : vendue, invitation en cours, ou libre (à inviter). */
export function slotSaleState(slot: SlotLite, bookings: BookingLite[], invites: InviteRow[] | undefined): "vendue" | "paiement" | "invitation" | "attente" | "libre" {
  const b = bookings.find((x) => x.slot_id === slot.id && x.status !== "cancelled");
  if (b?.status === "paid") return "vendue";
  if (b) return "paiement";
  if ((invites ?? []).some((i) => i.status === "envoyee" || i.status === "en-attente")) return "invitation";
  if (slot.on_hold) return "attente";
  return "libre";
}

/** Haut de « Vente de matchs » : le mois en cours et le suivant doivent être vendus au complet (JP, 8 déc. 2026). */
export function MonthCoverage({ slots, bookings, invites, onInvite, primary = false }: { slots: SlotLite[]; bookings: BookingLite[]; invites: Record<string, InviteRow[]>; onInvite: (slotId: string) => void; primary?: boolean }) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: TZ });
  const cur = monthOf(today);
  const nextD = new Date(`${cur}-15T12:00:00Z`);
  nextD.setUTCMonth(nextD.getUTCMonth() + 1);
  const months = [cur, nextD.toISOString().slice(0, 7)];
  // Une seule action principale à l'écran : la plage libre la plus proche (les autres en boutons discrets).
  const seenFirst = new Set<string>();
  const firstTodo = primary
    ? slots
        .filter((s) => s.active && s.slot_date >= today && months.includes(monthOf(s.slot_date)))
        .sort((a, b) => (a.slot_date + a.start_time).localeCompare(b.slot_date + b.start_time))
        .filter((s) => (s.double_group ? (seenFirst.has(s.double_group) ? false : (seenFirst.add(s.double_group), true)) : true))
        .find((s) => ["libre", "attente"].includes(slotSaleState(s, bookings, invites[s.id])))?.id ?? null
    : null;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: 12, margin: "0 0 1rem", alignItems: "start" }}>
      {months.map((m) => {
        // Une double cédule compte une fois (elle se vend en bloc).
        const seen = new Set<string>();
        const list = slots
          .filter((s) => monthOf(s.slot_date) === m && s.slot_date >= today && s.active)
          .sort((a, b) => (a.slot_date + a.start_time).localeCompare(b.slot_date + b.start_time))
          .filter((s) => (s.double_group ? (seen.has(s.double_group) ? false : (seen.add(s.double_group), true)) : true));
        const st = list.map((s) => ({ s, state: slotSaleState(s, bookings, invites[s.id]) }));
        const sold = st.filter((x) => x.state === "vendue" || x.state === "paiement").length;
        const inviting = st.filter((x) => x.state === "invitation").length;
        const todo = st.filter((x) => x.state === "libre" || x.state === "attente");
        const full = list.length > 0 && sold === list.length;
        return (
          <section key={m} className="admin-card" style={{ padding: "14px 16px", display: "grid", gap: 8, borderRadius: 12, border: "1px solid var(--adm-line)", background: "var(--adm-surface)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
              <strong style={{ color: "var(--adm-text)", textTransform: "capitalize" }}>{MONTH(m)}</strong>
              <span style={{ fontSize: "0.8rem", fontWeight: 700, color: full ? "var(--adm-good)" : todo.length ? "var(--adm-warn)" : "var(--adm-accent)" }}>{list.length ? (full ? "Vendu au complet" : `${sold} sur ${list.length} vendues`) : "Aucune plage"}</span>
            </div>
            {list.length ? (
              <div aria-hidden style={{ display: "flex", height: 8, borderRadius: 999, overflow: "hidden", background: "var(--adm-surface-2)", gap: 2 }}>
                <span style={{ flex: sold, background: "var(--adm-good)" }} />
                <span style={{ flex: inviting, background: "var(--adm-accent)" }} />
                <span style={{ flex: todo.length, background: "var(--adm-warn-soft)" }} />
              </div>
            ) : null}
            <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--adm-text-2)" }}>
              {sold} vendue{sold > 1 ? "s" : ""} · {inviting} en invitation · {todo.length} sans club
            </p>
            {todo.length ? (
              <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 4 }}>
                {todo.map(({ s, state }) => (
                  <li key={s.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", fontSize: "0.8rem" }}>
                    <span style={{ color: "var(--adm-text)" }}>
                      {dayShort(s.slot_date)} · {s.start_time}
                      {s.double_group ? " (double)" : ""}
                      {state === "attente" ? <span style={{ color: "var(--adm-text-3)" }}> · en attente</span> : null}
                    </span>
                    <button type="button" className={s.id === firstTodo ? "admin-btn-primary" : "admin-btn-ghost"} style={{ fontSize: "0.75rem", flexShrink: 0 }} onClick={() => onInvite(s.id)}>
                      Inviter des clubs
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}

/** Le panneau d'une plage : la file des clubs invités, et l'ajout de clubs dans l'ordre voulu. */
/** Une ligne du carnet des clubs (Christine, 16 déc. 2026) : un club noté sans fiche peut être invité par son courriel. */
type BookLite = { org_key: string; org_name: string; contact_email: string | null; status: string | null };

export function InvitePanel({ slot, profiles, bookings, invites, call, busy, book = [] }: { slot: SlotLite; profiles: Profile[]; bookings: BookingLite[]; invites: InviteRow[]; call: Call; busy: boolean; book?: BookLite[] }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [preview, setPreview] = useState<{ to: string; subject: string; text: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: TZ });
  const open = invites.filter((i) => i.status === "envoyee" || i.status === "en-attente");
  const inQueue = new Set(open.map((i) => i.org_key));

  // Clubs à proposer : ceux qui ont déjà joué contre nous d'abord, puis ceux dont une équipe convient à la plage.
  const clubs = useMemo(() => {
    const by = new Map<string, { key: string; name: string; logo: string | null; teams: Profile[]; email: boolean; played: number; fits: boolean; blocked?: boolean }>();
    for (const p of profiles) {
      if (p.archived_at) continue;
      const c = by.get(p.org_key) ?? { key: p.org_key, name: p.org_name, logo: null, teams: [], email: false, played: 0, fits: false };
      c.teams.push(p);
      if (!c.logo && p.logo_url) c.logo = p.logo_url;
      if (String(p.contact_email ?? "").includes("@")) c.email = true;
      const g = slot.allowed_gender;
      const fit = (!g || g === "tous" || p.team_gender === g) && (!slot.birth_year_min || (p.team_birth_year ?? 0) >= slot.birth_year_min) && (!slot.birth_year_max || (p.team_birth_year ?? 9999) <= slot.birth_year_max);
      if (fit) c.fits = true;
      by.set(p.org_key, c);
    }
    // Le carnet : un club noté sans fiche s'invite par le courriel du carnet ; « Ne plus inviter » reste grisé.
    for (const r of book) {
      const c = by.get(r.org_key) ?? (profiles.some((p) => p.org_key === r.org_key) ? null : { key: r.org_key, name: r.org_name, logo: null, teams: [], email: false, played: 0, fits: false });
      if (!c) continue;
      if (String(r.contact_email ?? "").includes("@")) c.email = true;
      if (r.status === "ne-plus-inviter") c.blocked = true;
      by.set(r.org_key, c);
    }
    for (const b of bookings) {
      const c = by.get(b.org_key);
      if (c && b.status === "paid" && String(b.slot?.slot_date ?? "").slice(0, 10) < today) c.played++;
    }
    return [...by.values()].filter((c) => !c.name.startsWith("DÉMO")).sort((a, b) => Number(Boolean(a.blocked)) - Number(Boolean(b.blocked)) || Number(b.played > 0) - Number(a.played > 0) || Number(b.fits) - Number(a.fits) || b.played - a.played || a.name.localeCompare(b.name, "fr"));
  }, [profiles, bookings, slot, today, book]);

  const toggle = (key: string) => setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));

  return (
    // Le panneau vit dans le grand tableau des plages (défilement horizontal) : il reste dans la largeur de l'écran.
    <div style={{ display: "grid", gap: 12, position: "sticky", left: 0, maxWidth: "min(100%, calc(100vw - 72px))", boxSizing: "border-box" }}>
      <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--adm-text-2)" }}>
        Un club à la fois, dans l&apos;ordre. Sans paiement : relance à 24 h, à 2 jours et à 4 jours ; au 5e jour, un mot courtois et la plage passe au suivant. La liste finie, on recommence (sauf ceux qui ont refusé) tant que personne n&apos;a payé, jusqu&apos;à 3 jours du match. Christine est en copie.
      </p>

      {invites.length ? (
        <div style={{ display: "grid", gap: 6 }}>
          <strong style={{ fontSize: "0.82rem", color: "var(--adm-text)" }}>Clubs invités</strong>
          {invites.map((i) => {
            const sent = (i.messages ?? []).filter((m) => m.ok).map((m) => (m.kind === "invitation" ? "invitation" : m.kind === "liberee" ? "mot de fin" : m.kind.replace("relance-", "relance ")));
            return (
              <div key={i.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center", padding: "8px 10px", borderRadius: 8, background: "var(--adm-surface-2)", fontSize: "0.8rem" }}>
                <span style={{ minWidth: 0 }}>
                  <strong style={{ color: "var(--adm-text)", display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <ClubLogo src={profiles.find((p) => p.org_key === i.org_key && p.logo_url)?.logo_url ?? null} name={i.org_name} size={22} />
                    {i.round > 1 ? `Ronde ${i.round} · ` : ""}
                    {i.position}. {i.org_name}
                  </strong>{" "}
                  <span style={{ color: TONE[i.status], fontWeight: 600 }}>{STATUS_LABEL[i.status]}</span>
                  <span style={{ display: "block", color: "var(--adm-text-2)" }}>
                    {i.contact_email}
                    {i.sent_at ? ` · invité ${when(i.sent_at)}` : ""}
                    {i.status === "envoyee" ? ` · relances ${i.reminders_sent} sur ${REMINDER_HOURS.length} · réservée jusqu'au ${when(i.expires_at)}` : ""}
                    {sent.length && i.status !== "envoyee" ? ` · envoyés : ${sent.join(", ")}` : ""}
                  </span>
                </span>
                {i.status === "envoyee" || i.status === "en-attente" ? (
                  <button type="button" className="admin-btn-ghost" style={{ fontSize: "0.72rem" }} disabled={busy} onClick={() => call({ action: "invite_refuse", inviteId: i.id }, i.status === "envoyee" ? `${i.org_name} a refusé : la plage passe au suivant.` : `${i.org_name} retiré de la file.`)}>
                    {i.status === "envoyee" ? "A refusé : passer au suivant" : "Retirer"}
                  </button>
                ) : null}
              </div>
            );
          })}
          {open.length ? (
            <button type="button" className="admin-btn-ghost" style={{ fontSize: "0.72rem", justifySelf: "start", color: "var(--adm-bad)" }} disabled={busy} onClick={() => confirm("Arrêter les invitations et remettre la plage en vente ?") && call({ action: "invites_cancel", slotId: slot.id }, "Invitations arrêtées, plage remise en vente.")}>
              Arrêter les invitations
            </button>
          ) : null}
        </div>
      ) : null}

      <div style={{ display: "grid", gap: 6 }}>
        <strong style={{ fontSize: "0.82rem", color: "var(--adm-text)" }}>{open.length ? "Ajouter des clubs à la file" : "Choisir les clubs, dans l'ordre"}</strong>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 260px), 1fr))", gap: 6 }}>
          {clubs.map((c) => {
            const n = picked.indexOf(c.key);
            const disabled = !c.email || inQueue.has(c.key) || Boolean(c.blocked);
            return (
              <button
                key={c.key}
                type="button"
                disabled={disabled}
                onClick={() => toggle(c.key)}
                style={{ textAlign: "left", display: "grid", gap: 4, padding: "8px 10px", borderRadius: 8, cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.55 : 1, border: `1px solid ${n >= 0 ? "var(--adm-accent)" : "var(--adm-line)"}`, background: n >= 0 ? "var(--adm-accent-soft)" : "var(--adm-surface)", color: "var(--adm-text)", font: "inherit", fontSize: "0.8rem" }}
              >
                <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  {n >= 0 ? <span style={{ minWidth: 20, height: 20, borderRadius: 999, display: "inline-grid", placeItems: "center", background: "var(--adm-accent)", color: "var(--adm-on-accent)", fontWeight: 700, fontSize: "0.72rem" }}>{n + 1}</span> : null}
                  <ClubLogo src={c.logo} name={c.name} />
                  <strong style={{ minWidth: 0 }}>{c.name}</strong>
                </span>
                <span style={{ color: "var(--adm-text-2)" }}>
                  {categoryChips(c.teams).map((x) => `${x.gender === "filles" ? "F" : x.gender === "garcons" ? "G" : ""} ${x.label}`.trim()).join(" · ")}
                  {c.played ? ` · ${c.played} match${c.played > 1 ? "s" : ""} joué${c.played > 1 ? "s" : ""}` : ""}
                  {c.blocked ? " · ne plus inviter" : !c.email ? " · pas de courriel (à ajouter au carnet)" : inQueue.has(c.key) ? " · déjà invité" : ""}
                  {!c.teams.length && !c.blocked ? " · noté au carnet, sans fiche" : ""}
                </span>
              </button>
            );
          })}
        </div>
        {err ? <p style={{ margin: 0, color: "var(--adm-bad)", fontSize: "0.8rem" }}>{err}</p> : null}
        {picked.length ? (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="admin-btn-ghost"
              style={{ fontSize: "0.75rem" }}
              disabled={busy}
              onClick={async () => {
                setErr(null);
                const res = await fetch("/api/admin/matchs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "invite_preview", slotId: slot.id, orgKey: picked[0] }) });
                const json = await res.json().catch(() => ({}));
                if (!res.ok) return setErr(json.error ?? "Aperçu impossible.");
                setPreview(json);
              }}
            >
              Voir l&apos;invitation de {clubs.find((c) => c.key === picked[0])?.name}
            </button>
            <button
              type="button"
              className="admin-btn-primary"
              style={{ fontSize: "0.75rem" }}
              disabled={busy}
              onClick={async () => {
                const ok = await call({ action: "invites_create", slotId: slot.id, orgKeys: picked }, open.length ? `${picked.length} club${picked.length > 1 ? "s" : ""} ajouté${picked.length > 1 ? "s" : ""} à la file.` : `Invitation envoyée à ${clubs.find((c) => c.key === picked[0])?.name}${picked.length > 1 ? `, ${picked.length - 1} autre${picked.length > 2 ? "s" : ""} en file` : ""}.`);
                if (ok) {
                  setPicked([]);
                  setPreview(null);
                }
              }}
            >
              {open.length ? "Ajouter à la file" : `Envoyer l'invitation au 1er${picked.length > 1 ? `, ${picked.length - 1} en file` : ""}`}
            </button>
          </div>
        ) : null}
        {preview ? (
          <div style={{ padding: "10px 12px", borderRadius: 8, background: "var(--adm-surface-2)", fontSize: "0.8rem", display: "grid", gap: 4 }}>
            <span style={{ color: "var(--adm-text-2)" }}>À {preview.to} (Christine en copie)</span>
            <strong style={{ color: "var(--adm-text)" }}>{preview.subject}</strong>
            <span style={{ whiteSpace: "pre-line", color: "var(--adm-text-2)", lineHeight: 1.5 }}>{preview.text}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
