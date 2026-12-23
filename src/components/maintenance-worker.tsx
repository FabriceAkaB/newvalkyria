"use client";

import { useEffect } from "react";

/** Garde la page de maintenance sur l'appareil (public/sw.js) : si l'hébergeur tombe, la famille voit un message clair et
 *  le courriel info@ au lieu d'une erreur en anglais. En production seulement. */
export function MaintenanceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => null);
  }, []);
  return null;
}
