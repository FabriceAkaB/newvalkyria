import { NextResponse, type NextRequest } from "next/server";

import { ADMIN_COOKIE_NAME } from "@/lib/admin-session-cookie";

/** Premier verrou de l'admin (JP, 2 déc. 2026 : sans session, on voyait passer le menu de l'admin avant d'être renvoyé
 *  à la connexion). Sans cookie de session, une page /admin/… n'est jamais rendue : renvoi direct à la connexion.
 *  La session elle-même est vérifiée en base par la mise en page de l'admin et par chaque page (`requireAdmin`). */
export function proxy(request: NextRequest) {
  if (request.cookies.get(ADMIN_COOKIE_NAME)?.value) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = "/admin";
  url.search = "";
  return NextResponse.redirect(url, 307);
}

export const config = {
  // Toutes les pages sous /admin/, jamais la page de connexion /admin elle-même ni les routes /api.
  matcher: ["/admin/:path+"]
};
