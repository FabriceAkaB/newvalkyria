import Link from "next/link";

import { LetterActions } from "@/components/admin-letters";
import { requireAdmin } from "@/lib/admin-auth";
import { localDay } from "@/lib/trial-funnel";
import { quizLine, quizStats, welcomeLetter } from "@/lib/trial-quiz";
import { getQuizFamilies } from "@/lib/trial-quiz-repo";
import { dayFr } from "@/lib/trial-schedule";

export const metadata = { title: "Quiz et lettres — Admin", robots: "noindex" };
export const dynamic = "force-dynamic";

/** « Trouver son groupe » : ce que les familles répondent, et les lettres à imprimer puis à poster. Admin et gérante. */
export default async function LettresPage() {
  await requireAdmin();
  const families = await getQuizFamilies();
  const stats = quizStats(families.map((f) => ({ quiz: f.quiz, city: f.city })));
  const toPost = families.filter((f) => f.address && !f.postedAt);
  const lists = [["Niveau", stats.levels], ["Ce qui compte", stats.goals], ["Villes", stats.cities.slice(0, 6)]] as const;
  return (
    <div className="admin-content">
      <div className="admin-section mda" style={{ maxWidth: 1000 }}>
        <header>
          <h1 className="mda-h1">{toPost.length ? `${toPost.length} lettre${toPost.length > 1 ? "s" : ""} à poster` : "Aucune lettre à poster"}</h1>
          <p className="mda-lead">
            Les familles arrivent par <Link href="/trouver-son-groupe" target="_blank">Trouver son groupe</Link>. Seules celles qui ont accepté d&apos;en recevoir une ont une lettre. Imprime, signe à la main, poste.
          </p>
        </header>
        {families.length ? (
          <section className="mda-card" style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
            {lists.map(([title, rows]) => (
              <div key={title}>
                <h2 className="mda-h2" style={{ marginTop: 0 }}>{title}</h2>
                {rows.map((r) => <p key={r.label} style={{ margin: "4px 0", display: "flex", justifyContent: "space-between", gap: 12 }}><span>{r.label}</span><b>{r.count}</b></p>)}
              </div>
            ))}
            {stats.waiting ? <p className="mda-muted" style={{ gridColumn: "1 / -1", margin: 0 }}>{stats.waiting} famille{stats.waiting > 1 ? "s" : ""} sans groupe à l&apos;horaire pour l&apos;âge de leur fille : c&apos;est une demande à combler.</p> : null}
          </section>
        ) : null}
        <section className="mda-card" style={{ display: "grid", gap: 0, padding: 0 }}>
          {!families.length ? <p className="admin-empty-text" style={{ padding: "16px 20px" }}>Personne n&apos;a encore répondu au quiz. Partage newvalkyria.com/trouver-son-groupe.</p> : null}
          {families.map((f) => (
            <div key={f.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "14px 20px", borderTop: "1px solid var(--adm-line)" }}>
              <div style={{ flex: "1 1 280px", minWidth: 0, display: "grid", gap: 2 }}>
                <strong>{f.girl}</strong>
                <span className="mda-muted">{[f.parentName, f.city, dayFr(localDay(f.createdAt))].filter(Boolean).join(" · ")}</span>
                <span className="mda-muted">{quizLine(f.quiz)}</span>
                <span className="mda-muted">{f.address ? `${f.address.street}, ${f.address.city} ${f.address.postal}` : "Pas de lettre : la famille n'a pas coché la case."}</span>
              </div>
              {f.address ? <LetterActions id={f.id} posted={f.postedAt ? dayFr(localDay(f.postedAt)) : null} to={[f.parentName, f.address.street, `${f.address.city} (Québec) ${f.address.postal}`]} paragraphs={welcomeLetter({ parentName: f.parentName, girl: f.girl, quiz: f.quiz })} /> : null}
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
