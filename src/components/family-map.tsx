"use client";

import "leaflet/dist/leaflet.css";
import "./club-map.css";

import type { LayerGroup, Map as LeafletMap } from "leaflet";
import { useEffect, useRef, useState } from "react";

import type { CityGroup } from "@/lib/client-book";

/** Les familles par ville : avec nous, et déjà venues. Seule la ville est montrée sur la carte, jamais une adresse. */

function pin(c: CityGroup, on: boolean): HTMLElement {
  const el = document.createElement("div");
  el.className = `fmap-pin${on ? " is-on" : ""}`;
  for (const [k, n] of [["now", c.count.inscrite], ["before", c.count.ancienne]] as const) {
    if (!n) continue;
    const b = document.createElement("b");
    b.dataset.k = k;
    b.textContent = String(n);
    el.append(b);
  }
  return el;
}

export function FamilyMap({ cities, selected, onSelect }: { cities: CityGroup[]; selected: string | null; onSelect: (city: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const leaflet = useRef<typeof import("leaflet") | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let stop = false;
    void import("leaflet").then((mod) => {
      if (stop || !box.current || map.current) return;
      const L = ((mod as any).default ?? mod) as typeof import("leaflet");
      leaflet.current = L;
      const m = L.map(box.current, { zoomControl: true, scrollWheelZoom: false });
      const pts = cities.filter((c) => c.at).map((c) => [c.at!.lat, c.at!.lng] as [number, number]);
      if (pts.length) m.fitBounds(pts, { padding: [30, 30], maxZoom: 11 });
      else m.setView([45.68, -73.9], 9);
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
    // La carte se crée une seule fois ; les villes se redessinent dans l'effet suivant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const L = leaflet.current;
    if (!ready || !L || !layer.current) return;
    layer.current.clearLayers();
    for (const c of cities) {
      if (!c.at) continue;
      const marker = L.marker([c.at.lat, c.at.lng], { icon: L.divIcon({ className: "cmap-marker", html: pin(c, c.city === selected), iconSize: [56, 28] }), title: `${c.city} : ${c.count.inscrite} avec nous, ${c.count.ancienne} déjà venues` });
      marker.on("click", () => onSelect(c.city));
      marker.addTo(layer.current);
    }
  }, [ready, cities, selected, onSelect]);

  return (
    <div className="fmap">
      <div ref={box} className="cmap-canvas" />
    </div>
  );
}
