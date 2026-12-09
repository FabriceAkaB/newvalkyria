/** Sections de l'espace famille « en maintenance » (JP, 9 déc. 2026 : Valkyria Lab et le suivi des points restent
 *  visibles dans le menu mais bloqués avec un message tant qu'on y travaille). Réglage `app_settings`
 *  « espace_famille_maintenance » (liste JSON des sections) ; sans réglage, les deux sont en maintenance.
 *  JP les rouvre dans Admin › Aperçu › Validation. Pur, testé (family-maintenance.test.ts). */

export const MAINTENANCE_SECTIONS = [
  {
    id: "lab",
    label: "Valkyria Lab",
    pages: ["/compte/lab"],
    message: "Le Valkyria Lab est en maintenance : on prépare les nouvelles routines de ball mastery à faire à la maison. Il revient très bientôt."
  },
  {
    id: "points",
    label: "Points Valkyria",
    pages: ["/compte/points", "/compte/championne"],
    message: "Le suivi des points est en maintenance : on améliore le calcul et les récompenses. Les points de votre fille sont bien gardés et reviennent très bientôt."
  }
] as const;

export type MaintenanceSection = (typeof MAINTENANCE_SECTIONS)[number]["id"];
export const DEFAULT_MAINTENANCE: MaintenanceSection[] = ["lab", "points"];
export const MAINTENANCE_KEY = "espace_famille_maintenance";

export const isMaintenanceSection = (x: unknown): x is MaintenanceSection => MAINTENANCE_SECTIONS.some((s) => s.id === x);

/** Lit le réglage : liste de sections (ou texte JSON de cette liste). Sans réglage lisible : les deux en maintenance. */
export function readMaintenance(raw: unknown): Set<MaintenanceSection> {
  let v = raw;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      v = null;
    }
  }
  if (!Array.isArray(v)) return new Set(DEFAULT_MAINTENANCE);
  return new Set(v.filter(isMaintenanceSection));
}

export const sectionOf = (id: MaintenanceSection) => MAINTENANCE_SECTIONS.find((s) => s.id === id)!;

/** La section d'une adresse de l'espace famille, si elle en a une. */
export function sectionForPath(path: string): MaintenanceSection | null {
  for (const s of MAINTENANCE_SECTIONS) if (s.pages.some((p) => path === p || path.startsWith(`${p}/`))) return s.id;
  return null;
}
