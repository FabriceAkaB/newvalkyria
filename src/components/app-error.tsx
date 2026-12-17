"use client";

import { useEffect } from "react";

/** Écran d'erreur commun (JP, 16 déc. 2026 : la mère d'Alexia a vu « Application error » blanc). La cause la plus
 *  fréquente : le site a été mis à jour pendant que la page était ouverte, et le téléphone cherche des morceaux de
 *  l'ancienne version. Dans ce cas, la page se recharge toute seule une fois (garde de 60 s pour ne jamais boucler) ;
 *  sinon, un message simple et un bouton « Recharger la page ». */

const RELOAD_KEY = "nv-reload-after-update";

export function isStaleVersionError(error: unknown): boolean {
  const text = `${(error as { name?: string })?.name ?? ""} ${(error as { message?: string })?.message ?? ""}`;
  return /ChunkLoadError|Loading chunk|Loading CSS chunk|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Failed to load chunk|is not a valid JavaScript MIME type|Server Components render|server action/i.test(text);
}

export function AppError({ error, reset }: { error: Error & { digest?: string }; reset?: () => void }) {
  useEffect(() => {
    if (!isStaleVersionError(error)) return;
    try {
      const last = Number(window.sessionStorage.getItem(RELOAD_KEY) ?? 0);
      if (Date.now() - last < 60_000) return;
      window.sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    } catch {
      /* sans sessionStorage : on recharge quand même, une seule fois par erreur */
    }
    window.location.reload();
  }, [error]);

  return (
    <div style={{ minHeight: "60vh", display: "grid", placeItems: "center", padding: 24, fontFamily: "Inter, system-ui, -apple-system, sans-serif" }}>
      <div style={{ maxWidth: 420, textAlign: "center", color: "var(--adm-text, #1d1730)" }}>
        <h1 style={{ fontSize: 20, fontWeight: 600, margin: "0 0 8px" }}>Oups, la page n&apos;a pas pu s&apos;afficher</h1>
        <p style={{ fontSize: 15, lineHeight: 1.5, margin: "0 0 20px", color: "var(--adm-text-2, #5b5670)" }}>
          Le site vient peut-être d&apos;être mis à jour. Rechargez la page : vos réponses déjà entrées sont gardées sur votre appareil.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{ minHeight: 44, padding: "10px 20px", borderRadius: 8, border: 0, background: "var(--adm-accent, #5b2a86)", color: "var(--adm-on-accent, #fff)", fontSize: 15, fontWeight: 600, cursor: "pointer" }}
        >
          Recharger la page
        </button>
        {reset ? (
          <p style={{ marginTop: 12 }}>
            <button type="button" onClick={() => reset()} style={{ background: "none", border: 0, color: "var(--adm-text-2, #5b5670)", textDecoration: "underline", cursor: "pointer", fontSize: 13 }}>
              Réessayer sans recharger
            </button>
          </p>
        ) : null}
        <p style={{ fontSize: 13, marginTop: 16, color: "var(--adm-text-2, #5b5670)" }}>Toujours bloqué ? Écrivez-nous : info@newvalkyria.com</p>
      </div>
    </div>
  );
}
