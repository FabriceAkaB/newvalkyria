"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Mic, MicOff } from "lucide-react";

import { countWords, missingForEvaluation, NOTE_MIN_WORDS, QUICK_CRITERIA } from "@/lib/coach-report";
import type { PlayerEvaluation, RosterPlayer } from "@/lib/coach-portal-repo";

/** Rapport plus simple et plus fluide (JP, 27 nov. 2026) : au lieu d'ouvrir chaque fille une à une, l'éducateur note
 *  tout le groupe d'un coup, un critère à la fois (Ball mastery, Prestation, Attitude, puis chaque geste du jour),
 *  puis dicte la note de chaque fille au micro. Rien à enregistrer à la main : chaque fille part au serveur dès qu'elle
 *  est complète, et le brouillon reste sur l'appareil en attendant. Mêmes règles que l'évaluation fille par fille
 *  (api/coach/evaluations : 3 notes de 1 à 5, gestes de 1 à 10, note de 25 mots, pas de copier-coller). */

type SpeechCtor = new () => {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};

const speechCtor = (): SpeechCtor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/** Bouton micro : parle, le texte s'ajoute à la note (français du Québec). Caché si le navigateur ne sait pas faire. */
export function DictateButton({ onText, label = "Dicter" }: { onText: (text: string) => void; label?: string }) {
  const [supported, setSupported] = useState(false);
  const [on, setOn] = useState(false);
  const rec = useRef<InstanceType<SpeechCtor> | null>(null);
  useEffect(() => setSupported(Boolean(speechCtor())), []);
  useEffect(() => () => rec.current?.stop(), []);
  if (!supported) return null;
  const toggle = () => {
    if (on) {
      rec.current?.stop();
      return;
    }
    const Ctor = speechCtor();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = "fr-CA";
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      // Seulement les nouveaux morceaux de phrase (le micro reste ouvert tant qu'on parle).
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript.trim();
        if (t) onText(t);
      }
    };
    r.onend = () => setOn(false);
    r.onerror = () => setOn(false);
    rec.current = r;
    r.start();
    setOn(true);
  };
  return (
    <button type="button" className="coach-secondary" onClick={toggle} aria-pressed={on} style={{ display: "inline-flex", alignItems: "center", gap: 6, minHeight: 40, marginTop: 0, color: on ? "var(--adm-bad)" : undefined }}>
      {on ? <MicOff size={16} aria-hidden /> : <Mic size={16} aria-hidden />}
      {on ? "Arrêter" : label}
    </button>
  );
}

const joinText = (prev: string, add: string) => {
  const p = prev.trimEnd();
  const a = add.charAt(0).toUpperCase() + add.slice(1);
  return p ? `${p}${/[.!?]$/.test(p) ? "" : "."} ${a}` : a;
};

interface Draft {
  ratings: Record<string, number>;
  scores: Record<string, number>;
  note: string;
}

type Status = "draft" | "saving" | "saved" | "error";

export function CoachGroupEvaluation({
  activityId,
  activityDate,
  players,
  mine,
  gestureChoices,
  bmSkipped,
  onSaved
}: {
  activityId: string;
  activityDate: string;
  players: RosterPlayer[];
  mine: Record<string, PlayerEvaluation>;
  gestureChoices: string[];
  bmSkipped: boolean;
  onSaved: (ev: PlayerEvaluation) => void;
}) {
  const storeKey = `nv-eval-groupe-${activityId}`;
  const fromMine = (id: string): Draft => ({ ratings: { ...(mine[id]?.ratings ?? {}) }, scores: { ...(mine[id]?.gesture_scores ?? {}) }, note: mine[id]?.comment ?? "" });
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => Object.fromEntries(players.map((p) => [p.registrationId, fromMine(p.registrationId)])));
  const [status, setStatus] = useState<Record<string, Status>>(() => Object.fromEntries(players.map((p) => [p.registrationId, mine[p.registrationId] ? "saved" : "draft"])));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const savedSig = useRef<Record<string, string>>({});
  // Ce qui est à l'écran, lu par les envois : toujours la dernière version, jamais celle d'il y a deux secondes.
  const draftsRef = useRef(drafts);
  // Filles modifiées ici et pas encore confirmées par le serveur (gardées sur l'appareil, rechargement compris).
  const dirty = useRef(new Set<string>());
  const sending = useRef(new Set<string>());
  // Envois manqués par le réseau : repartent seuls au retour du réseau et toutes les 10 secondes.
  const toRetry = useRef(new Set<string>());

  const draftOf = (id: string): Draft => draftsRef.current[id] ?? fromMine(id);
  const missing = (d: Draft) => missingForEvaluation(d, bmSkipped ? [] : gestureChoices);
  const complete = (d: Draft) => missing(d).labels.length === 0;
  const signature = (d: Draft) => JSON.stringify([QUICK_CRITERIA.map((c) => d.ratings[c]), Object.entries(d.scores).sort(), d.note]);

  const persist = () => {
    try {
      localStorage.setItem(storeKey, JSON.stringify(draftsRef.current));
      localStorage.setItem(`${storeKey}-en-attente`, JSON.stringify([...dirty.current]));
    } catch {
      /* stockage indisponible */
    }
  };
  const put = (id: string, d: Draft) => {
    draftsRef.current = { ...draftsRef.current, [id]: d };
    setDrafts(draftsRef.current);
  };

  const save = async (id: string) => {
    const d = draftOf(id);
    if (!complete(d)) return;
    // Un seul envoi à la fois par fille : la version plus récente part juste après (elle ne peut pas être écrasée par l'ancienne).
    if (sending.current.has(id)) return;
    const sig = signature(d);
    if (savedSig.current[id] === sig) {
      dirty.current.delete(id);
      persist();
      setStatus((s) => ({ ...s, [id]: "saved" }));
      return;
    }
    sending.current.add(id);
    toRetry.current.delete(id);
    setStatus((s) => ({ ...s, [id]: "saving" }));
    const res = await fetch("/api/coach/evaluations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ activityId, registrationId: id, ratings: d.ratings, comment: d.note, gestureScores: bmSkipped ? {} : d.scores })
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    sending.current.delete(id);
    const newer = signature(draftOf(id)) !== sig;
    if (!res || !res.ok) {
      const network = !res || res.status >= 500;
      if (network) toRetry.current.add(id);
      setStatus((s) => ({ ...s, [id]: "error" }));
      setErrors((e) => ({ ...e, [id]: network ? "Pas encore envoyée (réseau). Elle est gardée sur ton appareil et repart toute seule." : (data?.error ?? "Pas enregistrée. Réessaie.") }));
      if (newer) schedule(id);
      return;
    }
    savedSig.current[id] = sig;
    setErrors((e) => ({ ...e, [id]: "" }));
    onSaved({ id: mine[id]?.id ?? "", activity_id: activityId, registration_id: id, coach_id: "", ratings: data.ratings, comment: data.comment, gestures: data.gestures ?? [], gesture_scores: data.gestureScores ?? d.scores, created_at: new Date().toISOString() });
    if (newer) {
      setStatus((s) => ({ ...s, [id]: "draft" }));
      schedule(id);
    } else {
      dirty.current.delete(id);
      persist();
      setStatus((s) => ({ ...s, [id]: "saved" }));
    }
  };
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  function schedule(id: string, ms = 1200) {
    clearTimeout(timers.current[id]);
    timers.current[id] = setTimeout(() => void saveRef.current(id), ms);
  }

  const update = (id: string, patch: (d: Draft) => Draft) => {
    const next = patch(draftOf(id));
    dirty.current.add(id);
    put(id, next);
    persist();
    clearTimeout(timers.current[id]);
    setStatus((s) => ({ ...s, [id]: sending.current.has(id) ? "saving" : "draft" }));
    if (complete(next)) schedule(id);
  };

  // Le brouillon gardé sur l'appareil se relit après l'affichage (sinon l'écran peut montrer un bouton éteint alors que
  // la note est là), et une fille déjà complète part tout de suite, sans avoir à retoucher sa note.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storeKey) ?? "{}") as Record<string, Partial<Draft>>;
      const waiting = new Set(JSON.parse(localStorage.getItem(`${storeKey}-en-attente`) ?? "[]") as string[]);
      for (const p of players) {
        const id = p.registrationId;
        const d = saved[id];
        if (!d || (mine[id] && !waiting.has(id))) continue;
        const draft: Draft = { ratings: { ...(d.ratings ?? {}) }, scores: { ...(d.scores ?? {}) }, note: String(d.note ?? "") };
        draftsRef.current = { ...draftsRef.current, [id]: draft };
        if (mine[id] && signature(draft) === signature(fromMine(id))) continue;
        dirty.current.add(id);
        setStatus((s) => ({ ...s, [id]: "draft" }));
        if (complete(draft)) schedule(id, 400);
      }
      setDrafts(draftsRef.current);
    } catch {
      /* stockage indisponible */
    }
    setLoaded(true);
    // Une seule fois, à l'ouverture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Les gestes demandés changent (« Exercices prévus : faits ? ») : celles qui deviennent complètes partent seules.
  const need = bmSkipped ? "" : gestureChoices.join("|");
  useEffect(() => {
    if (!loaded) return;
    for (const id of dirty.current) if (complete(draftOf(id))) schedule(id, 400);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [need, loaded]);

  useEffect(() => {
    const again = () => {
      for (const id of [...toRetry.current]) void saveRef.current(id);
    };
    window.addEventListener("online", again);
    const t = setInterval(again, 10_000);
    return () => {
      window.removeEventListener("online", again);
      clearInterval(t);
    };
  }, []);

  const first = (p: RosterPlayer) => p.firstName.trim().replace(/^./, (c) => c.toUpperCase());
  const doneCount = players.filter((p) => status[p.registrationId] === "saved").length;
  const scale = (name: string, label: string, max: number, v: number | undefined, onPick: (n: number) => void) => (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${max}, minmax(0, 1fr))`, gap: 4 }} role="radiogroup" aria-label={`${label} : ${name}`}>
      {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={v === n}
          onClick={() => onPick(n)}
          style={{
            minHeight: 38,
            borderRadius: 8,
            padding: 0,
            fontWeight: 700,
            cursor: "pointer",
            border: v === n ? "2px solid var(--adm-accent)" : "1px solid var(--adm-line)",
            background: v === n ? (max === 10 ? `hsl(${Math.round(((n - 1) / 9) * 120)}, 65%, 45%)` : "var(--adm-accent)") : "var(--adm-surface)",
            color: v === n ? "var(--adm-on-accent)" : "var(--adm-text)"
          }}
        >
          {n}
        </button>
      ))}
    </div>
  );
  const rows = (label: string, help: string, max: number, get: (d: Draft) => number | undefined, set: (d: Draft, v: number) => Draft) => (
    <section key={label} className="coach-card" style={{ marginBottom: 12 }}>
      <p className="coach-field__label" style={{ marginBottom: 8 }}>
        {label}
        <span>{help}</span>
      </p>
      <div style={{ display: "grid", gap: 6 }}>
        {players.map((p) => {
          const v = get(drafts[p.registrationId] ?? fromMine(p.registrationId));
          return (
            <div key={p.registrationId} style={{ display: "grid", gridTemplateColumns: "minmax(72px, 110px) 1fr", gap: 8, alignItems: "center" }}>
              <span style={{ fontWeight: 600, color: "var(--adm-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{first(p)}</span>
              {scale(first(p), label, max, v, (n) => update(p.registrationId, (d) => set(d, n)))}
            </div>
          );
        })}
      </div>
    </section>
  );

  // Les filles pas encore enregistrées, nommées (JP, 28 nov. 2026 : on doit voir tout de suite qui manque).
  const pending = players.filter((p) => status[p.registrationId] !== "saved");
  return (
    <div>
      {pending.length ? (
        <p className="coach-card" style={{ margin: "0 0 12px", padding: "10px 14px", boxShadow: "inset 3px 0 0 var(--adm-warn)", color: "var(--adm-text)" }}>
          Pas encore enregistrée{pending.length > 1 ? "s" : ""} : {pending.map((p) => `${first(p)} ${p.lastName.trim().charAt(0)}.${errors[p.registrationId] ? " (à corriger)" : ""}`).join(", ")}. Ce qui manque est écrit à côté de son nom, plus bas. Une fille s&apos;enregistre dès qu&apos;elle a ses 3 notes{!bmSkipped && gestureChoices.length ? ", chaque geste" : ""} et une note de {NOTE_MIN_WORDS} mots.
        </p>
      ) : null}
      <p className="coach-muted" style={{ margin: "0 0 12px" }}>
        Un critère à la fois pour tout le groupe, puis la note de chaque fille (dicte-la au micro). Chaque fille s&apos;enregistre toute seule dès qu&apos;elle est complète · {doneCount}/{players.length} enregistrées.
      </p>
      {QUICK_CRITERIA.map((c) =>
        rows(c, "1 = à travailler · 5 = excellent", 5, (d) => d.ratings[c], (d, v) => ({ ...d, ratings: { ...d.ratings, [c]: v } }))
      )}
      {!bmSkipped && gestureChoices.map((g) => rows(`Geste : ${g}`, "1 = incapable · 10 = parfait · 4 ou moins = à retravailler", 10, (d) => d.scores[g], (d, v) => ({ ...d, scores: { ...d.scores, [g]: v } })))}

      <section className="coach-card" style={{ marginBottom: 12 }}>
        <p className="coach-field__label" style={{ marginBottom: 8 }}>
          La note de chaque fille
          <span>{NOTE_MIN_WORDS} mots : comment elle était, comment elle progresse, un exemple vu à la pratique</span>
        </p>
        <div style={{ display: "grid", gap: 14 }}>
          {players.map((p) => {
            const id = p.registrationId;
            const d = drafts[id] ?? fromMine(id);
            const m = missing(d);
            const started = Boolean(d.note.trim()) || Object.keys(d.ratings).length > 0 || Object.keys(d.scores).length > 0;
            const words = countWords(d.note);
            const st = status[id];
            return (
              <div key={id} style={{ display: "grid", gap: 6 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontWeight: 600, color: "var(--adm-text)" }}>
                    {first(p)} {p.lastName.trim().charAt(0)}.
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <span className="coach-muted" style={{ margin: 0, color: words >= NOTE_MIN_WORDS ? "var(--adm-good)" : undefined }}>{words}/{NOTE_MIN_WORDS} mots</span>
                    {st === "saved" ? (
                      <span className="coach-pill" data-tone="good" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Check size={14} aria-hidden /> Enregistrée</span>
                    ) : st === "saving" ? (
                      <span className="coach-pill">Enregistrement…</span>
                    ) : (
                      <span className="coach-pill" data-tone="warn">{m.labels.length ? (m.labels.length === 1 ? `Il manque : ${m.labels[0]}` : `Il manque ${m.labels.length} choses`) : st === "error" ? "À corriger" : "Envoi…"}</span>
                    )}
                  </span>
                </div>
                <textarea
                  className="coach-textarea"
                  value={d.note}
                  placeholder={`Observation de ${first(p)} (touche « Dicter » et parle)`}
                  onChange={(e) => update(id, (x) => ({ ...x, note: e.target.value }))}
                  onPaste={(e) => {
                    e.preventDefault();
                    setErrors((er) => ({ ...er, [id]: `Le copier-coller est désactivé : écris ou dicte une note propre à ${first(p)}.` }));
                  }}
                  onDrop={(e) => e.preventDefault()}
                  style={{ minHeight: 70 }}
                />
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <DictateButton onText={(t) => update(id, (x) => ({ ...x, note: joinText(x.note, t) }))} />
                  {st === "error" && complete(d) ? (
                    <button type="button" className="coach-secondary" style={{ marginTop: 0 }} onClick={() => save(id)}>Réessayer</button>
                  ) : null}
                </div>
                {started && m.ratings.length + m.gestures.length > 0 ? (
                  <div style={{ display: "grid", gap: 8, padding: "10px 12px", borderRadius: 10, boxShadow: "inset 3px 0 0 var(--adm-warn)", background: "var(--adm-surface)" }}>
                    <p className="coach-muted" style={{ margin: 0, color: "var(--adm-text)" }}>
                      Il manque pour l&apos;enregistrer{m.words ? ` (et ${m.words} mot${m.words > 1 ? "s" : ""})` : ""} :
                    </p>
                    {m.ratings.map((c) => (
                      <div key={c} style={{ display: "grid", gap: 4 }}>
                        <span style={{ fontWeight: 600, color: "var(--adm-text)" }}>{c} <span className="coach-muted">sur 5</span></span>
                        {scale(first(p), c, 5, d.ratings[c], (n) => update(id, (x) => ({ ...x, ratings: { ...x.ratings, [c]: n } })))}
                      </div>
                    ))}
                    {m.gestures.map((g) => (
                      <div key={g} style={{ display: "grid", gap: 4 }}>
                        <span style={{ fontWeight: 600, color: "var(--adm-text)" }}>{g} <span className="coach-muted">sur 10</span></span>
                        {scale(first(p), g, 10, d.scores[g], (n) => update(id, (x) => ({ ...x, scores: { ...x.scores, [g]: n } })))}
                      </div>
                    ))}
                  </div>
                ) : null}
                {errors[id] ? <p className="coach-error" role="alert" style={{ margin: 0 }}>{errors[id]}</p> : null}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
