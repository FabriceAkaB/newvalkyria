import { describe, expect, it } from "vitest";
import { DEFAULT_ACCOUNTS, looksLikeSecret, normalizeAccounts, platformLogoUrl } from "@/lib/academy-accounts";

describe("comptes de l'académie", () => {
  it("sans réglage : la liste de départ, avec la fiche Google et les 4 réseaux", () => {
    const ids = normalizeAccounts(null).map((a) => a.id);
    expect(ids).toEqual(DEFAULT_ACCOUNTS.map((a) => a.id));
    expect(ids).toEqual(expect.arrayContaining(["google-fiche", "instagram", "facebook", "tiktok", "youtube"]));
  });
  it("n'enregistre jamais un mot de passe ou une clé", () => {
    expect(looksLikeSecret("Mot de passe : abc123")).toBe(true);
    expect(looksLikeSecret("sk_live_123")).toBe(true);
    expect(looksLikeSecret("Page : 61578578825876")).toBe(false);
    const [a] = normalizeAccounts([{ service: "Test", note: "password: x", ids: "Fiche : 1" }]);
    expect(a.note).toBe("");
    expect(a.ids).toBe("Fiche : 1");
  });
  it("complète le lien, range dans Autres et évite les doublons d'id", () => {
    const out = normalizeAccounts([{ service: "Canva", url: "canva.com" }, { service: "Canva" }, { service: "" }]);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ url: "https://canva.com", group: "autre", id: "canva" });
    expect(out[1].id).toBe("canva-2");
  });
  it("logo de la plateforme tiré du domaine du lien", () => {
    expect(platformLogoUrl("https://www.instagram.com/newvalkyria_ac")).toBe("https://www.google.com/s2/favicons?domain=instagram.com&sz=64");
    expect(platformLogoUrl("")).toBe("");
    expect(platformLogoUrl("pas un lien")).toBe("");
  });
});
