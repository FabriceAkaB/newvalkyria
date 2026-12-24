"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BookOpen, Check, Link2, Mail, Phone, Send, X } from "lucide-react";

import { safeFetch } from "@/lib/admin-post";
import { AdminTopbar } from "@/components/admin-topbar";
import { clubNameOf, InvitePanel, MonthCoverage, slotSaleState, slotTeams } from "@/components/match-invite-panel";
import { REMINDER_HOURS, type InviteRow } from "@/lib/match-invites";
import type { ClubBookRow, ClubContact } from "@/lib/match-opponents";
import type { MatchBooking, MatchSlot, MatchSlotRequest, MatchTeamProfile } from "@/lib/match-slots-repo";

/** « À faire aujourd'hui » de la vente de matchs (JP, 16 déc. 2026, pour Christine) : une seule question, « qu'est-ce
 *  que je fais aujourd'hui pour vendre les matchs ? ». Dans l'ordre : inviter des clubs pour les plages libres de ce
 *  mois-ci et du suivant, approuver les demandes, suivre les invitations, relancer les clubs, voir l'argent reçu.
 *  Le détail de chaque plage reste dans « Plages et réservations ». Jetons --adm-*, icônes Lucide. */

type Slot = MatchSlot & { available: boolean };
type Booking = MatchBooking & { slot: MatchSlot; updated_at?: string | null };
type Request = MatchSlotRequest & { slot: MatchSlot; profile: MatchTeamProfile };
interface Data {
  slots: Slot[];
  bookings: Booking[];
  profiles: MatchTeamProfile[];
  requests: Request[];
  invites: Record<string, InviteRow[]>;
  book: ClubBookRow[];
}
export interface FollowUpLite {
  key: string;
  name: string;
  logo: string | null;
  reason: string;
  contact: ClubContact;
  lastNote: string | null;
}

const TZ = "America/Toronto";
const money = (c: number) => `${(c / 100).toLocaleString("fr-CA", { maximumFractionDigits: 0 })} $`;
const dayLong = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const dayShort = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("fr-CA", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: TZ }) : "");
const hour = (t: string) => `${Number(t.slice(0, 2))} h ${t.slice(3, 5)}`.replace(/ h 00$/, " h");

function Logo({ src, name, size = 32 }: { src: string | null; name: string; size?: number }) {
  if (src)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" width={size} height={size} style={{ width: size, height: size, objectFit: "contain", borderRadius: 8, background: "var(--adm-surface-2)", flexShrink: 0 }} />;
  return (
    <span aria-hidden style={{ width: size, height: size, borderRadius: 8, flexShrink: 0, display: "inline-grid", placeItems: "center", background: "var(--adm-accent-soft)", color: "var(--adm-accent-strong)", fontWeight: 700, fontSize: size * 0.42 }}>
      {name.replace(/^(académie|academie|club)\s+/i, "").trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

/** Une étape de la journée : numéro, titre, une phrase, puis le contenu. */
function Step({ n, title, sub, count, children, id }: { n: number; title: string; sub: string; count?: number; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="mda-card" style={{ display: "grid", gap: 14, scrollMarginTop: 80 }}>
      <header style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
        <span aria-hidden style={{ width: 28, height: 28, borderRadius: 999, flexShrink: 0, display: "inline-grid", placeItems: "center", background: "var(--adm-accent-soft)", color: "var(--adm-accent-strong)", fontWeight: 700, fontSize: "0.85rem" }}>{n}</span>
        <div style={{ minWidth: 0 }}>
          <h2 className="mda-h2" style={{ margin: 0 }}>
            {title}
            {count !== undefined ? <span style={{ color: "var(--adm-text-3)", fontWeight: 500 }}> · {count}</span> : null}
          </h2>
          <p className="mda-sub" style={{ margin: "2px 0 0" }}>{sub}</p>
        </div>
      </header>
      {children}
    </section>
  );
}

const row: React.CSSProperties = { display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center", padding: "10px 12px", borderRadius: 10, background: "var(--adm-surface-2)", fontSize: "0.875rem" };

export function MatchSalesToday({ initial, followUps, today, origin }: { initial: Data; followUps: FollowUpLite[]; today: string; origin: string }) {
  const [data, setData] = useState<Data>(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [inviting, setInviting] = useState<string | null>(null);
  const link = `${origin}/prive/matchs`;

  const flash = (text: string, ok = true) => {
    setMsg({ text, ok });
    setTimeout(() => setMsg(null), 6000);
  };
  const call = async (body: Record<string, unknown>, ok: string) => {
    setBusy(true);
    try {
      const res = await safeFetch("/api/admin/matchs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Erreur");
      const read = await safeFetch("/api/admin/matchs");
      const fresh = read.ok ? await read.json() : {};
      setData((d) => ({ ...d, ...fresh }));
      flash(ok);
      return true;
    } catch (e) {
      flash(e instanceof Error ? e.message : "Erreur", false);
      return false;
    } finally {
      setBusy(false);
    }
  };

  // Un lien d'Aujourd'hui (#plage-<id>) ouvre tout de suite les invitations de cette plage.
  useEffect(() => {
    const id = window.location.hash.match(/^#plage-(.+)$/)?.[1];
    if (id && initial.slots.some((s) => s.id === id)) openInvite(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const openInvite = (id: string) => {
    setInviting(id);
    setTimeout(() => document.getElementById("inviter-panneau")?.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
  };

  const upcoming = useMemo(() => data.slots.filter((s) => s.slot_date >= today), [data.slots, today]);
  // Toutes les plages à venir, comme dans la liste (une double cédule compte une fois).
  const offered = useMemo(() => {
    const seen = new Set<string>();
    return upcoming
      .filter((s) => s.active)
      .sort((a, b) => (a.slot_date + a.start_time).localeCompare(b.slot_date + b.start_time))
      .filter((s) => (s.double_group ? (seen.has(s.double_group) ? false : (seen.add(s.double_group), true)) : true));
  }, [upcoming]);
  const toInvite = offered.filter((s) => ["libre", "attente"].includes(slotSaleState(s, data.bookings, data.invites[s.id])));
  const pending = data.requests.filter((r) => r.status === "pending" && r.slot.slot_date >= today);
  const running = Object.values(data.invites)
    .flat()
    .filter((i) => i.status === "envoyee")
    .map((i) => ({ i, slot: data.slots.find((s) => s.id === i.slot_id) }))
    .filter((x): x is { i: InviteRow; slot: Slot } => Boolean(x.slot))
    .sort((a, b) => (a.slot.slot_date + a.slot.start_time).localeCompare(b.slot.slot_date + b.slot.start_time));
  const since = new Date(Date.parse(`${today}T12:00:00Z`) - 30 * 86400000).toISOString().slice(0, 10);
  const paidAt = (b: Booking) => String(b.confirmation_sent_at ?? b.updated_at ?? b.created_at).slice(0, 10);
  // Un paiement par club et par jour de match (une double cédule = 2 réservations, un seul paiement).
  const received = Object.values(
    data.bookings
      .filter((b) => b.status === "paid" && paidAt(b) >= since)
      .reduce<Record<string, { b: Booking; cents: number; n: number }>>((acc, b) => {
        const k = `${b.org_key}|${b.slot.slot_date}|${b.stripe_checkout_session_id ?? b.id}`;
        const cents = b.price_cents + (b.balance_paid_at ? b.balance_due_cents : 0);
        acc[k] = acc[k] ? { ...acc[k], cents: acc[k].cents + cents, n: acc[k].n + 1 } : { b, cents, n: 1 };
        return acc;
      }, {})
  ).sort((x, y) => paidAt(y.b).localeCompare(paidAt(x.b)));
  const receivedCents = received.reduce((t, r) => t + r.cents, 0);
  const balances = data.bookings.filter((b) => b.status === "paid" && b.balance_due_cents > 0 && !b.balance_paid_at);
  const logoOf = (key: string | null | undefined) => (key ? data.profiles.find((p) => p.org_key === key && p.logo_url)?.logo_url ?? null : null);
  const invSlot = inviting ? data.slots.find((s) => s.id === inviting) : null;

  const stats = [
    { n: toInvite.length, label: toInvite.length > 1 ? "plages à offrir aux clubs" : "plage à offrir aux clubs", tone: toInvite.length ? "var(--adm-warn)" : "var(--adm-good)", href: "#inviter" },
    { n: running.length, label: "invitations en cours", tone: "var(--adm-text)", href: "#invitations" },
    { n: followUps.length, label: followUps.length > 1 ? "clubs à relancer" : "club à relancer", tone: followUps.length ? "var(--adm-warn)" : "var(--adm-text)", href: "#relancer" },
    { n: money(receivedCents), label: "reçu ces 30 derniers jours", tone: "var(--adm-text)", href: "#paiements" }
  ];

  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda" style={{ gap: 20 }}>
          <header style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "end" }}>
            <div style={{ minWidth: 0 }}>
              <h1 className="mda-h1" style={{ margin: 0 }}>Quoi faire aujourd&apos;hui pour vendre les matchs</h1>
              <p className="mda-lead" style={{ margin: "6px 0 0" }}>La priorité : ce mois-ci et le prochain vendus au complet. Suivez les étapes dans l&apos;ordre ; tout le reste est dans « Plages et réservations » et le « Carnet des clubs ».</p>
            </div>
            <button
              type="button"
              className="admin-btn-ghost"
              style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
              onClick={() => navigator.clipboard?.writeText(link).then(() => flash("Lien de réservation copié : à envoyer à un club."), () => flash(`Copiez ce lien : ${link}`))}
            >
              <Link2 size={16} aria-hidden /> Copier le lien de réservation
            </button>
          </header>

          {msg ? (
            <p role="status" style={{ margin: 0, padding: "10px 12px", borderRadius: 10, background: msg.ok ? "var(--adm-good-soft)" : "var(--adm-bad-soft)", color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)", fontSize: "0.875rem" }}>
              {msg.text}
            </p>
          ) : null}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 150px), 1fr))", gap: 12 }}>
            {stats.map((s) => (
              <a key={s.label} href={s.href} className="mda-card" style={{ padding: 16, textDecoration: "none", display: "grid", gap: 2 }}>
                <span className="mda-num" style={{ color: s.tone }}>{s.n}</span>
                <span className="mda-label" style={{ marginTop: 0 }}>{s.label}</span>
              </a>
            ))}
          </div>

          <Step n={1} id="inviter" title="Offrir les plages libres aux clubs" sub="Chaque plage sans club : « Inviter des clubs », choisissez-les dans l'ordre. Le site écrit l'invitation, relance et passe au club suivant tout seul (vous êtes en copie).">
            <MonthCoverage slots={data.slots} bookings={data.bookings as never} invites={data.invites} onInvite={openInvite} primary nameOf={(k) => clubNameOf(k, data.profiles, data.book)} />
            {invSlot ? (
              <div id="inviter-panneau" style={{ display: "grid", gap: 10, padding: 16, borderRadius: 12, border: "1px solid var(--adm-accent)", background: "var(--adm-surface)", scrollMarginTop: 80 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                  <strong style={{ color: "var(--adm-text)" }}>
                    Inviter des clubs : {dayLong(invSlot.slot_date)}, {hour(invSlot.start_time)}
                    {invSlot.double_group ? " (double cédule)" : ""}
                  </strong>
                  <button type="button" className="admin-btn-ghost" aria-label="Fermer" onClick={() => setInviting(null)}>
                    <X size={16} aria-hidden />
                  </button>
                </div>
                <span style={{ fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>Notre équipe : {slotTeams(invSlot, data.slots)}</span>
                <InvitePanel slot={invSlot} profiles={data.profiles as never} bookings={data.bookings as never} invites={data.invites[invSlot.id] ?? []} call={call} busy={busy} book={data.book} />
                <p style={{ margin: 0, fontSize: "0.8125rem", color: "var(--adm-text-3)" }}>
                  Un club manque ? Ajoutez-le d&apos;abord au <Link href="/admin/matchs/adversaires" style={{ color: "var(--adm-accent)" }}>carnet des clubs</Link> avec son courriel.
                </p>
              </div>
            ) : null}
          </Step>

          {pending.length ? (
            <Step n={2} title="Approuver les demandes de match" count={pending.length} sub="Ces équipes veulent une plage qui n'est pas prévue pour leur catégorie. Approuvée : elles peuvent payer. Un courriel part dans les deux cas.">
              <div style={{ display: "grid", gap: 8 }}>
                {pending.map((r) => (
                  <div key={r.id} style={row}>
                    <span style={{ display: "flex", gap: 10, alignItems: "center", minWidth: 0 }}>
                      <Logo src={logoOf(r.profile.org_key)} name={r.profile.org_name} />
                      <span style={{ minWidth: 0 }}>
                        <strong style={{ color: "var(--adm-text)" }}>{r.profile.org_name}</strong> · {r.profile.team_label}
                        <span style={{ display: "block", color: "var(--adm-text-2)", fontSize: "0.8125rem" }}>
                          {slotTeams(r.slot, data.slots)} · {dayShort(r.slot.slot_date)} à {hour(r.slot.start_time)}
                          {r.message ? ` · « ${r.message} »` : ""}
                        </span>
                      </span>
                    </span>
                    <span style={{ display: "flex", gap: 8 }}>
                      <button type="button" className="admin-btn-primary" disabled={busy} onClick={() => call({ action: "request_approve", requestId: r.id }, "Demande approuvée : l'équipe est avisée et peut payer.")}>Approuver</button>
                      <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => confirm("Refuser cette demande ? L'équipe sera avisée.") && call({ action: "request_decline", requestId: r.id }, "Demande refusée : l'équipe est avisée.")}>Refuser</button>
                    </span>
                  </div>
                ))}
              </div>
            </Step>
          ) : null}

          <Step n={pending.length ? 3 : 2} id="invitations" title="Suivre les invitations en cours" count={running.length} sub={`Le club invité a 5 jours pour payer ; relances automatiques après ${REMINDER_HOURS.map((h) => (h < 48 ? `${h} h` : `${h / 24} jours`)).join(", ")}. S'il vous dit non, notez-le : la plage passe tout de suite au suivant.`}>
            {running.length ? (
              <div style={{ display: "grid", gap: 8 }}>
                {running.map(({ i, slot }) => (
                  <div key={i.id} style={row}>
                    <span style={{ display: "flex", gap: 10, alignItems: "center", minWidth: 0 }}>
                      <Logo src={logoOf(i.org_key)} name={i.org_name} />
                      <span style={{ minWidth: 0 }}>
                        <strong style={{ color: "var(--adm-text)" }}>{i.org_name}</strong> · {dayShort(slot.slot_date)} à {hour(slot.start_time)}
                        <span style={{ display: "block", color: "var(--adm-text-2)", fontSize: "0.8125rem" }}>
                          {slotTeams(slot, data.slots)} · invité {when(i.sent_at)} · {i.reminders_sent} relance{i.reminders_sent > 1 ? "s" : ""} sur {REMINDER_HOURS.length} · retenue jusqu&apos;au {when(i.expires_at)}
                        </span>
                      </span>
                    </span>
                    <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => call({ action: "invite_refuse", inviteId: i.id }, `${i.org_name} a refusé : la plage passe au club suivant.`)}>A dit non</button>
                      <button type="button" className="admin-btn-ghost" onClick={() => openInvite(slot.id)}>Voir la file</button>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mda-muted" style={{ margin: 0, fontSize: "0.875rem" }}>Aucune invitation en cours.</p>
            )}
          </Step>

          <Step n={pending.length ? 4 : 3} id="relancer" title="Relancer les clubs" count={followUps.length} sub="Les clubs en discussion sans match prévu et sans échange noté depuis 7 jours. Appelez ou écrivez, puis notez l'échange dans le carnet : le club sort de la liste.">
            {followUps.length ? (
              <div style={{ display: "grid", gap: 8 }}>
                {followUps.slice(0, 12).map((f) => (
                  <div key={f.key} style={row}>
                    <span style={{ display: "flex", gap: 10, alignItems: "center", minWidth: 0 }}>
                      <Logo src={f.logo} name={f.name} />
                      <span style={{ minWidth: 0 }}>
                        <strong style={{ color: "var(--adm-text)" }}>{f.name}</strong>
                        {f.contact.name ? ` · ${f.contact.name}` : ""}
                        <span style={{ display: "block", color: "var(--adm-text-2)", fontSize: "0.8125rem" }}>
                          {f.reason}
                          {f.lastNote ? ` · « ${f.lastNote.length > 90 ? `${f.lastNote.slice(0, 90)}…` : f.lastNote} »` : ""}
                        </span>
                      </span>
                    </span>
                    <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {f.contact.phone ? (
                        <a className="admin-btn-ghost" href={`tel:${f.contact.phone.replace(/[^\d+]/g, "")}`} style={{ display: "inline-flex", alignItems: "center", gap: 6, textDecoration: "none" }}>
                          <Phone size={15} aria-hidden /> Appeler
                        </a>
                      ) : null}
                      {f.contact.email ? (
                        <a className="admin-btn-ghost" href={`mailto:${f.contact.email}`} style={{ display: "inline-flex", alignItems: "center", gap: 6, textDecoration: "none" }}>
                          <Mail size={15} aria-hidden /> Écrire
                        </a>
                      ) : null}
                      <Link className="admin-btn-ghost" href={`/admin/matchs/adversaires#club-${encodeURIComponent(f.key)}`} style={{ display: "inline-flex", alignItems: "center", gap: 6, textDecoration: "none" }}>
                        <BookOpen size={15} aria-hidden /> Noter l&apos;échange
                      </Link>
                    </span>
                  </div>
                ))}
                {followUps.length > 12 ? <p className="mda-muted" style={{ margin: 0, fontSize: "0.8125rem" }}>Et {followUps.length - 12} autres dans le carnet des clubs.</p> : null}
              </div>
            ) : (
              <p className="mda-muted" style={{ margin: 0, fontSize: "0.875rem" }}>Aucun club à relancer. Un nouveau club ? Ajoutez-le au <Link href="/admin/matchs/adversaires" style={{ color: "var(--adm-accent)" }}>carnet des clubs</Link> dès votre premier échange.</p>
            )}
          </Step>

          <section id="paiements" className="mda-card" style={{ display: "grid", gap: 12, scrollMarginTop: 80 }}>
            <header>
              <h2 className="mda-h2" style={{ margin: 0 }}>
                Paiements reçus <span style={{ color: "var(--adm-text-3)", fontWeight: 500 }}>· 30 derniers jours</span>
              </h2>
              <p className="mda-sub" style={{ margin: "2px 0 0" }}>Rien à faire : un club qui paie en ligne reçoit sa confirmation, et ses invitations se ferment toutes seules.</p>
            </header>
            {received.length ? (
              <div style={{ display: "grid", gap: 6 }}>
                {received.map(({ b, cents, n }) => (
                  <div key={b.id} style={{ ...row, background: "transparent", padding: "8px 0", borderBottom: "1px solid var(--adm-line)", borderRadius: 0 }}>
                    <span style={{ display: "flex", gap: 10, alignItems: "center", minWidth: 0 }}>
                      <Check size={16} aria-hidden style={{ color: "var(--adm-good)", flexShrink: 0 }} />
                      <span style={{ minWidth: 0 }}>
                        <strong style={{ color: "var(--adm-text)" }}>{b.org_name}</strong> · {n > 1 ? `${n} matchs le` : "match du"} {dayShort(b.slot.slot_date)}
                        <span style={{ display: "block", color: "var(--adm-text-3)", fontSize: "0.8125rem" }}>payé le {dayShort(paidAt(b))}</span>
                      </span>
                    </span>
                    <strong style={{ fontVariantNumeric: "tabular-nums", color: "var(--adm-text)" }}>{money(cents)}</strong>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mda-muted" style={{ margin: 0, fontSize: "0.875rem" }}>Aucun paiement ces 30 derniers jours.</p>
            )}
            {balances.length ? (
              <div style={{ display: "grid", gap: 6 }}>
                <strong style={{ fontSize: "0.875rem", color: "var(--adm-text)" }}>Soldes à recevoir le jour du match</strong>
                {balances.map((b) => (
                  <div key={b.id} style={row}>
                    <span>
                      <strong style={{ color: "var(--adm-text)" }}>{b.org_name}</strong> · {dayShort(b.slot.slot_date)} · {money(b.balance_due_cents)}
                    </span>
                    <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => call({ action: "booking_balance_paid", bookingId: b.id, paid: true }, "Solde marqué reçu.")}>Solde reçu</button>
                  </div>
                ))}
              </div>
            ) : null}
          </section>

          <p style={{ margin: 0, fontSize: "0.875rem", color: "var(--adm-text-2)", display: "flex", gap: 16, flexWrap: "wrap" }}>
            <Link href="/admin/matchs/plages" style={{ color: "var(--adm-accent)", display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Send size={15} aria-hidden /> Ajouter ou changer une plage, toutes les réservations
            </Link>
            <Link href="/admin/matchs/adversaires" style={{ color: "var(--adm-accent)", display: "inline-flex", alignItems: "center", gap: 6 }}>
              <BookOpen size={15} aria-hidden /> Carnet des clubs : contacts et notes
            </Link>
          </p>
        </div>
      </div>
    </>
  );
}
