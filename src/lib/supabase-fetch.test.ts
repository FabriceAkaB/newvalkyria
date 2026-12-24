import { describe, expect, it, vi } from "vitest";

import { readOnceMore } from "@/lib/supabase-fetch";

const URL_ = "https://x.supabase.co/rest/v1/match_clubs?select=*";
const never = () => new Promise<Response>(() => {});
vi.spyOn(console, "warn").mockImplementation(() => undefined);

describe("lecture de la base qui ne reste jamais coincée", () => {
  it("relit une fois quand la connexion est morte, et rend la bonne réponse", async () => {
    const base = vi.fn().mockImplementationOnce(never).mockResolvedValueOnce(new Response("[1]", { status: 206, headers: { "content-range": "0-0/9" } }));
    const res = await readOnceMore(base as never, 10)(URL_);
    expect([await res.json(), res.status, res.headers.get("content-range"), base.mock.calls.length]).toEqual([[1], 206, "0-0/9", 2]);
  });
  it("abandonne avec une erreur au lieu d'attendre sans fin", async () => {
    const base = vi.fn().mockImplementation(never);
    await expect(readOnceMore(base as never, 10)(URL_)).rejects.toThrow("sans réponse");
    expect(base).toHaveBeenCalledTimes(2);
  });
  it("ne refait jamais une écriture, un fichier ou une fonction ; une erreur de la base n'est pas relue", async () => {
    const base = vi.fn().mockImplementation(async () => new Response("{}", { status: 500 }));
    const f = readOnceMore(base as never, 10);
    await f(URL_, { method: "POST", body: "{}" });
    await f("https://x.supabase.co/storage/v1/object/documents/a.pdf");
    expect((await f(URL_)).status).toBe(500);
    expect((await f(URL_, { method: "HEAD" })).status).toBe(500);
    expect(base).toHaveBeenCalledTimes(4);
  });
  it("respecte une annulation demandée par l'appelant", async () => {
    const base = vi.fn().mockImplementation((_u: string, i: RequestInit) => new Promise((_r, no) => i.signal!.addEventListener("abort", () => no(new Error("annulé")))));
    const stop = new AbortController();
    const p = readOnceMore(base as never, 1000)(URL_, { signal: stop.signal });
    stop.abort();
    await expect(p).rejects.toThrow();
    expect(base).toHaveBeenCalledTimes(1);
  });
});
