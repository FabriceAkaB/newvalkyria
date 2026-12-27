"use client";

import "leaflet/dist/leaflet.css";
import "@/components/market-map.css";

import type { LayerGroup, Map as LeafletMap } from "leaflet";
import { useEffect, useRef, useState } from "react";

import { HOME_PLACES } from "@/lib/club-map-core";

export interface Bubble {
  id: string;
  lat: number;
  lng: number;
  label: string;
  size: number;
  color: string;
}
/** Des bulles sur la carte, et nos terrains. La taille suit le nombre ; toucher une bulle la choisit. */
export function BubbleMap({ bubbles, picked, onPick, label, fit = null }: { bubbles: Bubble[]; picked: string | null; onPick: (id: string) => void; label: string; /** Le territoire choisi : la carte s'y rend. */ fit?: string | null }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const leaflet = useRef<typeof import("leaflet") | null>(null);
  const pick = useRef(onPick);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    pick.current = onPick;
  });
  useEffect(() => {
    let stop = false;
    void import("leaflet").then((mod) => {
      if (stop || !box.current || map.current) return;
      const L = ((mod as any).default ?? mod) as typeof import("leaflet");
      leaflet.current = L;
      const m = L.map(box.current, { scrollWheelZoom: false }).setView([45.68, -73.75], 9);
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
    // La carte se crée une seule fois ; les bulles se redessinent dans l'effet suivant.
     
  }, []);
  useEffect(() => {
    if (!ready) return;
    // Sans territoire choisi, les clubs très loin au nord ou à l'est ne doivent pas écraser le reste de la carte.
    const near = fit ? bubbles : bubbles.filter((b) => b.lat < 46.1 && b.lng < -73.2);
    if (near.length) map.current?.fitBounds(near.map((b) => [b.lat, b.lng] as [number, number]), { padding: [40, 40], maxZoom: 11 });
    // Seulement quand on change de territoire : toucher une bulle ne déplace pas la carte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, fit]);
  useEffect(() => {
    const L = leaflet.current;
    if (!ready || !L || !layer.current) return;
    layer.current.clearLayers();
    for (const b of [...bubbles].sort((x, y) => y.size - x.size)) {
      const on = b.id === picked;
      L.circleMarker([b.lat, b.lng], { radius: Math.min(46, Math.max(9, Math.sqrt(b.size) * 1.05)), color: on ? "#111" : b.color, weight: on ? 3 : 1.5, fillColor: b.color, fillOpacity: on ? 0.75 : 0.45 }).bindTooltip(b.label).on("click", () => pick.current(b.id)).addTo(layer.current);
    }
    for (const h of HOME_PLACES) {
      const el = document.createElement("img");
      el.src = "/logo-carre.png";
      el.alt = "";
      L.marker([h.lat, h.lng], { icon: L.divIcon({ className: "mm-home", html: el, iconSize: [30, 30] }), interactive: false }).addTo(layer.current);
    }
  }, [ready, bubbles, picked]);
  return <div className="mm-big"><div ref={box} className="cmap-canvas" role="application" aria-label={label} /></div>;
}
