"use client";

import { ExternalLink, EyeOff, Monitor, Smartphone, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { HIDDEN_GROUPS, type HiddenPage } from "@/lib/hidden-pages";

import "./hidden-pages-gallery.css";

/** Galerie des pages cachées : la vraie page, en petit. Rien ne se clique dans un aperçu (ce sont de vrais liens de
 *  familles) : on défile, on regarde. Le cadre refuse aussi les formulaires et les nouvelles fenêtres. */

type Device = "phone" | "desktop";
const SIZE: Record<Device, { w: number; h: number }> = { phone: { w: 390, h: 760 }, desktop: { w: 1280, h: 800 } };

function Frame({ url, title, device, lazy }: { url: string; title: string; device: Device; lazy?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [width, setWidth] = useState(0);
  const [docHeight, setDocHeight] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const { w, h } = SIZE[device];
  const scale = width / w;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // La hauteur change quand les images arrivent : on la relit pendant quelques secondes.
  const measure = () => {
    setLoaded(true);
    // Une seule barre de défilement : celle du cadre, pas celle de la page.
    const root = frame.current?.contentDocument?.documentElement;
    if (root) root.style.scrollbarWidth = "none";
    if (lazy) return;
    for (const ms of [0, 600, 2000, 5000]) setTimeout(() => setDocHeight(frame.current?.contentDocument?.documentElement.scrollHeight ?? 0), ms);
  };

  return (
    <div
      ref={box}
      className="hp-frame"
      data-scroll={lazy ? undefined : "oui"}
      tabIndex={lazy ? undefined : 0}
      role={lazy ? undefined : "region"}
      aria-label={lazy ? undefined : `Aperçu : ${title}`}
      style={{ height: scale ? h * scale : undefined, aspectRatio: scale ? undefined : `${w} / ${h}` }}
      onScroll={lazy ? undefined : (e) => frame.current?.contentWindow?.scrollTo(0, e.currentTarget.scrollTop / scale)}
    >
      {scale ? (
        <div style={{ height: lazy ? h * scale : Math.max(h, docHeight) * scale }}>
          <div className="hp-stick" style={{ height: h * scale }}>
            {loaded ? null : <span className="hp-wait">Chargement…</span>}
            <iframe
              ref={frame}
              src={url}
              title={title}
              loading={lazy ? "lazy" : "eager"}
              sandbox="allow-same-origin allow-scripts"
              inert
              tabIndex={-1}
              onLoad={measure}
              style={{ width: w, height: h, transform: `scale(${scale})` }}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Viewer({ page, onClose }: { page: HiddenPage; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [device, setDevice] = useState<Device>("phone");
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} className="hp-dialog" data-device={device} aria-label={page.title} onClose={onClose} onClick={(e) => (e.target === e.currentTarget ? ref.current?.close() : undefined)}>
      <div className="hp-dialog-in">
        <header>
          <div style={{ minWidth: 0 }}>
            <h2 className="mda-h2">{page.title}</h2>
            <p className="mda-muted">{page.who}</p>
          </div>
          <button type="button" className="hp-icon" aria-label="Fermer" onClick={() => ref.current?.close()}>
            <X size={18} aria-hidden />
          </button>
        </header>
        <div className="hp-bar">
          <div className="hp-switch" role="radiogroup" aria-label="Format">
            <button type="button" role="radio" aria-checked={device === "phone"} onClick={() => setDevice("phone")}>
              <Smartphone size={16} aria-hidden /> Téléphone
            </button>
            <button type="button" role="radio" aria-checked={device === "desktop"} onClick={() => setDevice("desktop")}>
              <Monitor size={16} aria-hidden /> Ordinateur
            </button>
          </div>
          <a className="admin-btn-ghost hp-open" href={page.url!} target="_blank" rel="noreferrer">
            Ouvrir la vraie page <ExternalLink size={14} aria-hidden />
          </a>
        </div>
        <Frame key={device} url={page.url!} title={page.title} device={device} />
        <p className="mda-muted hp-warn">Ici, rien ne se clique. Dans la vraie page, chaque bouton agit pour vrai.</p>
      </div>
    </dialog>
  );
}

export function HiddenPagesGallery({ pages }: { pages: HiddenPage[] }) {
  const [open, setOpen] = useState<HiddenPage | null>(null);
  const seen = pages.filter((p) => p.url).length;
  return (
    <>
      <header>
        <p className="mda-eyebrow">Site web</p>
        <h1 className="mda-h1">Pages cachées</h1>
        <p className="mda-lead">
          Ces pages ne sont dans aucun menu : on y arrive seulement avec un lien. {seen} sur {pages.length} ont un exemple à montrer. Touche une page pour la voir en grand.
        </p>
      </header>
      {HIDDEN_GROUPS.map((g) => (
        <section key={g.key} className="hp-group" aria-labelledby={`hp-${g.key}`}>
          <div>
            <h2 className="mda-h2" id={`hp-${g.key}`}>{g.title}</h2>
            <p className="mda-muted" style={{ margin: 0 }}>{g.hint}</p>
          </div>
          <ul className="hp-grid">
            {pages
              .filter((p) => p.group === g.key)
              .sort((a, b) => Number(Boolean(b.url)) - Number(Boolean(a.url)))
              .map((p) => (
                <li key={p.key} className="hp-card">
                  {p.url ? (
                    <Frame url={p.url} title={p.title} device="phone" lazy />
                  ) : (
                    <div className="hp-empty">
                      <EyeOff size={20} aria-hidden />
                      <span>{p.empty}</span>
                    </div>
                  )}
                  <div className="hp-text">
                    {p.url ? (
                      <button type="button" className="hp-hit" onClick={() => setOpen(p)}>{p.title}</button>
                    ) : (
                      <strong>{p.title}</strong>
                    )}
                    <span>{p.who}</span>
                  </div>
                </li>
              ))}
          </ul>
        </section>
      ))}
      {open ? <Viewer key={open.key} page={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}
