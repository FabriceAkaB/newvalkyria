"use client";

import "./plan-maitre-ete-2027.css";
import "./plan-maitre-annee.css";

import { useState } from "react";

import { FieldDensityGrid } from "@/components/field-density-card";
import { CommonWeek } from "@/components/plan-maitre-annee";
import { Tabs } from "@/components/plan-maitre-parts";
import { BASELINE_PROGRAMS, computeProgram, type FillKey } from "@/lib/plan-maitre-ete-2027";
import { winterFields, winterRows } from "@/lib/plan-maitre-hiver-2027";
import { summerPersoFields } from "@/lib/plan-maitre-annee";
import { summerFields } from "@/lib/venue-dimensions";

/** Le calendrier commun du Plan maître, posé sur les pages d'horaire. */
export function PlanWeekEmbed({ winter = false }: { winter?: boolean }) {
  return <div className="pm" style={{ marginTop: 32 }}><CommonWeek summerOn initial={winter ? "A" : "ete"} /></div>;
}

/** Les terrains des deux saisons, avec le remplissage. */
export function PlanFieldsEmbed() {
  const [season, setSeason] = useState<"ete" | "hiver">("ete");
  const [fillKey, setFillKey] = useState<FillKey>("85");
  const fill = Number(fillKey) / 100;
  const groups = season === "ete" ? [...summerFields(BASELINE_PROGRAMS.map((p) => computeProgram(p, "18x1.25", fill, 0.3, false))), ...summerPersoFields(fill)] : winterFields(winterRows({ fill }), fill);
  return (
    <div className="pm" style={{ marginTop: 32 }}>
      <section>
        <h2>Dimensions et occupation des terrains</h2>
        <div className="pm-two">
          <Tabs label="Saison" value={season} onChange={setSeason} options={[{ value: "ete", label: "Été 2027" }, { value: "hiver", label: "Hiver 2027-2028" }]} />
          <Tabs label="Places remplies" value={fillKey} onChange={setFillKey} options={[{ value: "70", label: "70 %" }, { value: "85", label: "85 %" }, { value: "100", label: "100 %" }]} />
        </div>
        <FieldDensityGrid groups={groups} />
      </section>
    </div>
  );
}
