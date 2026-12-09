import { Wrench } from "lucide-react";
import Link from "next/link";

import { Container } from "@/components/container";
import { sectionOf, type MaintenanceSection } from "@/lib/family-maintenance";

/** Page d'une section de l'espace famille en maintenance : visible dans le menu, bloquée avec un message. */
export function FamilyMaintenancePage({ section }: { section: MaintenanceSection }) {
  const s = sectionOf(section);
  return (
    <section className="insc-hero">
      <Container className="max-w-2xl">
        <div className="fam-hello">
          <p>{s.label}</p>
          <h1>Bientôt de retour</h1>
        </div>
        <FamilyMaintenanceNote section={section} />
        <p style={{ marginTop: "1rem" }}>
          <Link href="/compte/espace" className="parent-link">
            ← Retour à l&apos;accueil
          </Link>
        </p>
      </Container>
    </section>
  );
}

export function FamilyMaintenanceNote({ section }: { section: MaintenanceSection }) {
  const s = sectionOf(section);
  return (
    <div className="parent-card" role="status" style={{ display: "flex", gap: "0.75rem", alignItems: "flex-start" }}>
      <Wrench aria-hidden strokeWidth={1.75} style={{ flex: "none", width: 22, height: 22, color: "var(--adm-accent)" }} />
      <div>
        <p style={{ margin: 0, fontWeight: 600 }}>En maintenance</p>
        <p className="parent-muted" style={{ margin: "0.25rem 0 0" }}>
          {s.message}
        </p>
      </div>
    </div>
  );
}
