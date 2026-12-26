"use client";

import { Check } from "lucide-react";

import { GymScene } from "@/components/gym-scenes";
import { proteinGoal, proofOn, weekProof, type DayLog, type GymSettings } from "@/lib/gym";
import { END, totalPlanned } from "@/lib/gym";

/** L'exercice qui bouge : départ, fin, départ. Arrêté si le téléphone demande moins de mouvement. */
export function GymMove({ id, size = 72 }: { id: string; size?: number }) {
  return (
    <span className="gy-move" style={{ width: size, height: Math.round(size * 1.2) }} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/gym/image/${id}-1`} alt="" width={420} height={560} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/gym/image/${id}-2`} alt="" width={420} height={560} />
    </span>
  );
}

/** Son objectif, en haut de chaque écran. */
export function GymGoal({ today, days, settings }: { today: string; days: DayLog[]; settings: GymSettings }) {
  const done = days.filter((d) => d.finishedAt).length;
  const total = totalPlanned(settings.perWeek);
  const left = Math.max(0, Math.round((Date.parse(END) - Date.parse(today)) / 86_400_000));
  return (
    <figure className="gy-goal">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/api/gym/image/objectif" alt="Illustration de ton objectif de juin 2028" width={900} height={661} />
      <figcaption><span><b>{left}</b> jours</span><span><b>{done}</b> séance{done > 1 ? "s" : ""} sur {total}</span></figcaption>
      <i aria-hidden><i style={{ width: `${Math.max(1, Math.min(100, (done / total) * 100))}%` }} /></i>
    </figure>
  );
}

/** Les trois preuves du jour : s'entraîner, manger, dormir. C'est ce qui fait grandir un muscle. */
export function GymProofs({ day, days, settings, onSave }: { day: string; days: DayLog[]; settings: GymSettings; onSave: (s: GymSettings) => void }) {
  const p = proofOn(settings, day);
  const goal = proteinGoal(settings.weights.at(-1)?.lb ?? null);
  const put = (v: { protein?: number; sleep?: boolean }) => onSave({ ...settings, daily: [...settings.daily.filter((x) => x.on !== day), { ...p, ...v }].sort((a, b) => a.on.localeCompare(b.on)) });
  const w = weekProof(day, settings, days);
  return (
    <section className="gy-proofs" aria-label="Tes preuves du jour">
      <h2>Tes preuves du jour</h2>
      <div className="gy-proof" data-on={p.protein >= goal ? "" : undefined}>
        <GymScene scene="repas" />
        <div>
          <strong>Protéines, {p.protein} sur {goal}</strong>
          <p>Une portion : 4 œufs, une boîte de thon, ou du poulet grand comme ta main.</p>
          <div className="gy-taps">{Array.from({ length: goal }, (_, k) => <button key={k} type="button" aria-pressed={k < p.protein} aria-label={`${k + 1} portion${k ? "s" : ""}`} onClick={() => put({ protein: p.protein === k + 1 ? k : k + 1 })}>{k < p.protein ? <Check size={20} aria-hidden /> : k + 1}</button>)}</div>
        </div>
      </div>
      <button type="button" className="gy-proof" data-on={p.sleep ? "" : undefined} aria-pressed={p.sleep} onClick={() => put({ sleep: !p.sleep })}>
        <GymScene scene="sommeil" />
        <span><strong>{p.sleep ? "Bien dormi" : "As-tu dormi 7 heures ?"}</strong><small>{p.sleep ? "C'est là que tes muscles se construisent." : "Touche ici si oui."}</small></span>
      </button>
      <div className="gy-score" data-level={w.score >= 80 ? "bon" : w.score >= 50 ? "moyen" : "bas"}>
        <b>{w.score} %</b>
        <p>Ta semaine : {w.sessions[0]} séance{w.sessions[0] > 1 ? "s" : ""} sur {w.sessions[1]}, {w.protein[0]} portions sur {w.protein[1]}, {w.nights[0]} nuit{w.nights[0] > 1 ? "s" : ""} sur {w.nights[1]}. {w.score >= 80 ? "Tiens ça, et c'est ne pas grandir qui devient déraisonnable." : "Vise 80 % : c'est ce rythme qui rend l'échec déraisonnable."}</p>
      </div>
    </section>
  );
}
