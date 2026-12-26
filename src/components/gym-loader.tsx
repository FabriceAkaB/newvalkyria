"use client";

import dynamic from "next/dynamic";

/** La gym lit la mémoire du téléphone dès la première image : elle se dessine seulement dans le navigateur. */
export const GymLoader = dynamic(() => import("@/components/gym-app").then((m) => m.GymApp), { ssr: false, loading: () => <p style={{ padding: 24 }}>Ta séance s&apos;ouvre…</p> });
