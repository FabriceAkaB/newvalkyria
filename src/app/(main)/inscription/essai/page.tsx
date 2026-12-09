import type { Metadata } from "next";

import { InscriptionContent } from "@/components/inscription-content";

export const metadata: Metadata = {
  title: "Faire un essai gratuit | New Valkyria",
  description: "Réservez une pratique d'essai gratuite pour votre fille avec New Valkyria, l'académie de soccer 100 % filles des Laurentides : une vraie pratique avec son groupe d'âge, sans engagement.",
  alternates: { canonical: "/inscription/essai" }
};

export default function EssaiPage() {
  return <InscriptionContent variant="trial" />;
}
