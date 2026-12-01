import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CoachGroupEvaluation } from "@/components/coach-group-evaluation";

/** Rien ne se perd et rien ne reste bloqué dans l'évaluation de groupe (JP, 1er déc. 2026). */
const player = (id: string, firstName: string) => ({ registrationId: id, firstName, lastName: "Test" }) as never;
const NOTE = Array.from({ length: 30 }, (_, i) => `mot${i}`).join(" ");
const KEY = "nv-eval-groupe-act";
const props = { activityId: "act", activityDate: "2026-11-23", players: [player("a", "Alba"), player("b", "Bea")], mine: {}, gestureChoices: ["Weave"], bmSkipped: false, onSaved: () => {} };
const pick = (label: string, n: number, nth = 0) => fireEvent.click(screen.getAllByRole("radiogroup", { name: label })[nth].children[n - 1]);
const calls = () => (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map((c) => JSON.parse(c[1].body));
const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const ok = (body: string) => ({ ok: true, status: 200, json: async () => ({ ratings: JSON.parse(body).ratings, comment: JSON.parse(body).comment, gestures: [], gestureScores: {} }) });

const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) });
  vi.useFakeTimers();
  vi.stubGlobal("fetch", vi.fn(async (_u: string, o: { body: string }) => ok(o.body)));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("évaluation de groupe", () => {
  it("30 mots mais un critère oublié : il est nommé, se note sur place, et la fille s'enregistre", async () => {
    render(<CoachGroupEvaluation {...props} />);
    pick("Ball mastery : Alba", 3);
    pick("Prestation : Alba", 4);
    pick("Geste : Weave : Alba", 7);
    fireEvent.change(screen.getByPlaceholderText(/Observation de Alba/), { target: { value: NOTE } });
    await tick(3000);
    expect(screen.getByText("Il manque : Attitude")).toBeTruthy();
    expect(screen.queryByText("À compléter")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    pick("Attitude : Alba", 5, 1); // la rangée ajoutée sous sa note
    await tick(1500);
    expect(calls()).toHaveLength(1);
    expect(calls()[0].ratings).toEqual({ "Ball mastery": 3, Prestation: 4, Attitude: 5 });
    expect(screen.getByText("Enregistrée")).toBeTruthy();
  });

  it("page rechargée avec un brouillon complet : il part tout seul", async () => {
    mem.set(KEY, JSON.stringify({ a: { ratings: { "Ball mastery": 3, Prestation: 4, Attitude: 5 }, scores: { Weave: 7 }, note: NOTE } }));
    render(<CoachGroupEvaluation {...props} />);
    await tick(1000);
    expect(calls()).toHaveLength(1);
  });

  it("pas de réseau : gardée sur l'appareil, repart seule", async () => {
    let online = false;
    vi.stubGlobal("fetch", vi.fn(async (_u: string, o: { body: string }) => { if (!online) throw new Error("réseau"); return ok(o.body); }));
    mem.set(KEY, JSON.stringify({ a: { ratings: { "Ball mastery": 3, Prestation: 4, Attitude: 5 }, scores: { Weave: 7 }, note: NOTE } }));
    render(<CoachGroupEvaluation {...props} />);
    await tick(1000);
    expect(screen.getByText(/repart toute seule/)).toBeTruthy();
    online = true;
    await tick(10_500);
    expect(screen.getByText("Enregistrée")).toBeTruthy();
  });

  it("texte modifié pendant l'envoi : la dernière version part ensuite, jamais écrasée", async () => {
    vi.stubGlobal("fetch", vi.fn((_u: string, o: { body: string }) => new Promise((r) => setTimeout(() => r(ok(o.body)), 4000))));
    mem.set(KEY, JSON.stringify({ a: { ratings: { "Ball mastery": 3, Prestation: 4, Attitude: 5 }, scores: { Weave: 7 }, note: NOTE } }));
    render(<CoachGroupEvaluation {...props} />);
    await tick(1000);
    fireEvent.change(screen.getByPlaceholderText(/Observation de Alba/), { target: { value: `${NOTE} nouveau` } });
    await tick(12_000);
    expect(calls()).toHaveLength(2);
    expect(calls()[1].comment).toContain("nouveau");
    expect(screen.getByText("Enregistrée")).toBeTruthy();
  });

  it("fille déjà enregistrée, modifiée puis page rechargée : la modification n'est pas perdue", async () => {
    const mine = { a: { id: "1", activity_id: "act", registration_id: "a", coach_id: "c", ratings: { "Ball mastery": 3, Prestation: 4, Attitude: 5 }, comment: NOTE, gestures: [], gesture_scores: { Weave: 7 }, created_at: "" } } as never;
    const { unmount } = render(<CoachGroupEvaluation {...props} mine={mine} />);
    fireEvent.change(screen.getByPlaceholderText(/Observation de Alba/), { target: { value: "trop court" } });
    unmount();
    render(<CoachGroupEvaluation {...props} mine={mine} />);
    await tick(1000);
    expect((screen.getByPlaceholderText(/Observation de Alba/) as HTMLTextAreaElement).value).toBe("trop court");
    expect(screen.getByText("Il manque : 23 mots")).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("une fille ajoutée aux présences pendant le rapport ne fait pas planter la page", () => {
    const { rerender } = render(<CoachGroupEvaluation {...props} />);
    rerender(<CoachGroupEvaluation {...props} players={[...props.players, player("c", "Cléa")]} />);
    pick("Prestation : Cléa", 4);
    expect(screen.getByText("Cléa T.")).toBeTruthy();
  });
});
