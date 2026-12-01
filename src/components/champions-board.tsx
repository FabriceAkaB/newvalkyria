"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { ChampionCandidate } from "@/lib/champions-request";
import { listQueued, newId, putQueued, removeQueued, type QueuedChampions } from "@/lib/champions-queue";
import { championPoints, type ChampionKind, type PointsRules } from "@/lib/player-points";
import type { ChampionPost } from "@/lib/player-points-repo";

/** « Gagnantes » (JP, 30 nov. 2026) : sur la borne et dans l'admin. Un jeu à la fois : le jeu, les gagnantes (une fille
 *  peut gagner plusieurs jeux), la photo, publier. Hors réseau, tout reste sur la tablette et part au retour. */

const C = { text: "var(--adm-text, #221433)", sub: "var(--adm-text-2, #5d566b)", line: "var(--adm-line, #e6e0ee)", card: "var(--adm-surface, #fff)", soft: "var(--adm-surface-2, #f4f0f9)", accent: "var(--adm-accent-strong, #5b2a86)", good: "var(--adm-good, #1a7f46)", bad: "var(--adm-bad, #b3261e)", warn: "var(--adm-warn, #8a5a00)" };
const card = { background: C.card, border: `1px solid ${C.line}`, borderRadius: 16, padding: "1rem 1.1rem", display: "grid", gap: 12, color: C.text } as const;

type Mode = "gagnantes" | "attitude" | "special";
const MODES: { key: Mode; label: string }[] = [
  { key: "gagnantes", label: "Gagnantes d'un jeu" },
  { key: "attitude", label: "Attitude" },
  { key: "special", label: "Partie spéciale" }
];

async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * k);
    canvas.height = Math.round(bmp.height * k);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return (await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85))) ?? file;
  } catch {
    return file;
  }
}

export function ChampionsBoard({ activityId, endpoint, players, games, rules, initial, locked = false }: { activityId: string; endpoint: string; players: ChampionCandidate[]; games: string[]; rules: PointsRules; initial: ChampionPost[]; locked?: boolean }) {
  const [unlocked, setUnlocked] = useState(!locked);
  const [posts, setPosts] = useState(initial);
  const [queue, setQueue] = useState<QueuedChampions[]>([]);
  const [mode, setMode] = useState<Mode>("gagnantes");
  const [game, setGame] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [special, setSpecial] = useState(Math.min(rules.specialMax, 15));
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const flushing = useRef(false);

  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const kind: ChampionKind = mode === "gagnantes" ? (picked.length > 1 ? "groupe" : "individuel") : mode;
  const points = championPoints(kind, rules, special);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const name = (id: string) => byId.get(id)?.name ?? "?";
  const noConsent = picked.filter((id) => !byId.get(id)?.consent);
  // Ce qu'elle a déjà gagné aujourd'hui (publié et en attente) : « 1 fois », « 2 fois »…
  const wins = (id: string) => posts.filter((p) => p.girls.some((g) => g.registrationId === id)).length + queue.filter((q) => q.ids.includes(id)).length;
  const earned = (id: string) => posts.filter((p) => p.girls.some((g) => g.registrationId === id)).reduce((s, p) => s + p.points, 0) + queue.filter((q) => q.ids.includes(id)).reduce((s, q) => s + q.points, 0);

  const reload = useCallback(() => listQueued(activityId).then(setQueue).catch(() => undefined), [activityId]);
  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    try {
      for (const q of await listQueued(activityId).catch(() => [] as QueuedChampions[])) {
        if (q.error) continue;
        const f = new FormData();
        f.set("clientId", q.clientId);
        f.set("kind", q.kind);
        f.set("title", q.title);
        f.set("points", String(q.points));
        f.set("registrationIds", JSON.stringify(q.ids));
        if (q.photo) f.set("photo", q.photo, "gagnantes.jpg");
        const res = await fetch(endpoint, { method: "POST", body: f }).catch(() => null);
        if (!res || res.status >= 500) break; // réseau ou serveur : on réessaie tout seul
        const data = await res.json().catch(() => null);
        if (data?.posts) setPosts(data.posts);
        if (res.ok) {
          await removeQueued(q.clientId);
          if (data?.error) setMsg({ ok: false, text: data.error });
        } else await putQueued({ ...q, error: data?.error ?? "Refusé par le site." });
      }
    } finally {
      flushing.current = false;
      await reload();
    }
  }, [activityId, endpoint, reload]);

  useEffect(() => {
    void reload().then(flush);
    const on = () => void flush();
    window.addEventListener("online", on);
    const t = setInterval(on, 10_000);
    return () => {
      window.removeEventListener("online", on);
      clearInterval(t);
    };
  }, [flush, reload]);

  const publish = async () => {
    setBusy(true);
    setMsg(null);
    const q: QueuedChampions = { clientId: newId(), activityId, kind, title: game.trim(), points, ids: picked, names: picked.map(name).join(", "), photo: photo && !noConsent.length ? photo : null, at: Date.now() };
    try {
      await putQueued(q);
      setMsg({ ok: true, text: `${q.names} : +${points} point${points > 1 ? "s" : ""}${picked.length > 1 ? " chacune" : ""}. Passe au jeu suivant.` });
      setPicked([]);
      setPhoto(null);
      setGame("");
      await reload();
      void flush();
    } catch {
      setMsg({ ok: false, text: "La tablette n'a pas pu garder ces gagnantes. Réessaie." });
    }
    setBusy(false);
  };
  const remove = async (p: ChampionPost) => {
    if (!confirm(`Retirer « ${p.title || "gagnantes"} » et les points de ${p.girls.map((g) => g.name.split(" ")[0]).join(", ")} ?`)) return;
    const res = await fetch(endpoint, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postId: p.id }) }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (!res?.ok) return setMsg({ ok: false, text: data?.error ?? "Pas retiré : réessaie quand le réseau est là." });
    setPosts(data.posts);
  };

  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopHold = () => {
    if (hold.current) clearTimeout(hold.current);
  };
  if (!unlocked)
    return (
      <div style={card}>
        <strong style={{ fontSize: "1.2rem" }}>Gagnantes du jour</strong>
        <p style={{ margin: 0, color: C.sub }}>Réservé à l&apos;éducateur : garde le doigt une seconde sur le bouton.</p>
        <button type="button" onPointerDown={() => (hold.current = setTimeout(() => setUnlocked(true), 1000))} onPointerUp={stopHold} onPointerLeave={stopHold} onContextMenu={(e) => e.preventDefault()} style={{ ...big(true), touchAction: "none", userSelect: "none", WebkitUserSelect: "none" }}>
          Tenir pour ouvrir
        </button>
      </div>
    );

  const here = players.filter((p) => p.present);
  const pending = queue.filter((q) => !q.error).length;
  return (
    <div style={{ display: "grid", gap: 14, color: C.text }}>
      {pending ? <p role="status" style={{ ...card, padding: "10px 14px", margin: 0, color: C.warn }}>{pending} publication{pending > 1 ? "s" : ""} gardée{pending > 1 ? "s" : ""} sur la tablette, envoyée{pending > 1 ? "s" : ""} au retour du réseau.</p> : null}
      <div style={card}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {MODES.map((m) => (
            <button key={m.key} type="button" aria-pressed={mode === m.key} onClick={() => setMode(m.key)} style={pill(mode === m.key)}>{m.label}</button>
          ))}
        </div>
        <div style={{ display: "grid", gap: 8 }}>
          <strong>{mode === "attitude" ? "Pour quoi ? (facultatif)" : "Quel jeu ?"}</strong>
          {games.length && mode !== "attitude" ? (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {games.map((g) => <button key={g} type="button" aria-pressed={game === g} onClick={() => setGame(game === g ? "" : g)} style={pill(game === g)}>{g}</button>)}
            </div>
          ) : null}
          <input value={game} maxLength={80} onChange={(e) => setGame(e.target.value)} placeholder={mode === "attitude" ? "Ex. effort, entraide" : "Ou écris le nom du jeu"} aria-label="Nom du jeu" style={{ minHeight: 48, borderRadius: 12, border: `1px solid ${C.line}`, background: C.soft, color: C.text, padding: "0 14px", fontSize: "1.05rem", font: "inherit" }} />
        </div>
        {mode === "special" ? (
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <button type="button" aria-label="Moins 5 points" style={pill(false)} onClick={() => setSpecial((v) => Math.max(1, v - 5))}>−5</button>
            <strong>{points} points</strong>
            <button type="button" aria-label="Plus 5 points" style={pill(false)} onClick={() => setSpecial((v) => Math.min(rules.specialMax, v + 5))}>+5</button>
          </div>
        ) : null}
        <strong>Touche les gagnantes{picked.length ? ` (${picked.length})` : ""}</strong>
        <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))" }}>
          {here.map((p) => {
            const on = picked.includes(p.id);
            const n = wins(p.id);
            const full = !on && earned(p.id) + points > rules.maxParPratique;
            return (
              <button key={p.id} type="button" aria-pressed={on} disabled={full} onClick={() => setPicked(on ? picked.filter((x) => x !== p.id) : [...picked, p.id])} style={{ minHeight: 60, borderRadius: 14, border: `2px solid ${on ? C.accent : C.line}`, background: on ? C.accent : C.card, color: on ? "#fff" : C.text, opacity: full ? 0.45 : 1, font: "inherit", fontWeight: 700, cursor: full ? "default" : "pointer", padding: "6px 8px" }}>
                {p.name}
                <span style={{ display: "block", fontWeight: 500, fontSize: "0.82rem", opacity: 0.85 }}>{full ? "maximum atteint" : n ? `gagné ${n} fois · ${earned(p.id)} pts` : " "}</span>
              </button>
            );
          })}
        </div>
        {!here.length ? <p style={{ margin: 0, color: C.sub }}>Aucune fille présente à cette pratique.</p> : null}
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          {picked.length && noConsent.length ? (
            <p style={{ margin: 0, color: C.warn }}>Pas de photo : {noConsent.map(name).join(", ")} {noConsent.length > 1 ? "n'ont" : "n'a"} pas l&apos;autorisation photo de sa famille. Les points comptent quand même.</p>
          ) : (
            <label style={{ ...pill(false), display: "inline-flex", alignItems: "center", opacity: picked.length ? 1 : 0.5 }}>
              {photo ? "Changer la photo" : "Prendre la photo des gagnantes"}
              <input type="file" accept="image/*" capture="environment" disabled={!picked.length} style={{ position: "absolute", width: 1, height: 1, opacity: 0 }} onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setPhoto(await shrink(f)); }} />
            </label>
          )}
          {preview && !noConsent.length ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Photo des gagnantes" style={{ height: 80, borderRadius: 10 }} />
          ) : null}
        </div>
        <button type="button" disabled={!picked.length || busy} onClick={publish} style={big(Boolean(picked.length) && !busy)}>
          {picked.length ? `Publier : +${points} point${points > 1 ? "s" : ""}${picked.length > 1 ? " chacune" : ""}` : "Choisis au moins une fille"}
        </button>
        {msg ? <p role="status" style={{ margin: 0, color: msg.ok ? C.good : C.bad, fontWeight: 600 }}>{msg.text}</p> : null}
      </div>
      {posts.length || queue.length ? (
        <div style={card}>
          <strong>Gagnantes de cette pratique</strong>
          {queue.map((q) => (
            <div key={q.clientId} style={{ display: "flex", gap: 12, justifyContent: "space-between", alignItems: "center", borderTop: `1px solid ${C.line}`, paddingTop: 8 }}>
              <span>{q.title || "Gagnantes"} : {q.names} <span style={{ color: q.error ? C.bad : C.warn }}>{q.error ?? "en attente du réseau"}</span></span>
              {q.error ? <button type="button" style={pill(false)} onClick={() => removeQueued(q.clientId).then(reload)}>Retirer</button> : null}
            </div>
          ))}
          {posts.map((p) => (
            <div key={p.id} style={{ display: "flex", gap: 12, alignItems: "center", borderTop: `1px solid ${C.line}`, paddingTop: 8 }}>
              {p.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.photoUrl} alt="" width={56} height={56} style={{ borderRadius: 10, objectFit: "cover" }} />
              ) : null}
              <span style={{ flex: 1 }}>{p.title || (p.kind === "attitude" ? "Attitude" : p.kind === "groupe" ? "Groupe gagnant" : "Gagnante")} : {p.girls.map((g) => g.name).join(", ")} <span style={{ color: C.sub }}>+{p.points}</span></span>
              <button type="button" style={pill(false)} onClick={() => remove(p)}>Retirer</button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

const pill = (on: boolean) => ({ minHeight: 44, padding: "0 16px", borderRadius: 12, border: `1px solid ${on ? C.accent : C.line}`, background: on ? C.accent : C.soft, color: on ? "#fff" : C.text, font: "inherit", fontWeight: 600, cursor: "pointer" }) as const;
const big = (on: boolean) => ({ minHeight: 56, borderRadius: 14, border: 0, background: C.accent, color: "#fff", font: "inherit", fontSize: "1.1rem", fontWeight: 700, cursor: on ? "pointer" : "default", opacity: on ? 1 : 0.5 }) as const;
