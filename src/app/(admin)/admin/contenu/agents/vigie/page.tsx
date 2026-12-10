import "@/components/social-board.css";
import "@/components/content-agents.css";

import Link from "next/link";

import { AgentRun, ConceptForm, WatchAccountsForm } from "@/components/content-agents-more";
import { requireAdmin } from "@/lib/admin-auth";
import { TIKTOK_CREATIVE_CENTER, WATCH_CONCEPTS_PER_WEEK, WATCH_COUNTRIES, WATCH_MIN_TIMES, WATCH_RULE, watchCountry } from "@/lib/content-agents-core";
import { getWatchAccounts, listWatch } from "@/lib/content-agents-repo";
import { getAgentRuns } from "@/lib/content-machine-repo";
import { connectionStatuses } from "@/lib/social-connect";

export const metadata = { title: "Vigie internationale", robots: "noindex" };
export const dynamic = "force-dynamic";

const fr = (n: number | null) => (n === null ? "—" : n.toLocaleString("fr-CA"));
const atTime = (iso: string) => new Date(iso).toLocaleString("fr-CA", { timeZone: "America/Toronto", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** La vigie internationale (agent n° 3 de la section 16, JP 10 déc. 2026) : ce qui marche ailleurs, lu seulement par
 *  les accès officiels, réécrit pour nos parents et testé dans le labo des formats (2 concepts par semaine). */
export default async function VigiePage() {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const [items, accounts, statuses, runs] = await Promise.all([listWatch(), getWatchAccounts(), connectionStatuses(), getAgentRuns()]);
  const youtube = statuses.find((s) => s.id === "youtube")?.connected ?? false;
  const meta = statuses.find((s) => s.id === "meta")?.connected ?? false;
  const proposed = items.filter((i) => i.status === "propose");
  const retained = items.filter((i) => i.status === "retenu");
  const isAdmin = role === "admin";
  return (
    <div className="admin-content">
      <div className="sb">
        <header className="sb-head">
          <div>
            <p className="sb-eyebrow">Agent vigie internationale · chaque lundi à 7 h</p>
            <h1>Ce qui marche ailleurs, testé chez nous</h1>
            <p className="sb-lead">
              Aux États-Unis, en Angleterre, en Espagne, au Brésil et en France : les vidéos de soccer qui font au moins {WATCH_MIN_TIMES} fois les vues normales de leur compte. Tu choisis {WATCH_CONCEPTS_PER_WEEK} concepts par semaine ; chacun devient 3 reels d&apos;essai dans le labo des formats. <strong>{WATCH_RULE}</strong>
            </p>
          </div>
          <div className="sb-row">
            <AgentRun action="vigie-run" label="Chercher maintenant" ok="" />
          </div>
        </header>

        <section className="sb-card">
          <div className="sb-card-head">
            <h2>Où on regarde (accès officiels seulement)</h2>
            {runs.vigie ? <span className="sb-muted">Dernier passage : {atTime(runs.vigie.at)}</span> : null}
          </div>
          <ul className="sb-list">
            <li>
              <span>
                <strong>YouTube</strong> : la recherche officielle de YouTube, Shorts des 30 derniers jours, 2 recherches par pays dans sa langue ; la normale = la médiane des 20 dernières vidéos de la chaîne.
              </span>
              <span className="sb-sub">{youtube ? "Branché." : "Pas branché : la recherche attend le branchement de YouTube."}</span>
            </li>
            <li>
              <span>
                <strong>Instagram</strong> : les comptes étrangers ci-dessous, lus chaque matin par Business Discovery (comptes professionnels publics seulement) avec tes comptes de référence.
              </span>
              <span className="sb-sub">{meta ? "Branché." : "Pas branché : la lecture attend le branchement de Meta."}</span>
            </li>
            <li>
              <span>
                <strong>TikTok</strong> : le centre créatif de TikTok n&apos;a pas d&apos;accès automatique ; tu l&apos;ouvres toi-même (on ne lit jamais une page à la place de quelqu&apos;un).{" "}
                <a href={TIKTOK_CREATIVE_CENTER} target="_blank" rel="noreferrer">
                  Ouvrir le centre créatif
                </a>
              </span>
            </li>
          </ul>
        </section>

        <section className="sb-card">
          <div className="sb-card-head">
            <h2>Comptes Instagram étrangers suivis</h2>
          </div>
          {isAdmin ? (
            <WatchAccountsForm accounts={accounts} countries={WATCH_COUNTRIES.map((c) => ({ id: c.id, label: c.label }))} />
          ) : (
            <p className="sb-muted">{accounts.length ? accounts.map((a) => `@${a.username} (${watchCountry(a.country)?.label ?? a.country})`).join(", ") : "Aucun compte pour l'instant."}</p>
          )}
        </section>

        <section className="sb-card" id="concepts">
          <div className="sb-card-head">
            <h2>Concepts proposés</h2>
            <span className="sb-muted">{proposed.length}</span>
          </div>
          {proposed.length ? (
            <div className="ca-scripts">
              {proposed.map((i) => (
                <article key={i.id} className="sb-card ca-agent">
                  <div className="ca-script-head">
                    <h3>
                      {watchCountry(i.country)?.label ?? i.country} · {i.account}
                    </h3>
                    <span className="sb-status" data-tone="good">
                      {String(i.times ?? "—").replace(".", ",")} fois sa normale
                    </span>
                  </div>
                  <p className="sb-muted">
                    {i.network === "youtube" ? "YouTube" : "Instagram"} · {fr(i.views)} vues (normale {fr(i.normal)}){i.title ? ` · « ${i.title.slice(0, 140)} »` : ""}{" "}
                    {i.url ? (
                      <a href={i.url} target="_blank" rel="noreferrer">
                        Voir la vidéo
                      </a>
                    ) : null}
                  </p>
                  <ConceptForm id={i.id} name={i.concept?.name ?? ""} what={i.concept?.what ?? ""} hooks={i.concept?.hooks ?? ["", "", ""]} isAdmin={isAdmin} />
                </article>
              ))}
            </div>
          ) : (
            <p className="sb-empty">Aucun concept pour l&apos;instant : la vigie cherche chaque lundi (ou « Chercher maintenant ») ; il faut YouTube ou Meta branché.</p>
          )}
        </section>

        <section className="sb-card">
          <div className="sb-card-head">
            <h2>Dans le labo</h2>
          </div>
          {retained.length ? (
            <ul className="sb-list">
              {retained.map((i) => (
                <li key={i.id}>
                  <span>
                    <strong>{i.laboFormat}</strong> · {i.concept?.name ?? i.account}
                  </span>
                  <span className="sb-sub">3 reels d&apos;essai ; verdict dans le tableau de bord, comme les formats F1 à F10.</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="sb-empty">Aucun concept étranger dans le labo pour l&apos;instant.</p>
          )}
          <p className="sb-muted" style={{ marginTop: 10 }}>
            <Link href="/admin/contenu/tableau#labo">Verdicts du labo</Link>
          </p>
        </section>
      </div>
    </div>
  );
}
