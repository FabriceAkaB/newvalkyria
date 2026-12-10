"use client";

import { Download, Film, Play, RefreshCw, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { AGENTS, Msg, post, putFile, useAction } from "@/components/content-agents";
import { BRAND_COLORS } from "@/lib/brand-identity";
import { cueAt, cuesFromText, HOOK_SECONDS, toSrt, type Cue } from "@/lib/content-agents-core";

/** Gestes des 7 agents de la section 16 (monteur, réseaux, vigie, rapport, recycleur, pubs). Rien ne part sans un clic. */

const NUIT = BRAND_COLORS.find((c) => c.name === "Nuit")?.hex ?? "#09070E";
const LAVANDE = BRAND_COLORS.find((c) => c.name === "Lavande")?.hex ?? "#B090C8";
const BLANC = BRAND_COLORS.find((c) => c.name === "Blanc")?.hex ?? "#FFFFFF";
const W = 1080;
const H = 1920;
/** Une version dure 60 secondes au plus : la longueur qui passe sur les 4 réseaux. */
const MAX_SECONDS = 60;

/* ── Le monteur ───────────────────────────────────────────────────────── */

export interface MonteurItem {
  id: string;
  title: string;
  hook: string | null;
  body: string | null;
  version: string | null;
  status: string;
  publishState: string | null;
  rawPath: string | null;
  cues: Cue[] | null;
}

function pickMime(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  for (const m of ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"]) if (MediaRecorder.isTypeSupported(m)) return m;
  return null;
}

/** Coupe un texte en lignes qui tiennent dans la largeur donnée. */
function wrap(c: CanvasRenderingContext2D, text: string, width: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (c.measureText(next).width > width && cur) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawFrame(c: CanvasRenderingContext2D, v: HTMLVideoElement, opts: { hook: string; cues: Cue[]; t: number; keep: number }) {
  c.fillStyle = NUIT;
  c.fillRect(0, 0, W, H);
  if (v.videoWidth) {
    // Remplit le 9:16 ; « keep » = la part du bas de l'image qu'on garde (pieds et ballon, aucun visage).
    const scale = Math.max(W / v.videoWidth, H / (v.videoHeight * opts.keep));
    const sw = W / scale;
    const sh = H / scale;
    const sx = (v.videoWidth - sw) / 2;
    const sy = Math.max(0, v.videoHeight - sh);
    c.drawImage(v, sx, sy, sw, sh, 0, 0, W, H);
  }
  const box = (lines: string[], y: number, size: number) => {
    c.font = `700 ${size}px Inter, system-ui, sans-serif`;
    const lh = size * 1.25;
    const w = Math.max(...lines.map((l) => c.measureText(l).width)) + 64;
    const h = lines.length * lh + 36;
    c.globalAlpha = 0.84;
    c.fillStyle = NUIT;
    c.beginPath();
    c.roundRect((W - w) / 2, y, w, h, 22);
    c.fill();
    c.globalAlpha = 1;
    c.fillStyle = BLANC;
    c.textAlign = "center";
    lines.forEach((l, i) => c.fillText(l, W / 2, y + 18 + size + i * lh - size * 0.18));
    c.textAlign = "left";
  };
  if (opts.t < HOOK_SECONDS && opts.hook) {
    c.font = "800 64px Inter, system-ui, sans-serif";
    box(wrap(c, opts.hook, W - 160).slice(0, 4), 180, 64);
  }
  const cue = cueAt(opts.cues, opts.t);
  if (cue) {
    c.font = "700 52px Inter, system-ui, sans-serif";
    box(wrap(c, cue.text, W - 160).slice(0, 2), 1460, 52);
  }
  c.fillStyle = LAVANDE;
  c.font = "700 34px Inter, system-ui, sans-serif";
  c.fillText("NEW VALKYRIA", 48, H - 56);
}

/** Le monteur d'une journée : une vidéo brute, puis une version par publication cochée (son crochet en haut les
 *  3 premières secondes, les sous-titres en bas), fabriquée dans le navigateur et rangée dans la file. */
export function MonteurDay({ items }: { items: MonteurItem[] }) {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const raf = useRef<number | null>(null);
  const audio = useRef<{ ctx: AudioContext; dest: MediaStreamAudioDestinationNode } | null>(null);
  const todo = items.filter((i) => i.publishState !== "publie" && i.publishState !== "en_traitement");
  const known = items.find((i) => i.rawPath)?.rawPath ?? null;
  const [rawPath, setRawPath] = useState<string | null>(known);
  const [src, setSrc] = useState<string | null>(null);
  const [picked, setPicked] = useState<Record<string, boolean>>(() => Object.fromEntries(todo.map((i) => [i.id, !i.publishState])));
  const [text, setText] = useState<Record<string, string>>(() => Object.fromEntries(items.map((i) => [i.id, (i.cues ?? []).map((c) => c.text).join(" ") || [i.hook, i.body].filter(Boolean).join(" ")])));
  const [keep, setKeep] = useState(0.6);
  const [progress, setProgress] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const first = todo.find((i) => picked[i.id]) ?? todo[0];

  const preview = () => {
    const c = canvas.current?.getContext("2d");
    const v = video.current;
    if (!c || !v || !first) return;
    drawFrame(c, v, { hook: first.hook ?? "", cues: cuesFromText(text[first.id] ?? "", { duration: v.duration || null }), t: Math.min(1, v.currentTime), keep });
  };
  useEffect(() => {
    preview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keep, src, first?.id]);
  useEffect(() => () => {
    if (raf.current) cancelAnimationFrame(raf.current);
  }, []);
  useEffect(() => {
    if (!rawPath || !open) return;
    post(AGENTS, { action: "monteur-source", path: rawPath })
      .then((d) => setSrc(d.url))
      .catch((e) => setMsg({ tone: "bad", text: e.message }));
  }, [rawPath, open]);

  const uploadRaw = async (file: File) => {
    if (!todo[0]) return;
    setBusy(true);
    setMsg(null);
    try {
      const up = await post(AGENTS, { action: "monteur-raw-upload", id: todo[0].id, fileName: file.name });
      await putFile(up.signedUrl, file, (p) => setProgress(`Envoi de la vidéo brute : ${Math.round(p * 100)} %`));
      setProgress(null);
      setRawPath(up.path);
      // La transcription (si la clé est là) remplace le texte du script.
      for (const it of todo) {
        const d = await post(AGENTS, { action: "monteur-kit", id: it.id, rawPath: up.path });
        if (d.kit?.cuesFrom === "transcription") setText((t) => ({ ...t, [it.id]: d.kit.cues.map((c: Cue) => c.text).join(" ") }));
      }
      setMsg({ tone: "good", text: "Vidéo brute déposée. Vérifie les sous-titres et le cadrage, puis fabrique les versions." });
    } catch (e) {
      setMsg({ tone: "bad", text: e instanceof Error ? e.message : "Erreur" });
    } finally {
      setBusy(false);
    }
  };

  const renderOne = async (it: MonteurItem, mime: string): Promise<Blob> => {
    const v = video.current!;
    const c = canvas.current!.getContext("2d")!;
    const seconds = Math.min(MAX_SECONDS, v.duration || MAX_SECONDS);
    const cues = cuesFromText(text[it.id] ?? "", { duration: seconds });
    if (!audio.current) {
      const ctx = new AudioContext();
      const dest = ctx.createMediaStreamDestination();
      ctx.createMediaElementSource(v).connect(dest);
      audio.current = { ctx, dest };
    }
    await audio.current.ctx.resume();
    const stream = canvas.current!.captureStream(30);
    for (const t of audio.current.dest.stream.getAudioTracks()) stream.addTrack(t);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const stopped = new Promise<void>((r) => (rec.onstop = () => r()));
    v.currentTime = 0;
    v.muted = false;
    await v.play();
    rec.start(500);
    const loop = () => {
      drawFrame(c, v, { hook: it.hook ?? "", cues, t: v.currentTime, keep });
      setProgress(`${it.version ? `Version ${it.version}` : "Version"} : ${Math.round(v.currentTime)} s sur ${Math.round(seconds)}`);
      if (v.currentTime >= seconds || v.ended) {
        rec.stop();
        v.pause();
        return;
      }
      raf.current = requestAnimationFrame(loop);
    };
    loop();
    await stopped;
    // Les sous-titres gardés avec la publication (fichier .srt et légendes de chaque réseau).
    await post(AGENTS, { action: "monteur-kit", id: it.id, rawPath, text: text[it.id] ?? "", duration: seconds });
    return new Blob(chunks, { type: mime.startsWith("video/mp4") ? "video/mp4" : "video/webm" });
  };

  const makeAll = async () => {
    const mime = pickMime();
    if (!mime || !video.current) {
      setMsg({ tone: "bad", text: "Ce navigateur ne peut pas fabriquer de vidéo : ouvre cette page dans Safari ou Chrome à jour." });
      return;
    }
    setBusy(true);
    setMsg(null);
    let done = 0;
    try {
      for (const it of todo.filter((i) => picked[i.id])) {
        const blob = await renderOne(it, mime);
        if (!mime.startsWith("video/mp4")) {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = `${it.version ?? "version"}.webm`;
          a.click();
          continue;
        }
        const claim = await post(AGENTS, { action: "monteur-claim", id: it.id });
        const up = await post(AGENTS, { action: "upload", id: it.id, fileName: "version.mp4" });
        await putFile(up.signedUrl, new File([blob], "version.mp4", { type: "video/mp4" }), (p) => setProgress(`Envoi : ${Math.round(p * 100)} %`));
        await post(AGENTS, { action: "prepare", id: it.id, videoPath: up.path, caption: claim.caption, publishAt: claim.publishAt });
        done++;
      }
      setProgress(null);
      setMsg(
        mime.startsWith("video/mp4")
          ? { tone: "good", text: `${done} version${done > 1 ? "s" : ""} rangée${done > 1 ? "s" : ""} dans la file : vérifie qu'aucun visage n'apparaît, puis approuve.` }
          : { tone: "bad", text: "Ce navigateur fait du WebM : les versions sont téléchargées ; exporte-les en MP4 puis dépose-les dans la file." }
      );
      router.refresh();
    } catch (e) {
      setProgress(null);
      setMsg({ tone: "bad", text: e instanceof Error ? e.message : "Erreur" });
    } finally {
      setBusy(false);
    }
  };

  const srt = (it: MonteurItem) => {
    const blob = new Blob([toSrt(cuesFromText(text[it.id] ?? "", { duration: video.current?.duration || null }))], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `sous-titres-${it.version ?? "version"}.srt`;
    a.click();
  };

  if (!todo.length) return <p className="sb-muted">Tout est déjà parti pour cette journée.</p>;
  if (!open)
    return (
      <div className="sb-row">
        <span className="sb-muted">
          {todo.map((i) => `${i.version ? `Version ${i.version}` : "Version"}${i.publishState ? " (dans la file)" : i.status === "monte" ? " (montée)" : ""}`).join(" · ")}
          {known ? " · vidéo brute déjà déposée" : ""}
        </span>
        <button type="button" className="sb-btn" onClick={() => setOpen(true)}>
          <Film size={15} strokeWidth={1.75} aria-hidden />
          Monter
        </button>
      </div>
    );

  return (
    <div className="ba-studio">
      <canvas ref={canvas} width={W} height={H} className="ba-canvas" aria-label="Aperçu de la version montée" />
      <div className="ba-controls">
        <label className="ca-field">
          <span>{rawPath ? "Vidéo brute déposée. En déposer une autre :" : "La vidéo brute de Will (MP4 ou MOV, 60 s au plus utilisées)"}</span>
          <input type="file" accept="video/mp4,video/quicktime,video/*" disabled={busy} onChange={(e) => e.target.files?.[0] && uploadRaw(e.target.files[0])} />
        </label>
        {src ? (
          <label className="ca-field">
            <span>Cadrage : on garde le bas de l&apos;image ({Math.round(keep * 100)} %). Aucun visage ne doit apparaître.</span>
            <input type="range" min={0.3} max={1} step={0.05} value={keep} onChange={(e) => setKeep(Number(e.target.value))} />
          </label>
        ) : null}
        {todo.map((it) => (
          <div key={it.id} className="ca-field">
            <label style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
              <input type="checkbox" checked={!!picked[it.id]} onChange={(e) => setPicked((p) => ({ ...p, [it.id]: e.target.checked }))} />
              <span>
                <strong>{it.version ? `Version ${it.version}` : "Version"}</strong> · crochet : « {it.hook ?? "—"} »{it.publishState ? " · déjà dans la file (sera refaite)" : ""}
              </span>
            </label>
            <textarea rows={3} value={text[it.id] ?? ""} onChange={(e) => setText((t) => ({ ...t, [it.id]: e.target.value }))} aria-label="Sous-titres" />
            <div className="sb-row">
              <button type="button" className="sb-btn" onClick={() => srt(it)}>
                <Download size={15} strokeWidth={1.75} aria-hidden />
                Sous-titres (.srt)
              </button>
            </div>
          </div>
        ))}
        <div className="sb-row">
          <button type="button" className="sb-btn sb-btn-primary" disabled={busy || !src || !todo.some((i) => picked[i.id])} onClick={makeAll}>
            <Film size={15} strokeWidth={1.75} aria-hidden />
            {busy ? "Fabrication…" : "Fabriquer et ranger dans la file"}
          </button>
          {src ? (
            <button type="button" className="sb-btn" disabled={busy} onClick={() => video.current && ((video.current.currentTime = 0.5), setTimeout(preview, 300))}>
              <Play size={15} strokeWidth={1.75} aria-hidden />
              Aperçu
            </button>
          ) : null}
        </div>
        {progress ? <p className="sb-muted">{progress}</p> : null}
        <Msg msg={msg} />
      </div>
      {src ? (
        <div hidden>
          <video ref={video} src={src} crossOrigin="anonymous" playsInline preload="auto" onLoadedData={preview} />
        </div>
      ) : null}
    </div>
  );
}

/* ── Interrupteurs des réseaux (JP) ───────────────────────────────────── */

export function NetworkSwitch({ network, on, label, help }: { network: "facebook" | "youtube" | "tiktok"; on: boolean; label: string; help: string }) {
  const { busy, msg, run } = useAction();
  return (
    <div className="ca-switch">
      <div>
        <p className="ca-switch-label">{label}</p>
        <p className="sb-muted">{help}</p>
      </div>
      <button type="button" role="switch" aria-checked={on} className={on ? "sb-btn sb-btn-primary" : "sb-btn"} disabled={busy} onClick={() => run({ action: "network", network, on: !on }, () => (!on ? "Activé. Rebranche le réseau pour accorder « publier »." : "Désactivé."))}>
        {on ? "Activé" : "Désactivé"}
      </button>
      <Msg msg={msg} />
    </div>
  );
}

export function TiktokDirectSwitch({ on }: { on: boolean }) {
  const { busy, msg, run } = useAction();
  return (
    <div className="ca-switch">
      <div>
        <p className="ca-switch-label">Mon app TikTok est vérifiée par TikTok : publier directement</p>
        <p className="sb-muted">Sinon, chaque vidéo arrive en brouillon dans ton appli TikTok et tu touches « Publier ».</p>
      </div>
      <button type="button" role="switch" aria-checked={on} className={on ? "sb-btn sb-btn-primary" : "sb-btn"} disabled={busy} onClick={() => run({ action: "tiktok-direct", on: !on }, () => "Enregistré. Rebranche TikTok pour accorder la bonne permission.")}>
        {on ? "Oui" : "Non"}
      </button>
      <Msg msg={msg} />
    </div>
  );
}

/* ── Boutons simples ──────────────────────────────────────────────────── */

export function AgentRun({ action, label, ok }: { action: "vigie-run" | "rapport-run"; label: string; ok: string }) {
  const { busy, msg, run } = useAction();
  return (
    <div className="sb-row">
      <button type="button" className="sb-btn" disabled={busy} onClick={() => run({ action }, (d) => (action === "vigie-run" ? `${d.kept ?? 0} vidéo(s) à 5 fois la normale sur ${d.found ?? 0} lues.${d.errors?.length ? ` ${d.errors[0]}` : ""}` : ok))}>
        <RefreshCw size={15} strokeWidth={1.75} aria-hidden />
        {busy ? "En cours…" : label}
      </button>
      <Msg msg={msg} />
    </div>
  );
}

/* ── La vigie internationale ──────────────────────────────────────────── */

export function WatchAccountsForm({ accounts, countries }: { accounts: { username: string; country: string }[]; countries: { id: string; label: string }[] }) {
  const { busy, msg, run } = useAction();
  const [list, setList] = useState(accounts.length ? accounts : [{ username: "", country: countries[0]?.id ?? "us" }]);
  return (
    <form
      className="ca-form"
      onSubmit={(e) => {
        e.preventDefault();
        run({ action: "vigie-accounts", accounts: list.filter((a) => a.username.trim()) }, (d) => `${d.accounts.length} compte(s) suivi(s) : lus demain matin.`);
      }}
    >
      {list.map((a, i) => (
        <div key={i} className="sb-row">
          <input aria-label="Compte Instagram" placeholder="@compte" value={a.username} onChange={(e) => setList((l) => l.map((x, j) => (j === i ? { ...x, username: e.target.value } : x)))} />
          <select aria-label="Pays" value={a.country} onChange={(e) => setList((l) => l.map((x, j) => (j === i ? { ...x, country: e.target.value } : x)))}>
            {countries.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      ))}
      <div className="sb-row">
        <button type="button" className="sb-btn" onClick={() => setList((l) => [...l, { username: "", country: countries[0]?.id ?? "us" }])}>
          Ajouter un compte
        </button>
        <button type="submit" className="sb-btn sb-btn-primary" disabled={busy}>
          Enregistrer
        </button>
      </div>
      <Msg msg={msg} />
    </form>
  );
}

export function ConceptForm({ id, name, what, hooks, isAdmin }: { id: string; name: string; what: string; hooks: string[]; isAdmin: boolean }) {
  const { busy, msg, run } = useAction();
  const [n, setN] = useState(name);
  const [w, setW] = useState(what);
  const [h, setH] = useState(hooks.length === 3 ? hooks : ["", "", ""]);
  return (
    <form
      className="ca-form"
      onSubmit={(e) => {
        e.preventDefault();
        run({ action: "vigie-retain", id, name: n, what: w, hooks: h }, (d) => `Ajouté au labo (${d.format}) : 3 essais les ${d.days.join(", ")}.`);
      }}
    >
      <label className="ca-field">
        <span>Nom du concept</span>
        <input value={n} onChange={(e) => setN(e.target.value)} maxLength={120} />
      </label>
      <label className="ca-field">
        <span>Le principe, dans nos mots (pour les parents d&apos;ici, sans visage)</span>
        <textarea rows={3} value={w} onChange={(e) => setW(e.target.value)} maxLength={1500} />
      </label>
      {h.map((x, i) => (
        <label key={i} className="ca-field">
          <span>Crochet de l&apos;essai {i + 1} (écrit par nous, jamais traduit de l&apos;original)</span>
          <input value={x} onChange={(e) => setH((l) => l.map((y, j) => (j === i ? e.target.value : y)))} maxLength={200} />
        </label>
      ))}
      <div className="sb-row">
        {isAdmin ? (
          <button type="submit" className="sb-btn sb-btn-primary" disabled={busy}>
            Ajouter au labo (3 essais)
          </button>
        ) : (
          <span className="sb-muted">JP ajoute les concepts au labo.</span>
        )}
        <button type="button" className="sb-btn" disabled={busy} onClick={() => run({ action: "vigie-dismiss", id }, () => "Écarté.")}>
          Écarter
        </button>
      </div>
      <Msg msg={msg} />
    </form>
  );
}

/* ── Le recycleur ─────────────────────────────────────────────────────── */

export function RecycleButton({ id, hook }: { id: string; hook: string | null }) {
  const { busy, msg, run } = useAction();
  const [h, setH] = useState(hook ?? "");
  return (
    <div className="ca-form">
      <label className="ca-field">
        <span>Nouveau crochet</span>
        <input value={h} onChange={(e) => setH(e.target.value)} maxLength={200} />
      </label>
      <div className="sb-row">
        <button type="button" className="sb-btn sb-btn-primary" disabled={busy || !h.trim()} onClick={() => run({ action: "recycle", id, hook: h }, () => "Ressortie prévue dans 3 jours : le monteur la refait, puis tu l'approuves.")}>
          <Upload size={15} strokeWidth={1.75} aria-hidden />
          Ressortir
        </button>
      </div>
      <Msg msg={msg} />
    </div>
  );
}

/* ── Les pubs ─────────────────────────────────────────────────────────── */

export function AdPropose({ shootId, title }: { shootId: string | null; title: string }) {
  const { busy, msg, run } = useAction();
  return (
    <div className="sb-row">
      <button type="button" className="sb-btn" disabled={busy} onClick={() => run({ action: "ad-propose", shootId, title }, () => "Pub proposée : à toi d'approuver un montant.")}>
        Proposer une pub
      </button>
      <Msg msg={msg} />
    </div>
  );
}

const toCents = (s: string) => Math.round(Number(s.replace(",", ".")) * 100);

export function AdControls({ id, approvedCents, dailyCents, spentCents, trials, status, isAdmin }: { id: string; approvedCents: number; dailyCents: number; spentCents: number; trials: number; status: string; isAdmin: boolean }) {
  const { busy, msg, run } = useAction();
  const [approved, setApproved] = useState(String(approvedCents / 100));
  const [daily, setDaily] = useState(String(dailyCents / 100));
  const [spent, setSpent] = useState(String(spentCents / 100));
  const [t, setT] = useState(String(trials));
  return (
    <div className="ca-form">
      {isAdmin ? (
        <div className="sb-row">
          <label className="ca-field">
            <span>Montant total approuvé ($)</span>
            <input inputMode="decimal" value={approved} onChange={(e) => setApproved(e.target.value)} />
          </label>
          <label className="ca-field">
            <span>Par jour ($)</span>
            <input inputMode="decimal" value={daily} onChange={(e) => setDaily(e.target.value)} />
          </label>
          <button type="button" className="sb-btn sb-btn-primary" disabled={busy} onClick={() => run({ action: "ad-approve", id, approvedCents: toCents(approved), dailyCents: toCents(daily) }, (d) => (d.warnings?.length ? `Approuvé. À savoir : ${d.warnings.join(" ")}` : "Montant approuvé."))}>
            J&apos;approuve ce montant
          </button>
        </div>
      ) : null}
      <div className="sb-row">
        <label className="ca-field">
          <span>Dépensé jusqu&apos;ici ($, lu dans Meta)</span>
          <input inputMode="decimal" value={spent} onChange={(e) => setSpent(e.target.value)} />
        </label>
        <label className="ca-field">
          <span>Essais réservés venus de la pub</span>
          <input inputMode="numeric" value={t} onChange={(e) => setT(e.target.value)} />
        </label>
        <button type="button" className="sb-btn" disabled={busy} onClick={() => run({ action: "ad-update", id, spentCents: toCents(spent), trials: Number(t) || 0 }, () => "Noté.")}>
          Noter
        </button>
      </div>
      <div className="sb-row">
        {status === "approuve" ? (
          <button type="button" className="sb-btn" disabled={busy} onClick={() => run({ action: "ad-update", id, status: "en_cours" }, () => "Notée comme lancée dans Meta.")}>
            Je l&apos;ai lancée dans Meta
          </button>
        ) : null}
        {status !== "arrete" ? (
          <button type="button" className="sb-btn" disabled={busy} onClick={() => run({ action: "ad-update", id, status: "arrete" }, () => "Arrêtée.")}>
            Arrêtée
          </button>
        ) : null}
      </div>
      <Msg msg={msg} />
    </div>
  );
}
