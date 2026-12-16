"use client";

import { useState, type ReactNode } from "react";

/** Deux façons de lire le bulletin (JP, 16 déc. 2026) : « En bref » (le résumé, simple) et « En détail » (tout).
 *  À l'impression, les deux s'affichent. */
export function BulletinTabs({ brief, detail }: { brief: ReactNode; detail: ReactNode }) {
  const [tab, setTab] = useState<"bref" | "detail">("bref");
  return (
    <>
      <div className="nvb-tabs no-print" role="tablist" aria-label="Façon de lire le bulletin">
        <button type="button" role="tab" aria-selected={tab === "bref"} data-on={tab === "bref" || undefined} onClick={() => setTab("bref")}>
          En bref
        </button>
        <button type="button" role="tab" aria-selected={tab === "detail"} data-on={tab === "detail" || undefined} onClick={() => setTab("detail")}>
          En détail
        </button>
      </div>
      <div className="nvb-view" data-hidden={tab !== "bref" || undefined}>{brief}</div>
      <div className="nvb-view" data-hidden={tab !== "detail" || undefined}>{detail}</div>
    </>
  );
}
