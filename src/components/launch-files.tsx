"use client";

import { FileText, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { LAUNCH_FILE_GROUPS } from "@/lib/launch-files";
import type { LaunchFile } from "@/lib/launch-files-repo";

/** Tous les fichiers d'une saison, rangés par sujet ; aussi ceux d'un livre de lancement de lieu (`target`). */

interface Target {
  api: string;
  /** Ce qui dit au serveur à quoi les fichiers appartiennent. */
  body: Record<string, string>;
  groups: string[];
}
async function post(api: string, body: Record<string, unknown>) {
  const res = await fetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Ça n'a pas marché : réessaie dans un moment.");
  return json;
}

export function LaunchFiles({ season, files, target }: { season: string; files: LaunchFile[]; target?: Target }) {
  const router = useRouter();
  const { api, body: owner, groups: choices } = target ?? { api: "/api/admin/lancement-saison/fichiers", body: { season }, groups: LAUNCH_FILE_GROUPS };
  const call = (body: Record<string, unknown>) => post(api, { ...owner, ...body });
  const [group, setGroup] = useState(choices[0]);
  const [state, setState] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (f: () => Promise<void>, ok: string) => {
    setBusy(true);
    setState(null);
    try {
      await f();
      setState(ok);
      router.refresh();
    } catch (e) {
      setState(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  };
  const upload = (list: File[]) =>
    run(async () => {
      for (const file of list) {
        setState(`Envoi de ${file.name}…`);
        const { path, signedUrl } = await call({ action: "start", name: file.name });
        const put = await fetch(signedUrl, { method: "PUT", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file });
        if (!put.ok) throw new Error(`${file.name} n'est pas parti (50 Mo au maximum).`);
        await call({ action: "done", name: file.name, group, path });
      }
    }, "Fichier rangé.");
  const open = async (id: string) => {
    // L'onglet s'ouvre tout de suite, sinon le navigateur le bloque.
    const tab = window.open("", "_blank");
    const res = await fetch(`/api/admin/documents/${id}/download`);
    const json = await res.json().catch(() => ({}));
    if (res.ok && tab) tab.location.href = json.signedUrl;
    else {
      tab?.close();
      setState("Ce fichier ne s'ouvre pas : recharge la page.");
    }
  };

  const groups = [...choices, ...new Set(files.map((f) => f.group).filter((g) => !choices.includes(g)))].filter((g) => files.some((f) => f.group === g));
  return (
    <div className="lf">
      <style>{CSS}</style>
      {groups.map((g) => (
        <div key={g}>
          <h3>{g}</h3>
          <ul>
            {files.filter((f) => f.group === g).sort((a, b) => a.name.localeCompare(b.name, "fr", { numeric: true })).map((f) => (
              <li key={f.id}>
                <button type="button" className="lf-open" onClick={() => open(f.id)}>
                  <FileText size={16} aria-hidden /> <span>{f.name}</span>
                </button>
                <button type="button" className="lf-x" aria-label={`Supprimer ${f.name}`} disabled={busy} onClick={() => confirm(`Supprimer « ${f.name} » pour de bon ?`) && run(() => call({ action: "delete", id: f.id }), "Fichier supprimé.")}>
                  <Trash2 size={16} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {files.length ? null : <p className="mda-muted" style={{ margin: 0 }}>Aucun fichier pour l&apos;instant.</p>}
      <div className="lf-add">
        <select className="admin-input" aria-label="Ranger dans" value={group} onChange={(e) => setGroup(e.target.value)}>
          {choices.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <label className="admin-btn-primary" aria-disabled={busy || undefined}>
          <Upload size={16} aria-hidden /> Ajouter des fichiers
          <input
            type="file"
            multiple
            disabled={busy}
            onChange={(e) => {
              const list = [...(e.target.files ?? [])];
              e.target.value = "";
              if (list.length) void upload(list);
            }}
          />
        </label>
      </div>
      {state ? <p role="status" style={{ margin: 0 }}>{state}</p> : null}
    </div>
  );
}

const CSS = `
.admin-shell .lf { display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .lf h3 { margin: 0 0 2px; font-size: 0.9rem; font-weight: 600; }
.admin-shell .lf ul { list-style: none; margin: 0; padding: 0; }
.admin-shell .lf li { display: flex; align-items: center; border-top: 1px solid var(--adm-line); }
.admin-shell .lf-open { flex: 1; min-width: 0; min-height: 44px; display: flex; align-items: center; gap: 8px; border: 0; background: none; color: var(--adm-text); font: inherit; text-align: left; cursor: pointer; }
.admin-shell .lf-open:hover { color: var(--adm-accent); }
.admin-shell .lf-open svg { flex-shrink: 0; }
.admin-shell .lf-open span { overflow-wrap: anywhere; }
.admin-shell .lf-x { width: 44px; height: 44px; flex-shrink: 0; display: grid; place-items: center; border: 0; background: none; color: var(--adm-text-3); cursor: pointer; }
.admin-shell .lf-add { display: flex; flex-wrap: wrap; gap: 8px; }
.admin-shell .lf-add select { width: auto; min-height: 44px; }
.admin-shell .lf-add label { position: relative; display: inline-flex; align-items: center; gap: 8px; min-height: 44px; cursor: pointer; }
.admin-shell .lf-add input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
`;
