import "@/components/social-board.css";
import "@/components/personal-brand.css";

import { ExternalLink } from "lucide-react";

import { BrandCopy } from "@/components/brand-copy";
import { JpContacts } from "@/components/jp-contacts";
import { requireAdmin } from "@/lib/admin-auth";
import { demandOf, GROUP_SIZE, WANTS } from "@/lib/jp-hub";
import { getFunnel, listContacts } from "@/lib/jp-hub-repo";
import { networkLabel } from "@/lib/marketing-posts-core";
import { bioLink, BRAND_NETWORKS } from "@/lib/personal-brand";

export const metadata = { title: "Ma marque — Ma page de liens", robots: "noindex" };
export const dynamic = "force-dynamic";

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : "—");

/** Ma page de liens (JP, 25 déc. 2026) : combien passent, où ils décrochent, qui attend quoi, et quel groupe ouvrir. */
export default async function MarqueLiensPage() {
  await requireAdmin({ roles: ["admin"] });
  const [rows, f] = await Promise.all([listContacts(), getFunnel(30)]);
  const demand = demandOf(rows);
  const open = rows.filter((r) => r.draft && r.status === "nouveau").length;
  return (
    <div className="admin-content">
      <div className="sb" style={{ maxWidth: 980 }}>
        <header className="sb-head">
          <div>
            <p className="sb-eyebrow">Ma marque · JP Coach</p>
            <h1>Ma page de liens</h1>
            <p className="sb-lead">Tes vidéos amènent du monde ici. La page prend le nom, le numéro et le courriel, puis mène chaque personne à ce qu&apos;elle cherche.</p>
          </div>
          <a className="sb-btn sb-btn-primary" href="/jp" target="_blank" rel="noreferrer"><ExternalLink size={15} aria-hidden />Voir ma page</a>
        </header>
        <div className="sb-kpis">
          <div className="sb-kpi"><p className="sb-kpi-label">Ont ouvert la page</p><p className="sb-kpi-value">{f.seen}</p><p className="sb-kpi-sub">30 derniers jours</p></div>
          <div className="sb-kpi"><p className="sb-kpi-label">Ont laissé leurs infos</p><p className="sb-kpi-value">{f.reached}</p><p className="sb-kpi-sub">{pct(f.reached, f.seen)} de ceux qui ouvrent</p></div>
          <div className="sb-kpi"><p className="sb-kpi-label">Se sont rendus au bout</p><p className="sb-kpi-value">{f.finished}</p><p className="sb-kpi-sub">{pct(f.finished, f.reached)} de ceux qui laissent leurs infos</p></div>
          <div className="sb-kpi"><p className="sb-kpi-label">Partis en chemin, gardés</p><p className="sb-kpi-value">{open}</p><p className="sb-kpi-sub">Un mot est prêt pour chacun</p></div>
        </div>
        <JpContacts rows={rows} />
        <section className="sb-card">
          <div className="sb-card-head"><h2>Quel groupe ouvrir en premier</h2></div>
          {demand.length ? (
            <ul className="jc-demand">
              {demand.map((d) => (
                <li key={`${d.age}${d.zone}${d.gender}`} data-ready={d.count >= GROUP_SIZE}>
                  <strong>{d.count}</strong>
                  <span>
                    {d.gender}, {d.age} · {d.zone}
                    <small>{WANTS.filter((w) => d.wants[w.id]).map((w) => `${w.label} : ${d.wants[w.id]}`).join(" · ") || "Venus pour le plan gratuit"}</small>
                  </span>
                  {d.count >= GROUP_SIZE ? <em>Assez pour un groupe</em> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="sb-empty">Dès que des gens répondent, tu vois ici combien attendent, par âge et par région. À {GROUP_SIZE} personnes semblables, tu as de quoi ouvrir un groupe.</p>
          )}
        </section>
        <section className="sb-card">
          <div className="sb-card-head"><h2>Le lien à mettre dans chaque bio</h2></div>
          <div className="pb-links">
            {BRAND_NETWORKS.map((n) => (
              <div key={n}><span>{networkLabel(n)}</span><BrandCopy text={bioLink(n)} /></div>
            ))}
          </div>
          <p className="sb-muted" style={{ marginTop: 12 }}>C&apos;est la même page partout. La fin du lien dit seulement de quel réseau la personne arrive.</p>
        </section>
      </div>
    </div>
  );
}
