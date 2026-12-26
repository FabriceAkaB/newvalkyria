import { beforeEach, describe, expect, it, vi } from "vitest";

/** Suppression d'un club (JP, 26 déc. 2026), avec une fausse base en mémoire : aucun vrai club n'est touché. */

const data: Record<string, any[]> = {};
function table(name: string) {
  const tests: ((r: any) => boolean)[] = [];
  let mode: "read" | "delete" | "update" | "insert" = "read";
  let patch: any = null;
  const q: any = {
    select: () => q, limit: () => q,
    eq: (c: string, v: unknown) => (tests.push((r) => r[c] === v), q),
    in: (c: string, v: unknown[]) => (tests.push((r) => v.includes(r[c])), q),
    delete: () => ((mode = "delete"), q), update: (p: any) => ((mode = "update"), (patch = p), q), insert: (p: any) => ((mode = "insert"), (patch = p), q),
    then: (ok: (v: unknown) => unknown) => {
      const rows = (data[name] ??= []);
      const hit = rows.filter((r) => tests.every((t) => t(r)));
      if (mode === "delete") data[name] = rows.filter((r) => !hit.includes(r));
      if (mode === "update") hit.forEach((r) => Object.assign(r, patch));
      if (mode === "insert") rows.push(patch);
      return Promise.resolve({ data: hit, error: null }).then(ok);
    }
  };
  return q;
}
vi.mock("@/lib/supabase-admin", () => ({ getSupabaseAdminClient: () => ({ from: table }) }));

import { removeClub } from "@/lib/match-opponents-repo";

const JP = { role: "admin", label: "JP" };
beforeEach(() => {
  for (const k of Object.keys(data)) delete data[k];
  Object.assign(data, {
    match_clubs: [{ org_key: "a", org_name: "Club A" }, { org_key: "b", org_name: "Club B" }],
    match_team_profiles: [{ id: "t1", org_key: "a", source: "manuel" }, { id: "t2", org_key: "b", source: "manuel" }],
    match_slot_invites: [{ id: "i", org_key: "a", status: "expiree" }],
    team_tasks: [{ ref: "partenariat-relance:a", status: "a_faire" }, { ref: "partenariat-relance:b", status: "a_faire" }]
  });
});

describe("supprimer un club du carnet", () => {
  it("enlève ce club et ses équipes seulement, garde une copie, et refaire l'envoi ne change rien", async () => {
    await removeClub("a", JP);
    await removeClub("a", JP);
    expect(data.match_clubs.map((c) => c.org_key)).toEqual(["b"]);
    expect(data.match_team_profiles.map((t) => t.id)).toEqual(["t2"]);
    expect(data.match_slot_invites[0].status).toBe("annulee");
    expect(data.team_tasks.map((t) => t.status)).toEqual(["fait", "a_faire"]);
    expect(data.audit_log).toHaveLength(1);
  });
  it.each([
    ["une réservation", () => (data.match_slot_bookings = [{ id: "r", org_key: "a" }])],
    ["une réservation par son équipe", () => (data.match_slot_bookings = [{ id: "r", org_key: "vieux", team_profile_id: "t1" }])],
    ["une plage réservée", () => (data.match_slots = [{ id: "s", planned_org_key: "a" }])],
    ["une invitation en cours", () => (data.match_slot_invites[0].status = "envoyee")],
    ["sa propre fiche", () => (data.match_team_profiles[0].source = "formulaire")],
    ["une entente", () => (data.match_clubs[0].partner = { status: "accepte" })],
    ["une fille envoyée", () => { data.match_clubs[0].partner_code = "X"; data.registrations = [{ id: "g", partner_code: "X" }]; }]
  ])("refuse un club qui a %s, sans rien effacer", async (_what, setup) => {
    setup();
    await expect(removeClub("a", JP)).rejects.toThrow();
    expect([data.match_clubs.length, data.match_team_profiles.length, data.audit_log ?? []]).toEqual([2, 2, []]);
  });
});
