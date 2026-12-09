"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

/** Bouton « Copier » d'un texte de la page Identité visuelle (bio, intro, lien), à coller dans le réseau. */
export function BrandCopy({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      className="admin-btn-ghost"
      style={{ minHeight: 36, display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px", fontSize: 13 }}
      onClick={() =>
        navigator.clipboard.writeText(text).then(() => {
          setOk(true);
          setTimeout(() => setOk(false), 1800);
        })
      }
    >
      {ok ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
      {ok ? "Copié" : "Copier"}
    </button>
  );
}
