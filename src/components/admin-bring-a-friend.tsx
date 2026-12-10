"use client";

import { Check, Mail, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { FriendPractice, FriendVisit } from "@/lib/bring-a-friend-repo";
import type { FriendEdition } from "@/lib/bring-a-friend";

const ENDPOINT = "/api/admin/amene-ton-amie";
const post = async (body: Record<string, unknown>) => {
  const res = await fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error ?? "Erreur");
  return json;
};
const frDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** Réglages de l'édition et pratiques ouvertes (une case par pratique ; une pratique sans place ne s'ouvre pas). */
export function EditionSettings({ edition, practices }: { edition: FriendEdition; practices: FriendPractice[] }) {
  const router = useRouter();
  const [max, setMax] = useState(edition.maxPerGroup);
  const [closed, setClosed] = useState<string[]>(edition.closedIds);
  const [msg, setMsg] = useState<string | null>(null);
  const save = async (patch: Record<string, unknown>) => {
    setMsg(null);
    try {
      await post({ action: "save", n: edition.n, ...patch });
      setMsg("Enregistré");
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Erreur");
    }
  };
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "0.9rem" }}>
        Amies par groupe, au plus
        <input className="admin-input" type="number" min={1} max={10} value={max} style={{ width: 70 }} onChange={(e) => setMax(Number(e.target.value))} onBlur={() => max !== edition.maxPerGroup && void save({ maxPerGroup: max })} />
        <span style={{ color: "var(--adm-text-3)", fontSize: "0.82rem" }}>toujours ramené aux places libres du groupe</span>
      </label>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>
        {practices.map((p) => {
          const isClosed = closed.includes(p.id);
          return (
            <li key={p.id} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "8px 10px", border: "1px solid var(--adm-line)", borderRadius: 10, opacity: p.places ? 1 : 0.7 }}>
              <input
                type="checkbox"
                aria-label={`Ouvrir ${p.title} le ${frDay(p.date)}`}
                disabled={!p.places}
                checked={p.places > 0 && !isClosed}
                onChange={(e) => {
                  const next = e.target.checked ? closed.filter((x) => x !== p.id) : [...closed, p.id];
                  setClosed(next);
                  void save({ closedIds: next });
                }}
              />
              <span style={{ flex: "1 1 220px", fontWeight: 600 }}>
                {frDay(p.date)} · {p.start} · {p.title}
              </span>
              <span style={{ fontSize: "0.85rem", color: p.places ? "var(--adm-good)" : "var(--adm-warn)" }}>
                {p.known ? (p.places ? `${p.places} place${p.places > 1 ? "s" : ""} d'amie` : `Complet (${p.registered} inscrites sur ${p.maxPlaces})`) : "Capacité inconnue : à vérifier par JP"}
              </span>
            </li>
          );
        })}
      </ul>
      {msg ? <span style={{ fontSize: "0.85rem", color: "var(--adm-text-2)" }}>{msg}</span> : null}
    </div>
  );
}

/** L'annonce : aperçu, puis « Valider et programmer » (JP seulement). */
export function EditionAnnouncement({ edition, isAdmin, families }: { edition: FriendEdition; isAdmin: boolean; families: number }) {
  const router = useRouter();
  const [preview, setPreview] = useState<{ subject: string; text: string; sample: string | null } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button
          type="button"
          className="admin-btn-ghost"
          style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
          onClick={async () => {
            setMsg(null);
            try {
              setPreview((await post({ action: "preview", n: edition.n })).preview);
            } catch (e) {
              setMsg(e instanceof Error ? e.message : "Erreur");
            }
          }}
        >
          <Mail size={16} strokeWidth={1.75} aria-hidden /> Voir l&apos;annonce
        </button>
        {isAdmin && !edition.validatedAt ? (
          <button
            type="button"
            className="admin-btn-primary"
            disabled={busy}
            onClick={async () => {
              if (!confirm(`Programmer l'annonce pour ${families} familles inscrites, le ${edition.announce} à 8 h, Christine en copie ?`)) return;
              setBusy(true);
              setMsg(null);
              try {
                const r = await post({ action: "validate", n: edition.n });
                setMsg(`${r.scheduled} courriels programmés.`);
                router.refresh();
              } catch (e) {
                setMsg(e instanceof Error ? e.message : "Erreur");
              }
              setBusy(false);
            }}
          >
            Valider et programmer l&apos;annonce
          </button>
        ) : null}
      </div>
      {edition.validatedAt ? (
        <p style={{ margin: 0, color: "var(--adm-good)", fontSize: "0.9rem", display: "flex", gap: 6, alignItems: "center" }}>
          <Check size={16} strokeWidth={2} aria-hidden /> Validée par {edition.validatedBy ?? "JP"} : {edition.scheduled} courriels programmés le {edition.announce} à 8 h (Messages et tâches programmés pour annuler).
        </p>
      ) : (
        <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--adm-text-2)" }}>
          Rien ne part avant ta validation : un courriel par famille inscrite ({families}), avec le lien de parrainage de sa famille, Christine en copie. Aux familles des amies : un merci seulement, l&apos;offre se fait de vive voix.
        </p>
      )}
      {preview ? (
        <div style={{ border: "1px solid var(--adm-line)", borderRadius: 10, padding: 12, fontSize: "0.88rem", whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
          <strong>{preview.subject}</strong>
          {preview.sample ? <span style={{ color: "var(--adm-text-3)" }}> · exemple pour {preview.sample}</span> : null}
          {"\n\n"}
          {preview.text}
        </div>
      ) : null}
      {msg ? <span style={{ fontSize: "0.85rem", color: "var(--adm-text-2)" }}>{msg}</span> : null}
    </div>
  );
}

/** Les amies venues et les points de la joueuse qui les a amenées. */
export function EditionFriends({ n, friends, points }: { n: number; friends: FriendVisit[]; points: { essai: number; inscrite: number } }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const give = async (id: string, step: "essai" | "inscrite") => {
    setMsg(null);
    try {
      const r = await post({ action: "points", n, registrationId: id, step });
      setMsg(r.points ? `${r.points} points donnés.` : "Déjà donnés.");
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Erreur");
    }
  };
  if (!friends.length) return <p style={{ margin: 0, color: "var(--adm-text-3)", fontSize: "0.9rem" }}>Aucune amie venue par un lien de parrainage pour l&apos;instant.</p>;
  return (
    <div style={{ display: "grid", gap: 6 }}>
      {friends.map((f) => (
        <div key={f.registrationId} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "8px 10px", border: "1px solid var(--adm-line)", borderRadius: 10 }}>
          <Users size={16} strokeWidth={1.75} aria-hidden />
          <span style={{ flex: "1 1 220px" }}>
            <strong>{f.friend}</strong>, amenée par {f.referrerGirl ?? "?"} ({f.referrer}){f.trialDate ? ` · essai le ${f.trialDate}` : ""}{f.signedUp ? " · inscrite" : ""}
          </span>
          <button type="button" className="admin-btn-ghost" disabled={f.pointsEssai || !f.referrerGirlId} onClick={() => void give(f.registrationId, "essai")}>
            {f.pointsEssai ? "Points d'essai donnés" : `+${points.essai} (essai)`}
          </button>
          <button type="button" className="admin-btn-ghost" disabled={f.pointsInscrite || !f.signedUp || !f.referrerGirlId} onClick={() => void give(f.registrationId, "inscrite")}>
            {f.pointsInscrite ? "Points d'inscription donnés" : `+${points.inscrite} (inscrite)`}
          </button>
        </div>
      ))}
      {msg ? <span style={{ fontSize: "0.85rem", color: "var(--adm-text-2)" }}>{msg}</span> : null}
    </div>
  );
}
