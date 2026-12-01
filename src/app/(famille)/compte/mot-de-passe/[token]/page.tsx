import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/container";
import { NewPasswordForm } from "@/components/family-account-forms";
import { checkParentReset } from "@/lib/parent-password-repo";

export const metadata: Metadata = { title: "Nouveau mot de passe | Espace famille", robots: "noindex", referrer: "no-referrer" };
export const dynamic = "force-dynamic";

/** Le lien reçu par courriel : choisir son nouveau mot de passe. */
export default async function NouveauMotDePassePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ok = await checkParentReset(token).catch(() => null);
  return (
    <section className="insc-hero">
      <Container className="max-w-md">
        <div className="fam-hello">
          <p>Espace famille</p>
          <h1>{ok ? "Choisir un nouveau mot de passe" : "Ce lien n'est plus valide"}</h1>
        </div>
        {ok ? (
          <NewPasswordForm token={token} />
        ) : (
          <div className="parent-card">
            <p className="parent-muted" style={{ margin: 0 }}>
              Un lien sert une seule fois et dure 2 heures. <Link href="/compte/mot-de-passe-oublie" className="parent-link">Demander un nouveau lien</Link>
            </p>
          </div>
        )}
      </Container>
    </section>
  );
}
