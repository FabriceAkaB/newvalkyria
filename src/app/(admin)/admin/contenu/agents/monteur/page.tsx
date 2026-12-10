import "@/components/social-board.css";
import "@/components/content-agents.css";

import Link from "next/link";

import { MonteurDay } from "@/components/content-agents-more";
import { requireAdmin } from "@/lib/admin-auth";
import { NETWORK_SPECS, PUBLISH_NETWORKS } from "@/lib/content-agents-core";
import { getReserve, listMonteurRows, type MonteurRow } from "@/lib/content-agents-repo";

export const metadata = { title: "Monteur", robots: "noindex" };
export const dynamic = "force-dynamic";

const longDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** Le monteur (agent n° 1 de la section 16) : pour chaque journée des 14 prochains jours, la vidéo brute de Will
 *  devient une version par crochet (A, B, C), sous-titrée, en vertical, rangée dans la file pour le clic de JP.
 *  Le gardien de la réserve dit en haut combien de jours sont prêts et ce qu'on filme d'abord. */
export default async function MonteurPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const [rows, reserve] = await Promise.all([listMonteurRows(), getReserve().catch(() => null)]);
  // Une journée = les publications du même jour tirées du même tournage (les versions A, B, C) ; les autres à part.
  const groups = new Map<string, MonteurRow[]>();
  for (const r of rows) {
    const key = `${r.date}|${r.version ? r.title.replace(/^Les coulisses : /, "").replace(/ \(version [ABC].*$/, "") : r.id}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return (
    <div className="admin-content">
      <div className="sb">
        <header className="sb-head">
          <div>
            <p className="sb-eyebrow">Agent monteur · vidéo brute → versions prêtes à approuver</p>
            <h1>Le monteur</h1>
            <p className="sb-lead">
              Dépose la vidéo brute de Will : le site écrit le crochet en haut les {3} premières secondes, met les sous-titres, fabrique une version par crochet en vertical 1080 × 1920 et la range dans la file avec la légende de chaque réseau.{" "}
              <strong>Rien ne part sans ton clic « Approuver »</strong>, et aucune fille de face.
            </p>
          </div>
          <div className="sb-row">
            <Link className="sb-btn sb-btn-primary" href="/admin/contenu/agents/scripts#file">
              La file de publication
            </Link>
          </div>
        </header>

        {reserve ? (
          <section className="sb-card" id="reserve">
            <div className="sb-card-head">
              <h2>Gardien de la réserve : {reserve.days} jour{reserve.days > 1 ? "s" : ""} prêts sur 14</h2>
            </div>
            {reserve.first.length ? (
              <>
                <p className="sb-muted">Will filme d&apos;abord ce qui sort le plus tôt :</p>
                <ul className="sb-list">
                  {reserve.first.map((f) => (
                    <li key={f.id}>
                      <span>
                        <strong>{longDay(f.date)}</strong> · {f.title}
                      </span>
                      {f.hook ? <span className="sb-sub">Crochet : {f.hook}</span> : null}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="sb-empty">Les 14 prochains jours sont prêts.</p>
            )}
          </section>
        ) : null}

        <section className="sb-card">
          <div className="sb-card-head">
            <h2>Un fichier, quatre réseaux</h2>
          </div>
          <ul className="sb-list">
            {PUBLISH_NETWORKS.map((n) => (
              <li key={n}>
                <span>
                  <strong>{NETWORK_SPECS[n].label}</strong> : {NETWORK_SPECS[n].note}
                </span>
              </li>
            ))}
          </ul>
          <p className="sb-muted" style={{ marginTop: 10 }}>
            Sous-titres : la transcription de la vidéo quand la clé de transcription est entrée dans le site, sinon le texte du script (à corriger sous chaque version). Le fichier .srt se télécharge pour CapCut.
          </p>
        </section>

        <section className="sb-card" id="journees">
          <div className="sb-card-head">
            <h2>À monter dans les 14 prochains jours</h2>
            <span className="sb-muted">{rows.length} publication{rows.length > 1 ? "s" : ""}</span>
          </div>
          {groups.size ? (
            [...groups.values()].map((list) => (
              <div key={list[0].id} className="ca-day">
                <h3 className="sb-day">
                  {longDay(list[0].date)} · {list[0].title.replace(/ \(version [ABC].*$/, "")}
                </h3>
                <MonteurDay
                  items={list.map((r) => ({ id: r.id, title: r.title, hook: r.hook, body: r.body, version: r.version, status: r.status, publishState: r.publishState, rawPath: r.editKit?.rawPath ?? null, cues: r.editKit?.cues ?? null }))}
                />
              </div>
            ))
          ) : (
            <p className="sb-empty">Rien à monter dans les 14 prochains jours.</p>
          )}
        </section>
      </div>
    </div>
  );
}
