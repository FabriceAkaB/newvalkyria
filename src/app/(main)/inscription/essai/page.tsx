import type { Metadata } from "next";

import { InscriptionContent } from "@/components/inscription-content";

export const metadata: Metadata = {
  title: "Essai gratuit de soccer pour filles | New Valkyria",
  description: "Réservez une pratique d'essai gratuite pour votre fille avec New Valkyria, l'école de soccer 100 % filles des Laurentides et de Lanaudière (Sainte-Thérèse, Prévost, Terrebonne) : une vraie pratique avec son groupe d'âge, sans engagement.",
  alternates: { canonical: "/inscription/essai" }
};

export default function EssaiPage() {
  return <InscriptionContent variant="trial" />;
}
