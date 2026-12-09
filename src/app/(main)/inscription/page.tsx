import type { Metadata } from "next";

import { InscriptionContent } from "@/components/inscription-content";

export const metadata: Metadata = {
  title: "Inscription soccer pour filles, Automne–Hiver 2027 | New Valkyria",
  description:
    "Inscriptions ouvertes à l'école de soccer 100 % filles, saison Automne–Hiver 2027 : Sainte-Thérèse, Prévost et Terrebonne, horaire complet et cinq programmes (NV, TV, TVA, SV, SVA) avec leurs tarifs. Essai gratuit.",
  alternates: { canonical: "/inscription" }
};

export default function InscriptionPage() {
  return <InscriptionContent />;
}
