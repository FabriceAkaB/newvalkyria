"use client";

import { Cake, PartyPopper, X } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore, useState } from "react";

import { splitPeople, whenLabel, type PartyPerson } from "@/lib/birthday-party";

/** Anniversaires (JP, 20 déc. 2026) : « qui on fête aujourd'hui, c'est bientôt la fête de qui », et un rappel qui surgit
 *  quelques jours avant pour se préparer (une fois par jour et par appareil). Borne et portail des éducateurs. */

const subscribe = () => () => {};
const hm = (t: string) => t.replace(":", " h ");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Line({ p, today }: { p: PartyPerson; today: string }) {
  const birthdayToday = p.birthday === today;
  const partyToday = p.party?.date === today;
  return (
    <li style={{ display: "grid", gap: 2, padding: "10px 0", borderTop: "1px solid var(--adm-line)" }}>
      <strong style={{ color: "var(--adm-text)", fontSize: "1.05rem" }}>{p.name}</strong>
      <span style={{ color: "var(--adm-text-2)" }}>
        {birthdayToday ? "C'est sa fête aujourd'hui" : `Sa fête : ${whenLabel(p.birthday, today)}`}
        {p.party
          ? partyToday
            ? `. À souligner à la pratique de ${hm(p.party.start)}, ${p.party.label}.`
            : `. À souligner à la pratique : ${whenLabel(p.party.date, today)}, ${hm(p.party.start)}.`
          : "."}
        {p.confirmed && p.party ? " Jour choisi par la famille." : ""}
      </span>
    </li>
  );
}

const list: React.CSSProperties = { listStyle: "none", margin: 0, padding: 0 };

export function BirthdayCorner({ people, today }: { people: PartyPerson[]; today: string }) {
  const { now, soon, popup } = splitPeople(people, today);
  const key = `nv-anniv-${today}-${popup.map((p) => p.key).join(",")}`;
  const [closed, setClosed] = useState(false);
  // Au serveur et au premier rendu : fermé, pour ne pas faire clignoter un rappel déjà lu.
  const seen = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem("nv-anniv-lu") === key;
      } catch {
        return false;
      }
    },
    () => true
  );
  const open = popup.length > 0 && !seen && !closed;
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    try {
      localStorage.setItem("nv-anniv-lu", key);
    } catch {
      /* navigation privée : le rappel reviendra, sans conséquence */
    }
    setClosed(true);
  };
  useEffect(() => {
    if (!open) return;
    button.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setClosed(true);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!people.length) return null;
  return (
    <>
      <section aria-labelledby="anniversaires" style={{ border: "1px solid var(--adm-line)", borderRadius: 12, background: "var(--adm-surface)", padding: "14px 16px", marginBottom: 20, boxShadow: now.length ? "inset 3px 0 0 var(--adm-accent)" : undefined }}>
        <h2 id="anniversaires" style={{ margin: 0, fontSize: "1.05rem", fontWeight: 600, color: "var(--adm-text)", display: "flex", gap: 8, alignItems: "center" }}>
          <Cake size={18} aria-hidden style={{ color: "var(--adm-accent)" }} /> {now.length ? "On fête aujourd'hui" : "Bientôt sa fête"}
        </h2>
        {now.length ? (
          <ul style={{ ...list, marginTop: 8 }}>
            {now.map((p) => (
              <Line key={p.key} p={p} today={today} />
            ))}
          </ul>
        ) : null}
        {now.length && soon.length ? <p style={{ margin: "12px 0 0", fontWeight: 600, color: "var(--adm-text)" }}>Bientôt</p> : null}
        {soon.length ? (
          <ul style={{ ...list, marginTop: 8 }}>
            {soon.slice(0, 6).map((p) => (
              <Line key={p.key} p={p} today={today} />
            ))}
          </ul>
        ) : null}
      </section>
      {open ? (
        <div role="dialog" aria-modal="true" aria-labelledby="anniv-rappel" onClick={(e) => e.target === e.currentTarget && close()} style={{ position: "fixed", inset: 0, zIndex: 80, background: "color-mix(in srgb, #000 55%, transparent)", display: "grid", placeItems: "center", padding: 16 }}>
          <div style={{ width: "min(100%, 440px)", maxHeight: "85vh", overflow: "auto", background: "var(--adm-surface)", color: "var(--adm-text)", borderRadius: 16, padding: 20, boxShadow: "var(--adm-shadow)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
              <h2 id="anniv-rappel" style={{ margin: 0, fontSize: "1.25rem", fontWeight: 700, display: "flex", gap: 10, alignItems: "center" }}>
                <PartyPopper size={22} aria-hidden style={{ color: "var(--adm-accent)" }} /> {now.length ? "On a une fête aujourd'hui !" : "Une fête approche"}
              </h2>
              <button type="button" aria-label="Fermer" onClick={close} style={{ width: 44, height: 44, margin: "-8px -8px 0 0", border: "none", background: "transparent", color: "var(--adm-text-2)", cursor: "pointer" }}>
                <X size={20} aria-hidden />
              </button>
            </div>
            <ul style={{ ...list, margin: "12px 0" }}>
              {popup.map((p) => (
                <Line key={p.key} p={p} today={today} />
              ))}
            </ul>
            <p style={{ margin: "0 0 14px", color: "var(--adm-text-2)", fontSize: "0.9rem" }}>
              {cap("on réunit le groupe, on chante, et on dit une chose vraie qu'elle fait bien. On n'oublie personne.")}
            </p>
            <button ref={button} type="button" className="admin-btn-primary" style={{ width: "100%", minHeight: 48, justifyContent: "center" }} onClick={close}>
              C&apos;est noté
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
