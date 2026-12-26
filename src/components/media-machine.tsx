"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { postJson, safeFetch } from "@/lib/admin-post";
import { comboCount, LEVELS, type Combo, type Level, type MachineAccount, type Pieces } from "@/lib/media-machine";

const URL = "/api/admin/contenu/machine";
const byLine = (t: string) => t.split("\n").map((x) => x.trim()).filter(Boolean);

/** Quoi poster : les 7 prochaines vidéos proposées, un bouton pour les mettre au calendrier, et les pièces à changer. */
export function WhatToPost({ account, pieces, next }: { account: MachineAccount; pieces: Pieces; next: (Combo & { date: string; day: string })[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const hooksOf = (l: Level) => pieces.hooks.filter((h) => h.level === l).map((h) => h.text).join("\n");
  const [f, setF] = useState({ h1: hooksOf(1), h2: hooksOf(2), h3: hooksOf(3), bodies: pieces.bodies.join("\n"), calls: pieces.calls.join("\n") });
  const go = async (fn: () => Promise<string>) => {
    setBusy(true);
    setNote(null);
    try {
      setNote({ ok: true, text: await fn() });
      router.refresh();
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : "Réessaie dans un instant." });
    } finally {
      setBusy(false);
    }
  };
  const plan = () =>
    go(async () => {
      // Un seul envoi : la semaine ne s'ajoute jamais deux fois.
      const res = await safeFetch(URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "semaine", account }) });
      const j = await res.json().catch(() => null);
      if (!res.ok) throw new Error(j?.error ?? "Réessaie dans un instant.");
      return `${j.added} vidéos ajoutées au calendrier, à filmer.`;
    });
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    void go(async () => {
      const hooks = ([1, 2, 3] as Level[]).flatMap((level) => byLine(level === 1 ? f.h1 : level === 2 ? f.h2 : f.h3).map((text) => ({ level, text })));
      await postJson(URL, { action: "pieces", account, pieces: { hooks, bodies: byLine(f.bodies), calls: byLine(f.calls) } });
      return "C'est gardé.";
    });
  };
  const area = (k: keyof typeof f, label: string) => (
    <label className="mm-field">
      {label}
      <textarea className="mm-area" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </label>
  );
  return (
    <section className="sb-card" id="quoi-poster">
      <div className="sb-card-head">
        <h2>Quoi poster ensuite</h2>
        <span className="mm-p">
          {pieces.hooks.length} accroches × {pieces.bodies.length} corps × {pieces.calls.length} appels = <strong>{comboCount(pieces).toLocaleString("fr-CA")} vidéos possibles</strong>
        </span>
      </div>
      {next.length ? (
        <ul className="mm-list">
          {next.map((c) => (
            <li key={c.hook} className="mm-day">
              <strong>{c.day}</strong>
              <div>
                <p className="mm-p"><strong>« {c.hook} »</strong></p>
                <p className="mm-p">{c.body} Puis : {c.call}</p>
                <p className="mm-p" style={{ fontSize: 13 }}>{LEVELS[c.level]}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mm-p">{pieces.hooks.length ? "Toutes tes accroches ont servi. Écris-en de nouvelles ci-dessous." : "Écris tes accroches, tes corps et tes appels ci-dessous : la machine les combine."}</p>
      )}
      <div className="mm-actions">
        {next.length ? <button type="button" className="sb-btn sb-btn-primary" disabled={busy} onClick={plan}>{busy ? "Un instant…" : `Mettre ces ${next.length} vidéos au calendrier`}</button> : null}
        {note ? <span role="status" className="mm-p" style={{ color: note.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>{note.text}</span> : null}
      </div>
      <details className="mm-edit">
        <summary>Changer mes accroches, mes corps et mes appels</summary>
        <form onSubmit={save}>
          <p className="mm-p">Une par ligne. Une accroche ne sert qu&apos;une fois : plus tu en écris, plus tu as de vidéos.</p>
          {area("h1", `Accroches : ${LEVELS[1].toLowerCase()}`)}
          {area("h2", `Accroches : ${LEVELS[2].toLowerCase()}`)}
          {area("h3", `Accroches : ${LEVELS[3].toLowerCase()}`)}
          {area("bodies", "Corps : ce que tu montres ou expliques")}
          {area("calls", "Appels : la seule chose à faire à la fin")}
          <button type="submit" className="sb-btn" style={{ justifySelf: "start" }} disabled={busy}>Garder</button>
        </form>
      </details>
    </section>
  );
}
