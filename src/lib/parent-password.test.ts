import { describe, expect, it } from "vitest";

import { exactEmail, parentPasswordProblem, resetUsable } from "@/lib/parent-password";

describe("mot de passe de l'espace famille", () => {
  it("8 caractères, une lettre et un chiffre", () => {
    expect(parentPasswordProblem("abc1")).toMatch(/8/);
    expect(parentPasswordProblem("abcdefgh")).toMatch(/chiffre/);
    expect(parentPasswordProblem("12345678")).toMatch(/lettre/);
    expect(parentPasswordProblem("éléphant7")).toBeNull();
  });
  it("un lien sert une fois, pas après 2 heures, ni si le courriel du compte a changé", () => {
    const row = { expires_at: "2026-12-01T22:00:00Z", used_at: null, email: "a@b.ca" };
    const now = Date.parse("2026-12-01T21:00:00Z");
    expect(resetUsable(row, "A@b.ca", now)).toBe(true);
    expect(resetUsable({ ...row, used_at: "x" }, "a@b.ca", now)).toBe(false);
    expect(resetUsable(row, "a@b.ca", now + 2 * 3600_000)).toBe(false);
    expect(resetUsable(row, "autre@b.ca", now)).toBe(false);
    expect(resetUsable(null, "a@b.ca", now)).toBe(false);
  });
  it("une adresse avec « _ » ne trouve pas celle d'une autre famille", () => expect(exactEmail(" Paola_De@x.ca ")).toBe("paola\\_de@x.ca"));
});
