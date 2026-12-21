"use client";

import { Lock, LockOpen, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { GalleryGirl, GalleryPhoto } from "@/lib/player-gallery-repo";

/** Admin : la galerie de chaque joueuse. On choisit la fille, on dépose ses photos ou ses affiches ; JP l'ouvre à la famille. */

async function call(body: Record<string, unknown>) {
  const res = await fetch("/api/admin/galerie", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Erreur : réessaie.");
  return json;
}

export function AdminGallery({ girls, selected, photos, isAdmin }: { girls: GalleryGirl[]; selected: GalleryGirl | null; photos: GalleryPhoto[]; isAdmin: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"photo" | "affiche">("photo");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  };
  const upload = (files: FileList | null) =>
    run(async () => {
      const list = [...(files ?? [])];
      for (const [i, f] of list.entries()) {
        setMsg(`Envoi ${i + 1} sur ${list.length}…`);
        const { path, url } = await call({ action: "upload", key: selected!.key, type: f.type });
        const put = await fetch(url, { method: "PUT", headers: { "Content-Type": f.type }, body: f });
        if (!put.ok) throw new Error(`${f.name} n'est pas passée : réessaie.`);
        await call({ action: "add", key: selected!.key, path, kind });
      }
      setMsg(`${list.length} photo${list.length > 1 ? "s ajoutées" : " ajoutée"}.`);
    });
  const shown = girls.filter((g) => g.name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", alignItems: "start" }}>
      <section className="mda-card">
        <input className="admin-input" type="search" placeholder="Chercher une joueuse" aria-label="Chercher une joueuse" style={{ width: "100%", minHeight: 44, fontSize: "1rem" }} value={query} onChange={(e) => setQuery(e.target.value)} />
        <ul style={{ listStyle: "none", margin: "10px 0 0", padding: 0, maxHeight: 460, overflow: "auto" }}>
          {shown.map((g) => (
            <li key={g.key}>
              <Link href={`/admin/photos/galerie?joueuse=${encodeURIComponent(g.key)}`} aria-current={g.key === selected?.key ? "page" : undefined} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, minHeight: 44, padding: "0 8px", borderRadius: 8, color: "var(--adm-text)", textDecoration: "none", background: g.key === selected?.key ? "var(--adm-accent-soft)" : undefined }}>
                <span>
                  {g.name} <small className="mda-muted">{g.group}</small>
                </span>
                <small className="mda-muted" style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                  {g.photos || ""} {g.open ? <LockOpen size={14} aria-label="Ouverte à la famille" /> : null}
                </small>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="mda-card" style={{ display: "grid", gap: 14, gridColumn: "span 1" }}>
        {selected ? (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
              <h2 className="mda-h2" style={{ margin: 0 }}>{selected.name}</h2>
              {isAdmin ? (
                <button type="button" className="admin-btn-ghost" style={{ minHeight: 44, display: "inline-flex", gap: 6, alignItems: "center" }} disabled={busy} onClick={() => run(async () => void (await call({ action: "open", key: selected.key, open: !selected.open })))}>
                  {selected.open ? <LockOpen size={16} aria-hidden /> : <Lock size={16} aria-hidden />} {selected.open ? "Ouverte à la famille : verrouiller" : "Verrouillée : ouvrir à la famille"}
                </button>
              ) : null}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <select className="admin-input" aria-label="Type d'image" style={{ minHeight: 44 }} value={kind} onChange={(e) => setKind(e.target.value as "photo" | "affiche")}>
                <option value="photo">Photos</option>
                <option value="affiche">Affiches</option>
              </select>
              <label className="admin-btn-primary" style={{ minHeight: 44, display: "inline-flex", gap: 6, alignItems: "center", cursor: "pointer" }}>
                <Upload size={16} aria-hidden /> Ajouter
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} style={{ position: "absolute", width: 1, height: 1, opacity: 0 }} onChange={(e) => (upload(e.target.files), (e.target.value = ""))} />
              </label>
            </div>
            {msg ? <p role="status" style={{ margin: 0 }}>{msg}</p> : null}
            {photos.length ? (
              <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fill, minmax(110px, 1fr))" }}>
                {photos.map((p) => (
                  <li key={p.id} style={{ position: "relative" }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {p.url ? <img src={p.url} alt={p.kind === "affiche" ? "Affiche" : "Photo"} loading="lazy" style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 8, display: "block" }} /> : null}
                    <button type="button" aria-label="Retirer cette photo" className="admin-btn-ghost" style={{ position: "absolute", top: 4, right: 4, minWidth: 36, minHeight: 36, padding: 0 }} disabled={busy} onClick={() => window.confirm("Effacer cette photo pour de bon ?") && run(async () => void (await call({ action: "remove", id: p.id })))}>
                      <Trash2 size={15} aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mda-muted" style={{ margin: 0 }}>Aucune photo pour l&apos;instant.</p>
            )}
          </>
        ) : (
          <p className="mda-muted" style={{ margin: 0 }}>Choisis une joueuse pour voir ou ajouter ses photos.</p>
        )}
      </section>
    </div>
  );
}
