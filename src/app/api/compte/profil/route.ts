import { NextResponse } from "next/server";

import { jsonError } from "@/lib/http";
import { getParentUserId } from "@/lib/parent-auth";
import { renameParent } from "@/lib/parent-password-repo";

/** Mon compte : le nom du parent. */
export async function POST(request: Request) {
  const userId = await getParentUserId();
  if (!userId) return jsonError("Connectez-vous d'abord.", 401);
  const b = (await request.json().catch(() => null)) as { fullName?: unknown } | null;
  const problem = await renameParent(userId, typeof b?.fullName === "string" ? b.fullName : "");
  return problem ? jsonError(problem, 422) : NextResponse.json({ ok: true });
}
