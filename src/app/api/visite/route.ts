import { z } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { countedPath, isBot, SOURCES } from "@/lib/site-visits";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

const schema = z.object({ id: z.string().uuid(), visit: z.string().uuid(), path: z.string().max(200), source: z.enum(Object.keys(SOURCES) as [string, ...string[]]), seconds: z.number().int().min(0).max(7200) });
const done = () => new Response(null, { status: 204 });

/** Le compteur : jamais une erreur pour le visiteur. Ni robot, ni JP ou Christine connectés, ni adresse IP. */
export async function POST(request: Request) {
  try {
    if (isBot(request.headers.get("user-agent") ?? "")) return done();
    const b = schema.parse(await request.json());
    const path = countedPath(b.path);
    if (!path || (await getCurrentAdminRole())) return done();
    const day = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
    const { error } = await (getSupabaseAdminClient() as any).rpc("record_site_view", { p_id: b.id, p_visit: b.visit, p_day: day, p_path: path, p_source: b.source, p_seconds: b.seconds });
    if (error) console.error("compteur de visites", error.message);
  } catch {
    // Donnée illisible : on l'ignore.
  }
  return done();
}
