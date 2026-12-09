import { describe, expect, it } from "vitest";

import { toRows, upsertEntry } from "./password-vault";

const now = "2026-12-09T12:00:00.000Z";
let n = 0;
const id = () => `id-${++n}`;

describe("coffre des mots de passe", () => {
  it("la liste ne contient jamais le mot de passe", () => {
    const list = upsertEntry([], { service: "Instagram", login: "a@b.c", password: "secret" }, now, id);
    const rows = toRows(list);
    expect(JSON.stringify(rows)).not.toContain("secret");
    expect(rows[0].hasPassword).toBe(true);
  });
  it("un mot de passe vide garde l'ancien ; l'adresse prend https", () => {
    const a = upsertEntry([], { service: "Facebook", password: "un", url: "facebook.com" }, now, id);
    const b = upsertEntry(a, { id: a[0].id, service: "Facebook", password: "" }, now, id);
    expect(b[0].password).toBe("un");
    expect(a[0].url).toBe("https://facebook.com");
    const c = upsertEntry(b, { id: a[0].id, service: "Facebook", password: "deux" }, now, id);
    expect(c).toHaveLength(1);
    expect(c[0].password).toBe("deux");
  });
});
