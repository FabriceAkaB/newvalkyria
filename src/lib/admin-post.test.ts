import { describe, expect, it, vi } from "vitest";

import { NO_ANSWER, postJson, SIGNED_OUT } from "@/lib/admin-post";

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
