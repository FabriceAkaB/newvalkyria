import Link from "next/link";

import { CustomerJourney } from "@/components/customer-journey";
import { requireAdmin } from "@/lib/admin-auth";
import { buildTree, countByStatus, kindLabel, NODE_KINDS } from "@/lib/customer-journey-core";
import { getExperiences } from "@/lib/customer-journey-repo";
import { AUDIENCES, audienceOf, IMPROVE_SEASONS } from "@/lib/experience-seeds";

export const metadata = { title: "Expériences client — Familles & inscriptions", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Expériences client (JP, 20 déc. 2026) : un parcours par public (parent, enfant, coach, partenaire, commanditaire,
 *  adversaire, terrain, arbitre, ancienne famille) et, chaque saison, les points à améliorer. Sans `?pour=`, la vue
 *  d'ensemble ; avec, le parcours étape par étape, modifiable. */
export default async function ExperiencesPage({ searchParams }: { searchParams: Promise<{ pour?: string }> }) {
  await requireAdmin();
  const [{ pour }, all] = await Promise.all([searchParams, getExperiences()]);
  const known = AUDIENCES.some((a) => a.id === pour);
  const who = audienceOf(pour);
  const nodes = known ? all.filter((n) => n.audience === who.id) : all;
  const improve = nodes.filter((n) => n.improve_for);
  const seasons = [...new Set([...IMPROVE_SEASONS, ...improve.map((n) => n.improve_for!)])].filter((s) => improve.some((n) => n.improve_for === s));

  return (
    <div className="admin-content">
      <div className="admin-section mda" style={{ maxWidth: 1000 }}>
        <header>
          <p className="mda-eyebrow">{known ? <Link href="/admin/parcours-client">← Tous les publics</Link> : "Chaque saison, un cran plus haut"}</p>
          <h1 className="mda-h1">{known ? `Expérience ${who.label.toLowerCase()}` : "Expériences client"}</h1>
          <p className="mda-lead">{known ? `Ce qu'on veut entendre : ${who.goal}` : "Chaque personne qui touche à l'académie vit un parcours. Ici : où on en est avec chacune, et ce qu'on améliore la prochaine saison."}</p>
        </header>

        {known ? null : (
          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 280px), 1fr))", marginTop: 16 }}>
            {AUDIENCES.map((a) => {
              const mine = all.filter((n) => n.audience === a.id);
              const c = countByStatus(mine);
              const total = c["en-place"] + c["en-cours"] + c.prevu;
              return (
                <Link key={a.id} href={`/admin/parcours-client?pour=${a.id}`} className="mda-card" style={{ margin: 0, textDecoration: "none", color: "var(--adm-text)", display: "grid", gap: 6, alignContent: "start" }}>
                  <strong style={{ fontSize: "1.05rem" }}>{a.label}</strong>
                  <span className="mda-muted" style={{ fontSize: "0.85rem" }}>{a.goal}</span>
                  <span role="img" aria-label={`${c["en-place"]} éléments en place sur ${total}`} style={{ height: 6, borderRadius: 999, background: "var(--adm-surface-3)", overflow: "hidden", marginTop: 6 }}>
                    <span style={{ display: "block", height: "100%", width: `${total ? (c["en-place"] / total) * 100 : 0}%`, background: "var(--adm-good)" }} />
                  </span>
                  <span style={{ fontSize: "0.82rem", color: "var(--adm-text-2)", fontVariantNumeric: "tabular-nums" }}>
                    {c["en-place"]} en place sur {total} · {mine.filter((n) => n.improve_for).length} à améliorer
                  </span>
                </Link>
              );
            })}
          </div>
        )}

        {seasons.length ? (
          <section className="mda-card" style={{ marginTop: 16 }}>
            <h2 className="mda-h" style={{ marginTop: 0 }}>À améliorer, saison par saison</h2>
            {seasons.map((s, i) => {
              const items = improve.filter((n) => n.improve_for === s);
              return (
                <details key={s} open={i === 0} style={{ borderTop: i ? "1px solid var(--adm-line)" : undefined, padding: "10px 0" }}>
                  <summary style={{ cursor: "pointer", minHeight: 28, fontWeight: 600 }}>
                    {s} ({items.length})
                  </summary>
                  <ul style={{ margin: "6px 0 0", paddingLeft: 18, display: "grid", gap: 5 }}>
                    {items.map((n) => (
                      <li key={n.id}>
                        {n.title}
                        {known ? null : <Link href={`/admin/parcours-client?pour=${n.audience}`} className="mda-muted" style={{ fontSize: "0.82rem" }}> · {audienceOf(n.audience).label}</Link>}
                      </li>
                    ))}
                  </ul>
                </details>
              );
            })}
          </section>
        ) : null}

        {known ? (
          <>
            {who.voice ? (
              <p className="mda-muted">
                Pour choisir quoi améliorer, écouter d&apos;abord : <Link href={who.voice.href}>{who.voice.label} →</Link>
              </p>
            ) : null}
            <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: "0.8rem", color: "var(--adm-text-2)", margin: "12px 0" }}>
              {NODE_KINDS.map((k) => (
                <span key={k.id}>
                  {k.icon} {kindLabel(k.id, who)}
                </span>
              ))}
            </div>
            <CustomerJourney tree={buildTree(nodes)} editable audience={who.id} />
          </>
        ) : null}
      </div>
    </div>
  );
}
