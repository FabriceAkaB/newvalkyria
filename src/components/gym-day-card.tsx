import "@/components/gym.css";

import Link from "next/link";
import { Suspense } from "react";

import { GymMove } from "@/components/gym-visuals";
import { nextPlanned, plannedOn, proofOn, proteinGoal, review, totalPlanned, weekProof, WORKOUTS } from "@/lib/gym";
import { getGymDays, getGymSettings } from "@/lib/gym-repo";

/** Sa gym et son objectif, chaque matin dans Ma journée (JP, 26 déc. 2026 : « il faut que je le voie partout »). JP seulement. */
export function GymDayCard() {
  return (
    <Suspense fallback={null}>
      <Card />
    </Suspense>
  );
}

async function Card() {
  const data = await Promise.all([getGymDays(), getGymSettings()]).catch((e) => (console.error("gym du jour", e), null));
  if (!data) return null;
  const [days, settings] = data;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const done = days.find((d) => d.day === today && d.finishedAt);
  const now = done?.workout ?? days.find((d) => d.day === today)?.workout ?? plannedOn(today, settings.perWeek, days);
  const next = now ? null : nextPlanned(today, settings.perWeek, days);
  const w = now ?? next?.workout ?? null;
  const proof = proofOn(settings, today);
  return (
    <Link href="/gym/seance" className="gy-card mda-card">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/api/gym/image/objectif-grand" alt="Illustration de ton objectif de juin 2028" width={1080} height={1385} />
      <span>
        <strong>{done ? "Séance faite" : now ? WORKOUTS[now].name : "Repos aujourd'hui"}</strong>
        {review(today, settings).weighDue ? <small><b>⚖️ Pèse-toi ce matin</b></small> : null}
        <small>{done ? WORKOUTS[done.workout].name : now ? WORKOUTS[now].focus : next ? `Prochaine : ${WORKOUTS[next.workout].name}` : ""}</small>
        <small>{days.filter((d) => d.finishedAt).length} séances sur {totalPlanned(settings.perWeek)}, semaine à {weekProof(today, settings, days).score} %, protéines {proof.protein} sur {proteinGoal(settings.weights.at(-1)?.lb ?? null)}</small>
      </span>
      {w ? <span className="gy-card-moves">{WORKOUTS[w].items.slice(0, 3).map((it) => <GymMove key={it.ex} id={it.ex} size={64} />)}</span> : null}
    </Link>
  );
}
