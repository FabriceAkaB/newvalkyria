import { Cake } from "lucide-react";

import { BirthdayCard } from "@/components/admin-birthday-card";
import { requireAdmin } from "@/lib/admin-auth";
import { collectGirls, getBirthdayOverview, torontoDay } from "@/lib/birthday-messages-repo";

export const metadata = { title: "Anniversaires — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const stat = (label: string, value: number) => (
  <div className="admin-stat-card">
    <p className="mda-muted" style={{ margin: 0, fontSize: "0.75rem" }}>{label}</p>
    <p style={{ margin: "4px 0 0", fontSize: "1.5rem", fontWeight: 600, color: "var(--adm-text)", fontVariantNumeric: "tabular-nums" }}>{value}</p>
  </div>
);

/** Anniversaires des filles (JP, 17 déc. 2026) : un message pré-autorisé par fille, qui part tout seul au parent le
 *  matin de sa fête. Ici : combien sont prêts, les prochaines fêtes, et chaque texte à relire, modifier ou mettre en pause. */
export default async function BirthdaysPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const today = torontoDay();
  const [o, { missingDob }] = await Promise.all([getBirthdayOverview(today), collectGirls(today)]);
  const in30 = new Date(Date.parse(`${today}T12:00:00Z`) + 30 * 86_400_000).toISOString().slice(0, 10);
  const soon = o.list.filter((r) => r.next <= in30);
  const later = o.list.filter((r) => r.next > in30);

  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <header>
          <p className="mda-eyebrow">Communications · familles</p>
          <h1 className="mda-h1">Anniversaires des filles</h1>
          <p className="mda-lead">
            Chaque fille qu&apos;on connaît (inscrite, venue à l&apos;essai, ancienne) a son message de bonne fête déjà écrit et autorisé. Il part tout seul au parent le matin de sa fête, entre 8 h et 20 h, une fois par année. Il est refait chaque matin avec ce qu&apos;on sait d&apos;elle (groupe, séances, titres de championne, matchs), sauf si vous l&apos;avez modifié. Jamais d&apos;offre ni de prix.
          </p>
        </header>

        <section className="mda-card" style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
          <Cake size={28} aria-hidden style={{ color: "var(--adm-accent)" }} />
          <div>
            <p style={{ margin: 0, fontSize: "2.25rem", fontWeight: 600, color: "var(--adm-text)", fontVariantNumeric: "tabular-nums" }}>{o.active}</p>
            <p className="mda-muted" style={{ margin: 0 }}>messages de bonne fête prêts et autorisés{o.total > o.active ? ` (${o.total - o.active} en pause)` : ""}</p>
          </div>
        </section>

        <div className="admin-stats" style={{ marginTop: 16 }}>
          {stat("Inscrites", o.byRelation.membre)}
          {stat("Venues à l'essai", o.byRelation.essai)}
          {stat("Anciennes et autres", o.byRelation.ancienne + o.byRelation.contact)}
          {stat("Personnalisés avec ses données", o.personalized)}
        </div>

        <h2 className="mda-h" style={{ marginTop: 28 }}>Les 30 prochains jours</h2>
        {soon.length ? (
          <div style={{ display: "grid", gap: 12 }}>
            {soon.map((r) => <BirthdayCard key={r.id} row={r} today={today} />)}
          </div>
        ) : (
          <p className="mda-muted">Aucune fête dans les 30 prochains jours.</p>
        )}

        {missingDob.length ? (
          <>
            <h2 className="mda-h" style={{ marginTop: 28 }}>Sans date de naissance ({missingDob.length})</h2>
            <p className="mda-muted" style={{ marginTop: 0 }}>Ces filles n&apos;ont pas de date de naissance dans nos fiches : leur message se crée tout seul dès que la date est ajoutée (inscription ou profil de l&apos;espace famille).</p>
            <p style={{ fontSize: "0.875rem", color: "var(--adm-text-2)", lineHeight: 1.6 }}>{missingDob.map((m) => m.name).join(" · ")}</p>
          </>
        ) : null}

        <details style={{ marginTop: 28 }}>
          <summary className="mda-h" style={{ cursor: "pointer" }}>Toutes les autres fêtes de l&apos;année ({later.length})</summary>
          <div style={{ display: "grid", gap: 12, marginTop: 12 }}>
            {later.map((r) => <BirthdayCard key={r.id} row={r} today={today} />)}
          </div>
        </details>
      </div>
    </div>
  );
}
