"use client";

import { Printer } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { safeFetch } from "@/lib/admin-post";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Imprimer la lettre (adresse en haut, place pour la signature à la main), puis « C'est postée ». */
export function LetterActions({ id, to, paragraphs, posted }: { id: string; to: string[]; paragraphs: string[]; posted: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const print = () => {
    const w = window.open("", "_blank");
    if (!w) return setError("Le navigateur a bloqué la fenêtre d'impression.");
    w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Lettre</title><style>@page{size:letter;margin:2.2cm}body{font-family:Georgia,serif;font-size:12.5pt;line-height:1.6;color:#1d1730}img{height:80px}address{font-style:normal;margin:28px 0 36px}p{margin:0 0 14px}.s{margin-top:70px}</style></head><body><img src="${location.origin}/brand/logo-new-valkyria.svg" alt="" onerror="this.remove()"><address>${to.map(esc).join("<br>")}</address>${paragraphs.map((x) => `<p>${esc(x)}</p>`).join("")}<p class="s">JP<br>New Valkyria · newvalkyria.com</p></body></html>`);
    w.document.close();
    w.onload = () => w.print();
  };
  const post = async () => {
    setBusy(true);
    setError(null);
    const res = await safeFetch("/api/admin/lettres", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ registrationId: id }) });
    setBusy(false);
    if (!res.ok) return setError((await res.json().catch(() => null))?.error ?? "Pas enregistré, réessaie.");
    router.refresh();
  };
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
      <button type="button" className={posted ? "admin-btn-ghost" : "admin-btn-primary"} style={{ minHeight: 44, display: "inline-flex", gap: 6, alignItems: "center" }} onClick={print}>
        <Printer size={16} aria-hidden /> Imprimer
      </button>
      {posted ? <span className="mda-muted">Postée le {posted}</span> : <button type="button" className="admin-btn-ghost" style={{ minHeight: 44 }} disabled={busy} onClick={post}>C&apos;est posté</button>}
      {error ? <span role="alert" style={{ color: "var(--adm-bad)" }}>{error}</span> : null}
    </div>
  );
}
