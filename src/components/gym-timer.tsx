"use client";

import { Minus, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { GymMove } from "@/components/gym-visuals";

/** Le chrono : le repos entre deux séries (à rebours), ou un exercice au temps (qui monte jusqu'à l'objectif). L'heure de départ est
 *  gardée, pas un compteur : téléphone verrouillé ou page cachée, le temps reste juste. */

export interface Clock {
  id: string;
  kind: "repos" | "effort";
  label: string;
  startedAt: number;
  seconds: number;
  /** L'exercice à montrer pendant le chrono. */
  ex?: string;
}
let audio: AudioContext | null = null;
/** À appeler pendant une touche : le téléphone n'accepte le son qu'à ce moment. */
export function wakeSound() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    /* pas de son sur cet appareil */
  }
}
function ring() {
  try {
    navigator.vibrate?.([200, 100, 200]);
  } catch {
    /* pas de vibration */
  }
  if (!audio) return;
  for (const [n, f] of [660, 880, 1100].entries()) {
    const o = audio.createOscillator();
    const g = audio.createGain();
    const t = audio.currentTime + n * 0.18;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + 0.17);
  }
}
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function GymTimer({ clock, onChange, onStop }: { clock: Clock; onChange: (c: Clock) => void; onStop: (elapsed: number) => void }) {
  const [now, setNow] = useState(() => Date.now());
  const rung = useRef(false);
  const elapsed = Math.max(0, (now - clock.startedAt) / 1000);
  const over = elapsed >= clock.seconds;
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!over) rung.current = false;
    // Revenu sur la page bien après la fin : pas de sonnerie en retard.
    else if (!rung.current) {
      rung.current = true;
      if (elapsed - clock.seconds < 5) ring();
    }
  }, [over, elapsed, clock.seconds]);
  const effort = clock.kind === "effort";
  const shown = effort ? mmss(elapsed) : over ? "C'est parti" : mmss(Math.ceil(clock.seconds - elapsed));
  return (
    <div className="gy-timer" data-over={over ? "" : undefined} role="timer" aria-label={clock.label}>
      <i style={{ transform: `scaleX(${Math.min(1, elapsed / clock.seconds)})` }} />
      {clock.ex ? <GymMove id={clock.ex} size={46} /> : null}
      <div>
        <small>{clock.label}{effort ? `, objectif ${clock.seconds} s` : ""}</small>
        <strong>{shown}</strong>
      </div>
      {effort ? (
        <button type="button" className="gy-main" onClick={() => onStop(elapsed)}>Arrêter et noter</button>
      ) : (
        <>
          <button type="button" aria-label="15 secondes de moins" onClick={() => onChange({ ...clock, seconds: Math.max(5, clock.seconds - 15) })}><Minus size={18} aria-hidden />15</button>
          <button type="button" aria-label="15 secondes de plus" onClick={() => onChange({ ...clock, seconds: clock.seconds + 15 })}><Plus size={18} aria-hidden />15</button>
          <button type="button" aria-label="Fermer le chrono" onClick={() => onStop(elapsed)}><X size={20} aria-hidden /></button>
        </>
      )}
    </div>
  );
}
