"use client";

import { useMemo, useState } from "react";

import { safeFetch } from "@/lib/admin-post";
import { categoryChips } from "@/lib/match-opponents";
import { REMINDER_HOURS, STATUS_LABEL, type InviteRow } from "@/lib/match-invites";
import { ourTeamShort, placeName, reservationDeadline, reservationLabel, reservedFor } from "@/lib/match-slots-core";

/** Invitations directes des clubs pour une plage (JP, 8 déc. 2026) et suivi « le mois en cours et le suivant vendus
 *  au complet ». Règles : match-invites.ts ; cycle automatique : runMatchInvites (cron horaire). */

type Profile = { org_key: string; org_name: string; contact_email: string; logo_url?: string | null; archived_at?: string | null; team_gender: string | null; team_birth_year: number | null; team_birth_year_to: number | null; team_level: string; team_count?: number | null };
type SlotLite = { id: string; slot_date: string; start_time: string; end_time: string; double_group: string | null; active: boolean; on_hold?: boolean; hold_note?: string | null; planned_org_key?: string | null; reserved_at?: string | null; reserved_until?: string | null; allowed_gender?: string | null; birth_year_min?: number | null; birth_year_max?: number | null; opponent?: string | null; location?: string | null };
type BookingLite = { slot_id: string; org_key: string; org_name?: string; status: string; slot?: { slot_date?: string } | null };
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
export function slotSaleState(slot: SlotLite, bookings: BookingLite[], invites: InviteRow[] | undefined): "vendue" | "paiement" | "reservee" | "invitation" | "attente" | "libre" {
  const b = bookings.find((x) => x.slot_id === slot.id && x.status !== "cancelled");
  if (b?.status === "paid") return "vendue";
  if (b) return "paiement";
  if (reservedOf(slot)) return "reservee";
  if ((invites ?? []).some((i) => i.status === "envoyee" || i.status === "en-attente")) return "invitation";
  if (slot.on_hold) return "attente";
  return "libre";
}

/** La clé du club pour qui la plage est réservée (JP, 16 déc. 2026), sinon null. */
export function reservedOf(slot: SlotLite): string | null {
  return reservedFor({ planned_org_key: slot.planned_org_key ?? null, reserved_at: slot.reserved_at ?? null });
}

/** Le nom d'un club d'après les fiches et le carnet (la clé sinon). */
export function clubNameOf(key: string, profiles: { org_key: string; org_name: string }[], book: { org_key: string; org_name: string }[] = []): string {
  return book.find((r) => r.org_key === key)?.org_name ?? profiles.find((p) => p.org_key === key)?.org_name ?? key;
}

/** Les équipes de New Valkyria qui jouent sur la plage (les deux pour une double cédule) : « Filles 2015 avancé ». */
export function slotTeams(slot: SlotLite, slots: SlotLite[]): string {
  const block = slot.double_group ? slots.filter((x) => x.double_group === slot.double_group).sort((a, b) => a.start_time.localeCompare(b.start_time)) : [slot];
  return [...new Set((block.length ? block : [slot]).map((x) => ourTeamShort(x.opponent)))].join(" puis ");
}

const STATE_LABEL = { vendue: "Vendue", paiement: "Paiement en cours", reservee: "Réservée", invitation: "Invitation en cours", attente: "En attente", libre: "À offrir" } as const;
const STATE_TONE = { vendue: "var(--adm-good)", paiement: "var(--adm-good)", reservee: "var(--adm-accent-strong)", invitation: "var(--adm-accent)", attente: "var(--adm-warn)", libre: "var(--adm-warn)" } as const;

/** Haut de « Vente de matchs » : toutes les plages à venir, mois par mois, avec la catégorie (Christine, 20 déc. 2026 :
 *  « je vois juste janvier, et je ne vois plus lesquels sont pour quelles catégories »). La priorité reste le mois en
 *  cours et le suivant, vendus au complet (JP, 8 déc. 2026). */
export function MonthCoverage({ slots, bookings, invites, onInvite, primary = false, nameOf = (k) => k }: { slots: SlotLite[]; bookings: BookingLite[]; invites: Record<string, InviteRow[]>; onInvite: (slotId: string) => void; primary?: boolean; nameOf?: (key: string) => string }) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: TZ });
  const cur = monthOf(today);
  const nextD = new Date(`${cur}-15T12:00:00Z`);
  nextD.setUTCMonth(nextD.getUTCMonth() + 1);
  const priority = [cur, nextD.toISOString().slice(0, 7)];
  // Une double cédule compte une fois (elle se vend en bloc).
  const seen = new Set<string>();
  const all = slots
    .filter((s) => s.active && s.slot_date >= today)
    .sort((a, b) => (a.slot_date + a.start_time).localeCompare(b.slot_date + b.start_time))
    .filter((s) => (s.double_group ? (seen.has(s.double_group) ? false : (seen.add(s.double_group), true)) : true))
    .map((s) => ({ s, state: slotSaleState(s, bookings, invites[s.id]) }));
  const months = [...new Set(all.map((x) => monthOf(x.s.slot_date)))];
  // Une seule action principale à l'écran : la plage libre la plus proche (les autres en boutons discrets).
  const firstTodo = primary ? all.find((x) => x.state === "libre" || x.state === "attente")?.s.id ?? null : null;
  if (!all.length) return <p style={{ margin: 0, fontSize: "0.875rem", color: "var(--adm-text-2)" }}>Aucune plage de match à venir.</p>;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: 12, margin: "0 0 1rem", alignItems: "start" }}>
      {months.map((m) => {
        const st = all.filter((x) => monthOf(x.s.slot_date) === m);
        const sold = st.filter((x) => x.state === "vendue" || x.state === "paiement").length;
        const inviting = st.filter((x) => x.state === "invitation").length;
        const reserved = st.filter((x) => x.state === "reservee").length;
        const todo = st.filter((x) => x.state === "libre" || x.state === "attente").length;
        const full = sold === st.length;
        return (
          <section key={m} className="admin-card" style={{ padding: "14px 16px", display: "grid", gap: 8, borderRadius: 12, border: "1px solid var(--adm-line)", background: "var(--adm-surface)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
              <strong style={{ color: "var(--adm-text)" }}>
                <span style={{ textTransform: "capitalize" }}>{MONTH(m)}</span>
                {priority.includes(m) ? <span style={{ marginLeft: 8, fontSize: "0.75rem", fontWeight: 600, color: "var(--adm-accent-strong)" }}>Priorité</span> : null}
              </strong>
              <span style={{ fontSize: "0.8rem", fontWeight: 700, color: full ? "var(--adm-good)" : todo ? "var(--adm-warn)" : "var(--adm-accent)" }}>{full ? "Vendu au complet" : `${sold} sur ${st.length} vendue${sold > 1 ? "s" : ""}`}</span>
            </div>
            <div aria-hidden style={{ display: "flex", height: 8, borderRadius: 999, overflow: "hidden", background: "var(--adm-surface-2)", gap: 2 }}>
              <span style={{ flex: sold, background: "var(--adm-good)" }} />
              <span style={{ flex: reserved, background: "var(--adm-accent-strong)" }} />
              <span style={{ flex: inviting, background: "var(--adm-accent)" }} />
              <span style={{ flex: todo, background: "var(--adm-warn-soft)" }} />
            </div>
            <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid" }}>
              {st.map(({ s, state }, i) => {
                const booked = bookings.find((b) => b.slot_id === s.id && b.status !== "cancelled");
                const invited = (invites[s.id] ?? []).find((x) => x.status === "envoyee") ?? (invites[s.id] ?? []).find((x) => x.status === "en-attente");
                const who = state === "reservee" ? reservationLabel(nameOf(reservedOf(s)!), s.reserved_until) : [STATE_LABEL[state], booked?.org_name ?? (state === "invitation" ? invited?.org_name : null)].filter(Boolean).join(" : ");
                const offer = state === "libre" || state === "attente";
                return (
                  <li key={s.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", padding: "10px 0", borderTop: i ? "1px solid var(--adm-line)" : "none" }}>
                    <span style={{ minWidth: 0, display: "grid", gap: 1 }}>
                      <strong style={{ color: "var(--adm-text)", fontSize: "0.875rem" }}>{slotTeams(s, slots)}</strong>
                      <span style={{ color: "var(--adm-text-2)", fontSize: "0.8125rem" }}>
                        {dayShort(s.slot_date)} · {s.start_time}
                        {s.double_group ? " (double)" : ""}
                        {s.location ? ` · ${placeName(s.location)}` : ""}
                      </span>
                      <span style={{ color: STATE_TONE[state], fontSize: "0.8125rem", fontWeight: 600 }}>{who}</span>
                    </span>
                    {state === "vendue" || state === "paiement" ? null : (
                      <button type="button" className={s.id === firstTodo ? "admin-btn-primary" : "admin-btn-ghost"} style={{ fontSize: "0.8125rem", flexShrink: 0 }} onClick={() => onInvite(s.id)}>
                        {offer ? "Inviter des clubs" : "Voir"}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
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
  const reservedKey = reservedOf(slot);

  // Plage réservée pour un club (JP, 16 déc. 2026) : seul ce club peut la payer, aucune invitation ne part.
  if (reservedKey) return <ReservedBox slot={slot} name={clubNameOf(reservedKey, profiles, book)} call={call} busy={busy} />;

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
                const res = await safeFetch("/api/admin/matchs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "invite_preview", slotId: slot.id, orgKey: picked[0] }) });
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

      <ReserveForm slot={slot} clubs={clubs.filter((c) => !c.blocked)} call={call} busy={busy} />
    </div>
  );
}

const longDay = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** La plage est promise à un club : qui, jusqu'à quand, et « Libérer la plage ». */
function ReservedBox({ slot, name, call, busy }: { slot: SlotLite; name: string; call: Call; busy: boolean }) {
  const deadline = reservationDeadline({ planned_org_key: slot.planned_org_key ?? null, reserved_at: slot.reserved_at ?? null, reserved_until: slot.reserved_until ?? null, slot_date: slot.slot_date });
  const today = new Date().toLocaleDateString("en-CA", { timeZone: TZ });
  const late = today > deadline;
  const extra = slot.hold_note?.split(" · ").slice(1).join(" · ");
  return (
    <div style={{ display: "grid", gap: 8, padding: "12px 14px", borderRadius: 10, border: "1px solid var(--adm-accent)", background: "var(--adm-accent-soft)", position: "sticky", left: 0, maxWidth: "min(100%, calc(100vw - 72px))", boxSizing: "border-box" }}>
      <strong style={{ color: "var(--adm-accent-strong)" }}>{reservationLabel(name, slot.reserved_until)}</strong>
      <span style={{ fontSize: "0.8rem", color: "var(--adm-text)" }}>
        Personne d&apos;autre ne peut payer cette plage{slot.double_group ? " ni sa double cédule" : ""}, ni par la page des clubs, ni par un lien, ni par une invitation. Elle se libère toute seule quand {name} paie.
      </span>
      <span style={{ fontSize: "0.8rem", color: late ? "var(--adm-bad)" : "var(--adm-text-2)" }}>
        {late ? `Date limite passée (${longDay(deadline)}) : appeler le club, ou libérer la plage.` : slot.reserved_until ? `À payer d'ici le ${longDay(deadline)}. Christine reçoit un rappel la veille.` : `Pas de date limite choisie : Christine reçoit un rappel le ${longDay(new Date(new Date(`${deadline}T12:00:00Z`).getTime() - 86_400_000).toISOString())} si le club n'a pas payé (5 jours avant le match).`}
      </span>
      {extra ? <span style={{ fontSize: "0.8rem", color: "var(--adm-text-2)" }}>Note : {extra}</span> : null}
      <button type="button" className="admin-btn-ghost" style={{ justifySelf: "start", fontSize: "0.78rem" }} disabled={busy} onClick={() => confirm(`Libérer la plage ? Elle ne sera plus réservée pour ${name} et redeviendra offerte à tous les clubs.`) && call({ action: "slot_release", slotId: slot.id }, "Plage libérée : elle est de nouveau offerte aux clubs.")}>
        Libérer la plage
      </button>
    </div>
  );
}

/** « Réservée pour un club » : on pense avoir ce club comme adversaire, la plage lui est promise. */
function ReserveForm({ slot, clubs, call, busy }: { slot: SlotLite; clubs: { key: string; name: string }[]; call: Call; busy: boolean }) {
  const [key, setKey] = useState("");
  const [until, setUntil] = useState("");
  const [note, setNote] = useState("");
  return (
    <details style={{ borderTop: "1px solid var(--adm-line)", paddingTop: 10 }}>
      <summary style={{ cursor: "pointer", fontSize: "0.82rem", fontWeight: 600, color: "var(--adm-text)" }}>Réserver la plage pour un club précis</summary>
      <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
        <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--adm-text-2)" }}>
          Pour un club qu&apos;on pense avoir comme adversaire : seul lui pourra payer la plage{slot.double_group ? " (et sa double cédule)" : ""}, personne ne nous passera devant. Les invitations en cours s&apos;arrêtent. La réservation tombe quand il paie, ou quand vous la libérez.
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 8 }}>
          <label style={{ display: "grid", gap: 4, fontSize: "0.78rem", color: "var(--adm-text-2)" }}>
            Club
            <select className="admin-input" value={key} onChange={(e) => setKey(e.target.value)}>
              <option value="">Choisir le club…</option>
              {[...clubs].sort((a, b) => a.name.localeCompare(b.name, "fr")).map((c) => (
                <option key={c.key} value={c.key}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: "0.78rem", color: "var(--adm-text-2)" }}>
            Payer au plus tard le (facultatif)
            <input className="admin-input" type="date" value={until} max={slot.slot_date.slice(0, 10)} onChange={(e) => setUntil(e.target.value)} />
          </label>
        </div>
        <input className="admin-input" placeholder="Note (facultatif) : ce qui a été convenu" value={note} onChange={(e) => setNote(e.target.value)} />
        <button
          type="button"
          className="admin-btn-ghost"
          style={{ justifySelf: "start", fontSize: "0.78rem" }}
          disabled={busy || !key}
          onClick={async () => {
            const name = clubs.find((c) => c.key === key)?.name ?? "ce club";
            if (await call({ action: "slot_reserve", slotId: slot.id, orgKey: key, until: until || null, note }, `Plage réservée pour ${name}.`)) {
              setKey("");
              setUntil("");
              setNote("");
            }
          }}
        >
          Réserver pour ce club
        </button>
      </div>
    </details>
  );
}
