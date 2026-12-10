"use client";

import { Clapperboard, Download, Film } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { AGENTS, post, putFile } from "@/components/content-agents";
import { BRAND_COLORS } from "@/lib/brand-identity";
import { cropRect, MONTAGE } from "@/lib/before-after";

/** Le studio avant-après : l'avant en haut, l'après en bas, seulement le bas de l'image (pieds et ballon). Le reel est
 *  fabriqué dans le navigateur (canvas + MediaRecorder), sans serveur de montage, puis rangé dans la file de
 *  publication. Les couleurs du reel sont celles de la charte (Nuit et Lavande), pas celles de l'admin. */

const NUIT = BRAND_COLORS.find((c) => c.name === "Nuit")?.hex ?? "#09070E";
const LAVANDE = BRAND_COLORS.find((c) => c.name === "Lavande")?.hex ?? "#B090C8";
const BLANC = BRAND_COLORS.find((c) => c.name === "Blanc")?.hex ?? "#FFFFFF";

export function CycleForm({ start, weeks, gestures }: { start: string; weeks: number; gestures: string[] }) {
  const router = useRouter();
  const [s, setS] = useState(start);
  const [w, setW] = useState(weeks);
  const [g, setG] = useState<string[]>([0, 1, 2].map((i) => gestures[i] ?? ""));
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <form
      className="sb-row"
      style={{ flexWrap: "wrap" }}
      onSubmit={async (e) => {
        e.preventDefault();
        setMsg(null);
        try {
          await post(AGENTS, { action: "cycle", start: s, weeks: w, gestures: g.map((x) => x.trim()) });
          setMsg("Enregistré : chaque vidéo a pris sa semaine, et Will voit les gestes dans ses demandes.");
          router.refresh();
        } catch (err) {
          setMsg(err instanceof Error ? err.message : "Erreur");
        }
      }}
    >
      <label className="ca-field">
        <span>Semaine 0 (lundi)</span>
        <input className="sb-input" type="date" value={s} onChange={(e) => setS(e.target.value)} />
      </label>
      <label className="ca-field">
        <span>Visé en interne (semaines)</span>
        <input className="sb-input" type="number" min={4} max={20} value={w} onChange={(e) => setW(Number(e.target.value))} />
      </label>
      {g.map((x, i) => (
        <label key={i} className="ca-field">
          <span>Geste signature {i + 1}</span>
          <input className="sb-input" value={x} placeholder={i === 2 ? "Le geste « wow », à choisir" : "ex. Two Cones Vertical"} onChange={(e) => setG(g.map((y, j) => (j === i ? e.target.value : y)))} />
        </label>
      ))}
      <button type="submit" className="sb-btn">
        Enregistrer
      </button>
      {msg ? <span className="sb-muted">{msg}</span> : null}
    </form>
  );
}

function pickMime(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  for (const m of ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"]) if (MediaRecorder.isTypeSupported(m)) return m;
  return null;
}

const waitFor = (v: HTMLVideoElement) =>
  new Promise<void>((resolve, reject) => {
    if (v.readyState >= 2) return resolve();
    v.onloadeddata = () => resolve();
    v.onerror = () => reject(new Error("La vidéo ne s'ouvre pas."));
  });

export function MontageStudio(props: { registrationId: string; beforeId: string; afterId: string; weeksApart: number; gesture: string | null; scriptId: string | null; touchesBefore?: number | null; touchesAfter?: number | null }) {
  const router = useRouter();
  const canvas = useRef<HTMLCanvasElement>(null);
  const before = useRef<HTMLVideoElement>(null);
  const after = useRef<HTMLVideoElement>(null);
  const raf = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [src, setSrc] = useState<{ before: string; after: string } | null>(null);
  const [keep, setKeep] = useState(0.5);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "recording" | "sending" | "done">("idle");
  const [msg, setMsg] = useState<string | null>(null);
  const [download, setDownload] = useState<string | null>(null);

  const draw = () => {
    const c = canvas.current?.getContext("2d");
    const b = before.current;
    const a = after.current;
    if (!c || !b || !a) return;
    const half = { w: MONTAGE.width, h: MONTAGE.height / 2 };
    c.fillStyle = NUIT;
    c.fillRect(0, 0, MONTAGE.width, MONTAGE.height);
    [b, a].forEach((v, i) => {
      if (!v.videoWidth) return;
      const r = cropRect({ w: v.videoWidth, h: v.videoHeight }, keep, half);
      c.drawImage(v, r.sx, r.sy, r.sw, r.sh, 0, i * half.h, half.w, half.h);
    });
    c.fillStyle = NUIT;
    c.fillRect(0, half.h - 4, MONTAGE.width, 8);
    const label = (text: string, y: number) => {
      c.font = "700 54px Inter, system-ui, sans-serif";
      const w = c.measureText(text).width + 56;
      c.fillStyle = NUIT;
      c.globalAlpha = 0.82;
      c.beginPath();
      c.roundRect(40, y, w, 84, 18);
      c.fill();
      c.globalAlpha = 1;
      c.fillStyle = BLANC;
      c.fillText(text, 68, y + 60);
    };
    // Le vrai compte des touches en 30 s, seulement s'il a été noté aux deux prises.
    const both = typeof props.touchesBefore === "number" && typeof props.touchesAfter === "number";
    label(`AVANT · SEMAINE 0${both ? ` · ${props.touchesBefore} TOUCHES` : ""}`, 48);
    label(`APRÈS · SEMAINE ${props.weeksApart}${both ? ` · ${props.touchesAfter} TOUCHES` : ""}`, half.h + 48);
    c.fillStyle = LAVANDE;
    c.font = "700 40px Inter, system-ui, sans-serif";
    c.fillText("NEW VALKYRIA", 40, MONTAGE.height - 56);
  };

  const loop = () => {
    draw();
    raf.current = requestAnimationFrame(loop);
  };

  useEffect(() => () => {
    if (raf.current) cancelAnimationFrame(raf.current);
  }, []);
  useEffect(() => {
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keep, state]);

  const openStudio = async () => {
    setOpen(true);
    setState("loading");
    setMsg(null);
    try {
      const d = await post(AGENTS, { action: "montage-sources", registrationId: props.registrationId, beforeId: props.beforeId, afterId: props.afterId });
      setSrc({ before: d.before, after: d.after });
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Erreur");
      setState("idle");
    }
  };

  useEffect(() => {
    if (!src || !before.current || !after.current) return;
    Promise.all([waitFor(before.current), waitFor(after.current)])
      .then(() => {
        setState("ready");
        draw();
      })
      .catch((e) => setMsg(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  const record = async () => {
    const b = before.current;
    const a = after.current;
    const c = canvas.current;
    const mime = pickMime();
    if (!b || !a || !c || !mime) {
      setMsg("Ce navigateur ne peut pas fabriquer de vidéo : ouvre cette page dans Safari ou Chrome à jour.");
      return;
    }
    setState("recording");
    setMsg(null);
    setDownload(null);
    for (const v of [b, a]) {
      v.currentTime = 0;
      v.loop = true;
      v.muted = true;
    }
    await Promise.all([b.play(), a.play()]);
    loop();
    const stream = c.captureStream(30);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const stopped = new Promise<void>((r) => (rec.onstop = () => r()));
    rec.start(500);
    await new Promise((r) => setTimeout(r, MONTAGE.seconds * 1000));
    rec.stop();
    await stopped;
    b.pause();
    a.pause();
    if (raf.current) cancelAnimationFrame(raf.current);
    const isMp4 = mime.startsWith("video/mp4");
    const blob = new Blob(chunks, { type: isMp4 ? "video/mp4" : "video/webm" });
    if (!isMp4) {
      setDownload(URL.createObjectURL(blob));
      setState("ready");
      setMsg("Ce navigateur fait du WebM, pas du MP4 : télécharge le fichier, exporte-le en MP4 dans ton logiciel de montage, puis dépose-le dans la file.");
      return;
    }
    setState("sending");
    try {
      const made = await post(AGENTS, { action: "montage-create", registrationId: props.registrationId, beforeId: props.beforeId, afterId: props.afterId });
      const up = await post(AGENTS, { action: "upload", id: made.id, fileName: "avant-apres.mp4" });
      await putFile(up.signedUrl, new File([blob], "avant-apres.mp4", { type: "video/mp4" }), () => undefined);
      await post(AGENTS, { action: "prepare", id: made.id, videoPath: up.path });
      setState("done");
      setMsg("Reel rangé dans la file de publication : vérifie qu'aucun visage n'apparaît, puis approuve-le.");
      router.refresh();
    } catch (e) {
      setState("ready");
      setMsg(e instanceof Error ? e.message : "Erreur");
    }
  };

  if (!open)
    return (
      <div className="sb-row">
        <button type="button" className="sb-btn sb-btn-primary" onClick={openStudio}>
          <Clapperboard size={15} strokeWidth={1.75} aria-hidden />
          {props.scriptId ? "Refaire le montage" : "Ouvrir le studio"}
        </button>
        {props.scriptId ? (
          <Link className="sb-btn" href="/admin/contenu/agents/scripts#file">
            Voir dans la file
          </Link>
        ) : null}
      </div>
    );

  return (
    <div className="ba-studio">
      <canvas ref={canvas} width={MONTAGE.width} height={MONTAGE.height} className="ba-canvas" aria-label="Aperçu du reel avant-après" />
      <div className="ba-controls">
        <label className="ca-field">
          <span>Cadrage : on garde le bas de l&apos;image ({Math.round(keep * 100)} %). Aucun visage ne doit apparaître.</span>
          <input type="range" min={0.3} max={1} step={0.05} value={keep} onChange={(e) => setKeep(Number(e.target.value))} />
        </label>
        <p className="sb-muted">
          {props.weeksApart} semaines d&apos;écart{props.gesture ? ` · ${props.gesture}` : ""}. Le reel dure {MONTAGE.seconds} secondes ; le crochet et l&apos;appel sont dans la légende.
        </p>
        <div className="sb-row">
          <button type="button" className="sb-btn sb-btn-primary" disabled={state !== "ready"} onClick={record}>
            <Film size={15} strokeWidth={1.75} aria-hidden />
            {state === "recording" ? "Fabrication…" : state === "sending" ? "Envoi…" : "Fabriquer le reel"}
          </button>
          {download ? (
            <a className="sb-btn" href={download} download="avant-apres.webm">
              <Download size={15} strokeWidth={1.75} aria-hidden />
              Télécharger
            </a>
          ) : null}
        </div>
        {msg ? <p className="sb-msg" role="status">{msg}</p> : null}
      </div>
      {src ? (
        <div hidden>
          <video ref={before} src={src.before} crossOrigin="anonymous" muted playsInline preload="auto" />
          <video ref={after} src={src.after} crossOrigin="anonymous" muted playsInline preload="auto" />
        </div>
      ) : null}
    </div>
  );
}
