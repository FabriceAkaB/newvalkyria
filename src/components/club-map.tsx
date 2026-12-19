"use client";

import "leaflet/dist/leaflet.css";
import "./club-map.css";

import type { LayerGroup, Map as LeafletMap } from "leaflet";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Eye, EyeOff, MapPin, Maximize, Plus, Search, X } from "lucide-react";

import { CityInput } from "@/components/city-input";
import { initials, MAP_GROUPS, mapIndex, type MapClub, type MapGroup } from "@/lib/club-map-core";

/** Carte des clubs (JP, 18 déc. 2026) : la carte à gauche, l'index à droite (recherche, groupes à ouvrir, œil pour
 *  cacher). Un club sans place se situe par sa ville ou en touchant la carte. */

const META = Object.fromEntries(MAP_GROUPS.map((g) => [g.id, g])) as Record<MapGroup, (typeof MAP_GROUPS)[number]>;

async function post(url: string, body: Record<string, unknown>): Promise<any> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error ?? "Erreur");
  return json;
}
const OPPONENTS = "/api/admin/matchs/adversaires";
const PARTNERS = "/api/admin/matchs/partenaires";

/** L'épingle : construite en éléments, jamais en texte HTML (un nom de club vient d'un formulaire public). */
function pin(c: MapClub, on: boolean): HTMLElement {
  const el = document.createElement("div");
  el.className = `cmap-pin${c.group === "nous" ? " is-home" : ""}${on ? " is-on" : ""}`;
  el.style.setProperty("--c", META[c.group].color);
  el.textContent = initials(c.name);
  if (c.logo) {
    // Les initiales restent tant que le logo n'est pas chargé.
    const img = document.createElement("img");
    img.alt = "";
    img.onload = () => el.replaceChildren(img);
    img.src = c.logo;
  }
  return el;
}

export function ClubMap({ clubs }: { clubs: MapClub[] }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const leaflet = useRef<typeof import("leaflet") | null>(null);
  const [ready, setReady] = useState(false);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Set<string>>(new Set(["nous", "joue", "a-placer"]));
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<string | null>(null);
  const [placing, setPlacing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const { groups, unplaced } = useMemo(() => mapIndex(clubs, query), [clubs, query]);
  const shown = useMemo(() => groups.flatMap((g) => (hidden.has(g.id) ? [] : g.clubs.filter((c) => !hidden.has(c.id)))), [groups, hidden]);
  const current = clubs.find((c) => c.id === selected) ?? null;
  const toPlace = clubs.find((c) => c.id === placing) ?? null;

  const fit = (list: MapClub[]) => {
    const pts = list.filter((c) => c.at).map((c) => [c.at!.lat, c.at!.lng] as [number, number]);
    if (pts.length && map.current) map.current.fitBounds(pts, { padding: [36, 36], maxZoom: 12 });
  };

  useEffect(() => {
    let stop = false;
    void import("leaflet").then((mod) => {
      if (stop || !box.current || map.current) return;
      const L = ((mod as any).default ?? mod) as typeof import("leaflet");
      leaflet.current = L;
      const m = L.map(box.current, { zoomControl: true, scrollWheelZoom: true }).setView([45.68, -73.78], 9);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
      layer.current = L.layerGroup().addTo(m);
      map.current = m;
      setReady(true);
    });
    return () => {
      stop = true;
      map.current?.remove();
      map.current = null;
      setReady(false);
    };
  }, []);

  useEffect(() => {
    const L = leaflet.current;
    if (!ready || !L || !layer.current) return;
    layer.current.clearLayers();
    for (const c of shown) {
      const size = c.group === "nous" ? 50 : 40;
      const marker = L.marker([c.at!.lat, c.at!.lng], { icon: L.divIcon({ className: "cmap-marker", html: pin(c, c.id === selected), iconSize: [size, size] }), title: `${c.name} · ${META[c.group].label}`, alt: c.name, zIndexOffset: c.id === selected ? 2000 : c.group === "nous" ? 1000 : 0, riseOnHover: true });
      marker.on("click", () => setSelected(c.id));
      marker.addTo(layer.current);
    }
  }, [ready, shown, selected]);

  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    setMsg(null);
    try {
      setMsg({ ok: true, text: await work() });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" });
    } finally {
      setBusy(false);
    }
  };

  // Toucher la carte place le club choisi.
  useEffect(() => {
    const m = map.current;
    if (!ready || !m || !toPlace?.key) return;
    const onClick = (e: { latlng: { lat: number; lng: number } }) => {
      setPlacing(null);
      void run(async () => {
        await post(OPPONENTS, { action: "club_place", key: toPlace.key, lat: e.latlng.lat, lng: e.latlng.lng });
        return `${toPlace.name} est sur la carte.`;
      });
    };
    m.on("click", onClick);
    return () => {
      m.off("click", onClick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, toPlace]);

  const toggle = (set: Set<string>, id: string) => {
    const next = new Set(set);
    if (!next.delete(id)) next.add(id);
    return next;
  };
  const choose = (c: MapClub) => {
    setSelected(c.id);
    setMsg(null);
    if (c.at) {
      setHidden((h) => new Set([...h].filter((x) => x !== c.id && x !== c.group)));
      map.current?.flyTo([c.at.lat, c.at.lng], Math.max(map.current.getZoom(), 11), { duration: 0.6 });
    }
  };
  const startPlacing = (c: MapClub) => {
    setPlacing(c.id);
    box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };

  const line = (c: MapClub) => (
    <div key={c.id} className={`cmap-item${c.id === selected ? " is-on" : ""}${hidden.has(c.id) ? " is-off" : ""}`}>
      <button type="button" className="cmap-go" aria-pressed={c.id === selected} onClick={() => choose(c)}>
        <span>
          {c.name}
          <span className="cmap-sub">{[c.city, c.km !== null ? `à ${c.km} km de ${c.near}` : c.group === "nous" ? c.line : "pas encore sur la carte"].filter(Boolean).join(" · ")}</span>
        </span>
      </button>
      {c.at ? (
        <button type="button" className="cmap-eye" aria-label={hidden.has(c.id) ? `Montrer ${c.name}` : `Cacher ${c.name}`} onClick={() => setHidden((h) => toggle(h, c.id))}>{hidden.has(c.id) ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}</button>
      ) : null}
    </div>
  );

  const block = (id: string, label: string, color: string, list: MapClub[], canHide: boolean) => {
    const isOpen = open.has(id) || query.trim() !== "";
    const off = hidden.has(id);
    return (
      <div key={id} className="cmap-group" style={{ ["--c" as string]: color }}>
        <div className={`cmap-head${off ? " is-off" : ""}`}>
          <button type="button" className="cmap-go" aria-expanded={isOpen} onClick={() => setOpen((o) => toggle(o, id))}>
            {isOpen ? <ChevronDown size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}
            <span style={{ fontWeight: 600 }}>{label}</span>
            <span className="cmap-count">{list.length}</span>
          </button>
          {canHide ? <button type="button" className="cmap-eye" aria-label={off ? `Montrer ${label}` : `Cacher ${label}`} onClick={() => setHidden((h) => toggle(h, id))}>{off ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}</button> : null}
        </div>
        {isOpen ? list.map(line) : null}
      </div>
    );
  };

  return (
    <div className="admin-section mda" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16 }}>
      <header style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "end" }}>
        <div style={{ minWidth: 0 }}>
          <h1 className="mda-h1" style={{ margin: 0 }}>Qui est où ?</h1>
          <p className="mda-lead" style={{ margin: "4px 0 0" }}>Nous, nos adversaires, nos partenaires et les clubs voisins. Touche un club pour voir où vous en êtes.</p>
        </div>
        <button type="button" className="admin-btn-primary" onClick={() => setAdding((a) => !a)} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Plus size={16} aria-hidden /> Ajouter un club</button>
      </header>

      {adding ? (
        <AddClub
          busy={busy}
          onCancel={() => setAdding(false)}
          onAdd={(d) =>
            run(async () => {
              const r = d.kind === "partenaire" ? await post(PARTNERS, { action: "create", orgName: d.name, city: d.city }) : await post(OPPONENTS, { action: "club_add", orgName: d.name, city: d.city, status: "discussion" });
              setAdding(false);
              setQuery("");
              setSelected(r.key);
              return r.existed ? `${r.name} était déjà connu : sa place est à jour.` : `${r.name} est ajouté.`;
            })
          }
        />
      ) : null}
      {msg ? <p role={msg.ok ? "status" : "alert"} style={{ margin: 0, padding: "10px 12px", borderRadius: 10, background: msg.ok ? "var(--adm-good-soft)" : "var(--adm-bad-soft)", color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)", fontSize: "0.875rem" }}>{msg.text}</p> : null}

      <div className="cmap">
        {/* La classe change ici, jamais sur le conteneur de Leaflet : React effacerait les siennes (fond de carte perdu). */}
        <div className={`cmap-view${toPlace ? " is-placing" : ""}`}>
          <div ref={box} className="cmap-canvas" role="region" aria-label="Carte des clubs" />
          {toPlace ? (
            <div className="cmap-banner" role="status">
              <span>Touche la carte à l&apos;endroit où se trouve <strong>{toPlace.name}</strong>.</span>
              <button type="button" className="admin-btn-ghost" aria-label="Arrêter" onClick={() => setPlacing(null)}><X size={16} aria-hidden /></button>
            </div>
          ) : null}
        </div>
        <aside className="cmap-side" aria-label="Index des clubs">
          <div className="cmap-tools">
            <label style={{ position: "relative", display: "block" }}>
              <Search size={16} aria-hidden style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--adm-text-2)" }} />
              <input className="admin-input" type="search" aria-label="Chercher un club ou une ville" placeholder="Chercher un club ou une ville" value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: "100%", paddingLeft: 36 }} />
            </label>
            <button type="button" className="admin-btn-ghost" onClick={() => { setHidden(new Set()); fit(clubs.filter((c) => c.group === "nous" || (c.km !== null && c.km <= 45))); }} style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}><Maximize size={15} aria-hidden /> Tout montrer</button>
          </div>
          {current ? <ClubCard key={current.id} c={current} busy={busy} run={run} onClose={() => setSelected(null)} onPlace={() => startPlacing(current)} onAdded={setSelected} /> : null}
          <div className="cmap-list">
            {groups.map((g) => block(g.id, META[g.id].label, META[g.id].color, g.clubs, true))}
            {unplaced.length ? block("a-placer", "À placer sur la carte", "var(--adm-warn)", unplaced, false) : null}
            {!groups.length && !unplaced.length ? <p style={{ margin: 0, padding: 16, color: "var(--adm-text-2)", fontSize: "0.875rem" }}>Aucun club à ce nom. Ajoute-le avec le bouton en haut.</p> : null}
          </div>
        </aside>
      </div>
    </div>
  );
}

type Run = (work: () => Promise<string>) => Promise<void>;

function ClubCard({ c, busy, run, onClose, onPlace, onAdded }: { c: MapClub; busy: boolean; run: Run; onClose: () => void; onPlace: () => void; onAdded: (key: string) => void }) {
  const [city, setCity] = useState("");
  const [moving, setMoving] = useState(!c.at);
  const small = { margin: 0, fontSize: "0.8125rem", color: "var(--adm-text-2)", lineHeight: 1.45 } as const;
  const add = (kind: "adversaire" | "partenaire") =>
    run(async () => {
      const r = kind === "partenaire" ? await post(PARTNERS, { action: "create", orgName: c.name, city: c.city ?? "" }) : await post(OPPONENTS, { action: "club_add", orgName: c.name, city: c.city ?? "", status: "discussion" });
      onAdded(r.key);
      return kind === "partenaire" ? `${r.name} est dans tes partenaires potentiels. Son offre est prête, rien n'est envoyé.` : `${r.name} est ajouté aux adversaires.`;
    });
  return (
    <div className="cmap-card">
      <div style={{ display: "flex", gap: 8, alignItems: "start" }}>
        <strong style={{ color: "var(--adm-text)", flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{c.name}</strong>
        <button type="button" onClick={onClose} aria-label="Fermer" style={{ border: 0, background: "none", color: "var(--adm-text-2)", cursor: "pointer", padding: 4 }}><X size={16} aria-hidden /></button>
      </div>
      <p style={small}><strong style={{ color: "var(--adm-text)" }}>{META[c.group].label}</strong>{c.city ? ` · ${c.city}` : ""}{c.km !== null ? `, à ${c.km} km de ${c.near} à vol d'oiseau` : ""}</p>
      <p style={small}>{c.line}</p>
      {c.group === "voisin" ? (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="admin-btn-primary" disabled={busy} onClick={() => add("partenaire")}>Partenaire potentiel</button>
          <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => add("adversaire")}>Adversaire</button>
        </div>
      ) : null}
      {c.key ? (
        <>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link className="admin-btn-ghost" style={{ textDecoration: "none" }} href={c.group === "partenaire" || c.group === "potentiel" ? `/admin/matchs/partenaires#partenaire-${c.key}` : `/admin/matchs/adversaires#club-${c.key}`}>Ouvrir sa fiche</Link>
            {!moving ? <button type="button" className="admin-btn-ghost" onClick={() => setMoving(true)}>Changer sa place</button> : null}
          </div>
          {moving ? (
            <form
              style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 8 }}
              onSubmit={(e) => {
                e.preventDefault();
                void run(async () => {
                  await post(OPPONENTS, { action: "club_place", key: c.key, city });
                  setMoving(false);
                  return `${c.name} : ${city}.`;
                });
              }}
            >
              <label style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 4, fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>Sa ville<CityInput value={city} onChange={setCity} /></label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button className="admin-btn-primary" disabled={busy || !city.trim()}>Placer</button>
                <button type="button" className="admin-btn-ghost" onClick={() => { setMoving(false); onPlace(); }} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><MapPin size={15} aria-hidden /> Toucher la carte</button>
              </div>
            </form>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function AddClub({ busy, onAdd, onCancel }: { busy: boolean; onAdd: (d: { name: string; city: string; kind: "adversaire" | "partenaire" }) => void; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [kind, setKind] = useState<"adversaire" | "partenaire">("adversaire");
  const field = { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 4, fontSize: "0.8125rem", color: "var(--adm-text-2)" } as const;
  return (
    <form className="mda-card" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 12, alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); onAdd({ name, city, kind }); }}>
      <label style={field}>Club ou académie<input className="admin-input" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label style={field}>Ville<CityInput value={city} onChange={setCity} /></label>
      <label style={field}>
        C&apos;est un
        <select className="admin-input" value={kind} onChange={(e) => setKind(e.target.value as "adversaire" | "partenaire")}>
          <option value="adversaire">Adversaire</option>
          <option value="partenaire">Partenaire potentiel</option>
        </select>
      </label>
      <div style={{ display: "flex", gap: 8 }}>
        <button className="admin-btn-primary" disabled={busy}>Ajouter</button>
        <button type="button" className="admin-btn-ghost" onClick={onCancel}>Annuler</button>
      </div>
    </form>
  );
}
