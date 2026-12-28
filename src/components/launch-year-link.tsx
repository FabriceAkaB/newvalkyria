import Link from "next/link";

/** Rappel commun des pages du lancement : deux volets d'argent séparés, un seul calendrier. */
export function LaunchYearLink({ text = "New Valkyria et tes activités perso ont chacune leur argent. Le calendrier, lui, est commun." }: { text?: string }) {
  return (
    <div className="mda-card" style={{ margin: "0 0 16px", display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", justifyContent: "space-between" }}>
      <span>{text}</span>
      <span style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <Link className="admin-btn-ghost" href="/admin/lancement/plan-maitre/ete">Été 2027</Link>
        <Link className="admin-btn-ghost" href="/admin/lancement/plan-maitre/hiver">Hiver 2027-2028</Link>
        <Link className="admin-btn-ghost" href="/admin/lancement/plan-maitre#paie-annuelle">Paie annuelle</Link>
        <Link className="admin-btn-ghost" href="/admin/lancement/plan-maitre#perso">Activités Perso JP</Link>
        <Link className="admin-btn-ghost" href="/admin/lancement/plan-maitre#calendrier-commun">Calendrier commun</Link>
      </span>
    </div>
  );
}
