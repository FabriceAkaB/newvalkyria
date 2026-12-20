// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { hashPassword } from "./password";

/** Petite base en mémoire : le test ne touche jamais les vrais codes d'accès. */
const { t, sent } = vi.hoisted(() => ({ t: { app_settings: [] as any[], admin_sessions: [] as any[] } as Record<string, any[]>, sent: [] as any[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase-admin", () => ({
  getSupabaseAdminClient: () => ({
    from(name: string) {
      const where: [string, unknown][] = [];
      let op: { kind: string; row?: any } = { kind: "select" };
      const run = () => {
        const hit = (r: any) => where.every(([k, v]) => r[k] === v);
        const rows = t[name].filter(hit);
        if (op.kind === "delete") t[name] = t[name].filter((r) => !hit(r));
        if (op.kind === "update") rows.forEach((r) => Object.assign(r, op.row));
        if (op.kind === "insert") t[name].push({ ...op.row });
        if (op.kind === "upsert") t[name] = [...t[name].filter((r) => r.key !== op.row.key), { ...op.row }];
        return { data: rows, error: null };
      };
      const q: any = {
        select: () => q,
        eq: (k: string, v: unknown) => (where.push([k, v]), q),
        maybeSingle: async () => ({ data: run().data[0] ?? null, error: null }),
        then: (ok: any, ko: any) => Promise.resolve(run()).then(ok, ko)
      };
      for (const kind of ["delete", "update", "insert", "upsert"]) q[kind] = (row: any) => ((op = { kind, row }), q);
      return q;
    }
  })
}));
vi.mock("@/lib/resend", () => ({ getResendClient: () => ({ emails: { send: async (m: any) => (sent.push(m), { error: null }) } }) }));

import { checkAdminPassword } from "./admin-auth";
import { consumePasswordLink, isPasswordLinkValid, sendGerantePasswordLink } from "./admin-password-link-repo";

describe("le lien envoyé à Christine", () => {
  beforeEach(() => {
    sent.length = 0;
    t.app_settings = [{ club_id: "new-valkyria", key: "admin_password_hashes", value: JSON.stringify({ admin: hashPassword("code-de-jp-1"), gerante: hashPassword("ancien-tres-long"), borne: hashPassword("482913") }) }];
    t.admin_sessions = [{ token: "a", role: "gerante" }, { token: "b", role: "admin" }];
  });
  it("change seulement son mot de passe, une seule fois, et ferme ses anciennes connexions", async () => {
    await sendGerantePasswordLink();
    const token = sent[0].text.match(/\/acces\/([\w-]+)/)[1];
    expect(sent[0].to).toBe("Christinedurand.2@hotmail.com");
    expect(JSON.stringify(t.app_settings)).not.toContain(token);
    expect(await isPasswordLinkValid(token)).toBe(true);
    expect(await isPasswordLinkValid("x".repeat(43))).toBe(false);
    expect(await consumePasswordLink(token, "12345678")).toContain("Trop facile");
    expect(await consumePasswordLink(token, "code-de-jp-1")).toContain("pas accepté");
    expect(await consumePasswordLink(token, "cafe-terrain-7")).toBeNull();
    expect(await checkAdminPassword("cafe-terrain-7")).toBe("gerante");
    expect(await checkAdminPassword("ancien-tres-long")).toBeNull();
    expect(await checkAdminPassword("code-de-jp-1")).toBe("admin");
    expect(await checkAdminPassword("482913")).toBe("borne");
    expect(t.admin_sessions).toEqual([{ token: "b", role: "admin" }]);
    expect(await consumePasswordLink(token, "autre-terrain-8")).toContain("plus valide");
  });
});
