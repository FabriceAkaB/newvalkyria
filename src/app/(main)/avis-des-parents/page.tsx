import type { Metadata } from "next";

import { Container } from "@/components/container";
import { ParentQuotes } from "@/components/parent-quotes";
import { SeoTrialCta } from "@/components/seo-city-parts";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Avis des parents | New Valkyria, soccer pour filles",
  description: "Ce que les parents des joueuses de New Valkyria disent de l'école de soccer pour filles, dans leurs mots.",
  alternates: { canonical: "/avis-des-parents" }
};

export default function AvisDesParentsPage() {
  return (
    <>
      <section className="nv-section-band-dark" style={{ paddingTop: "8rem" }}>
        <Container>
          <span className="nv-label">Avis des parents</span>
          <h1 className="nv-heading">Dans les mots des parents</h1>
          <p style={{ color: "rgba(255,255,255,0.7)", maxWidth: 640, lineHeight: 1.7 }}>
            Chaque saison, les parents nous donnent leur avis avant de lire le bulletin de leur fille. Ceux qui l&apos;ont permis sont ici, tels qu&apos;ils les ont écrits, avec leur prénom seulement.
          </p>
        </Container>
      </section>
      <ParentQuotes limit={60} more={false} />
      <SeoTrialCta />
    </>
  );
}
