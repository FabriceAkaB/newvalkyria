"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Check, CloudOff, Loader2, Mic, Square, UploadCloud } from "lucide-react";

import { adminFont } from "@/lib/admin-font";
import { CHUNK_MS, EDUCATOR_ID, EDUCATOR_NAME, durationLabel, type Segment, type SpeakerMark } from "@/lib/group-talk";
import { loadTalks, newClientId, patchTalk, pickMime, pruneOld, saveChunk, saveTalk, syncTalks, type LocalTalk } from "@/lib/group-talk-store";

/** Causerie de groupe sur la borne (JP, 29 nov. 2026) : un bouton pour commencer, un pour finir. L'audio et le texte
 *  restent sur l'iPad (IndexedDB) et partent tout seuls au retour du réseau ; le site en fait le rapport (qui a
 *  proposé quoi, ce qu'on améliore et pourquoi, les suites). L'éducateur peut toucher le prénom de la fille qui parle. */

// Jetons de l'admin, avec la couleur claire par défaut : la borne n'est pas dans l'admin.
const C = {
  surface: "var(--adm-surface, #ffffff)",
  surface2: "var(--adm-surface-2, #f6f6f7)",
  border: "var(--adm-border, #dfdfe4)",
  text: "var(--adm-text, #18161f)",
  text2: "var(--adm-text-2, #55525f)",
  text3: "var(--adm-text-3, #6e6a79)",
  accent: "var(--adm-accent, #6d3fc0)",
  accentSoft: "var(--adm-accent-soft, #f1ebfb)",
  onAccent: "var(--adm-on-accent, #ffffff)",
  good: "var(--adm-good, #15803d)",
  goodSoft: "var(--adm-good-soft, #e8f6ec)",
  warn: "var(--adm-warn, #a16207)",
  warnSoft: "var(--adm-warn-soft, #fdf4e1)",
  bad: "var(--adm-bad, #c62828)",
  badSoft: "var(--adm-bad-soft, #fdecec)"
};
const card = { background: C.surface, borderRadius: 16, padding: "1.1rem 1.2rem", border: `1px solid ${C.border}`, fontFamily: "var(--font-inter), Inter, -apple-system, sans-serif" } as const;

type SpeechRec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  start: () => void;
  stop: () => void;
};
const speechCtor = (): (new () => SpeechRec) | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

const LIVE_PREF = "nv-causerie-texte-direct";

function useOnline() {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("online", cb);
      window.addEventListener("offline", cb);
      return () => {
        window.removeEventListener("online", cb);
        window.removeEventListener("offline", cb);
      };
    },
    () => navigator.onLine,
    () => true
  );
}

interface Recording {
  clientId: string;
  t0: number;
  recorder: MediaRecorder;
  stream: MediaStream;
  writes: Promise<void>;
  segments: Segment[];
  marks: SpeakerMark[];
  speech: SpeechRec | null;
  /** Début de chaque phrase en cours de reconnaissance (index du résultat → ms). */
  starts: Map<number, number>;
  wake: { release: () => Promise<void> } | null;
  stopped: boolean;
}

export function GroupTalkRecorder({ activityId, cle, players, due, prompt }: { activityId: string; cle: string; players: { id: string; name: string }[]; due: boolean; prompt: string }) {
  const endpoint = `/api/borne/${activityId}/causerie`;
  const online = useOnline();
  const [talks, setTalks] = useState<LocalTalk[]>([]);
  const [server, setServer] = useState<Record<string, string>>({});
  const [rec, setRec] = useState<Recording | null>(null);
  const recRef = useRef<Recording | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [speaker, setSpeaker] = useState<string | null>(null);
  const [lines, setLines] = useState<string[]>([]);
  const [interim, setInterim] = useState("");
  const [liveOn, setLiveOn] = useState(true);
  const [liveState, setLiveState] = useState<"off" | "on" | "indisponible">("off");
  const [error, setError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hasSpeech, setHasSpeech] = useState(false);

  const refresh = useCallback(async () => setTalks(await loadTalks(activityId).catch(() => [])), [activityId]);

  const sync = useCallback(async () => {
    if (!navigator.onLine) return;
    try {
      await syncTalks(activityId, { endpoint, cle }, setTalks);
      setSyncError(null);
      const res = await fetch(`${endpoint}?cle=${encodeURIComponent(cle)}`).catch(() => null);
      if (res?.ok) {
        const json = (await res.json()) as { talks: { clientId: string; status: string }[] };
        setServer(Object.fromEntries(json.talks.map((t) => [t.clientId, t.status])));
      }
    } catch (e) {
      setSyncError(e instanceof Error ? e.message : "Envoi interrompu");
    }
  }, [activityId, endpoint, cle]);

  // Au chargement : une causerie restée « en cours » (page rechargée, iPad éteint) s'arrête au dernier morceau gardé.
  useEffect(() => {
    setHasSpeech(Boolean(speechCtor()));
    try {
      setLiveOn(localStorage.getItem(LIVE_PREF) !== "non");
    } catch {}
    (async () => {
      try {
        await navigator.storage?.persist?.();
      } catch {}
      for (const t of await loadTalks(activityId).catch(() => [])) {
        if (!t.endedAt && recRef.current?.clientId !== t.clientId) {
          const last = t.updatedAt || Date.now();
          await patchTalk(t.clientId, { endedAt: new Date(last).toISOString(), durationSeconds: Math.max(0, Math.round((last - Date.parse(t.startedAt)) / 1000)), interrupted: true });
        }
      }
      await pruneOld().catch(() => {});
      await refresh();
      await sync();
    })();
  }, [activityId, refresh, sync]);

  // Réseau revenu, ou toutes les 20 s : on renvoie ce qui reste.
  useEffect(() => {
    const kick = () => void sync();
    window.addEventListener("online", kick);
    const timer = window.setInterval(kick, 20_000);
    return () => {
      window.removeEventListener("online", kick);
      window.clearInterval(timer);
    };
  }, [sync]);

  useEffect(() => {
    if (!rec) return;
    const timer = window.setInterval(() => setElapsed(Math.round((Date.now() - rec.t0) / 1000)), 500);
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("beforeunload", warn);
    };
  }, [rec]);

  const startSpeech = (r: Recording) => {
    const Ctor = speechCtor();
    if (!Ctor) {
      setLiveState("indisponible");
      return;
    }
    const s = new Ctor();
    s.lang = "fr-CA";
    s.continuous = true;
    s.interimResults = true;
    s.onresult = (e) => {
      let pending = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        const text = res[0].transcript.trim();
        if (!r.starts.has(i)) r.starts.set(i, Date.now() - r.t0);
        if (res.isFinal) {
          if (text) {
            r.segments.push({ t: r.starts.get(i) ?? Date.now() - r.t0, text });
            setLines((prev) => [...prev.slice(-7), text]);
          }
          r.starts.delete(i);
        } else pending += `${text} `;
      }
      setInterim(pending.trim());
      setLiveState("on");
    };
    let fatal = false;
    s.onerror = (e) => {
      if (["not-allowed", "service-not-allowed", "audio-capture", "language-not-supported"].includes(String(e?.error))) fatal = true;
      setLiveState(navigator.onLine && !fatal ? "on" : "indisponible");
    };
    // Safari arrête la reconnaissance après un silence : on la relance tant que la causerie dure.
    s.onend = () => {
      r.starts.clear();
      if (r.stopped || fatal) return;
      window.setTimeout(() => {
        if (r.stopped) return;
        try {
          s.start();
        } catch {}
      }, navigator.onLine ? 300 : 3000);
    };
    try {
      s.start();
      r.speech = s;
      setLiveState("on");
    } catch {
      setLiveState("indisponible");
    }
  };

  const start = async () => {
    setError(null);
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Cet appareil ne sait pas enregistrer l'audio. Ouvre la borne dans Safari (iPad) ou Chrome.");
      return;
    }
    setBusy(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const mimeType = pickMime();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 32000 } : { audioBitsPerSecond: 32000 });
      const clientId = newClientId();
      const t0 = Date.now();
      await saveTalk({
        clientId,
        activityId,
        startedAt: new Date(t0).toISOString(),
        mimeType: recorder.mimeType || mimeType || "audio/webm",
        chunks: 0,
        endedAt: null,
        durationSeconds: 0,
        segments: [],
        marks: [],
        metaSent: false,
        sentSeqs: [],
        finished: false,
        interrupted: false,
        updatedAt: t0
      });
      const r: Recording = { clientId, t0, recorder, stream, writes: Promise.resolve(), segments: [], marks: [], speech: null, starts: new Map(), wake: null, stopped: false };
      // Chaque morceau de 5 s est écrit sur l'iPad tout de suite, dans l'ordre, avec le texte et les « Qui parle ? ».
      recorder.ondataavailable = (e) => {
        if (!e.data?.size) return;
        const blob = e.data;
        r.writes = r.writes.then(async () => {
          const cur = (await loadTalks(activityId)).find((t) => t.clientId === clientId);
          const seq = cur?.chunks ?? 0;
          await saveChunk(clientId, seq, blob);
          await patchTalk(clientId, { chunks: seq + 1, segments: [...r.segments], marks: [...r.marks], durationSeconds: Math.round((Date.now() - t0) / 1000) });
          if (!r.stopped) void sync();
        }).catch((err) => setError(`La tablette n'a pas pu garder un morceau : ${err instanceof Error ? err.message : err}`));
      };
      recorder.start(CHUNK_MS);
      try {
        r.wake = (await (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen")) ?? null;
      } catch {}
      if (liveOn) startSpeech(r);
      recRef.current = r;
      setRec(r);
      setElapsed(0);
      setLines([]);
      setInterim("");
      setSpeaker(null);
      await refresh();
    } catch (e) {
      setError(e instanceof Error && /denied|not allowed|permission/i.test(e.message) ? "Le micro est refusé : autorise le micro pour ce site dans Réglages › Safari, puis réessaie." : `Impossible de commencer : ${e instanceof Error ? e.message : e}`);
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    const r = recRef.current;
    if (!r) return;
    setBusy(true);
    r.stopped = true;
    try {
      r.speech?.stop();
    } catch {}
    await new Promise<void>((resolve) => {
      r.recorder.addEventListener("stop", () => resolve(), { once: true });
      try {
        r.recorder.stop();
      } catch {
        resolve();
      }
    });
    r.stream.getTracks().forEach((t) => t.stop());
    await r.writes;
    if (interim) r.segments.push({ t: Date.now() - r.t0, text: interim });
    await patchTalk(r.clientId, { endedAt: new Date().toISOString(), durationSeconds: Math.round((Date.now() - r.t0) / 1000), segments: [...r.segments], marks: [...r.marks] });
    await r.wake?.release().catch(() => {});
    recRef.current = null;
    setRec(null);
    setInterim("");
    setLiveState("off");
    setBusy(false);
    await refresh();
    void sync();
  };

  const mark = (id: string) => {
    const r = recRef.current;
    if (!r) return;
    r.marks.push({ t: Date.now() - r.t0, id });
    setSpeaker(id);
  };

  const toggleLive = () => {
    const next = !liveOn;
    setLiveOn(next);
    try {
      localStorage.setItem(LIVE_PREF, next ? "oui" : "non");
    } catch {}
  };

  const chip = (id: string, label: string) => (
    <button
      key={id}
      type="button"
      onClick={() => mark(id)}
      aria-pressed={speaker === id}
      style={{
        minHeight: 52,
        padding: "0 12px",
        borderRadius: 12,
        border: `1px solid ${speaker === id ? C.accent : C.border}`,
        background: speaker === id ? C.accent : C.surface,
        color: speaker === id ? C.onAccent : C.text,
        fontSize: "1rem",
        fontWeight: 600,
        cursor: "pointer"
      }}
    >
      {label}
    </button>
  );

  const banner = (t: LocalTalk) => {
    const st = server[t.clientId];
    const when = new Date(t.startedAt).toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" });
    const sent = t.sentSeqs.length;
    let tone: "warn" | "info" | "good" = "warn";
    let text: string;
    let Icon = CloudOff;
    if (!t.endedAt) {
      tone = "info";
      Icon = Mic;
      text = `En cours · ${sent} morceau${sent > 1 ? "x" : ""} déjà envoyé${sent > 1 ? "s" : ""}`;
    } else if (t.finished) {
      tone = "good";
      Icon = Check;
      text = st === "pret" ? "Envoyé · rapport prêt dans l'admin (Coaching › Causeries)" : "Envoyé · le rapport se prépare (Coaching › Causeries)";
    } else if (!online) {
      text = "Enregistré sur la tablette, sera envoyé au retour du réseau";
    } else {
      tone = "info";
      Icon = UploadCloud;
      text = `Envoi en cours · ${sent} sur ${t.chunks} morceaux`;
    }
    const bg = tone === "good" ? C.goodSoft : tone === "warn" ? C.warnSoft : C.accentSoft;
    const fg = tone === "good" ? C.good : tone === "warn" ? C.warn : C.accent;
    return (
      <div key={t.clientId} role="status" style={{ display: "flex", gap: 10, alignItems: "center", padding: "10px 12px", borderRadius: 12, background: bg, color: fg }}>
        <Icon size={18} aria-hidden style={{ flexShrink: 0 }} />
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: 0, fontWeight: 600 }}>{text}</p>
          <p style={{ margin: "2px 0 0", fontSize: "0.85rem", color: C.text2 }}>
            Causerie de {when} · {durationLabel(t.durationSeconds)}
            {t.interrupted ? " · arrêtée quand la page s'est fermée, gardée jusqu'au dernier morceau" : ""}
          </p>
        </div>
      </div>
    );
  };

  const shown = talks;

  return (
    <div className={adminFont.variable} style={{ display: "grid", gap: 12, color: C.text, fontFamily: "var(--font-inter), Inter, -apple-system, sans-serif" }}>
      <section style={card} aria-label="Causerie de groupe">
        <p style={{ margin: 0, fontSize: "0.8rem", fontWeight: 600, color: C.accent }}>{due ? "Causerie prévue aujourd'hui · à la fin de la pratique" : "À la fin de la pratique"}</p>
        <h2 style={{ margin: "4px 0 0", fontSize: "1.4rem", fontWeight: 700, fontFamily: "inherit", letterSpacing: "normal", textTransform: "none" }}>Causerie de groupe</h2>
        <p style={{ margin: "6px 0 0", color: C.text2 }}>{prompt}</p>
        <p style={{ margin: "6px 0 0", color: C.text3, fontSize: "0.9rem" }}>
          La tablette enregistre la discussion, même sans réseau. Touche le prénom de la fille qui parle : le rapport dira qui a proposé quoi. L&apos;audio est effacé dès que le rapport est fait.
        </p>

        {!rec ? (
          <button
            type="button"
            onClick={start}
            disabled={busy}
            style={{ marginTop: 14, width: "100%", minHeight: 64, borderRadius: 14, border: "none", background: C.accent, color: C.onAccent, fontSize: "1.2rem", fontWeight: 700, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 10, cursor: "pointer", opacity: busy ? 0.6 : 1 }}
          >
            {busy ? <Loader2 size={22} aria-hidden /> : <Mic size={22} aria-hidden />}
            Commencer la causerie
          </button>
        ) : (
          <div style={{ marginTop: 14, display: "grid", gap: 12 }}>
            {/* Toujours visible en haut, même avec 40 filles dans « Qui parle ? ». */}
            <div style={{ position: "sticky", top: 8, zIndex: 2, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: 10, borderRadius: 14, background: C.badSoft, color: C.bad, boxShadow: "0 4px 14px rgba(24, 22, 31, 0.12)" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 700, flex: "1 1 auto" }}>
                <span aria-hidden style={{ width: 12, height: 12, borderRadius: 999, background: C.bad }} />
                Enregistrement · <span style={{ fontVariantNumeric: "tabular-nums" }}>{durationLabel(elapsed)}</span>
              </span>
              <button
                type="button"
                onClick={finish}
                disabled={busy}
                style={{ minHeight: 56, padding: "0 22px", borderRadius: 12, border: "none", background: C.text, color: C.surface, fontSize: "1.1rem", fontWeight: 700, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, cursor: "pointer", opacity: busy ? 0.6 : 1, flex: "1 1 220px" }}
              >
                <Square size={18} aria-hidden />
                Finir la causerie
              </button>
            </div>
            {liveState !== "off" ? (
              <div style={{ padding: "10px 12px", borderRadius: 12, background: C.surface2, minHeight: 56 }}>
                <p style={{ margin: 0, fontSize: "0.8rem", color: C.text3 }}>
                  {liveState === "indisponible" ? "Texte en direct indisponible ici (souvent sans réseau) : l'audio est gardé, il sera transcrit." : "Texte en direct (secours)"}
                </p>
                {lines.slice(-3).map((l, i) => (
                  <p key={i} style={{ margin: "4px 0 0", color: C.text }}>{l}</p>
                ))}
                {interim ? <p style={{ margin: "4px 0 0", color: C.text3 }}>{interim}</p> : null}
              </div>
            ) : null}
            <div>
              <p style={{ margin: "0 0 8px", fontWeight: 600 }}>Qui parle ? <span style={{ fontWeight: 400, color: C.text3 }}>Touche la personne quand elle commence à parler.</span></p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(118px, 1fr))", gap: 8 }}>
                {chip(EDUCATOR_ID, EDUCATOR_NAME)}
                {players.map((p) => chip(p.id, p.name))}
              </div>
            </div>
          </div>
        )}

        {!rec && hasSpeech ? (
          <label style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 8, color: C.text2, fontSize: "0.9rem" }}>
            <input type="checkbox" checked={liveOn} onChange={toggleLive} style={{ width: 20, height: 20 }} />
            Garder aussi le texte en direct (secours, si l&apos;iPad le permet)
          </label>
        ) : null}
        {error ? <p role="alert" style={{ margin: "10px 0 0", padding: "8px 12px", borderRadius: 10, background: C.badSoft, color: C.bad }}>{error}</p> : null}
      </section>

      {shown.length ? (
        <section style={{ ...card, display: "grid", gap: 8 }} aria-label="Causeries de cette pratique">
          <p style={{ margin: 0, fontWeight: 600 }}>Causeries de cette pratique</p>
          {[...shown].reverse().map(banner)}
          {syncError && online ? <p style={{ margin: 0, fontSize: "0.85rem", color: C.text3 }}>Envoi interrompu ({syncError}) : nouvel essai tout seul dans 20 secondes.</p> : null}
        </section>
      ) : null}
    </div>
  );
}
