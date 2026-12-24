"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { safeFetch } from "@/lib/admin-post";
import { pairOf, type AudienceExperience, type ExperienceItem } from "@/lib/launch-experience";
import type { ItemStatus } from "@/lib/parcours-valkyria";

/** Chapitre Expérience client : ce que chacun va vivre de mieux cette saison. Cocher met « en place » partout. */
export function ExperienceChapter({ list, season }: { list: AudienceExperience[]; season: string }) {
  const router = useRouter();
  const [who, setWho] = useState(list.find((a) => a.todo.length)?.id ?? list[0]?.id);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const current = list.find((a) => a.id === who) ?? list[0];
  if (!current) return <p className="mda-muted">Aucun parcours pour l&apos;instant.</p>;

  const send = async (body: unknown, done: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await safeFetch("/api/admin/parcours", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Pas enregistré : réessaie dans un moment.");
      setMsg({ ok: true, text: done });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" });
    } finally {
      setBusy(false);
    }
  };
  const set = (x: ExperienceItem, status: ItemStatus, improveFor: string | null, done: string) => send({ action: "update", id: x.node.id, node: { kind: x.node.kind, title: x.node.title, detail: x.node.detail, status, whereRef: x.node.where_ref, improveFor } }, done);
  const later = /été|ete/i.test(season) ? pairOf(season) : null;

  return (
    <>
      <div className="lc-seg" role="group" aria-label="Pour qui">
        {list.map((a) => (
          <button key={a.id} type="button" aria-pressed={a.id === current.id} onClick={() => setWho(a.id)}>
            {a.label} {a.todo.length ? <b>{a.todo.length}</b> : null}
          </button>
        ))}
      </div>
      <p style={{ margin: 0 }}>
        <strong>{current.goal}</strong> {current.inPlace} choses déjà en place, {current.todo.length} à faire pour {season}.
      </p>
      {msg ? (
        <p role="status" style={{ margin: 0, color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>
          {msg.text}
        </p>
      ) : null}
      {current.todo.length ? (
        <ul className="sl-owed">
          {current.todo.map((x) => (
            <li key={x.node.id}>
              <span className="sl-check">
                <span>
                  {x.node.title}
                  <small>
                    {x.step}
                    {x.node.detail ? `. ${x.node.detail}` : ""}
                    {x.before ? <b className="sl-warn"> Promis dès cette saison.</b> : ""}
                  </small>
                </span>
              </span>
              <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => set(x, "en-place", x.node.improve_for ?? null, "C'est en place. Bravo.")}>
                C&apos;est en place
              </button>
              {later ? (
                <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => set(x, "prevu", later, `Remis à ${later}.`)}>
                  Plus tard
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="sl-ok" style={{ margin: 0 }}>Tout ce qui était promis est en place.</p>
      )}
      <Link className="admin-btn-ghost" style={{ justifySelf: "start", alignSelf: "flex-start", minHeight: 44, display: "inline-flex", alignItems: "center" }} href={`/admin/parcours-client?pour=${current.id}`}>Voir le parcours complet et ajouter une idée</Link>
    </>
  );
}
