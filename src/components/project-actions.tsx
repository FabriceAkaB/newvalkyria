import Link from "next/link";

/** Bouton d'une ligne de « Intérêt des familles » : ouvrir la fiche du projet, ou en commencer une (Chiffrer).
 *  La fiche se crée au premier enregistrement, déjà reliée à la question du sondage ; « On y va » dans la fiche place
 *  le plan de lancement dans les tâches (il remplace « Mettre dans mon agenda », retiré le 4 déc. 2026). */
export function ProjectActions({ projectKey, scenarioId, scheduled }: { projectKey: string; scenarioId: string | null; scheduled: number }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "flex-end", alignItems: "center" }}>
      {scheduled ? <span className="mda-pill" data-tone="good">Étapes dans tes tâches</span> : null}
      <Link className={scenarioId ? "admin-btn-ghost" : "admin-btn-primary"} style={{ minHeight: 40, display: "inline-flex", alignItems: "center", whiteSpace: "nowrap" }} href={scenarioId ? `/admin/lancement/projet?scenario=${scenarioId}` : `/admin/lancement/projet?projet=${encodeURIComponent(projectKey)}`}>
        {scenarioId ? "Ouvrir la fiche" : "Chiffrer"}
      </Link>
    </div>
  );
}
