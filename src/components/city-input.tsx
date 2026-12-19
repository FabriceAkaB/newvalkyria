"use client";

import { useId } from "react";

import { QC_CITIES } from "@/lib/club-map-core";

/** Choix d'une ville pour la carte des clubs : liste proposée, ou texte libre (le club attend alors dans « À placer »). */
export function CityInput({ value, onChange, placeholder = "Ex. Blainville" }: { value: string; onChange: (city: string) => void; placeholder?: string }) {
  const id = useId();
  return (
    <>
      <input className="admin-input" list={id} value={value} maxLength={80} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      <datalist id={id}>{QC_CITIES.map((c) => <option key={c.name} value={c.name} />)}</datalist>
    </>
  );
}
