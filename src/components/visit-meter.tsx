"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { countedPath, sourceOf } from "@/lib/site-visits";

/** Compte les secondes où la page est vraiment à l'écran (onglet ouvert, personne active dans la dernière minute). Aucun
 *  témoin ; le numéro de visite vit dans l'onglet et disparaît avec lui. */
export function VisitMeter() {
  const path = usePathname();
  useEffect(() => {
    const page = countedPath(path ?? "");
    if (!page) return;
    let visit = "";
    let source = "";
    try {
      visit = sessionStorage.getItem("nv_visite") ?? "";
      source = sessionStorage.getItem("nv_provenance") ?? "";
      if (!visit) {
        visit = crypto.randomUUID();
        source = sourceOf(location.href, document.referrer);
        sessionStorage.setItem("nv_visite", visit);
        sessionStorage.setItem("nv_provenance", source);
      }
    } catch {
      return;
    }
    const id = crypto.randomUUID();
    let seconds = 0;
    let sent = -1;
    let active = Date.now();
    const touch = () => (active = Date.now());
    const send = () => {
      if (seconds === sent) return;
      sent = seconds;
      navigator.sendBeacon?.("/api/visite", new Blob([JSON.stringify({ id, visit, path: page, source, seconds })], { type: "application/json" }));
    };
    const tick = setInterval(() => {
      if (document.visibilityState !== "visible" || Date.now() - active > 60_000) return;
      seconds++;
      if (seconds === 2 || seconds % 30 === 0) send();
    }, 1000);
    const hide = () => document.visibilityState === "hidden" && send();
    const events = ["pointerdown", "scroll", "keydown", "touchstart"] as const;
    for (const e of events) window.addEventListener(e, touch, { passive: true });
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", send);
    return () => {
      clearInterval(tick);
      for (const e of events) window.removeEventListener(e, touch);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", send);
      if (seconds >= 2) send();
    };
  }, [path]);
  return null;
}
