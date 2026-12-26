"use client";

import "leaflet/dist/leaflet.css";
import "@/components/market-map.css";

import type { LayerGroup, Map as LeafletMap } from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";

import { HOME_PLACES } from "@/lib/club-map-core";
import { around, KM_CHOICES, TARGET_YEAR, type CityMarket } from "@/lib/market-map";

const nb = (n: number) => n.toLocaleString("fr-CA");
const s = (n: number) => (n > 1 ? "s" : "");
const OURS = "#6d28d9";
const NONE = "#c2410c";

/** Une bulle par ville : plus elle est grosse, plus il y a de filles ; mauve = on y a déjà une inscrite, orange = personne encore. */
export function MarketMap({ cities, unplaced }: { cities: CityMarket[]; unplaced: number }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const leaflet = useRef<typeof import("leaflet") | null>(null);
  const [ready, setReady] = useState(false);
  const [km, setKm] = useState<number>(30);
  const [island, setIsland] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const view = useMemo(() => around(cities, km, island), [cities, km, island]);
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
      const color = c.enrolled ? OURS : NONE;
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
  }, [ready, view, picked]);

  const choose = (c: CityMarket) => {
    setPicked(c.name);
    map.current?.panTo([c.lat, c.lng]);
  };
  const rows = all ? view.list : view.list.slice(0, 12);
  return (
    <section className="mm" aria-label="Carte du marché potentiel">
      <header>
        <p className="mda-eyebrow">Lancement, marché potentiel</p>
        <h1 className="mda-h1">Environ {nb(view.girls)} filles de 8 à 14 ans vivent à {km} km ou moins de nos terrains</h1>
        <p className="mda-lead">{view.enrolled} sont inscrites chez nous cette saison. Dans {view.empty.length} de ces {view.list.length} villes, on n&apos;a encore personne.</p>
      </header>
      <div className="mm-row">
        <div className="mm-row" role="group" aria-label="Distance de nos terrains">
          {KM_CHOICES.map((k) => <button key={k} type="button" className="mm-chip" aria-pressed={km === k} onClick={() => setKm(k)}>{k} km</button>)}
        </div>
        <button type="button" className="mm-chip" aria-pressed={island} onClick={() => setIsland(!island)}>Avec l&apos;île de Montréal</button>
      </div>
      <div className="mm-body">
        <div className="mm-view"><div ref={box} className="cmap-canvas" role="application" aria-label="Carte des villes" /></div>
        <div className="mm-side">
          <p className="mm-legend"><span><i style={{ background: OURS }} /> On y a une inscrite</span><span><i style={{ background: NONE }} /> Personne encore</span></p>
          {city ? (
            <div className="mm-city" role="status">
              <strong>{city.name}</strong>
              <p><b>{nb(city.girls)}</b> filles de 8 à 14 ans</p>
              <p>{city.enrolled} inscrite{s(city.enrolled)}, {city.known} déjà passée{s(city.known)} chez nous</p>
              <p className="mda-muted">À {city.km} km de {city.near}</p>
            </div>
          ) : <p className="mda-muted">Touche une ville pour voir son détail.</p>}
          <ol className="mm-list">
            {rows.map((c) => (
              <li key={c.name + c.lat}>
                <button type="button" aria-pressed={picked === c.name} onClick={() => choose(c)}>
                  <i style={{ background: c.enrolled ? OURS : NONE }} aria-hidden />
                  <span>{c.name}<small>{c.enrolled ? `${c.enrolled} inscrite${s(c.enrolled)}` : "personne encore"}, {c.km} km</small></span>
                  <b>{nb(c.girls)}</b>
                </button>
              </li>
            ))}
          </ol>
          {view.list.length > 12 ? <button type="button" className="mm-chip" onClick={() => setAll(!all)}>{all ? "Voir moins" : `Voir les ${view.list.length} villes`}</button> : null}
        </div>
      </div>
      <p className="mda-muted">Estimation pour {TARGET_YEAR}, d&apos;après le recensement de 2021 de Statistique Canada (données ouvertes). Toutes les filles de cet âge, qu&apos;elles jouent au soccer ou pas. Les déménagements depuis 2021 ne sont pas comptés.{unplaced ? ` ${unplaced} de nos filles n'ont pas de ville reconnue et ne sont pas sur la carte.` : ""}</p>
    </section>
  );
}
