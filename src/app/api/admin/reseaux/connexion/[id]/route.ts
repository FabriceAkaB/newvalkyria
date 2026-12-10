import { randomBytes } from "node:crypto";

import { NextResponse } from "next/server";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-repo";
import { env } from "@/lib/env";
import { connectionOf, type ConnectionId } from "@/lib/social-board-core";
import { syncConnectionTasks } from "@/lib/social-board-repo";
import { extraMetaScopes } from "@/lib/content-machine-repo";
import { authUrl, finishAuth, getConnection } from "@/lib/social-connect";

export const dynamic = "force-dynamic";

const STATE_COOKIE = "nv_reseaux_state";
const BACK = "/admin/contenu/tableau/branchements";

/** L'adresse de retour inscrite dans l'app du réseau : le site public en production, l'adresse locale en développement. */
function redirectUri(request: Request, id: ConnectionId): string {
  const origin = new URL(request.url).origin;
  const base = /localhost|127\.0\.0\.1/.test(origin) ? origin : env.publicSiteUrl.replace(/\/$/, "");
  return `${base}/api/admin/reseaux/connexion/${id}`;
}

const back = (request: Request, params: Record<string, string>) => {
  const url = new URL(BACK, request.url);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url;
};

/** « Brancher » (admin seulement) : envoie JP se connecter chez le réseau, puis revient ici avec le code, qui est
 *  échangé contre les jetons (gardés chiffrés). Jamais de mot de passe dans le site. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params;
  const info = connectionOf(raw);
  if (!info) return NextResponse.json({ error: "Réseau inconnu" }, { status: 404 });
  const id = info.id;
  if ((await getCurrentAdminRole()) !== "admin") return NextResponse.redirect(new URL("/admin/login", request.url));
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const denied = url.searchParams.get("error_description") ?? url.searchParams.get("error");

  if (code || denied) {
    const cookie = request.headers.get("cookie")?.match(new RegExp(`${STATE_COOKIE}=([^;]+)`))?.[1];
    const res = (dest: URL) => {
      const r = NextResponse.redirect(dest);
      r.cookies.set(STATE_COOKIE, "", { path: "/api/admin/reseaux", maxAge: 0 });
      return r;
    };
    if (denied) return res(back(request, { erreur: `${info.label} : ${denied.slice(0, 200)}` }));
    if (!cookie || decodeURIComponent(cookie) !== `${id}:${url.searchParams.get("state")}`)
      return res(back(request, { erreur: `${info.label} : la connexion a expiré, recommencer « Brancher ».` }));
    try {
      const account = await finishAuth(id, code!, redirectUri(request, id));
      await logAudit({ actorRole: "admin", actorLabel: "JP", action: "reseau_branche", entityType: "app_settings", entityId: `reseau_${id}`, entityLabel: `${info.label} branché : ${account}` }).catch(() => undefined);
      await syncConnectionTasks().catch(() => undefined);
      return res(back(request, { ok: `${info.label} branché : ${account}` }));
    } catch (e) {
      return res(back(request, { erreur: `${info.label} : ${e instanceof Error ? e.message : "échec"}` }));
    }
  }

  const conn = await getConnection(id);
  if (!conn?.appId || !conn.appSecret) return NextResponse.redirect(back(request, { erreur: `${info.label} : entrer d'abord les deux clés de l'application.` }));
  const state = randomBytes(16).toString("hex");
  // Publier et répondre ne sont demandés à Meta que si JP a activé lui-même ces interrupteurs (Agents du contenu).
  const extra = id === "meta" ? await extraMetaScopes().catch(() => []) : [];
  const r = NextResponse.redirect(authUrl(id, conn, redirectUri(request, id), state, extra));
  r.cookies.set(STATE_COOKIE, `${id}:${state}`, { path: "/api/admin/reseaux", httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 900 });
  return r;
}
