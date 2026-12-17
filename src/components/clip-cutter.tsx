"use client";

import { Check, FolderOpen, Pause, Play, Rewind, Scissors, FastForward } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { uploadOne } from "@/components/progress-video-requests";
import { CLIP, CLIP_FORMATS, clipNote, clipRange, fmtTime, followRect, guessFilmedOn, pointInVideo, smoothToward, sourceProblem, type ClipFormat, type Point } from "@/lib/clip-cutter";

/** Extraits des vidéos 360 (JP, 16 déc. 2026). La vidéo de groupe s'ouvre depuis l'ordinateur ou le téléphone et n'est
 *  jamais envoyée : on choisit la fille dans la liste, on touche la fille dans l'image, on la suit du doigt pendant
 *  l'enregistrement, et seul l'extrait recadré (quelques Mo) monte dans sa fiche vidéo. Aucune reconnaissance faciale. */

export interface CutterGirl { registrationId: string; name: string; group: string; photoUrl: string | null }

function pickMime(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  for (const m of ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"]) if (MediaRecorder.isTypeSupported(m)) return m;
  return null;
}

const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 40) || "extrait";

const seekTo = (v: HTMLVideoElement, t: number) =>
  new Promise<void>((resolve) => {
    const done = () => {
      v.removeEventListener("seeked", done);
      resolve();
    };
    v.addEventListener("seeked", done);
    v.currentTime = t;
  });

interface Done { name: string; gesture: string; seconds: number }

export function ClipCutter({ endpoint, girls, gestures, today }: { endpoint: string; girls: CutterGirl[]; gestures: string[]; today: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const center = useRef<Point>({ x: 0.5, y: 0.6 });
  const target = useRef<Point>({ x: 0.5, y: 0.6 });
  const dragging = useRef(false);
  const raf = useRef<number | null>(null);

  const [file, setFile] = useState<{ url: string; name: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [size, setSize] = useState(0.45);
  const [format, setFormat] = useState<ClipFormat>("vertical");
  const [start, setStart] = useState<number | null>(null);
  const [end, setEnd] = useState<number | null>(null);
  const [girlId, setGirlId] = useState("");
  const [gesture, setGesture] = useState(gestures[0] || "Ball mastery");
  const [touches, setTouches] = useState("");
  const [filmedOn, setFilmedOn] = useState(today);
  const [state, setState] = useState<"idle" | "recording" | "sending">("idle");
  const [progress, setProgress] = useState(0);
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [done, setDone] = useState<Done[]>([]);

  const out = CLIP_FORMATS[format];
  const sizeRef = useRef(size);
  const outRef = useRef(out);
  sizeRef.current = size;
  outRef.current = out;
  const groups = useMemo(() => [...new Set(girls.map((g) => g.group))].sort().reverse(), [girls]);
  const girl = girls.find((g) => g.registrationId === girlId) ?? null;

  // Chaque image : le cadre avance vers le doigt, l'aperçu recadré se dessine, le rectangle suit sur la vidéo.
  useEffect(() => {
    if (!file) return;
    const loop = () => {
      const v = video.current;
      const c = canvas.current;
      if (v && c && v.videoWidth) {
        center.current = smoothToward(center.current, target.current, 0.18);
        const src = { w: v.videoWidth, h: v.videoHeight };
        const o = outRef.current;
        const r = followRect(src, center.current, sizeRef.current, { w: o.width, h: o.height });
        if (c.width !== o.width) c.width = o.width;
        if (c.height !== o.height) c.height = o.height;
        c.getContext("2d")?.drawImage(v, r.sx, r.sy, r.sw, r.sh, 0, 0, o.width, o.height);
        const f = frame.current;
        if (f) {
          f.style.left = `${(r.sx / src.w) * 100}%`;
          f.style.top = `${(r.sy / src.h) * 100}%`;
          f.style.width = `${(r.sw / src.w) * 100}%`;
          f.style.height = `${(r.sh / src.h) * 100}%`;
        }
      }
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [file]);

  useEffect(() => () => {
    if (file) URL.revokeObjectURL(file.url);
  }, [file]);

  const open = (f: File | undefined) => {
    if (!f) return;
    const p = sourceProblem(f.name, f.type);
    setProblem(p);
    if (p) return;
    setFile({ url: URL.createObjectURL(f), name: f.name });
    setFilmedOn(guessFilmedOn(f.lastModified, today));
    setStart(null);
    setEnd(null);
    setDims(null);
    setMsg(null);
  };

  const aim = (e: React.PointerEvent<HTMLDivElement>, snap: boolean) => {
    const v = video.current;
    if (!v?.videoWidth) return;
    const box = e.currentTarget.getBoundingClientRect();
    const p = pointInVideo({ x: e.clientX - box.left, y: e.clientY - box.top }, { w: box.width, h: box.height }, { w: v.videoWidth, h: v.videoHeight });
    if (!p) return;
    target.current = p;
    if (snap) center.current = p;
  };

  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) void v.play();
    else v.pause();
  };
  const jump = (d: number) => {
    const v = video.current;
    if (v) v.currentTime = Math.min(Math.max(0, v.currentTime + d), duration || v.currentTime + d);
  };

  const range = clipRange(start, end, duration);
  const ready = !!file && !!girl && gesture.trim().length > 0 && !("error" in range) && state === "idle";

  const cut = async () => {
    const v = video.current;
    const c = canvas.current;
    if (!v || !c || !girl || "error" in range) return;
    const mime = pickMime();
    if (!mime || typeof c.captureStream !== "function") {
      setMsg({ tone: "bad", text: "Ce navigateur ne peut pas fabriquer l'extrait : ouvre la page dans Chrome ou Safari à jour." });
      return;
    }
    setMsg(null);
    setState("recording");
    v.pause();
    v.muted = true;
    await seekTo(v, range.start);
    const stream = c.captureStream(CLIP.fps);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: out.bitrate });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const stopped = new Promise<void>((r) => (rec.onstop = () => r()));
    rec.start(500);
    await v.play();
    await new Promise<void>((resolve) => {
      const id = window.setInterval(() => {
        if (v.currentTime >= range.end || v.ended || v.paused) {
          window.clearInterval(id);
          resolve();
        }
      }, 40);
    });
    v.pause();
    rec.stop();
    await stopped;
    stream.getTracks().forEach((t) => t.stop());
    const isMp4 = mime.startsWith("video/mp4");
    const ext = isMp4 ? "mp4" : "webm";
    const clip = new File(chunks, `${slug(girl.name)}-${slug(gesture)}-${filmedOn}.${ext}`, { type: isMp4 ? "video/mp4" : "video/webm" });
    setState("sending");
    setProgress(0);
    try {
      const n = touches.trim() === "" ? null : Number(touches);
      await uploadOne(endpoint, girl.registrationId, clip, { checkpoint: null, title: gesture.trim(), gesture: gesture.trim(), filmedOn, note: clipNote(file?.name ?? "", range.start, range.end), touches: Number.isFinite(n) ? n : null }, setProgress, () => setProgress(0));
      setDone((d) => [{ name: girl.name, gesture: gesture.trim(), seconds: Math.round(range.end - range.start) }, ...d]);
      setMsg({ tone: "good", text: `Extrait rangé dans la fiche de ${girl.name} (à l'interne : la famille ne le voit pas tant qu'on n'en fait pas une vidéo d'étape).` });
      setStart(null);
      setEnd(null);
      setTouches("");
    } catch (e) {
      setMsg({ tone: "bad", text: e instanceof Error ? e.message : "Envoi impossible." });
    }
    setState("idle");
  };

  const label = (t: string) => <span style={{ fontSize: "0.8rem", color: "var(--adm-text-2)" }}>{t}</span>;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <section className="mda-card" style={{ display: "grid", gap: 10 }}>
        <h2 className="mda-h2">1. Ouvre la vidéo de groupe</h2>
        <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--adm-text-2)" }}>
          L&apos;export « à plat » (MP4) d&apos;Insta360 Studio ou de l&apos;app. Elle reste sur ton appareil : rien n&apos;est envoyé avant que tu coupes un extrait.
        </p>
        <label className="admin-btn-primary" style={{ display: "inline-flex", alignItems: "center", gap: 6, justifySelf: "start", minHeight: 44, cursor: "pointer" }}>
          <FolderOpen size={16} strokeWidth={1.75} aria-hidden /> {file ? "Ouvrir une autre vidéo" : "Ouvrir la vidéo"}
          <input type="file" accept="video/*,.insv,.lrv" hidden onChange={(e) => { open(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {file ? <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--adm-text-3)" }}>{file.name}{duration ? ` · ${fmtTime(duration)}` : ""}</p> : null}
        {problem ? <p role="alert" style={{ margin: 0, color: "var(--adm-bad)", fontSize: "0.88rem" }}>{problem}</p> : null}
      </section>

      {file && (
        <section className="mda-card" style={{ display: "grid", gap: 12 }}>
          <h2 className="mda-h2">2. Touche la fille, coupe le début et la fin</h2>
          <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--adm-text-2)" }}>
            Touche (ou clique) la fille dans l&apos;image : le cadre se place sur elle. Pendant l&apos;enregistrement, garde le doigt sur elle et suis-la ; le cadre la suit en douceur.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-start" }}>
            <div
              style={{ position: "relative", flex: "3 1 320px", minWidth: 0, aspectRatio: dims ? `${dims.w} / ${dims.h}` : "2 / 1", background: "var(--adm-surface-3)", borderRadius: 10, overflow: "hidden", touchAction: "none", cursor: "crosshair" }}
              onPointerDown={(e) => {
                dragging.current = true;
                e.currentTarget.setPointerCapture(e.pointerId);
                aim(e, state === "idle");
              }}
              onPointerMove={(e) => dragging.current && aim(e, state === "idle")}
              onPointerUp={() => (dragging.current = false)}
              onPointerCancel={() => (dragging.current = false)}
            >
              <video
                ref={video}
                src={file.url}
                playsInline
                muted
                preload="auto"
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }}
                onLoadedMetadata={(e) => {
                  setDims({ w: e.currentTarget.videoWidth, h: e.currentTarget.videoHeight });
                  setDuration(e.currentTarget.duration || 0);
                }}
                onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
              />
              <div ref={frame} aria-hidden style={{ position: "absolute", border: "2px solid var(--adm-accent)", borderRadius: 6, boxShadow: "0 0 0 9999px color-mix(in srgb, var(--adm-text) 35%, transparent)", pointerEvents: "none" }} />
            </div>
            <div style={{ display: "grid", gap: 6, justifyItems: "center", flex: format === "vertical" ? "0 0 180px" : "1 1 240px" }}>
              {label("Ce qui sera gardé")}
              <canvas ref={canvas} width={out.width} height={out.height} style={{ width: format === "vertical" ? 180 : "100%", maxWidth: "100%", aspectRatio: `${out.width} / ${out.height}`, borderRadius: 10, background: "var(--adm-surface-3)" }} />
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <button type="button" className="admin-btn-ghost" onClick={() => jump(-5)} disabled={state !== "idle"} aria-label="Reculer de 5 secondes" style={{ minHeight: 40, display: "inline-flex", alignItems: "center", gap: 4 }}><Rewind size={16} strokeWidth={1.75} aria-hidden /> 5 s</button>
            <button type="button" className="admin-btn-ghost" onClick={toggle} disabled={state !== "idle"} style={{ minHeight: 40, display: "inline-flex", alignItems: "center", gap: 4 }}>{playing ? <><Pause size={16} strokeWidth={1.75} aria-hidden /> Pause</> : <><Play size={16} strokeWidth={1.75} aria-hidden /> Lecture</>}</button>
            <button type="button" className="admin-btn-ghost" onClick={() => jump(5)} disabled={state !== "idle"} aria-label="Avancer de 5 secondes" style={{ minHeight: 40, display: "inline-flex", alignItems: "center", gap: 4 }}>5 s <FastForward size={16} strokeWidth={1.75} aria-hidden /></button>
            <span style={{ fontVariantNumeric: "tabular-nums", fontSize: "0.9rem", color: "var(--adm-text-2)" }}>{fmtTime(time)} / {fmtTime(duration)}</span>
          </div>
          <input type="range" min={0} max={duration || 0} step={0.1} value={time} disabled={state !== "idle"} aria-label="Moment de la vidéo" onChange={(e) => { const v = video.current; if (v) v.currentTime = Number(e.target.value); }} style={{ width: "100%" }} />

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
            <button type="button" className="admin-btn-ghost" disabled={state !== "idle"} onClick={() => setStart(time)} style={{ minHeight: 40 }}>Début ici{start !== null ? ` (${fmtTime(start)})` : ""}</button>
            <button type="button" className="admin-btn-ghost" disabled={state !== "idle"} onClick={() => setEnd(time)} style={{ minHeight: 40 }}>Fin ici{end !== null ? ` (${fmtTime(end)})` : ""}</button>
            <label style={{ display: "grid", gap: 4, flex: "1 1 160px" }}>
              {label("Taille du cadre (plus petit = plus près)")}
              <input type="range" min={0.15} max={1} step={0.05} value={size} onChange={(e) => setSize(Number(e.target.value))} />
            </label>
            <label style={{ display: "grid", gap: 4 }}>
              {label("Format")}
              <select className="admin-input" value={format} disabled={state !== "idle"} onChange={(e) => setFormat(e.target.value as ClipFormat)}>
                {Object.values(CLIP_FORMATS).map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
              </select>
            </label>
          </div>
          {start !== null && end !== null && "error" in range ? <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--adm-warn)" }}>{range.error}</p> : null}
        </section>
      )}

      {file && (
        <section className="mda-card" style={{ display: "grid", gap: 12 }}>
          <h2 className="mda-h2">3. La fille et le geste</h2>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
            <label style={{ display: "grid", gap: 4, flex: "1 1 220px", minWidth: 0 }}>
              {label("Joueuse (choisie par toi, jamais devinée)")}
              <select className="admin-input" style={{ width: "100%" }} value={girlId} onChange={(e) => setGirlId(e.target.value)}>
                <option value="">Choisir la fille…</option>
                {groups.map((g) => (
                  <optgroup key={g} label={`Nées en ${g}`}>
                    {girls.filter((x) => x.group === g).map((x) => <option key={x.registrationId} value={x.registrationId}>{x.name}</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
            {girl ? (
              <span style={{ width: 44, height: 44, borderRadius: 999, overflow: "hidden", display: "grid", placeItems: "center", background: "var(--adm-accent-soft)", color: "var(--adm-accent)", fontWeight: 700 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {girl.photoUrl ? <img src={girl.photoUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : girl.name.charAt(0)}
              </span>
            ) : null}
            <label style={{ display: "grid", gap: 4, flex: "1 1 180px", minWidth: 0 }}>
              {label("Geste")}
              <input className="admin-input" style={{ width: "100%" }} list="extraits-gestes" value={gesture} onChange={(e) => setGesture(e.target.value)} placeholder="ex. Two Cones Vertical" />
              <datalist id="extraits-gestes">{[...gestures, "Ball mastery", "Dribble 1 contre 1", "Conduite de balle"].filter(Boolean).map((g) => <option key={g} value={g} />)}</datalist>
            </label>
            <label style={{ display: "grid", gap: 4 }}>
              {label("Touches en 30 s (facultatif)")}
              <input className="admin-input" type="number" inputMode="numeric" min={0} max={300} style={{ width: 110 }} value={touches} onChange={(e) => setTouches(e.target.value)} />
            </label>
            <label style={{ display: "grid", gap: 4 }}>
              {label("Filmée le")}
              <input className="admin-input" type="date" max={today} value={filmedOn} onChange={(e) => setFilmedOn(e.target.value || today)} />
            </label>
          </div>
          <button type="button" className="admin-btn-primary" disabled={!ready} onClick={() => void cut()} style={{ justifySelf: "start", minHeight: 44, display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Scissors size={16} strokeWidth={1.75} aria-hidden />
            {state === "recording" ? "Enregistrement… suis la fille du doigt" : state === "sending" ? `Envoi ${Math.round(progress * 100)} %` : "Couper et ranger dans sa fiche"}
          </button>
          <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--adm-text-3)" }}>L&apos;extrait s&apos;enregistre en temps réel (20 s d&apos;extrait = 20 s d&apos;attente) : garde cette page à l&apos;écran jusqu&apos;à la fin.</p>
          {!girl && file ? <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--adm-text-3)" }}>Choisis la fille, le début et la fin pour couper l&apos;extrait.</p> : null}
          {msg ? <p role="status" style={{ margin: 0, fontSize: "0.88rem", color: msg.tone === "good" ? "var(--adm-good)" : "var(--adm-bad)" }}>{msg.text}</p> : null}
          {done.length > 0 && (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 4, fontSize: "0.85rem", color: "var(--adm-text-2)" }}>
              {done.map((d, i) => <li key={i} style={{ display: "flex", gap: 6, alignItems: "center" }}><Check size={14} strokeWidth={2} aria-hidden style={{ color: "var(--adm-good)" }} /> {d.name} · {d.gesture} · {d.seconds} s</li>)}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
