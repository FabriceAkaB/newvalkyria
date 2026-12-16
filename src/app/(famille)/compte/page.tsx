import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccountAuthForm } from "@/components/account-auth-form";
import { Container } from "@/components/container";
import { getParentUserId } from "@/lib/parent-auth";

export const metadata: Metadata = {
  title: "Espace famille | New Valkyria",
  robots: "noindex"
};
export const dynamic = "force-dynamic";

export default async function ComptePage({ searchParams }: { searchParams: Promise<{ creer?: string }> }) {
  const { creer } = await searchParams;
  const userId = await getParentUserId();
  if (userId) redirect("/compte/espace");

  return (
    <section className="insc-hero">
      <Container className="max-w-md">
        <div className="insc-hero-inner">
          <p className="text-xs uppercase tracking-[0.2em] text-accent-soft">Espace famille</p>
          <h1 className="insc-hero-title">La saison de votre fille</h1>
          <p className="insc-hero-sub">
            Ses pratiques, ses points, sa progression, ses matchs filmés et vos reçus, au même endroit.
          </p>
        </div>
        <AccountAuthForm initialMode={creer ? "signup" : "signin"} />
      </Container>
    </section>
  );
}
