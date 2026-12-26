import { describe, expect, it } from "vitest";

import { checkCheckin, checkIncident, checkMessage, incidentTaskTitle, nextCheckOn } from "@/lib/player-incidents";

describe("fiche de blessure", () => {
  it("demande la joueuse, le type et une description de 5 mots", () => {
    expect(checkIncident({ kind: "blessure", description: "Tombée sur le genou gauche au 2c2" })).toEqual({ ok: false, error: "Choisis la joueuse." });
    expect(checkIncident({ registrationId: "r1", kind: "x", description: "Tombée sur le genou gauche au 2c2" }).ok).toBe(false);
    expect(checkIncident({ registrationId: "r1", kind: "blessure", description: "Genou" }).ok).toBe(false);
    expect(checkIncident({ registrationId: "r1", kind: "blessure", description: "Tombée sur le genou gauche au 2c2" }).ok).toBe(true);
  });

  it("arrête toujours la joueuse après un choc à la tête", () => {
    const r = checkIncident({ registrationId: "r1", kind: "choc-tete", description: "Ballon reçu au visage pendant le rondo", stoppedPlaying: false });
    expect(r.ok && r.value.stoppedPlaying).toBe(true);
  });

  it("dit à JP d'appeler la famille tant que le parent n'est pas avisé", () => {
    expect(incidentTaskTitle({ kind: "choc-tete", playerName: "Léa B.", parentNotified: false })).toBe("Appeler la famille de Léa B. (choc à la tête à la pratique, parent pas encore avisé)");
    expect(incidentTaskTitle({ kind: "blessure", playerName: "Léa B.", parentNotified: true })).toBe("Prendre des nouvelles de Léa B. (blessure à la pratique)");
  });
});

describe("nouvelles jusqu'au retour au jeu", () => {
  const c = (on: string, pain: number | null = 2) => checkCheckin({ on, source: "parent", state: "repos", pain }, on)!;
  it("reprend des nouvelles le lendemain, 3 jours après, puis chaque semaine", () => {
    const base = { kind: "blessure", status: "suivi", day: "2027-01-06" };
    expect(nextCheckOn({ ...base, checkins: [] })).toBe("2027-01-07");
    expect(nextCheckOn({ ...base, checkins: [c("2027-01-07")] })).toBe("2027-01-10");
    expect(nextCheckOn({ ...base, checkins: [c("2027-01-07"), c("2027-01-10")] })).toBe("2027-01-17");
    expect(nextCheckOn({ ...base, checkins: [c("2027-01-07"), c("2027-01-10", 6)] })).toBe("2027-01-13");
    expect(nextCheckOn({ ...base, kind: "choc-tete", checkins: [c("2027-01-07"), c("2027-01-10")] })).toBe("2027-01-12");
    expect(nextCheckOn({ ...base, status: "fermee", checkins: [] })).toBeNull();
  });
  it("refuse une nouvelle incomplète ; un rapport vient seulement de la physio", () => {
    expect(checkCheckin({ source: "parent" }, "2027-01-07")).toBeNull();
    expect(checkCheckin({ source: "parent", state: "repos", report: true, pain: 14 }, "2027-01-07")).toMatchObject({ report: false, pain: null });
    expect(checkCheckin({ source: "physio", state: "leger", report: true }, "2027-01-07")).toMatchObject({ report: true, on: "2027-01-07" });
    expect(checkMessage({ playerName: "Léa Roy", bodyPart: "Cheville", kind: "blessure" })).toMatch(/Léa \(cheville\)/);
  });
});
