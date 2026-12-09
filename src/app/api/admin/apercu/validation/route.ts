import { NextResponse } from "next/server";

import { isAdminRequest } from "@/lib/admin-auth";
import { CLUB_ID } from "@/lib/club";
import { FAMILY_PAGES, readChecks } from "@/lib/family-validation";
import { jsonError } from "@/lib/http";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

const KEY = "espace_famille_validation";

/** JP valide une page de l'espace client, ou note ce qui est à corriger (app_settings). */
export async function POST(request: Request) {
  if (!(await isAdminRequest({ roles: ["admin", "gerante"] }))) return jsonError("Non autorisé", 401);
  const b = (await request.json().catch(() => null)) as { page?: unknown; state?: unknown; note?: unknown } | null;
  if (!FAMILY_PAGES.some((p) => p.key === b?.page) || !["a-voir", "valide", "corriger"].includes(String(b?.state))) return jsonError("Paramètres invalides", 400);
  const db = getSupabaseAdminClient() as any;
  const { data } = await db.from("app_settings").select("value").eq("key", KEY).maybeSingle();
  const checks = readChecks(typeof data?.value === "string" ? JSON.parse(data.value) : data?.value);
  checks[b!.page as string] = { state: b!.state as never, note: typeof b!.note === "string" ? b!.note.trim().slice(0, 1000) : "", at: new Date().toISOString() };
  const row = { club_id: CLUB_ID, key: KEY, value: JSON.stringify(checks), updated_at: new Date().toISOString() };
  const { error } = data ? await db.from("app_settings").update(row).eq("key", KEY) : await db.from("app_settings").insert(row);
  return error ? jsonError(error.message, 500) : NextResponse.json({ ok: true });
}
