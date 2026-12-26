"use client";

import { Check, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { BrandCopy } from "@/components/brand-copy";
import { safeFetch } from "@/lib/admin-post";
import { comeBackText, emailsOf, goalOf, SEGMENT_ORDER, SEGMENTS, WANTS, ZONES, type SavedContact, type Segment } from "@/lib/jp-hub";
import { networkLabel, type FollowerNetwork } from "@/lib/marketing-posts-core";

const GENDER: Record<string, string> = { fille: "fille", gars: "gars" };

/** Les gens de la page de JP, canal par canal : qui, ce qu'ils veulent, et leurs courriels à copier quand un groupe ouvre. */
export function JpContacts({ rows }: { rows: SavedContact[] }) {
  const router = useRouter();
  const first = SEGMENT_ORDER.find((s) => rows.some((r) => r.segment === s && r.status === "nouveau")) ?? SEGMENT_ORDER[0];
  const [seg, setSeg] = useState<Segment>(first);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  // Ceux qui n'ont pas fini d'abord : ce sont eux qu'on perd si on attend.
  const list = rows.filter((r) => r.segment === seg).sort((x, y) => Number(y.draft && y.status === "nouveau") - Number(x.draft && x.status === "nouveau"));
  const bulk = emailsOf(list);

  const post = async (key: string, body: object) => {
    setBusy(key);
    setError(null);
    try {
      const res = await safeFetch("/api/admin/jp-contacts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d?.error ?? "Erreur");
      setConfirm(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="sb-card">
      <div className="jc-tabs" role="group" aria-label="Canal">
        {SEGMENT_ORDER.map((s) => (
          <button key={s} type="button" aria-pressed={seg === s} onClick={() => setSeg(s)}>
            {SEGMENTS[s].label} <b>{rows.filter((r) => r.segment === s).length}</b>
          </button>
        ))}
      </div>
      <div className="jc-head">
        <p className="sb-muted">{SEGMENTS[seg].admin}</p>
        {bulk ? <BrandCopy text={bulk} /> : null}
      </div>
      {bulk ? <p className="sb-muted">« Copier » prend les courriels de ceux qui ont accepté que tu leur écrives, à coller en copie cachée (Cci).</p> : null}
      {error ? <p className="sb-msg" data-tone="bad" role="alert">{error}</p> : null}
      {!list.length ? <p className="sb-empty">Personne dans ce canal pour l&apos;instant.</p> : null}
      <ul className="jc-list">
        {list.map((r) => (
          <li key={r.id} data-done={r.status === "contacte"}>
            <div>
              <strong>
                {r.contactName ? (r.firstName && r.firstName !== r.contactName.split(" ")[0] ? `${r.firstName} (${r.contactName})` : r.contactName) : r.firstName ?? "Sans nom"}
                {r.draft ? <i className="jc-open">Pas fini</i> : null}
              </strong>
              {r.segment === "collab" ? (
                <p className="jc-msg">{r.message}</p>
              ) : (
                <span>
                  {[GENDER[r.gender ?? ""], r.age ? (r.age === 18 ? "18 ans et plus" : `${r.age} ans`) : null, ZONES.find((z) => z.id === r.zone)?.label].filter(Boolean).join(" · ")}
                  <br />
                  Veut : {(r.forWhom === "enfant" ? goalOf(r.goal)?.child : goalOf(r.goal)?.me)?.toLowerCase() ?? "—"}
                  {r.interest === "un-a-un" || r.wants.length ? `. Prendrait : ${[...new Set([...(r.interest === "un-a-un" ? ["du coaching un à un"] : []), ...r.wants.map((w) => WANTS.find((x) => x.id === w)!.label.toLowerCase())])].join(", ")}` : ""}
                </span>
              )}
              <span>
                {r.email ? <a href={`mailto:${r.email}`}>{r.email}</a> : null}
                {r.phone ? <>{r.email ? " · " : ""}<a href={`tel:${r.phone}`}>{r.phone}</a></> : null}
                {" · "}
                {new Date(r.createdAt).toLocaleDateString("fr-CA", { timeZone: "America/Toronto", day: "numeric", month: "short" })}
                {r.network ? ` · ${networkLabel(r.network as FollowerNetwork)}` : ""}
              </span>
              {r.draft && r.status === "nouveau" ? <span className="jc-back">« {comeBackText(r)} » <BrandCopy text={comeBackText(r)} /></span> : null}
              {r.segment === "filles-academie" && !r.inAcademy && !r.draft ? <span className="jc-warn">Pas de fiche dans les prospects : déjà inscrite, ou à ajouter à la main.</span> : null}
            </div>
            <div className="jc-actions">
              {confirm === r.id ? (
                <>
                  <button type="button" className="sb-btn" disabled={!!busy} onClick={() => post(r.id, { action: "delete", id: r.id })}>Effacer pour de bon</button>
                  <button type="button" className="sb-btn" onClick={() => setConfirm(null)}>Garder</button>
                </>
              ) : (
                <>
                  <button type="button" className="sb-btn" disabled={!!busy} onClick={() => post(r.id, { action: "status", ids: [r.id], status: r.status === "contacte" ? "nouveau" : "contacte" })}>
                    {r.status === "contacte" ? "Remettre à contacter" : <><Check size={15} aria-hidden />Contacté</>}
                  </button>
                  <button type="button" className="sb-btn" aria-label={`Effacer ${r.contactName ?? r.email ?? "cette personne"}`} onClick={() => setConfirm(r.id)}><Trash2 size={15} aria-hidden /></button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
