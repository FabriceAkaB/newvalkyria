"use client";

import "leaflet/dist/leaflet.css";
import "@/components/market-map.css";

import type { LayerGroup, Map as LeafletMap } from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";

import { HOME_PLACES } from "@/lib/club-map-core";
import { ClubCareList } from "@/components/club-care-list";
import { careByCity, LEVELS, levelOf, toDevelop, type ClubCare, type Level } from "@/lib/club-care";
import { around, KM_CHOICES, REGIONS, TARGET_YEAR, type CityMarket } from "@/lib/market-map";
import type { RegionId } from "@/lib/market-cities";

const nb = (n: number) => n.toLocaleString("fr-CA");
const s = (n: number) => (n > 1 ? "s" : "");
const OURS = "#6d28d9";
const NONE = "#c2410c";

/** Une bulle par ville : plus elle est grosse, plus il y a de filles ; sa couleur dit si on y a une inscrite, ou si les filles y sont
 *  bien encadrées d'après les notes de JP. */
export function MarketMap({ cities, unplaced, care: first }: { cities: CityMarket[]; unplaced: number; care: ClubCare[] }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const leaflet = useRef<typeof import("leaflet") | null>(null);
  const [ready, setReady] = useState(false);
  const [km, setKm] = useState<number>(30);
  const [region, setRegion] = useState<RegionId | null>(null);
  const [mode, setMode] = useState<"note" | "nous">("note");
  const [care, setCare] = useState(first);
  const notes = useMemo(() => careByCity(cities, care), [cities, care]);
  const [picked, setPicked] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const view = useMemo(() => around(cities, km, region), [cities, km, region]);
  const best = useMemo(() => toDevelop(view.list, notes), [view, notes]);
  const toNote = view.list.filter((c) => notes.get(c.name)?.note == null && c.girls >= 500 && c.name !== "Montréal");
  const colorOf = (c: CityMarket) => (mode === "note" ? LEVELS[levelOf(notes.get(c.name)?.note ?? null)].color : c.enrolled ? OURS : NONE);
  const where = region ? REGIONS.find((r) => r.id === region)!.where : `à ${km} km ou moins de nos terrains`;
  const city = view.list.find((c) => c.name === picked) ?? null;

  useEffect(() => {
    let stop = false;
    void import("leaflet").then((mod) => {
      if (stop || !box.current || map.current) return;
      const L = ((mod as any).default ?? mod) as typeof import("leaflet");
      leaflet.current = L;
      const m = L.map(box.current, { scrollWheelZoom: false }).setView([45.72, -73.83], 10);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 14, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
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
    if (!ready || !view.list.length) return;
    map.current?.fitBounds(view.list.map((c) => [c.lat, c.lng] as [number, number]), { padding: [24, 24] });
  }, [ready, view]);

  useEffect(() => {
    const L = leaflet.current;
    if (!ready || !L || !layer.current) return;
    layer.current.clearLayers();
    // Les grosses bulles d'abord : les petites restent par-dessus, donc faciles à toucher.
    for (const c of view.list) {
      const color = colorOf(c);
      const on = c.name === picked;
      L.circleMarker([c.lat, c.lng], { radius: Math.min(44, Math.max(8, Math.sqrt(c.girls) * 0.45)), color: on ? "#111" : color, weight: on ? 3 : 1.5, fillColor: color, fillOpacity: on ? 0.75 : 0.45 })
        .bindTooltip(`${c.name} : ${nb(c.girls)}`)
        .on("click", () => setPicked(c.name))
        .addTo(layer.current);
    }
    for (const h of HOME_PLACES) {
      const el = document.createElement("img");
      el.src = "/logo-carre.png";
      el.alt = "";
      L.marker([h.lat, h.lng], { icon: L.divIcon({ className: "mm-home", html: el, iconSize: [30, 30] }), title: `Notre terrain, ${h.name}`, interactive: false }).addTo(layer.current);
    }
    // colorOf se recalcule à chaque rendu : ce qui la change est dans la liste.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, view, picked, mode, notes]);

  const choose = (c: CityMarket) => {
    setPicked(c.name);
    map.current?.panTo([c.lat, c.lng]);
  };
  const rows = all ? view.list : view.list.slice(0, 12);
  return (
    <section className="mm" aria-label="Carte du marché potentiel">
      <header>
        <p className="mda-eyebrow">Lancement, marché potentiel</p>
        <h1 className="mda-h1">Environ {nb(view.girls)} filles de 8 à 14 ans vivent {where}</h1>
        <p className="mda-lead">{view.enrolled} {view.enrolled > 1 ? "sont inscrites" : "est inscrite"} chez nous cette saison. Dans {view.empty.length} de ces {view.list.length} villes, on n&apos;a encore personne.</p>
      </header>
      <div className="mm-row">
        <div className="mm-row" role="group" aria-label="Région">
          <button type="button" className="mm-chip" aria-pressed={!region} onClick={() => setRegion(null)}>Autour de nous</button>
          {REGIONS.map((r) => <button key={r.id} type="button" className="mm-chip" aria-pressed={region === r.id} onClick={() => setRegion(r.id)}>{r.label}</button>)}
        </div>
      </div>
      <div className="mm-row">
        {region ? null : <div className="mm-row" role="group" aria-label="Distance de nos terrains">
          {KM_CHOICES.map((k) => <button key={k} type="button" className="mm-chip" aria-pressed={km === k} onClick={() => setKm(k)}>{k} km</button>)}
        </div>}
        <div className="mm-row" role="group" aria-label="Couleur des villes">
          <button type="button" className="mm-chip" aria-pressed={mode === "note"} onClick={() => setMode("note")}>Encadrement des filles</button>
          <button type="button" className="mm-chip" aria-pressed={mode === "nous"} onClick={() => setMode("nous")}>Nos inscrites</button>
        </div>
      </div>
      <div className="mm-body">
        <div className="mm-view"><div ref={box} className="cmap-canvas" role="application" aria-label="Carte des villes" /></div>
        <div className="mm-side">
          {mode === "note" ? <p className="mm-legend">{(Object.keys(LEVELS) as Level[]).map((l) => <span key={l}><i style={{ background: LEVELS[l].color }} /> {LEVELS[l].label}</span>)}</p> : <p className="mm-legend"><span><i style={{ background: OURS }} /> On y a une inscrite</span><span><i style={{ background: NONE }} /> Personne encore</span></p>}
          {city ? (
            <div className="mm-city" role="status">
              <strong>{city.name}</strong>
              <p><b>{nb(city.girls)}</b> filles de 8 à 14 ans</p>
              <p>{city.enrolled} inscrite{s(city.enrolled)}, {city.known} déjà passée{s(city.known)} chez nous</p>
              {notes.get(city.name)!.clubs.length ? <p>{notes.get(city.name)!.clubs.map((c) => `${c.club} : ${c.note === null ? "à noter" : `${c.note} sur 10`}`).join(", ")}</p> : <p>Club à noter</p>}
              <p className="mda-muted">À {city.km} km de {city.near}</p>
            </div>
          ) : <p className="mda-muted">Touche une ville pour voir son détail.</p>}
          <ol className="mm-list">
            {rows.map((c) => (
              <li key={c.name + c.lat}>
                <button type="button" aria-pressed={picked === c.name} onClick={() => choose(c)}>
                  <i style={{ background: colorOf(c) }} aria-hidden />
                  <span>{c.name}<small>{mode === "note" ? `${notes.get(c.name)?.note == null ? "à noter" : `${notes.get(c.name)!.note} sur 10`}` : c.enrolled ? `${c.enrolled} inscrite${s(c.enrolled)}` : "personne encore"}, {c.km} km</small></span>
                  <b>{nb(c.girls)}</b>
                </button>
              </li>
            ))}
          </ol>
          {view.list.length > 12 ? <button type="button" className="mm-chip" onClick={() => setAll(!all)}>{all ? "Voir moins" : `Voir les ${view.list.length} villes`}</button> : null}
        </div>
      </div>
      <section className="mda-card">
        <h2 className="mda-h2">Où aller en premier</h2>
        <p className="mda-sub">Seulement les villes notées 6 ou moins. Celles où il y a beaucoup de filles et un encadrement faible passent devant. Une ville avec deux clubs garde la note du meilleur.</p>
        {best.length ? <ol className="mm-best">{best.slice(0, 8).map((x, n) => (
          <li key={x.city.name + x.city.lat}>
            <b className="mm-rank">{n + 1}</b>
            <div><strong>{x.city.name}</strong><p>{nb(x.city.girls)} filles, à {x.city.km} km de {x.city.near}, {x.city.enrolled ? `${x.city.enrolled} chez nous` : "personne chez nous"}</p><p className="mda-muted">{x.clubs.map((c) => c.club).join(", ")}</p></div>
            <span className="mm-note" style={{ background: LEVELS[levelOf(x.note)].color }}>{x.note}<small> /10</small></span>
          </li>
        ))}</ol> : <p>Aucune ville notée 6 ou moins ici.</p>}
        {toNote.length ? <p style={{ marginTop: 12 }}>Encore à noter, 500 filles ou plus : {toNote.slice(0, 12).map((c) => c.name).join(", ")}{toNote.length > 12 ? ` et ${toNote.length - 12} autres` : ""}.</p> : null}
      </section>
      <ClubCareList care={care} cities={cities} onCare={setCare} />
      <p className="mda-muted">Estimation pour {TARGET_YEAR}, d&apos;après le recensement de 2021 de Statistique Canada (données ouvertes). Toutes les filles de cet âge, qu&apos;elles jouent au soccer ou pas. Les déménagements depuis 2021 ne sont pas comptés.{unplaced ? ` ${unplaced} de nos filles n'ont pas de ville reconnue et ne sont pas sur la carte.` : ""}</p>
    </section>
  );
}
