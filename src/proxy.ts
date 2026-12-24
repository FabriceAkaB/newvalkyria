import { NextResponse, type NextRequest } from "next/server";

import { ADMIN_COOKIE_NAME } from "@/lib/admin-session-cookie";
import { createReloadGuard, TOO_MANY_HTML } from "@/lib/reload-guard";

const reloadsTooMuch = createReloadGuard();

/** Premier verrou de l'admin (JP, 2 déc. 2026 : sans session, on voyait passer le menu de l'admin avant d'être renvoyé
 *  à la connexion). Sans cookie de session, une page /admin/… n'est jamais rendue : renvoi direct à la connexion.
 *  La session elle-même est vérifiée en base par la mise en page de l'admin et par chaque page (`requireAdmin`). */
export function proxy(request: NextRequest) {
  // Espace famille : on passe l'adresse à la mise en page, qui ferme tout sauf le sondage tant qu'il n'est pas répondu.
  if (request.nextUrl.pathname.startsWith("/compte")) {
    // Une page qui se recharge en boucle s'arrête ici, avant tout calcul (voir reload-guard.ts).
    const session = request.cookies.get("nv_parent_session")?.value;
    if (session && request.method === "GET" && reloadsTooMuch(`${session} ${request.nextUrl.pathname}`))
      return new NextResponse(TOO_MANY_HTML, { status: 429, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "600" } });
    const headers = new Headers(request.headers);
    headers.set("x-nv-path", request.nextUrl.pathname);
    return NextResponse.next({ request: { headers } });
  }
  if (request.cookies.get(ADMIN_COOKIE_NAME)?.value) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = "/admin";
  url.search = "";
  return NextResponse.redirect(url, 307);
}

export const config = {
  // Toutes les pages sous /admin/, jamais la page de connexion /admin elle-même ni les routes /api ; et l'espace famille.
  matcher: ["/admin/:path+", "/compte/:path*"]
};
