import { describe, expect, it, vi } from "vitest";

import { NO_ANSWER, postJson, SIGNED_OUT, CHECK_FIRST, safeFetch } from "@/lib/admin-post";

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

describe("envoi qui ne reste jamais bloqué", () => {
  it("réessaie une fois avec le même contenu quand le site ne répond pas", async () => {
    const fetcher = vi.fn().mockImplementationOnce(() => new Promise(() => {})).mockResolvedValueOnce(answer(200, { ok: true }));
    expect(await postJson("/x", { noteId: "a" }, { timeoutMs: 10, fetcher })).toEqual({ ok: true });
    expect(fetcher.mock.calls[0][1].body).toBe(fetcher.mock.calls[1][1].body);
  });
  it("rend la main avec un message clair si rien ne répond", async () => {
    const fetcher = vi.fn(() => new Promise<Response>(() => {}));
    await expect(postJson("/x", {}, { timeoutMs: 10, fetcher })).rejects.toThrow(NO_ANSWER);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("ne renvoie pas une demande refusée et dit pourquoi", async () => {
    const fetcher = vi.fn(async () => answer(422, { error: "Courriel invalide." }));
    await expect(postJson("/x", {}, { fetcher })).rejects.toThrow("Courriel invalide.");
    expect(fetcher).toHaveBeenCalledTimes(1);
    await expect(postJson("/x", {}, { fetcher: async () => answer(401, { error: "Non autorisé" }) })).rejects.toThrow(SIGNED_OUT);
  });
});

describe("safeFetch : jamais un bouton figé", () => {
  const go = (fetcher: unknown) => safeFetch("/x", { method: "POST" }, { timeoutMs: 20, fetcher: fetcher as typeof fetch });
  it("rend un message clair quand le site ne répond pas ou que le réseau tombe, un seul envoi", async () => {
    let n = 0;
    const slow = await go(() => (n++, new Promise(() => {})));
    expect([slow.ok, (await slow.json()).error, n]).toEqual([false, CHECK_FIRST, 1]);
    const cut = await go(() => Promise.reject(new TypeError("Failed to fetch")));
    expect([cut.ok, (await cut.json()).error]).toEqual([false, CHECK_FIRST]);
  });
  it("garde la réponse et l'erreur du site, et dit quand la connexion est expirée", async () => {
    expect(await (await go(async () => new Response('{"ok":true}'))).json()).toEqual({ ok: true });
    expect((await (await go(async () => new Response('{"error":"Plage prise"}', { status: 409 }))).json()).error).toBe("Plage prise");
    expect((await (await go(async () => new Response("{}", { status: 401 }))).json()).error).toContain("connexion");
    expect((await (await go(async () => new Response("<html>", { status: 500 }))).json()).error).toContain("500");
  });
});
