import Link from "next/link";

import { KnowledgeCard, KnowledgeForm } from "@/components/jp-space";
import { requireAdmin } from "@/lib/admin-auth";
import { KNOWLEDGE_STATUS_LABEL, SOURCE_LABEL } from "@/lib/jp-core";
import { getKnowledge } from "@/lib/jp-repo";

export const metadata = { title: "Mon 2e cerveau — Espace JP", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Le 2e cerveau de JP (10 déc. 2026) : ses idées et ses pensées (type « Mon idée »), et ce qu'il accumule (livres, vidéos,
 *  cours, mentors), ce qu'il en retient et comment il l'applique. Une idée dictée à Claude Code s'enregistre ici. */
export default async function ConnaissancesPage({ searchParams }: { searchParams: Promise<{ tag?: string; q?: string; type?: string }> }) {
  await requireAdmin({ roles: ["admin"] });
  const { tag, q, type } = await searchParams;
  const all = await getKnowledge();
  const tags = [...new Set(all.flatMap((k) => k.tags))].sort((a, b) => a.localeCompare(b, "fr"));
  const needle = q?.trim().toLowerCase();
  const ideas = all.filter((k) => k.source_type === "idee").length;
  const shown = all.filter((k) => (!type || k.source_type === type) && (!tag || k.tags.includes(tag)) && (!needle || [k.title, k.author, k.lessons, k.apply_to].some((x) => x?.toLowerCase().includes(needle))));
  const toApply = all.filter((k) => k.apply_to && !k.applied).length;
  return (
    <div className="admin-content">
      <div className="admin-section mda" style={{ maxWidth: 1000 }}>
        <header>
          <p className="mda-eyebrow">Mes idées, mes pensées, ce que j&apos;apprends</p>
          <h1 className="mda-h1">Mon 2e cerveau</h1>
          <p className="mda-lead">
            Une fiche par idée ou pensée, et par livre, vidéo, cours ou conseil de mentor : ce que tu en retiens et comment tu l&apos;appliques à l&apos;académie ou à ton image. Dis à Claude Code « note dans mon 2e cerveau » et l&apos;idée arrive ici. {all.length} fiche{all.length > 1 ? "s" : ""}, dont {ideas} idée{ideas > 1 ? "s" : ""}
            {toApply ? `, ${toApply} idée${toApply > 1 ? "s" : ""} pas encore appliquée${toApply > 1 ? "s" : ""}` : ""}.
          </p>
        </header>

        <section className="mda-card">
          <h2 className="mda-h2" style={{ marginTop: 0 }}>Noter une idée ou une fiche</h2>
          <KnowledgeForm />
        </section>

        <section className="mda-card-flush">
          <div className="mda-card-head">
            <h2 className="mda-h2">{type === "idee" ? "Mes idées" : tag ? `Étiquette « ${tag} »` : "Toutes mes fiches"}</h2>
            <form style={{ display: "flex", gap: 8 }}>
              {tag ? <input type="hidden" name="tag" value={tag} /> : null}
              <input className="admin-input" name="q" placeholder="Chercher" defaultValue={q ?? ""} style={{ maxWidth: 200 }} />
            </form>
          </div>
          {tags.length ? (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", padding: "12px 20px 0" }}>
              <Link href="/admin/moi/connaissances" className="mda-pill" style={{ textDecoration: "none", fontWeight: tag || type ? 400 : 700 }}>
                Toutes
              </Link>
              <Link href="/admin/moi/connaissances?type=idee" className="mda-pill" style={{ textDecoration: "none", fontWeight: type === "idee" ? 700 : 400 }}>
                Mes idées
              </Link>
              {tags.map((t) => (
                <Link key={t} href={`/admin/moi/connaissances?tag=${encodeURIComponent(t)}`} className="mda-pill" style={{ textDecoration: "none", fontWeight: t === tag ? 700 : 400 }}>
                  {t}
                </Link>
              ))}
            </div>
          ) : null}
          {shown.length ? (
            <ul className="mda-tasks">
              {shown.map((k) => (
                <KnowledgeCard key={k.id} k={k} sourceLabel={SOURCE_LABEL[k.source_type]} statusLabel={KNOWLEDGE_STATUS_LABEL[k.status]} />
              ))}
            </ul>
          ) : (
            <p style={{ padding: "14px 20px", margin: 0, fontSize: "0.88rem", color: "var(--adm-text-3)" }}>{all.length ? "Aucune fiche ne correspond." : "Ta première fiche : $100M Offers d'Alex Hormozi ?"}</p>
          )}
        </section>
      </div>
    </div>
  );
}
