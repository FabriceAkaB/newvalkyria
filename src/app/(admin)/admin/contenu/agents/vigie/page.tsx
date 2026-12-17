import "@/components/social-board.css";
import "@/components/content-agents.css";

import Link from "next/link";

import { PauseButton } from "@/components/content-agents";
import { AgentRun, ConceptForm, WatchAccountsForm } from "@/components/content-agents-more";
import { requireAdmin } from "@/lib/admin-auth";
import { TIKTOK_CREATIVE_CENTER, veilleFor, veilleNetworkLabel, veilleScopeLabel, VEILLE_SOURCES, WATCH_CONCEPTS_PER_WEEK, WATCH_COUNTRIES, WATCH_MIN_TIMES, WATCH_RULE, watchCountry, type VeilleAnalysis } from "@/lib/content-agents-core";
import { formatLabel, ctaOf, torontoDay } from "@/lib/content-machine";
import { getVeilleReports, getWatchAccounts, listWatch } from "@/lib/content-agents-repo";
import { getAgentRuns, getMachineSettings } from "@/lib/content-machine-repo";
import { connectionStatuses } from "@/lib/social-connect";

export const metadata = { title: "Vigie et veille du matin", robots: "noindex" };
export const dynamic = "force-dynamic";

const fr = (n: number | null) => (n === null ? "—" : n.toLocaleString("fr-CA"));
const dayLabel = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
const timesLabel = (t: number | null) => (t === null ? null : `${String(t).replace(".", ",")} fois sa normale`);

/** Les 5 volets de l'analyse d'une vidéo qui a percé (crochet, tournage, format, son, appel). */
function Analysis({ a }: { a: VeilleAnalysis }) {
  const rows: [string, string][] = [
    ["Crochet (3 premières secondes)", a.hook],
    ["Façon de filmer", a.filming],
    ["Format", a.format],
    ["Son", a.sound],
    ["Appel à l'action", a.cta],
    ["Pourquoi ça marche", a.why]
  ];
  return (
    <ul className="sb-list">
      {rows
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <li key={k}>
            <span>
              <strong>{k}</strong> : {v}
            </span>
          </li>
        ))}
    </ul>
  );
}

const atTime = (iso: string) => new Date(iso).toLocaleString("fr-CA", { timeZone: "America/Toronto", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** La vigie internationale (agent n° 3 de la section 16, JP 10 déc. 2026) : ce qui marche ailleurs, lu seulement par
 *  les accès officiels, réécrit pour nos parents et testé dans le labo des formats (2 concepts par semaine). */
export default async function VigiePage({ searchParams }: { searchParams: Promise<{ jour?: string }> }) {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const [items, accounts, statuses, runs, reports, settings, sp] = await Promise.all([listWatch(), getWatchAccounts(), connectionStatuses(), getAgentRuns(), getVeilleReports(), getMachineSettings(), searchParams]);
  const today = torontoDay(new Date());
  const asked = sp.jour && /^\d{4}-\d{2}-\d{2}$/.test(sp.jour) ? reports.find((r) => r.day === sp.jour) ?? null : null;
  const report = asked ?? veilleFor(reports, today, 30);
  const veillePaused = !!settings.paused.veille;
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
            <p className="sb-eyebrow">Veille du matin à 6 h · vigie internationale</p>
            <h1>Ce qui marche ailleurs, testé chez nous</h1>
            <p className="sb-lead">
              Chaque matin à 6 h, la veille lit les tendances du contenu court (soccer, soccer féminin, autres sports, sources publiques qui suivent les tendances), analyse ce qui a percé et te donne 3 idées ; le Scénariste de 7 h s&apos;en sert pour ses scripts. Rien n&apos;est publié ni envoyé. Plus bas, la vigie : aux États-Unis, en Angleterre, en Espagne, au Brésil et en France : les vidéos de soccer qui font au moins {WATCH_MIN_TIMES} fois les vues normales de leur compte. Tu choisis {WATCH_CONCEPTS_PER_WEEK} concepts par semaine ; chacun devient 3 reels d&apos;essai dans le labo des formats. <strong>{WATCH_RULE}</strong>
            </p>
          </div>
          <div className="sb-row">
            <AgentRun action="vigie-run" label="Chercher maintenant" ok="" />
          </div>
        </header>

        <section className="sb-card" id="veille">
          <div className="sb-card-head">
            <h2>Veille du matin{report ? ` · ${dayLabel(report.day)}` : ""}</h2>
            <span className="sb-status" data-tone={veillePaused ? "off" : "good"}>
              {veillePaused ? "Arrêtée" : "En marche"}
            </span>
          </div>
          <div className="sb-row" style={{ marginBottom: 10 }}>
            <span className="sb-muted">{runs.veille ? `Dernier passage : ${atTime(runs.veille.at)} · ${runs.veille.summary}` : "Pas encore passée."}</span>
            {isAdmin ? <PauseButton agent="veille" paused={veillePaused} /> : null}
          </div>
          {report ? (
            <>
              {report.day !== today && !asked ? <p className="sb-muted">Pas encore de rapport aujourd&apos;hui : voici le plus récent.</p> : null}
              {report.summary ? <p>{report.summary}</p> : null}

              <h3 style={{ marginTop: 16 }}>Les 3 idées pour New Valkyria</h3>
              <div className="ca-scripts">
                {report.ideas.map((i, n) => (
                  <article key={i.title} className="sb-card ca-agent">
                    <div className="ca-script-head">
                      <h3>
                        {n + 1}. {i.title}
                      </h3>
                      <span className="sb-status" data-tone="good">
                        {formatLabel(i.format)}
                      </span>
                    </div>
                    <p>{i.concept}</p>
                    <p>
                      <strong>Crochet</strong> : « {i.hook} »
                    </p>
                    <p>
                      <strong>Comment la filmer</strong> : {i.filming}
                    </p>
                    {i.whyHere ? <p className="sb-muted">{i.whyHere}</p> : null}
                    <div className="ca-meta">
                      <span>Appel : {ctaOf(i.cta).text}</span>
                      {i.inspiredBy.map((u, k) => (
                        <a key={u} href={u} target="_blank" rel="noreferrer">
                          Inspiration {k + 1}
                        </a>
                      ))}
                    </div>
                  </article>
                ))}
              </div>

              {report.breakouts.length ? (
                <>
                  <h3 style={{ marginTop: 16 }}>Ce qui a percé, et pourquoi</h3>
                  <div className="ca-scripts">
                    {report.breakouts.map((b) => (
                      <article key={b.url} className="sb-card ca-agent">
                        <div className="ca-script-head">
                          <h3>{b.title}</h3>
                          <span className="sb-status" data-tone={b.times !== null && b.times >= WATCH_MIN_TIMES ? "good" : "off"}>
                            {timesLabel(b.times) ?? "Normale pas mesurée"}
                          </span>
                        </div>
                        <p className="sb-muted">
                          {veilleNetworkLabel(b.network)} · {b.sport ?? veilleScopeLabel(b.scope)}
                          {b.account ? ` · ${b.account}` : ""}
                          {b.views !== null ? ` · ${fr(b.views)} vues` : ""}
                          {b.normal !== null ? ` (normale ${fr(b.normal)})` : ""} ·{" "}
                          <a href={b.url} target="_blank" rel="noreferrer">
                            Voir
                          </a>
                        </p>
                        <Analysis a={b.analysis} />
                      </article>
                    ))}
                  </div>
                </>
              ) : null}

              {report.trends.length ? (
                <>
                  <h3 style={{ marginTop: 16 }}>Les tendances du moment</h3>
                  <div className="ca-scripts">
                    {report.trends.map((t) => (
                      <article key={t.title} className="sb-card ca-agent">
                        <div className="ca-script-head">
                          <h3>{t.title}</h3>
                          <span className="sb-muted">
                            {t.sport ?? veilleScopeLabel(t.scope)} · {veilleNetworkLabel(t.network)}
                          </span>
                        </div>
                        <Analysis a={t.analysis} />
                        <div className="ca-meta">
                          {t.examples.map((e, k) => (
                            <a key={e.url} href={e.url} target="_blank" rel="noreferrer">
                              {e.account ?? `Exemple ${k + 1}`}
                              {e.times !== null ? ` (${timesLabel(e.times)})` : e.views !== null ? ` (${fr(e.views)} vues)` : ""}
                            </a>
                          ))}
                        </div>
                      </article>
                    ))}
                  </div>
                </>
              ) : null}

              <h3 style={{ marginTop: 16 }}>Sources lues</h3>
              <ul className="sb-list">
                {report.sources.map((src) => (
                  <li key={src.url}>
                    <a href={src.url} target="_blank" rel="noreferrer">
                      {src.title}
                    </a>
                  </li>
                ))}
              </ul>
              {report.warnings.length ? <p className="sb-muted">Écarté à la vérification : {report.warnings.join(" ")}</p> : null}
            </>
          ) : (
            <p className="sb-empty">Pas encore de rapport : la veille passe chaque matin à 6 h sur le Mac de JP (tâche nv-agent-veille de l&apos;app Claude).</p>
          )}
          {reports.length > 1 ? (
            <p className="sb-muted" style={{ marginTop: 12 }}>
              Jours précédents :{" "}
              {reports.map((r, k) => (
                <span key={r.day}>
                  {k ? " · " : ""}
                  <Link href={`/admin/contenu/agents/vigie?jour=${r.day}#veille`}>{r.day}</Link>
                </span>
              ))}
            </p>
          ) : null}
          <p className="sb-muted" style={{ marginTop: 12 }}>
            Sources suivies chaque matin : {VEILLE_SOURCES.map((x) => x.name).join(", ")}, et les recherches du jour sur le soccer, le soccer féminin et les autres sports. {WATCH_RULE}
          </p>
        </section>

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
                      {i.source === "veille" ? `Veille du matin${i.sport ? ` · ${i.sport}` : ""}` : watchCountry(i.country)?.label ?? i.country} · {i.account}
                    </h3>
                    <span className="sb-status" data-tone="good">
                      {String(i.times ?? "—").replace(".", ",")} fois sa normale
                    </span>
                  </div>
                  <p className="sb-muted">
                    {veilleNetworkLabel(i.network)} · {fr(i.views)} vues (normale {fr(i.normal)}){i.title ? ` · « ${i.title.slice(0, 140)} »` : ""}{" "}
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
