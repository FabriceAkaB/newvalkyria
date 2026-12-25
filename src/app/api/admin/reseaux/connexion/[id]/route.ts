import { randomBytes } from "node:crypto";

import { NextResponse } from "next/server";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-repo";
import { callbackUrl, connectionOf, type ConnectionId } from "@/lib/social-board-core";
import { syncConnectionTasks, syncPersoTask } from "@/lib/social-board-repo";
import { extraScopesFor } from "@/lib/content-machine-repo";
import { authUrl, finishAuth, getAppKeys } from "@/lib/social-connect";
import { scopeHome, type SocialScope } from "@/lib/social-scope";

export const dynamic = "force-dynamic";

const STATE_COOKIE = "nv_reseaux_state";

/** L'adresse de retour inscrite dans l'app du réseau : le site public en production, l'adresse locale en développement. */
function redirectUri(request: Request, id: ConnectionId): string {
  const origin = new URL(request.url).origin;
  // Exactement l'adresse écrite dans les étapes de Branchements (avec www) : le réseau refuse la moindre différence.
  return /localhost|127\.0\.0\.1/.test(origin) ? callbackUrl(id, origin) : callbackUrl(id);
}

const back = (request: Request, scope: SocialScope, params: Record<string, string>) => {
  const url = new URL(`${scopeHome(scope)}/branchements`, request.url);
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
    // Le témoin dit pour quel compte JP était parti se connecter : « compte:réseau:état ».
    const raw = request.headers.get("cookie")?.match(new RegExp(`${STATE_COOKIE}=([^;]+)`))?.[1];
    const cookie = raw ? decodeURIComponent(raw) : null;
    const scope: SocialScope = cookie?.startsWith("perso:") ? "perso" : "academie";
    const res = (dest: URL) => {
      const r = NextResponse.redirect(dest);
      r.cookies.set(STATE_COOKIE, "", { path: "/api/admin/reseaux", maxAge: 0 });
      return r;
    };
    if (denied) return res(back(request, scope, { erreur: `${info.label} : ${denied.slice(0, 200)}` }));
    if (!cookie || cookie !== `${scope}:${id}:${url.searchParams.get("state")}`)
      return res(back(request, scope, { erreur: `${info.label} : la connexion a expiré, recommencer « Brancher ».` }));
    try {
      const account = await finishAuth(id, code!, redirectUri(request, id), scope);
      await logAudit({ actorRole: "admin", actorLabel: "JP", action: "reseau_branche", entityType: "app_settings", entityId: `reseau_${id}`, entityLabel: `${info.label} branché : ${account}${scope === "perso" ? " · compte personnel de JP" : ""}` }).catch(() => undefined);
      await (scope === "perso" ? syncPersoTask() : syncConnectionTasks()).catch(() => undefined);
      return res(back(request, scope, { ok: `${info.label} branché : ${account}` }));
    } catch (e) {
      return res(back(request, scope, { erreur: `${info.label} : ${e instanceof Error ? e.message : "échec"}` }));
    }
  }

  const scope: SocialScope = url.searchParams.get("compte") === "perso" ? "perso" : "academie";
  const conn = await getAppKeys(id, scope);
  if (!conn) return NextResponse.redirect(back(request, scope, { erreur: `${info.label} : entrer d'abord les deux clés de l'application.` }));
  const state = randomBytes(16).toString("hex");
  // Publier et répondre ne sont demandés à Meta que si JP a activé lui-même ces interrupteurs (Agents du contenu).
  const extra = scope === "perso" ? [] : await extraScopesFor(id).catch(() => []);
  const r = NextResponse.redirect(authUrl(id, conn, redirectUri(request, id), state, extra));
  r.cookies.set(STATE_COOKIE, `${scope}:${id}:${state}`, { path: "/api/admin/reseaux", httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 900 });
  return r;
}
