"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Archive, ArchiveRestore, Check, Globe, Handshake, ImagePlus, Info, Link2, Mail, MapPin, MessageSquarePlus, Pencil, Phone, Plus, Search, Send, Trash2, X } from "lucide-react";

import { CityInput } from "@/components/city-input";
import { ClubInfoForm } from "@/components/club-info-form";
import { postJson, safeFetch } from "@/lib/admin-post";
import { useKept } from "@/lib/kept-draft";
import { girlsLabel } from "@/lib/club-map-core";
import { PARTNER_STATUS_LABEL, type PartnerStatus } from "@/lib/club-partners";
import { awaitingReply, categoryChips, categoryLabel, CLUB_STATUS_LABEL, CLUB_STATUSES, GENDER_WORD, type CategoryChip, type Club, type ClubStatus, lookAlikes } from "@/lib/match-opponents";

/** Carnet des clubs (anciennement « Adversaires », JP 27 nov. 2026 ; carnet : Christine, 16 déc. 2026) : chaque club
 *  adverse, son contact (responsable, courriel, téléphone, site), le statut du lien, les notes datées des échanges,
 *  ses équipes (catégorie, calibre, combien), ses matchs payés ; archives. Jetons --adm-*, icônes Lucide. */

const money = (c: number) => `${(c / 100).toLocaleString("fr-CA", { maximumFractionDigits: 0 })} $`;
const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" });
const LEVELS = ["Récréatif", "Intermédiaire", "Compétitif", "D3", "D2", "D1", "AA", "AAA", "P1", "Élite"];

const API = "/api/admin/matchs/adversaires";

async function post(body: Record<string, unknown>) {
  // « Ajouter une équipe » n'a pas d'identifiant d'envoi : un seul essai, pour ne jamais la créer deux fois.
  await postJson(API, body, { tries: body.action === "add" ? 1 : 2 });
}

interface Draft {
  orgName: string;
  teamLabel: string;
  gender: "" | "filles" | "garcons" | "mixte";
  birthYear: string;
  birthYearTo: string;
  level: string;
  players: string;
  count: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  notes: string;
}
const EMPTY: Draft = { orgName: "", teamLabel: "", gender: "", birthYear: "", birthYearTo: "", level: "", players: "", count: "1", contactName: "", contactEmail: "", contactPhone: "", notes: "" };

/** « Pourrait nous envoyer des filles » (JP, 24 déc. 2026) : apporteur d'affaires potentiel, rangé dans Académies partenaires. */
function ReferrerBox({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label style={{ display: "flex", gap: 10, alignItems: "center", minHeight: 40, fontSize: "0.875rem", color: "var(--adm-text)", cursor: "pointer" }}>
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} style={{ width: 20, height: 20, flexShrink: 0, accentColor: "var(--adm-accent)" }} />
      <span>Pourrait nous envoyer des filles (apporteur d&apos;affaires)<span style={{ display: "block", fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>Ajouté aux académies partenaires à proposer. Rien ne lui est envoyé.</span></span>
    </label>
  );
}

function TeamForm({ initial, lockClub, partnered, onDone, onCancel }: { initial: Draft; lockClub?: boolean; partnered?: boolean; onDone: () => void; onCancel: () => void }) {
  const [d, setD, forget] = useKept<Draft>(`equipe:${lockClub ? initial.orgName : ""}`, initial);
  const [referrer, setReferrer] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const set = (k: keyof Draft) => (e: { target: { value: string } }) => setD((x) => ({ ...x, [k]: e.target.value }));
  const label = { display: "grid", gap: 4, fontSize: "0.8125rem", color: "var(--adm-text-2)" } as const;
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        try {
          await post({
            action: "add",
            orgName: d.orgName,
            teamLabel: d.teamLabel,
            gender: d.gender || null,
            birthYear: d.birthYear ? Number(d.birthYear) : null,
            birthYearTo: d.birthYearTo ? Number(d.birthYearTo) : null,
            level: d.level,
            players: d.players ? Number(d.players) : null,
            count: Number(d.count) || 1,
            contactName: d.contactName,
            contactEmail: d.contactEmail,
            contactPhone: d.contactPhone,
            notes: d.notes || null,
            referrer
          });
          forget();
          onDone();
        } catch (err) {
          setMsg(err instanceof Error ? err.message : "Erreur");
        } finally {
          setBusy(false);
        }
      }}
      style={{ display: "grid", gap: 12, padding: 16, borderRadius: 12, background: "var(--adm-surface-2)" }}
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
        {!lockClub ? (
          <label style={label}>
            Club *
            <input className="admin-input" required value={d.orgName} onChange={set("orgName")} placeholder="Ex. FC Laval" />
          </label>
        ) : null}
        <label style={label}>
          Nom de l&apos;équipe
          <input className="admin-input" value={d.teamLabel} onChange={set("teamLabel")} placeholder="Ex. U11 F AA" />
        </label>
        <label style={label}>
          Genre
          <select className="admin-input" value={d.gender} onChange={set("gender")}>
            <option value="">À préciser</option>
            <option value="filles">Filles</option>
            <option value="garcons">Garçons</option>
            <option value="mixte">Mixte</option>
          </select>
        </label>
        <label style={label}>
          Année de naissance
          <input className="admin-input" inputMode="numeric" value={d.birthYear} onChange={set("birthYear")} placeholder="à préciser" />
        </label>
        <label style={label}>
          Jusqu&apos;à (groupe de 2 ans)
          <input className="admin-input" inputMode="numeric" value={d.birthYearTo} onChange={set("birthYearTo")} placeholder="facultatif" />
        </label>
        <label style={label}>
          Calibre
          <input className="admin-input" list="nv-levels" value={d.level} onChange={set("level")} placeholder="Ex. AA" />
        </label>
        <label style={label}>
          Combien d&apos;équipes
          <input className="admin-input" inputMode="numeric" value={d.count} onChange={set("count")} />
        </label>
        <label style={label}>
          Joueurs par équipe
          <input className="admin-input" inputMode="numeric" value={d.players} onChange={set("players")} placeholder="facultatif" />
        </label>
        {!lockClub ? (
          <>
            <label style={label}>
              Responsable
              <input className="admin-input" value={d.contactName} onChange={set("contactName")} />
            </label>
            <label style={label}>
              Courriel
              <input className="admin-input" type="email" value={d.contactEmail} onChange={set("contactEmail")} />
            </label>
            <label style={label}>
              Téléphone
              <input className="admin-input" value={d.contactPhone} onChange={set("contactPhone")} />
            </label>
          </>
        ) : null}
      </div>
      <datalist id="nv-levels">{LEVELS.map((l) => <option key={l} value={l} />)}</datalist>
      <label style={label}>
        Précisions
        <input className="admin-input" value={d.notes} onChange={set("notes")} placeholder="Ex. veut 2 matchs au printemps" />
      </label>
      {partnered ? null : <ReferrerBox on={referrer} onChange={setReferrer} />}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button className="admin-btn-primary" disabled={busy}>Enregistrer</button>
        <button type="button" className="admin-btn-ghost" onClick={() => { forget(); onCancel(); }}>Annuler</button>
        {msg ? <span style={{ color: "var(--adm-bad)", fontSize: "0.8125rem" }}>{msg}</span> : null}
      </div>
    </form>
  );
}

function CountInput({ id, value }: { id: string; value: number }) {
  const router = useRouter();
  const [v, setV] = useState(String(value));
  const [failed, setFailed] = useState(false);
  return (
    <>
    <input
      className="admin-input"
      aria-label="Combien d'équipes"
      inputMode="numeric"
      value={v}
      style={{ width: 56, textAlign: "center" }}
      onChange={(e) => setV(e.target.value)}
      onBlur={async () => {
        const n = Math.max(1, Math.round(Number(v)) || 1);
        setV(String(n));
        if (n !== value) {
          try {
            await post({ action: "update", id, count: n });
            setFailed(false);
            router.refresh();
          } catch {
            setFailed(true);
          }
        }
      }}
    />
    {failed ? <span role="alert" style={{ color: "var(--adm-bad)", fontSize: "0.8125rem" }}>Pas enregistré : retouche le nombre pour réessayer.</span> : null}
    </>
  );
}

const CHIP_TONE: Record<string, { bg: string; fg: string }> = {
  filles: { bg: "var(--adm-accent-soft)", fg: "var(--adm-accent-strong)" },
  garcons: { bg: "var(--adm-info-soft)", fg: "var(--adm-info)" },
  autre: { bg: "var(--adm-surface-2)", fg: "var(--adm-text-2)" }
};

/** « Filles · 2015 AV », « Garçons · 2015 AV × 2 » : qui est quoi d'un coup d'œil (JP, 8 déc. 2026). */
function Chips({ chips }: { chips: CategoryChip[] }) {
  if (!chips.length) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {chips.map((c) => {
        const tone = CHIP_TONE[c.gender ?? "autre"] ?? CHIP_TONE.autre;
        return (
          <span key={`${c.gender}-${c.label}`} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 10px", borderRadius: 999, background: tone.bg, color: tone.fg, fontSize: "0.8125rem", fontWeight: 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
            {c.gender ? <span style={{ fontWeight: 500, opacity: 0.85 }}>{GENDER_WORD[c.gender]}</span> : null}
            {c.label}
            {c.count > 1 ? <span style={{ fontWeight: 500 }}>× {c.count}</span> : null}
          </span>
        );
      })}
    </div>
  );
}

const STATUS_TONE: Record<ClubStatus, string> = { discussion: "info", "a-joue": "good", "ne-plus-inviter": "bad" };

async function postClub(body: Record<string, unknown>): Promise<any> {
  return postJson(API, body);
}

const todayLocal = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
const shortDay = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("fr-CA", { day: "numeric", month: "short", year: "numeric" });
const label = { display: "grid", gap: 4, fontSize: "0.8125rem", color: "var(--adm-text-2)" } as const;

/** Ajouter un club au carnet : nom, contact, statut et la première note. Un club déjà connu n'est jamais créé en double. */
function ClubForm({ clubs, name, onDone, onOpen, onCancel }: { clubs: Club[]; name: string; onDone: (text: string, key: string) => void; onOpen: (key: string) => void; onCancel: () => void }) {
  const [noteId] = useState(() => crypto.randomUUID());
  const blank = { orgName: "", contactName: "", contactEmail: "", contactPhone: "", website: "", city: "", status: "discussion", note: "" };
  const [d, setD, forget] = useKept("club-nouveau", { ...blank, orgName: name }, { base: blank, accept: (v) => !name || v.orgName.startsWith(name) });
  const [referrer, setReferrer] = useState(false);
  const { same, others } = lookAlikes(d.orgName, clubs);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const set = (k: keyof typeof d) => (e: { target: { value: string } }) => setD((x) => ({ ...x, [k]: e.target.value }));
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        try {
          const r = await postClub({ action: "club_add", ...d, noteId, referrer });
          forget();
          onDone(r.existed ? `${r.name} était déjà connu : rien en double, ses champs vides sont complétés${d.note ? " et votre note est ajoutée" : ""}.` : `${r.name} est ajouté au carnet.`, r.key);
        } catch (err) {
          setMsg(err instanceof Error ? err.message : "Erreur");
        } finally {
          setBusy(false);
        }
      }}
      className="mda-card"
      style={{ display: "grid", gap: 12, background: "var(--adm-surface-2)" }}
    >
      <strong style={{ color: "var(--adm-text)" }}>Ajouter un club au carnet</strong>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 12 }}>
        <label style={label}>
          Club *
          <input className="admin-input" required value={d.orgName} onChange={set("orgName")} placeholder="Ex. ESM, VC Soccer" />
        </label>
        {same || others.length ? (
          <div role="status" style={{ gridColumn: "1 / -1", display: "grid", gap: 8, padding: 12, borderRadius: 10, background: "var(--adm-info-soft)", color: "var(--adm-text)", fontSize: "0.875rem" }}>
            <strong>{same ? "Déjà au carnet : pas besoin de l'ajouter" : "Est-ce un de ces clubs, déjà au carnet ?"}</strong>
            {[...(same ? [same] : []), ...others].map((c) => (
              <div key={c.key} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                  {c.name}
                  <span style={{ display: "block", color: "var(--adm-text-2)", fontSize: "0.8125rem" }}>{c.archived ? "Dans les archives" : c.notes[0] ? `Dernier échange le ${shortDay(c.notes[0].on)}` : "Aucun échange noté"}</span>
                </span>
                <button type="button" className="admin-btn-ghost" onClick={() => onOpen(c.key)}>{c.archived ? "Voir les archives" : "Ouvrir sa fiche"}</button>
              </div>
            ))}
          </div>
        ) : null}
        <label style={label}>
          Ville (pour la carte)
          <CityInput value={d.city} onChange={(city) => setD((x) => ({ ...x, city }))} />
        </label>
        <label style={label}>
          Responsable
          <input className="admin-input" value={d.contactName} onChange={set("contactName")} placeholder="Prénom et nom" />
        </label>
        <label style={label}>
          Courriel
          <input className="admin-input" type="email" value={d.contactEmail} onChange={set("contactEmail")} placeholder="pour les invitations" />
        </label>
        <label style={label}>
          Téléphone
          <input className="admin-input" type="tel" value={d.contactPhone} onChange={set("contactPhone")} />
        </label>
        <label style={label}>
          Site
          <input className="admin-input" value={d.website} onChange={set("website")} placeholder="ex. esmcanada.ca" />
        </label>
        <label style={label}>
          Statut
          <select className="admin-input" value={d.status} onChange={set("status")}>
            {CLUB_STATUSES.map((s) => <option key={s} value={s}>{CLUB_STATUS_LABEL[s]}</option>)}
          </select>
        </label>
      </div>
      <label style={label}>
        Premier échange (facultatif)
        <textarea className="admin-input" rows={2} value={d.note} onChange={set("note")} placeholder="Ex. Parlé à Marc au téléphone : intéressé par un match en janvier, équipe F2015 AA." />
      </label>
      {same?.partnerStatus ? null : <ReferrerBox on={referrer} onChange={setReferrer} />}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button className="admin-btn-primary" disabled={busy}>{busy ? "Enregistrement…" : same ? "Compléter sa fiche" : "Ajouter au carnet"}</button>
        <button type="button" className="admin-btn-ghost" onClick={() => { forget(); onCancel(); }}>Annuler</button>
        {msg ? <span style={{ color: "var(--adm-bad)", fontSize: "0.8125rem" }} role="alert">{msg}</span> : null}
      </div>
    </form>
  );
}

function ContactForm({ club, onDone, onCancel }: { club: Club; onDone: () => void; onCancel: () => void }) {
  const [d, setD, forget] = useKept(`contact:${club.key}`, { contactName: club.contact.name, contactEmail: club.contact.email, contactPhone: club.contact.phone, website: club.contact.website });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const set = (k: keyof typeof d) => (e: { target: { value: string } }) => setD((x) => ({ ...x, [k]: e.target.value }));
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        try {
          await postClub({ action: "club_contact", key: club.key, ...d });
          forget();
          onDone();
        } catch (err) {
          setMsg(err instanceof Error ? err.message : "Erreur");
        } finally {
          setBusy(false);
        }
      }}
      style={{ display: "grid", gap: 10, padding: 12, borderRadius: 10, background: "var(--adm-surface-2)" }}
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 160px), 1fr))", gap: 10 }}>
        <label style={label}>Responsable<input className="admin-input" value={d.contactName} onChange={set("contactName")} /></label>
        <label style={label}>Courriel<input className="admin-input" type="email" value={d.contactEmail} onChange={set("contactEmail")} /></label>
        <label style={label}>Téléphone<input className="admin-input" type="tel" value={d.contactPhone} onChange={set("contactPhone")} /></label>
        <label style={label}>Site<input className="admin-input" value={d.website} onChange={set("website")} placeholder="ex. esmcanada.ca" /></label>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button className="admin-btn-primary" disabled={busy}>Enregistrer le contact</button>
        <button type="button" className="admin-btn-ghost" onClick={() => { forget(); onCancel(); }}>Annuler</button>
        {msg ? <span style={{ color: "var(--adm-bad)", fontSize: "0.8125rem" }} role="alert">{msg}</span> : null}
      </div>
    </form>
  );
}

/** Le texte d'une note pas encore enregistrée reste sur l'appareil (page rechargée, connexion expirée). */
const readDraft = (key: string) => {
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
};
const writeDraft = (key: string, text: string) => {
  try {
    if (text) window.localStorage.setItem(key, text);
    else window.localStorage.removeItem(key);
  } catch {
    /* navigation privée */
  }
};

function NoteForm({ club, onDone, onCancel }: { club: Club; onDone: () => void; onCancel: () => void }) {
  const draft = `nv-note-club-${club.key}`;
  const [d, setD] = useState(() => ({ on: todayLocal(), withWho: club.contact.name, text: readDraft(draft) }));
  // Une note = un identifiant : renvoyée après une panne, elle ne s'ajoute pas deux fois.
  const [noteId] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        try {
          await postClub({ action: "club_note", key: club.key, ...d, noteId });
          writeDraft(draft, "");
          onDone();
        } catch (err) {
          setMsg(err instanceof Error ? err.message : "Erreur");
        } finally {
          setBusy(false);
        }
      }}
      style={{ display: "grid", gap: 10, padding: 12, borderRadius: 10, background: "var(--adm-surface-2)" }}
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 150px), 1fr))", gap: 10 }}>
        <label style={label}>Quand<input className="admin-input" type="date" max={todayLocal()} value={d.on} onChange={(e) => setD({ ...d, on: e.target.value })} /></label>
        <label style={label}>Avec qui au club<input className="admin-input" value={d.withWho} onChange={(e) => setD({ ...d, withWho: e.target.value })} placeholder="Ex. Marc, entraîneur F2015" /></label>
      </div>
      <label style={label}>
        Ce qui a été dit *
        <textarea className="admin-input" rows={3} required value={d.text} onChange={(e) => { setD({ ...d, text: e.target.value }); writeDraft(draft, e.target.value); }} placeholder="Ex. Veut 2 matchs en janvier, me rappelle lundi avec ses disponibilités." />
      </label>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button className="admin-btn-primary" disabled={busy}>{busy ? "Enregistrement…" : "Ajouter la note"}</button>
        <button type="button" className="admin-btn-ghost" onClick={onCancel}>Annuler</button>
        {msg ? <span style={{ color: "var(--adm-bad)", fontSize: "0.8125rem" }} role="alert">{msg}</span> : null}
      </div>
    </form>
  );
}

const iconLink = { display: "inline-flex", alignItems: "center", gap: 6, color: "var(--adm-text)", textDecoration: "none", minWidth: 0, overflowWrap: "anywhere" } as const;

export function AdminOpponents({ clubs, archives, origin }: { clubs: Club[]; archives: boolean; origin: string }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [addTo, setAddTo] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [noting, setNoting] = useState<string | null>(null);
  const [infoOf, setInfoOf] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failedOn, setFailedOn] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<ClubStatus | "tous" | "attente">("tous");
  const [focus, setFocus] = useState<string | null>(null);
  const [noted, setNoted] = useState<{ key: string; text: string } | null>(null);
  const active = clubs.filter((o) => !o.archived);
  const archived = clubs.filter((o) => o.archived);
  const base = archives ? archived : active;
  const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const waiting = archives ? [] : awaitingReply(active, todayLocal());
  const waitingOf = new Map(waiting.map((w) => [w.club.key, w]));
  const left = waiting.filter((w) => !w.doneToday).length;
  const shown = filter === "attente" ? waiting.map((w) => w.club) : base;
  const list = shown.filter((o) => (filter === "tous" || filter === "attente" || o.status === filter) && (!q.trim() || fold([o.name, o.contact.name, o.contact.email, o.city, o.info, girlsLabel(o.girls), ...categoryChips(o.teams).map((c) => `${c.gender ? GENDER_WORD[c.gender] : ""} ${c.label}`)].filter(Boolean).join(" ")).includes(fold(q.trim()))));

  // Un lien « Noter l'échange » (#club-<clé>) ouvre la fiche du club et sa note.
  useEffect(() => {
    const key = decodeURIComponent(window.location.hash.match(/^#club-(.+)$/)?.[1] ?? "");
    if (!key || !clubs.some((c) => c.key === key)) return;
    setFocus(key);
    setNoting(key);
    setTimeout(() => document.getElementById(`club-${key}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 350);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openClub = (key: string) => {
    if (!active.some((c) => c.key === key)) {
      router.push("/admin/matchs/adversaires?vue=archives");
      return;
    }
    setAdding(false);
    setQ("");
    setFilter("tous");
    setFocus(key);
    setNoting(key);
    setTimeout(() => document.getElementById(`club-${key}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
  };

  const act = async (key: string, body: Record<string, unknown>, after?: () => void) => {
    setBusy(key);
    setError(null);
    try {
      await post(body);
      after?.();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
      setFailedOn(key);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="admin-section mda" style={{ display: "grid", gap: 16 }}>
      <header style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "end" }}>
        <div style={{ minWidth: 0 }}>
          <h1 className="mda-h1" style={{ margin: 0 }}>{archives ? `Clubs archivés · ${archived.length}` : `Carnet des clubs · ${active.length}`}</h1>
          <p className="mda-lead" style={{ margin: "4px 0 0" }}>Chaque club adverse : son responsable, son courriel, son téléphone, où on en est avec lui et ce qui s&apos;est dit. Les invitations de match partent au courriel noté ici.</p>
        </div>
        {!archives ? (
          <button type="button" className="admin-btn-primary" onClick={() => setAdding((a) => !a)} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Plus size={16} aria-hidden /> Ajouter un club
          </button>
        ) : null}
      </header>

      {!archives ? (
        <div style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "12px 14px", borderRadius: 12, background: "var(--adm-info-soft)", color: "var(--adm-text)", fontSize: "0.875rem", lineHeight: 1.5 }}>
          <Info size={18} aria-hidden style={{ color: "var(--adm-info)", flexShrink: 0, marginTop: 2 }} />
          <span>
            <strong>Ajoutez un club dès votre premier échange</strong>, même s&apos;il n&apos;a pas rempli sa fiche. Quand il la remplira (même avec un nom écrit autrement, ex. « ESM » ou « Académie E.S.M. Canada »), elle se rattache à ce même club : <strong>rien en double, rien à effacer</strong>. Votre contact et vos notes restent ; la fiche complète seulement ce qui manque.
          </span>
        </div>
      ) : null}

      {adding && !archives ? (
        <ClubForm
          clubs={clubs}
          name={list.length ? "" : q.trim()}
          onOpen={openClub}
          onCancel={() => setAdding(false)}
          onDone={(text, key) => {
            setAdding(false);
            setDone(text);
            setFocus(key);
            setQ("");
            router.refresh();
          }}
        />
      ) : null}
      {done ? <p role="status" style={{ margin: 0, padding: "10px 12px", borderRadius: 10, background: "var(--adm-good-soft)", color: "var(--adm-good)", fontSize: "0.875rem" }}>{done}</p> : null}
      {error ? <p style={{ margin: 0, color: "var(--adm-bad)" }} role="alert">{error}</p> : null}

      {waiting.length ? (
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", padding: "12px 14px", borderRadius: 12, background: "var(--adm-surface-2)", fontSize: "0.875rem" }}>
          <span style={{ minWidth: 0, flex: "1 1 220px", color: "var(--adm-text)" }}>
            <strong>{left ? `${left} club${left > 1 ? "s" : ""} en attente d'un retour` : "Tous les clubs en attente ont un échange noté aujourd'hui"}</strong>
            <span style={{ display: "block", color: "var(--adm-text-2)", fontSize: "0.8125rem" }}>{waiting.length - left} noté{waiting.length - left > 1 ? "s" : ""} aujourd&apos;hui. Le plus ancien échange en premier, pas besoin de liste à la main.</span>
          </span>
          <button type="button" className="admin-btn-ghost" aria-pressed={filter === "attente"} onClick={() => { setQ(""); setFilter(filter === "attente" ? "tous" : "attente"); }}>{filter === "attente" ? "Voir tous les clubs" : "Voir les clubs à relancer"}</button>
        </div>
      ) : null}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <label style={{ position: "relative", flex: "1 1 220px", maxWidth: 360 }}>
          <Search size={15} aria-hidden style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--adm-text-3)" }} />
          <input className="admin-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Club, responsable, ville, catégorie" aria-label="Chercher un club" style={{ paddingLeft: 32, width: "100%" }} />
        </label>
        <select className="admin-input" value={filter} onChange={(e) => setFilter(e.target.value as ClubStatus | "tous" | "attente")} aria-label="Filtrer par statut" style={{ flex: "0 0 auto" }}>
          <option value="tous">Tous les statuts</option>
          {!archives ? <option value="attente">En attente d&apos;un retour · {waiting.length}</option> : null}
          {CLUB_STATUSES.map((s) => <option key={s} value={s}>{CLUB_STATUS_LABEL[s]} · {base.filter((o) => o.status === s).length}</option>)}
        </select>
        <Link href={archives ? "/admin/matchs/adversaires" : "/admin/matchs/adversaires?vue=archives"} className="admin-btn-ghost" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6 }}>
          {archives ? <>Retour au carnet · {active.length}</> : <><Archive size={15} aria-hidden /> Archives · {archived.length}</>}
        </Link>
      </div>

      {list.length === 0 ? (
        <div className="mda-card">
          <p style={{ margin: 0, color: "var(--adm-text-2)" }}>{archives ? "Aucun club archivé." : q || filter !== "tous" ? "Aucun club ne correspond." : "Le carnet est vide. Ajoutez le premier club avec qui vous parlez."}</p>
          {!archives && q.trim() && !adding ? (
            <button type="button" className="admin-btn-primary" onClick={() => setAdding(true)} style={{ marginTop: 12 }}>Ajouter « {q.trim()} » au carnet</button>
          ) : null}
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 360px), 1fr))", gap: 16, alignItems: "start" }}>
          {list.map((o) => {
            const last = o.notes[0];
            return (
              <section key={o.key} id={`club-${o.key}`} className="mda-card" style={{ display: "grid", gap: 12, minWidth: 0, scrollMarginTop: 80, borderColor: focus === o.key ? "var(--adm-accent)" : undefined }}>
                <div style={{ display: "flex", gap: 12, alignItems: "center", minWidth: 0 }}>
                  {o.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={o.logo} alt="" width={44} height={44} style={{ borderRadius: 10, objectFit: "contain", background: "var(--adm-surface-2)", flexShrink: 0 }} />
                  ) : (
                    <span aria-hidden style={{ width: 44, height: 44, borderRadius: 10, flexShrink: 0, display: "grid", placeItems: "center", background: "var(--adm-accent-soft)", color: "var(--adm-accent)", fontWeight: 700 }}>{o.name.trim().charAt(0).toUpperCase()}</span>
                  )}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <h2 className="mda-h2" style={{ margin: 0, overflowWrap: "anywhere" }}>{o.name}</h2>
                    <p style={{ margin: "2px 0 0", color: "var(--adm-text-2)", fontSize: "0.8125rem", fontVariantNumeric: "tabular-nums" }}>
                      {o.matchesPaid ? `${o.matchesPaid} match${o.matchesPaid > 1 ? "s" : ""} payé${o.matchesPaid > 1 ? "s" : ""} · ${money(o.paidCents)}` : o.filledForm ? "Fiche remplie, aucun match payé" : "Pas encore de fiche"}
                      {o.nextMatch ? ` · prochain match le ${day(o.nextMatch)}` : o.lastMatch ? ` · dernier match le ${day(o.lastMatch)}` : ""}
                    </p>
                  </div>
                  {o.partnerOnly ? null : o.federationOnly ? <span className="mda-pill" style={{ flexShrink: 0 }}>Club de la fédération</span> : <span className="mda-pill" data-tone={o.status === "discussion" && o.nextMatch ? "accent" : STATUS_TONE[o.status]} style={{ flexShrink: 0 }}>{o.status === "discussion" && o.nextMatch ? "Match prévu" : CLUB_STATUS_LABEL[o.status]}</span>}
                </div>

                {o.partnerStatus ? <Link href={`/admin/matchs/partenaires#partenaire-${o.key}`} style={{ ...iconLink, fontSize: "0.875rem" }}><Handshake size={15} aria-hidden style={{ color: "var(--adm-accent)", flexShrink: 0 }} />Partenariat : {(PARTNER_STATUS_LABEL[o.partnerStatus as PartnerStatus] ?? o.partnerStatus).toLowerCase()}</Link> : null}
                {!archives && (!o.partnerStatus || o.partnerStatus === "a-proposer") ? (
                  <button type="button" className="admin-btn-ghost" disabled={busy === o.key} onClick={() => act(o.key, { action: "club_referrer", key: o.key, orgName: o.name, on: !o.partnerStatus })} style={{ justifySelf: "start", display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <Handshake size={15} aria-hidden /> {o.partnerStatus ? "Enlever des apporteurs d'affaires" : "Peut nous envoyer des filles"}
                  </button>
                ) : null}

                <Chips chips={categoryChips(o.teams)} />

                {/* Même place et mêmes infos que la carte des clubs (JP, 18 déc. 2026). */}
                {infoOf === o.key ? (
                  <ClubInfoForm clubKey={o.key} girls={o.girls} info={o.info} onCancel={() => setInfoOf(null)} onDone={() => { setInfoOf(null); router.refresh(); }} />
                ) : (
                  <div style={{ display: "grid", gap: 6, fontSize: "0.875rem" }}>
                    {!archives ? <Link href={`/admin/matchs/carte?club=${encodeURIComponent(o.key)}`} style={iconLink}><MapPin size={15} aria-hidden style={{ color: "var(--adm-text-3)", flexShrink: 0 }} />{o.lat !== null ? `${o.city ?? "Placé"} · voir sur la carte` : "Placer sur la carte"}</Link> : null}
                    {o.girls || o.info ? <span style={{ color: "var(--adm-text)", whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{o.girls ? <strong>{girlsLabel(o.girls)}</strong> : null}{o.girls && o.info ? " · " : ""}{o.info}</span> : null}
                  </div>
                )}

                {editing === o.key ? (
                  <ContactForm club={o} onCancel={() => setEditing(null)} onDone={() => { setEditing(null); router.refresh(); }} />
                ) : (
                  <div style={{ display: "grid", gap: 6, fontSize: "0.875rem" }}>
                    {o.contact.name || o.contact.email || o.contact.phone || o.contact.website ? (
                      <>
                        {o.contact.name ? <span style={{ fontWeight: 600, color: "var(--adm-text)" }}>{o.contact.name}</span> : null}
                        {o.contact.email ? <a href={`mailto:${o.contact.email}`} style={iconLink}><Mail size={15} aria-hidden style={{ color: "var(--adm-text-3)", flexShrink: 0 }} />{o.contact.email}</a> : <span style={{ color: "var(--adm-warn)" }}>Pas de courriel : les invitations ne peuvent pas partir</span>}
                        {o.contact.phone ? <a href={`tel:${o.contact.phone.replace(/[^\d+]/g, "")}`} style={iconLink}><Phone size={15} aria-hidden style={{ color: "var(--adm-text-3)", flexShrink: 0 }} />{o.contact.phone}</a> : null}
                        {o.contact.website ? <a href={o.contact.website} target="_blank" rel="noreferrer" style={iconLink}><Globe size={15} aria-hidden style={{ color: "var(--adm-text-3)", flexShrink: 0 }} />{o.contact.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}</a> : null}
                      </>
                    ) : (
                      <span style={{ color: "var(--adm-text-3)" }}>Aucun contact noté.</span>
                    )}
                  </div>
                )}

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  {!archives ? (
                    <button type="button" className="admin-btn-ghost" onClick={() => setNoting(noting === o.key ? null : o.key)} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <MessageSquarePlus size={15} aria-hidden style={{ color: "var(--adm-accent)" }} /> Noter un échange
                    </button>
                  ) : null}
                  {!archives && infoOf !== o.key ? <button type="button" className="admin-btn-ghost" onClick={() => setInfoOf(o.key)} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Info size={15} aria-hidden /> {o.girls || o.info ? "Modifier les infos" : "Noter une info"}</button> : null}
                  {editing !== o.key ? (
                    <button type="button" className="admin-btn-ghost" onClick={() => setEditing(o.key)} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <Pencil size={15} aria-hidden /> {o.contact.email || o.contact.name ? "Modifier le contact" : "Ajouter le contact"}
                    </button>
                  ) : null}
                  <select
                    className="admin-input"
                    aria-label={`Statut de ${o.name}`}
                    value={o.status}
                    disabled={busy === o.key}
                    onChange={(e) => act(o.key, { action: "club_status", key: o.key, status: e.target.value })}
                    style={{ flex: "0 0 auto", width: "auto" }}
                  >
                    {CLUB_STATUSES.map((s) => <option key={s} value={s}>{CLUB_STATUS_LABEL[s]}</option>)}
                  </select>
                  {!o.matchesPaid && !o.filledForm ? (
                    <button type="button" className="admin-btn-ghost" disabled={busy === o.key} onClick={() => window.confirm(`Supprimer ${o.name} du carnet et de la carte ?${o.notes.length ? ` Ses échanges notés (${o.notes.length}) partent aussi.` : ""}`) && act(o.key, { action: "club_remove", key: o.key }, () => setDone(`${o.name} est supprimé.`))} style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--adm-bad)" }}>
                      <Trash2 size={15} aria-hidden /> Supprimer
                    </button>
                  ) : null}
                </div>
                {error && failedOn === o.key ? <p role="alert" style={{ margin: 0, color: "var(--adm-bad)", fontSize: "0.875rem" }}>{error}</p> : null}

                {waitingOf.has(o.key) && noting !== o.key ? (
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", fontSize: "0.8125rem" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: waitingOf.get(o.key)!.doneToday ? "var(--adm-good)" : "var(--adm-text-2)" }}>
                      {waitingOf.get(o.key)!.doneToday ? <Check size={15} aria-hidden /> : null}
                      {waitingOf.get(o.key)!.reason}
                    </span>
                    {!waitingOf.get(o.key)!.doneToday ? (
                      <button type="button" className="admin-btn-ghost" disabled={busy === o.key} onClick={() => act(o.key, { action: "club_note", key: o.key, on: todayLocal(), withWho: o.contact.name, text: "Relancé, en attente d'un retour.", noteId: crypto.randomUUID() }, () => setNoted({ key: o.key, text: "Relance notée." }))} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <Send size={15} aria-hidden /> {busy === o.key ? "Enregistrement…" : "Je l'ai relancé aujourd'hui"}
                      </button>
                    ) : null}
                  </div>
                ) : null}

                {noting === o.key ? <NoteForm club={o} onCancel={() => setNoting(null)} onDone={() => { setNoting(null); setNoted({ key: o.key, text: "Échange noté." }); router.refresh(); }} /> : null}
                {noted?.key === o.key ? <p role="status" style={{ margin: 0, color: "var(--adm-good)", fontSize: "0.8125rem" }}>{noted.text}</p> : null}

                {last ? (
                  <p style={{ margin: 0, fontSize: "0.8125rem", color: "var(--adm-text-2)", lineHeight: 1.5 }}>
                    <strong style={{ color: "var(--adm-text)" }}>Dernier échange, {shortDay(last.on)}</strong> · {last.by}{last.withWho ? ` avec ${last.withWho}` : ""} : {last.text}
                  </p>
                ) : null}

                {o.notes.length > 1 || (o.notes.length === 1 && !archives) ? (
                  <details open={focus === o.key && o.notes.length > 1}>
                    <summary style={{ cursor: "pointer", fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>Tous les échanges · {o.notes.length}</summary>
                    <ol style={{ listStyle: "none", margin: "10px 0 0", padding: 0, display: "grid", gap: 8 }}>
                      {o.notes.map((n) => (
                        <li key={n.id} style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "flex-start", fontSize: "0.8125rem", paddingBottom: 8, borderBottom: "1px solid var(--adm-line)" }}>
                          <span style={{ minWidth: 0, color: "var(--adm-text-2)", lineHeight: 1.5 }}>
                            <strong style={{ color: "var(--adm-text)" }}>{shortDay(n.on)}</strong> · {n.by}{n.withWho ? ` avec ${n.withWho}` : ""}
                            <span style={{ display: "block", color: "var(--adm-text)", whiteSpace: "pre-line" }}>{n.text}</span>
                          </span>
                          <button type="button" className="admin-btn-ghost" aria-label="Retirer cette note" disabled={busy === n.id} onClick={() => window.confirm("Retirer cette note ?") && act(n.id, { action: "club_note_remove", key: o.key, id: n.id })} style={{ flexShrink: 0 }}>
                            <X size={14} aria-hidden />
                          </button>
                        </li>
                      ))}
                    </ol>
                  </details>
                ) : null}

                <details>
                  <summary style={{ cursor: "pointer", fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>Équipes, logo et archives · {o.teamTotal} équipe{o.teamTotal > 1 ? "s" : ""}</summary>
                  <div style={{ display: "grid", gap: 12, marginTop: 12 }}>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {!archives ? (
                        <button type="button" className="admin-btn-ghost" onClick={() => setAddTo(addTo === o.key ? null : o.key)} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          <Plus size={15} aria-hidden /> Ajouter une équipe
                        </button>
                      ) : null}
                      {o.inBook || o.teams[0] ? (
                        <label className="admin-btn-ghost" style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                          <ImagePlus size={15} aria-hidden /> {o.logo ? "Changer le logo" : "Ajouter le logo"}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            style={{ display: "none" }}
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              if (!file) return;
                              setBusy(o.key);
                              setError(null);
                              const fd = new FormData();
                              fd.append("orgKey", o.key);
                              fd.append("file", file);
                              const res = await safeFetch("/api/admin/matchs/logo", { method: "POST", body: fd });
                              const json = await res.json().catch(() => null);
                              setBusy(null);
                              if (!res.ok) setError(json?.error ?? "Logo refusé.");
                              else router.refresh();
                            }}
                          />
                        </label>
                      ) : null}
                      {o.teams.length ? (
                        <button type="button" className="admin-btn-ghost" disabled={busy === o.key} onClick={() => act(o.key, { action: "archive", key: o.key, archived: !archives })} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          {archives ? <ArchiveRestore size={15} aria-hidden /> : <Archive size={15} aria-hidden />}
                          {archives ? "Sortir des archives" : "Archiver"}
                        </button>
                      ) : null}
                    </div>
                    {o.contacts.length > 1 ? (
                      <p style={{ margin: 0, fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>
                        Autres contacts des fiches :{" "}
                        {o.contacts.filter((c) => c.email !== o.contact.email).map((c, i) => (
                          <span key={`${c.email}-${i}`}>
                            {i ? " · " : ""}
                            {[c.name, c.email, c.phone].filter(Boolean).join(", ")}
                          </span>
                        ))}
                      </p>
                    ) : null}

                    {addTo === o.key ? (
                      <TeamForm
                        partnered={Boolean(o.partnerStatus)}
                        lockClub
                        initial={{ ...EMPTY, orgName: o.name }}
                        onCancel={() => setAddTo(null)}
                        onDone={() => {
                          setAddTo(null);
                          router.refresh();
                        }}
                      />
                    ) : null}

                    {o.teams.length ? (
                      <div className="mda-scroll">
                        <table className="mda-table" style={{ minWidth: 560 }}>
                          <thead>
                            <tr>
                              <th>Catégorie</th>
                              <th>Équipe</th>
                              <th className="r">Joueurs</th>
                              <th className="r">Combien</th>
                              <th>Ajoutée</th>
                              <th aria-label="Actions" />
                            </tr>
                          </thead>
                          <tbody>
                            {o.teams.map((t) => (
                              <tr key={t.id}>
                                <td style={{ fontWeight: 600 }}>{categoryLabel(t)}</td>
                                <td>
                                  {t.team_label}
                                  {t.notes ? <span style={{ display: "block", fontSize: "0.75rem", color: "var(--adm-text-3)" }}>{t.notes}</span> : null}
                                </td>
                                <td className="r">{t.team_players ?? "—"}</td>
                                <td className="r">{archives ? t.team_count ?? 1 : <CountInput id={t.id} value={t.team_count ?? 1} />}</td>
                                <td style={{ color: "var(--adm-text-2)", fontSize: "0.8125rem" }}>{t.source === "manuel" ? "À la main" : "Fiche du club"}</td>
                                <td style={{ whiteSpace: "nowrap" }}>
                                  {t.access_token ? (
                                    <button type="button" className="admin-btn-ghost" title="Son lien personnel : le club choisit une plage sans refaire sa fiche." aria-label={`Copier le lien de ${t.team_label}`} onClick={() => navigator.clipboard?.writeText(`${origin}/prive/matchs?equipe=${t.access_token}`).then(() => setDone(`Lien de ${o.name} · ${t.team_label} copié.`), () => setDone(`${origin}/prive/matchs?equipe=${t.access_token}`))}>
                                      <Link2 size={15} aria-hidden />
                                    </button>
                                  ) : null}
                                  {t.source === "manuel" && !archives ? (
                                    <button type="button" className="admin-btn-ghost" aria-label={`Retirer ${t.team_label}`} disabled={busy === t.id} onClick={() => window.confirm("Retirer cette équipe ?") && act(t.id, { action: "remove", id: t.id })}>
                                      <Trash2 size={15} aria-hidden />
                                    </button>
                                  ) : null}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : null}
                  </div>
                </details>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
