import type { Metadata } from "next";

import { AccessLinkForm } from "@/components/access-link-form";
import { isPasswordLinkValid } from "@/lib/admin-password-link-repo";

export const metadata: Metadata = { title: "Mon mot de passe — New Valkyria", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

/** Lien personnel de la gérante : choisir son mot de passe de l'admin. Ouvrir la page n'use pas le lien. */
export default async function AccesPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const valid = await isPasswordLinkValid(token);
  return (
    <section style={{ background: "#fff", borderRadius: 14, padding: "24px 20px", border: "1px solid #e6e0ee", maxWidth: 460, margin: "0 auto" }}>
      <h1 style={{ margin: 0, fontSize: "1.35rem", lineHeight: 1.3 }}>{valid ? "Choisis ton mot de passe" : "Ce lien n'est plus valide"}</h1>
      {valid ? <AccessLinkForm token={token} /> : <p style={{ margin: "12px 0 0", lineHeight: 1.55 }}>Il a déjà servi ou il a plus de 24 heures. Demande un nouveau lien à JP.</p>}
    </section>
  );
}
