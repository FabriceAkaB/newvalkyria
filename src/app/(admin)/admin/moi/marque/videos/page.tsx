import "@/components/social-board.css";
import "@/components/personal-brand.css";

import Link from "next/link";

import { ShootCard, ShootForm } from "@/components/jp-shoots";
import { requireAdmin } from "@/lib/admin-auth";
import { longDate } from "@/lib/content-format";
import { linesOf, nextVideos } from "@/lib/personal-brand";
import { getBrand } from "@/lib/personal-brand-repo";
import { addDaysIso, torontoDay } from "@/lib/social-board-core";
import type { Shoot } from "@/lib/video-shoots-core";
import { getShoots } from "@/lib/video-shoots-repo";

export const metadata = { title: "Ma marque — Mes vidéos", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Mes vidéos : le calendrier de JP Coach (les mêmes fiches que « Mes tournages », compte « jpcoach »). */
export default async function MarqueVideosPage() {
  await requireAdmin({ roles: ["admin"] });
  const today = torontoDay(new Date().toISOString());
  const tomorrow = addDaysIso(today, 1);
  const [all, brand] = await Promise.all([getShoots(), getBrand()]);
  const v = nextVideos(all.filter((s) => s.account === "jpcoach"), today);
  const phrases = linesOf(brand.sections.phrases);
  const pains = linesOf(brand.sections.douleurs);
  const list = (items: Shoot[]) => (
    <div style={{ display: "grid", gap: 8 }}>
      {items.map((s) => (
        <ShootCard key={s.id} s={s} tomorrow={tomorrow} calendar />
      ))}
    </div>
  );
  return (
    <div className="admin-content">
      <div className="sb" style={{ maxWidth: 900 }}>
        <header className="sb-head">
          <div>
            <p className="sb-eyebrow">Ma marque · JP Coach</p>
            <h1>Mes vidéos</h1>
            <p className="sb-lead">
              {v.dated.length ? (
                <>
                  <strong>{v.dated.length}</strong> vidéo{v.dated.length > 1 ? "s" : ""} à venir, jusqu&apos;au {longDate(v.dated.at(-1)!.publish_on!)}.
                </>
              ) : (
                "Aucune vidéo avec une date pour l'instant."
              )}{" "}
              Les mêmes fiches sont dans <Link href="/admin/moi/tournages">Mes tournages</Link>.
            </p>
          </div>
        </header>

        {v.late.length ? (
          <section className="sb-card sb-tone-warn">
            <div className="sb-card-head">
              <h2>Date passée, pas encore publiées ({v.late.length})</h2>
            </div>
            {list(v.late)}
          </section>
        ) : null}

        <section className="sb-card">
          <div className="sb-card-head">
            <h2>À venir</h2>
            <span className="sb-muted">Par date de publication</span>
          </div>
          {v.dated.length ? list(v.dated) : <p className="sb-empty">Donne une date de publication à une idée, ou ajoute une vidéo plus bas.</p>}
        </section>

        <section className="sb-card">
          <div className="sb-card-head">
            <h2>Mes idées ({v.ideas.length})</h2>
          </div>
          {v.ideas.length ? <div style={{ marginBottom: 12 }}>{list(v.ideas)}</div> : null}
          <details className="pb-details">
            <summary>Ajouter une vidéo</summary>
            <ShootForm calendar account="jpcoach" />
          </details>
        </section>

        {phrases.length || pains.length ? (
          <section className="sb-card">
            <div className="sb-card-head">
              <h2>Pour écrire la prochaine</h2>
              <Link href="/admin/moi/marque/cahier">Mon cahier →</Link>
            </div>
            <div className="sb-grid">
              {pains.length ? (
                <div>
                  <p className="sb-day">Ce qui fait mal au parent</p>
                  <ul className="pb-lines">
                    {pains.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {phrases.length ? (
                <div>
                  <p className="sb-day">Mes phrases fortes</p>
                  <ul className="pb-lines">
                    {phrases.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        <p className="sb-muted">JP Coach filme tout le monde, gars et filles. Un enfant : seulement avec l&apos;autorisation écrite de ses parents.</p>

        {v.done.length ? (
          <section className="sb-card">
            <details className="pb-details">
              <summary>Publiées ({v.done.length})</summary>
              {list(v.done)}
            </details>
          </section>
        ) : null}
      </div>
    </div>
  );
}
