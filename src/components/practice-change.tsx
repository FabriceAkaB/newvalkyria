"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import type { PracticeChangeInfo } from "@/lib/practice-replace-repo";

async function post(url: string, body: Record<string, unknown>) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  const data = await res?.json().catch(() => null);
  if (!res?.ok) throw new Error(data?.error ?? "Ça n'a pas fonctionné. Réessaie.");
  return data;
}

const when = (iso: string) => new Date(iso).toLocaleString("fr-CA", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "America/Toronto" });

/** Changer la pratique (admin) : un nouveau PDF, pour cette pratique et celles de la semaine qu'on coche ; l'ancienne
 *  est gardée et se remet d'un bouton. */
export function PracticeChange({ activityId, info }: { activityId: string; info: PracticeChangeInfo }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [also, setAlso] = useState<string[]>([]);
  const [keepPlan, setKeepPlan] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = async (label: string, fn: () => Promise<string>) => {
    setBusy(label);
    setMsg(null);
    try {
      setMsg({ ok: true, text: await fn() });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" });
    } finally {
      setBusy(null);
    }
  };
  const change = () =>
    run("Envoi…", async () => {
      const f = file!;
      const start = await post("/api/admin/pratiques/depot", { action: "start", fileName: f.name, contentType: f.type });
      const put = await fetch(start.signedUrl, { method: "PUT", headers: { "content-type": f.type || "application/pdf", "x-upsert": "false" }, body: f }).catch(() => null);
      if (!put?.ok) throw new Error(put?.status === 413 ? "PDF trop lourd (plus de 50 Mo)." : "L'envoi du PDF n'a pas fonctionné. Réessaie.");
      const out = await post("/api/admin/pratiques/changer", { action: "remplacer", activityIds: [activityId, ...also], path: start.path, fileName: f.name, plan: keepPlan ? "garder" : "vider" });
      setFile(null);
      setAlso([]);
      return out.changed > 1 ? `${out.changed} pratiques changées. Les éducateurs doivent les relire.` : "Pratique changée. Les éducateurs doivent la relire.";
    });
  return (
    <details className="admin-stat-card" id="changer">
      <summary style={{ cursor: "pointer", fontWeight: 600, color: "var(--adm-text)", minHeight: 32 }}>Changer la pratique</summary>
      <div style={{ display: "grid", gap: 14, marginTop: 12 }}>
        <p style={{ margin: 0, color: "var(--adm-text-2)" }}>
          En ce moment : {info.docs.length ? info.docs.map((d) => d.fileName).join(", ") : "aucune diapo"}{info.blocks ? `, plan de ${info.blocks} blocs` : ""}. L&apos;ancienne version est gardée : tu peux la remettre.
        </p>
        <label style={{ display: "grid", gap: 4 }}>
          <span style={{ fontWeight: 600 }}>La nouvelle pratique (PDF)</span>
          <input className="admin-input" type="file" accept="application/pdf,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        {info.week.length ? (
          <fieldset style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 6 }}>
            <legend style={{ fontWeight: 600, padding: 0, marginBottom: 4 }}>La même pratique aussi pour</legend>
            {info.week.map((w) => (
              <label key={w.id} style={{ display: "flex", gap: 8, alignItems: "center", minHeight: 32 }}>
                <input type="checkbox" checked={also.includes(w.id)} onChange={(e) => setAlso(e.target.checked ? [...also, w.id] : also.filter((x) => x !== w.id))} /> {w.label}
              </label>
            ))}
          </fieldset>
        ) : null}
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input type="checkbox" checked={keepPlan} onChange={(e) => setKeepPlan(e.target.checked)} /> Garder l&apos;ancien plan bloc par bloc (sinon, seules les nouvelles diapos comptent)
        </label>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <button type="button" className="admin-btn-primary" disabled={!file || Boolean(busy)} onClick={change}>{busy ?? (also.length ? `Changer ${also.length + 1} pratiques` : "Changer la pratique")}</button>
          {msg ? <span role="status" style={{ color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>{msg.text}</span> : null}
        </div>
        {info.versions.length ? (
          <div style={{ display: "grid", gap: 8, borderTop: "1px solid var(--adm-line)", paddingTop: 12 }}>
            <span style={{ fontWeight: 600 }}>Anciennes versions</span>
            {info.versions.map((v) => (
              <div key={v.at} style={{ display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
                <span style={{ color: "var(--adm-text-2)" }}>Remplacée le {when(v.at)} : {v.docs.join(", ") || "sans diapo"}{v.blocks ? `, ${v.blocks} blocs` : ""}</span>
                <button type="button" className="admin-btn-ghost" disabled={Boolean(busy)} onClick={() => run("Remise…", async () => (await post("/api/admin/pratiques/changer", { action: "restaurer", activityId, at: v.at }), "Ancienne version remise."))}>Remettre celle-ci</button>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </details>
  );
}
