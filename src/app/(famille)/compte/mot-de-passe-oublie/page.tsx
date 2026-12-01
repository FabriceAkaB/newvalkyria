import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/container";
import { ForgotPasswordForm } from "@/components/family-account-forms";

export const metadata: Metadata = { title: "Mot de passe oublié | Espace famille", robots: "noindex" };

/** « J'ai oublié mon mot de passe » : un lien de 2 heures au courriel du compte. */
export default function MotDePasseOubliePage() {
  return (
    <section className="insc-hero">
      <Container className="max-w-md">
        <div className="fam-hello">
          <p>Espace famille</p>
          <h1>Mot de passe oublié</h1>
        </div>
        <div style={{ display: "grid", gap: 20 }}>
          <ForgotPasswordForm />
          <Link href="/compte" className="parent-link">Retour à la connexion</Link>
        </div>
      </Container>
    </section>
  );
}
