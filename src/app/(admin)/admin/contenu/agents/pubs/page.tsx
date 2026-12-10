import "@/components/social-board.css";
import "@/components/content-agents.css";

import { AdControls, AdPropose } from "@/components/content-agents-more";
import { requireAdmin } from "@/lib/admin-auth";
import { AD_DAILY_MAX_CENTS, AD_DAILY_START_CENTS, ADS_FROM, costPerTrial, money, TRIAL_COST_TARGET_CENTS } from "@/lib/content-agents-core";
import { getAdCandidates, listAds } from "@/lib/content-agents-repo";

export const metadata = { title: "Pubs", robots: "noindex" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { propose: "Proposée", approuve: "Montant approuvé", en_cours: "En cours", arrete: "Arrêtée" };
const shortDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", timeZone: "UTC" });

/** Les pubs (agent n° 7 de la section 16), dès le 1er février 2027 : une pub par gagnant, la dépense et le coût par
 *  essai. Le site ne lance jamais une pub et ne dépense rien : JP approuve chaque dollar et la lance dans Meta. */
export default async function PubsPage() {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const [ads, candidates] = await Promise.all([listAds(), getAdCandidates().catch(() => [])]);
  const isAdmin = role === "admin";
  const spent = ads.reduce((a, x) => a + x.spentCents, 0);
  const trials = ads.reduce((a, x) => a + x.trials, 0);
  return (
    <div className="admin-content">
      <div className="sb">
        <header className="sb-head">
          <div>
            <p className="sb-eyebrow">Agent pubs · dès le {shortDay(ADS_FROM)} 2027</p>
            <h1>Une pub par gagnant, chaque dollar approuvé</h1>
            <p className="sb-lead">
              {money(AD_DAILY_START_CENTS)} par jour au départ ; jusqu&apos;à {money(AD_DAILY_MAX_CENTS)} par jour seulement si un essai coûte moins de {money(TRIAL_COST_TARGET_CENTS)}. <strong>Le site ne lance jamais une pub et ne dépense rien</strong> : tu approuves le montant ici, tu la lances toi-même dans Meta, puis tu notes la dépense et les essais venus.
            </p>
          </div>
        </header>

        <section className="sb-card">
          <div className="sb-card-head">
            <h2>En tout</h2>
          </div>
          <p>
            Dépensé : <strong>{money(spent)}</strong> · essais venus des pubs : <strong>{trials}</strong> · coût par essai : <strong>{money(costPerTrial(spent, trials))}</strong>
          </p>
        </section>

        <section className="sb-card">
          <div className="sb-card-head">
            <h2>Gagnants sans pub</h2>
          </div>
          {candidates.length ? (
            <ul className="sb-list">
              {candidates.map((c) => (
                <li key={c.shootId}>
                  <span>
                    <strong>Semaine du {shortDay(c.monday)}</strong> · {c.hook ?? c.title}
                  </span>
                  <AdPropose shootId={c.shootId} title={c.hook ? `${c.hook} (${c.title})` : c.title} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="sb-empty">Pas encore de gagnant de la semaine sans pub (il faut des vues lues sur les tests de crochets).</p>
          )}
        </section>

        <section className="sb-card">
          <div className="sb-card-head">
            <h2>Les pubs</h2>
            <span className="sb-muted">{ads.length}</span>
          </div>
          {ads.length ? (
            <div className="ca-scripts">
              {ads.map((a) => (
                <article key={a.id} className="sb-card ca-agent">
                  <div className="ca-script-head">
                    <h3>{a.title}</h3>
                    <span className="sb-status" data-tone={a.status === "en_cours" ? "good" : a.status === "arrete" ? "off" : "warn"}>
                      {STATUS[a.status] ?? a.status}
                    </span>
                  </div>
                  <p className="sb-muted">
                    Approuvé : {money(a.approvedCents)}
                    {a.approvedBy ? ` par ${a.approvedBy}` : ""} · {money(a.dailyCents)} par jour · dépensé {money(a.spentCents)} · {a.trials} essai{a.trials > 1 ? "s" : ""} · coût par essai {money(costPerTrial(a.spentCents, a.trials))}
                  </p>
                  {a.blockers.length ? <p className="sb-callout">{a.blockers.join(" ")}</p> : null}
                  <AdControls id={a.id} approvedCents={a.approvedCents} dailyCents={a.dailyCents} spentCents={a.spentCents} trials={a.trials} status={a.status} isAdmin={isAdmin} />
                </article>
              ))}
            </div>
          ) : (
            <p className="sb-empty">Aucune pub proposée.</p>
          )}
        </section>
      </div>
    </div>
  );
}
