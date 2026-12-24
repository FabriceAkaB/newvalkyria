import { NextResponse } from "next/server";

import { getCurrentAdminRole, isAdminRequest } from "@/lib/admin-auth";
import { jsonError } from "@/lib/http";
import { isAxis, isChoice, isWhen } from "@/lib/parent-irritants";
import { addCustomSolution, addProblem, linkComment, pickSolution, removeCustomSolution } from "@/lib/parent-irritants-repo";

/** Problèmes des parents : choisir une solution, ajouter ou retirer une idée (JP ou la gérante). */
export async function POST(request: Request) {
  if (!(await isAdminRequest({ roles: ["admin", "gerante"] }))) return jsonError("Non autorisé", 401);
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const role = (await getCurrentAdminRole()) ?? "admin";
  const by = role === "gerante" ? "Christine" : "JP";
  try {
    if (b?.action === "pick" && typeof b.id === "string") {
      const choice = b.choice == null ? null : isChoice(b.choice) ? b.choice : undefined;
      if (choice === undefined) return jsonError("Choix invalide", 400);
      const state = await pickSolution(b.id, choice, isWhen(b.when) ? b.when : undefined, by);
      return NextResponse.json({ ok: true, state });
    }
    if (b?.action === "add" && typeof b.irritantId === "string" && isAxis(b.axis) && typeof b.text === "string") {
      const c = b.cost as Record<string, unknown> | undefined;
      const costInfo =
        c && ["faible", "moyen", "eleve"].includes(String(c.cost))
          ? { cost: c.cost as "faible" | "moyen" | "eleve", kind: (c.kind === "unique" ? "unique" : "recurrent") as "unique" | "recurrent", value: ([1, 2, 3].includes(Number(c.value)) ? Number(c.value) : 2) as 1 | 2 | 3 }
          : undefined;
      return NextResponse.json({ ok: true, state: await addCustomSolution(b.irritantId, b.axis, b.text, costInfo) });
    }
    if (b?.action === "remove" && typeof b.id === "string") {
      return NextResponse.json({ ok: true, state: await removeCustomSolution(b.id) });
    }
    if (b?.action === "problem" && typeof b.title === "string") return NextResponse.json({ ok: true, state: await addProblem(b.title) });
    if (b?.action === "link" && typeof b.id === "string" && b.id.length <= 120 && Array.isArray(b.to)) {
      await linkComment(b.id, b.to.filter((x): x is string => typeof x === "string"));
      return NextResponse.json({ ok: true });
    }
    return jsonError("Paramètres invalides", 400);
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Erreur", 500);
  }
}
