import type { Metadata } from "next";
import { Check } from "lucide-react";

import { Container } from "@/components/container";
import { EmailCheckBanner } from "@/components/email-check-banner";
import { ChangePasswordForm, ImageConsentForm, ProfileForm } from "@/components/family-account-forms";
import { getConsents } from "@/lib/family-todo-repo";
import { requireParentUserId } from "@/lib/parent-auth";
import { getFamilyRegistrations, getParentAccount, isParentEmailVerified } from "@/lib/parent-repo";

export const metadata: Metadata = { title: "Mon compte | Espace famille", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Mon compte : nom, courriel confirmé, mot de passe, et l'autorisation photo et vidéo de chaque fille. */
export default async function ReglagesPage() {
  const userId = await requireParentUserId();
  const [account, family] = await Promise.all([getParentAccount(userId), getFamilyRegistrations(userId)]);
  const [verified, consents] = await Promise.all([account?.email ? isParentEmailVerified(userId, account.email) : false, getConsents(family)]);
  return (
    <section className="insc-hero">
      <Container className="max-w-2xl">
        <div className="fam-hello">
          <p>Espace famille</p>
          <h1>Mon compte</h1>
        </div>
        <div style={{ display: "grid", gap: 16 }}>
          {!verified ? <EmailCheckBanner /> : null}
          <div className="parent-card" style={{ display: "grid", gap: 12 }}>
            <h2 style={{ margin: 0 }}>Vos coordonnées</h2>
            <div>
              <p className="parent-muted" style={{ margin: 0, fontSize: "0.85rem" }}>Courriel</p>
              <p style={{ margin: "2px 0 0", overflowWrap: "anywhere", display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                {account?.email}
                {verified ? <span style={{ display: "inline-flex", gap: 4, alignItems: "center", color: "var(--adm-good)", fontSize: "0.85rem", fontWeight: 600 }}><Check size={14} aria-hidden /> confirmé</span> : null}
              </p>
              <p className="parent-muted" style={{ margin: "4px 0 0", fontSize: "0.82rem" }}>Pour changer de courriel, écrivez-nous à info@newvalkyria.com.</p>
            </div>
            <ProfileForm fullName={account?.fullName ?? ""} />
          </div>

          <div className="parent-card" id="photos" style={{ display: "grid", gap: 16, scrollMarginTop: 80 }}>
            <div>
              <h2 style={{ margin: 0 }}>Photos et vidéos</h2>
              <p className="parent-muted" style={{ margin: "6px 0 0", fontSize: "0.9rem" }}>
                Acceptez-vous que New Valkyria publie des photos ou des vidéos de votre fille prises pendant les activités : le fil des championnes de cet espace, le site web et les réseaux sociaux de l&apos;académie ? C&apos;est facultatif. Sans votre accord, aucune photo d&apos;elle n&apos;est publiée, et elle garde tous ses points.
              </p>
            </div>
            {!verified ? (
              <p className="parent-muted" style={{ margin: 0 }}>Confirmez d&apos;abord votre courriel, en haut de la page.</p>
            ) : consents.length ? (
              consents.map((c) => <ImageConsentForm key={c.registrationId} registrationId={c.registrationId} firstName={c.firstName} initial={c.state} />)
            ) : (
              <p className="parent-muted" style={{ margin: 0 }}>Aucune joueuse reliée à votre compte pour l&apos;instant.</p>
            )}
          </div>

          <div className="parent-card" style={{ display: "grid", gap: 12 }}>
            <h2 style={{ margin: 0 }}>Mot de passe</h2>
            <ChangePasswordForm />
          </div>
        </div>
      </Container>
    </section>
  );
}
