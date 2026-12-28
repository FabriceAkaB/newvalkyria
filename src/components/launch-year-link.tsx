import Link from "next/link";

/** Une ligne de contexte en haut d'une page du lancement, avec un seul lien utile. */
export function LaunchYearLink({ text, href = "/admin/lancement/plan-maitre", label = "Vue d'ensemble & Budgets" }: { text: string; href?: string; label?: string }) {
  return (
    <p className="mda-muted" style={{ margin: "0 0 16px" }}>
      {text} <Link href={href} style={{ color: "var(--adm-accent)", fontWeight: 500 }}>{label}</Link>
    </p>
  );
}
