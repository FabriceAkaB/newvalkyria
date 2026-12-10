import "@/components/social-board.css";
import "@/components/content-agents.css";

import Link from "next/link";

import { MachineSwitch, PauseButton, RunButton } from "@/components/content-agents";
import { AgentRun, NetworkSwitch, RecycleButton, TiktokDirectSwitch } from "@/components/content-agents-more";
import { RECYCLE_AFTER_DAYS } from "@/lib/content-agents-core";
import { getMondayReport, getRecycleProposals, getReserve } from "@/lib/content-agents-repo";
import { requireAdmin } from "@/lib/admin-auth";
import { CONTENT_AGENTS, ctaOf, formatLabel, NO_PUBLISH_BEFORE } from "@/lib/content-machine";
import { getAgentRuns, getLearnings, getMachineSettings } from "@/lib/content-machine-repo";
import { connectionStatuses } from "@/lib/social-connect";

export const metadata = { title: "Agents du contenu", robots: "noindex" };
export const dynamic = "force-dynamic";

const atTime = (iso: string) =>
  new Date(iso).toLocaleString("fr-CA", { timeZone: "America/Toronto", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Les agents du contenu (JP, 10 déc. 2026 : « une app qui fait tes reels à ta place », reel de @neofromone, et
 *  $100M Leads) : ce que chacun fait, quand, qui valide, son dernier passage, l'arrêter ; les interrupteurs de JP ;
 *  la leçon du soir. */
export default async function AgentsPage() {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const [settings, runs, learnings, statuses, reserve, report, recycle] = await Promise.all([getMachineSettings(), getAgentRuns(), getLearnings(), connectionStatuses(), getReserve().catch(() => null), getMondayReport(), getRecycleProposals().catch(() => [])]);
  const connected = (id: string) => statuses.find((s) => s.id === id)?.connected ?? false;
  const meta = statuses.find((s) => s.id === "meta");
  const canPublish = meta?.scopes.includes("instagram_content_publish") ?? false;
  const canComments = meta?.scopes.includes("instagram_manage_comments") ?? false;
  const isAdmin = role === "admin";

  return (
    <div className="admin-content">
      <div className="sb">
        <header className="sb-head">
          <div>
            <p className="sb-eyebrow">Machine à contenu et à premiers clients · méthode Neo + $100M Leads</p>
            <h1>Tes agents travaillent pour toi</h1>
            <p className="sb-lead">
              Chaque matin, 3 scripts prêts à filmer ; chaque soir, la leçon des reels d&apos;essai ; toute la journée, une réponse prête pour chaque commentaire et 10 familles à joindre.{" "}
              <strong>Rien ne part sans ton clic</strong>, et rien ne se publie avant le lundi 14 décembre.
            </p>
          </div>
          <div className="sb-row">
            <Link className="sb-btn sb-btn-primary" href="/admin/contenu/agents/scripts">
              Scripts du jour
            </Link>
            <Link className="sb-btn" href="/admin/relances/contacts">
              Contacts du jour
            </Link>
            <Link className="sb-btn" href="/admin/contenu/agents/monteur">
              Monteur
            </Link>
            <Link className="sb-btn" href="/admin/contenu/agents/vigie">
              Vigie internationale
            </Link>
            <Link className="sb-btn" href="/admin/contenu/agents/pubs">
              Pubs
            </Link>
          </div>
        </header>

        <section className="ca-agents" aria-label="Les agents">
          {CONTENT_AGENTS.map((a) => {
            const run = runs[a.id];
            const paused = !!settings.paused[a.id];
            return (
              <article key={a.id} className="sb-card ca-agent">
                <div className="ca-script-head">
                  <h3>{a.name}</h3>
                  <span className="sb-status" data-tone={paused ? "off" : "good"}>
                    {paused ? "Arrêté" : "En marche"}
                  </span>
                </div>
                <p>{a.does}</p>
                <div className="ca-meta">
                  <span>{a.when}</span>·<span>Valide : {a.validates}</span>
                </div>
                <p className="sb-muted">{run ? `Dernier passage : ${atTime(run.at)} · ${run.summary}` : "Pas encore passé."}</p>
                <div className="sb-row">
                  <Link className="sb-btn" href={a.where}>
                    Voir
                  </Link>
                  {a.id === "scenariste" ? <RunButton action="scenariste" label="Écrire maintenant" /> : null}
                  {a.id === "apprentissage" ? <RunButton action="apprentissage" label="Apprendre maintenant" /> : null}
                  {a.id === "vigie" ? <AgentRun action="vigie-run" label="Chercher maintenant" ok="" /> : null}
                  {a.id === "rapport" ? <AgentRun action="rapport-run" label="Faire le rapport maintenant" ok="Rapport fait : la décision est dans tes tâches." /> : null}
                  {isAdmin ? <PauseButton agent={a.id} paused={paused} /> : null}
                </div>
              </article>
            );
          })}
        </section>

        <div className="sb-grid">
          <section className="sb-card" id="lecon">
            <div className="sb-card-head">
              <h2>La leçon d&apos;hier soir</h2>
              {learnings ? <span className="sb-muted">Lue le {learnings.day}</span> : null}
            </div>
            {learnings?.sample ? (
              <>
                <p className="sb-muted">
                  {learnings.sample} reel{learnings.sample > 1 ? "s" : ""} des 14 derniers jours, jugés par {learnings.by === "retention" ? "le % qui restent" : "les vues"}.
                </p>
                {learnings.rules.length ? (
                  <ul className="sb-list" style={{ marginTop: 10 }}>
                    {learnings.rules.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="sb-empty" style={{ marginTop: 10 }}>
                    Pas encore assez de reels pour comparer (il en faut au moins 2 par groupe) : aucune règle inventée.
                  </p>
                )}
                <p className="sb-muted" style={{ marginTop: 10 }}>
                  Le scénariste de demain commence par {learnings.bestCta ? `l'appel « ${ctaOf(learnings.bestCta).text} »` : "les 3 appels à tour de rôle"}
                  {learnings.bestFormat ? ` et le format « ${formatLabel(learnings.bestFormat)} »` : ""}.
                </p>
              </>
            ) : (
              <p className="sb-empty">Aucun reel publié avec des vues pour l&apos;instant : la première leçon arrive le soir du premier reel lu (dès le {NO_PUBLISH_BEFORE.slice(8)} décembre).</p>
            )}
          </section>

          <section className="sb-card" id="reglages">
            <div className="sb-card-head">
              <h2>Ce que le site a le droit de faire</h2>
            </div>
            {isAdmin ? (
              <>
                <MachineSwitch
                  kind="publish"
                  on={settings.publish}
                  label="Publier mes reels d'essai sur Instagram"
                  help={`Seulement les reels que tu as approuvés, jamais avant le 14 décembre. ${settings.publish && !canPublish ? "À faire : Branchements › Rebrancher Instagram pour accorder « publier »." : canPublish ? "Permission accordée par Meta." : ""}`}
                />
                <MachineSwitch
                  kind="community"
                  on={settings.community}
                  label="Lire et répondre aux commentaires et messages"
                  help={`Une réponse est préparée pour chacun ; elle part seulement quand toi ou Christine cliquez. ${settings.community && !canComments ? "À faire : rebrancher Instagram pour accorder « commentaires et messages »." : ""}`}
                />
                <NetworkSwitch network="facebook" on={settings.networks.facebook} label="Publier aussi sur Facebook (Reels)" help={`Les mêmes vidéos approuvées, avec la légende Facebook (lien cliquable).${connected("meta") ? "" : " Meta pas encore branché."}`} />
                <NetworkSwitch network="youtube" on={settings.networks.youtube} label="Publier aussi sur YouTube (Shorts)" help={`Tant que YouTube n'a pas vérifié ton app Google, la vidéo part en privé et tu la rends publique toi-même.${connected("youtube") ? "" : " YouTube pas encore branché."}`} />
                <NetworkSwitch network="tiktok" on={settings.networks.tiktok} label="Publier aussi sur TikTok" help={`En brouillon dans ton appli TikTok (tu touches « Publier »), ou directement si ton app TikTok est vérifiée.${connected("tiktok") ? "" : " TikTok pas encore branché."}`} />
                {settings.networks.tiktok ? <TiktokDirectSwitch on={settings.tiktokDirect} /> : null}
              </>
            ) : (
              <p className="sb-muted">
                Publier : {settings.publish ? "activé" : "pas activé"} · Commentaires et messages : {settings.community ? "activé" : "pas activé"}. JP décide de ces permissions.
              </p>
            )}
            {meta?.connected ? null : (
              <p className="sb-callout" style={{ marginTop: 12, marginBottom: 0 }}>
                Instagram n&apos;est pas encore branché : les scripts et les contacts du jour marchent déjà ; publier et répondre attendent le branchement{isAdmin ? (
                  <>
                    {" "}
                    (<Link href="/admin/contenu/tableau/branchements">Branchements</Link>)
                  </>
                ) : null}
                .
              </p>
            )}
          </section>
        </div>

        <div className="sb-grid">
          <section className="sb-card" id="rapport">
            <div className="sb-card-head">
              <h2>Rapport du lundi</h2>
              {report ? <span className="sb-muted">Semaine du {report.monday}</span> : null}
            </div>
            {report ? (
              <>
                <ul className="sb-list">
                  {report.lines.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
                <p className="sb-callout" style={{ marginTop: 10, marginBottom: 0 }}>
                  <strong>Décision de la semaine :</strong> {report.decision}
                </p>
              </>
            ) : (
              <p className="sb-empty">Le premier rapport arrive lundi à 7 h (ou « Faire le rapport maintenant »).</p>
            )}
          </section>

          <section className="sb-card" id="reserve">
            <div className="sb-card-head">
              <h2>Gardien de la réserve</h2>
            </div>
            {reserve ? (
              <p>
                <strong>
                  {reserve.days} jour{reserve.days > 1 ? "s" : ""} de vidéos prêtes sur 14
                </strong>
                {reserve.first.length ? ` : ${reserve.missing} publication${reserve.missing > 1 ? "s" : ""} à tourner ou monter, la première « ${reserve.first[0].title} ».` : "."}{" "}
                <Link href="/admin/contenu/agents/monteur">Ce que Will filme d&apos;abord</Link>
              </p>
            ) : (
              <p className="sb-empty">Pas de lecture possible pour l&apos;instant.</p>
            )}
          </section>
        </div>

        <section className="sb-card" id="recycleur">
          <div className="sb-card-head">
            <h2>Recycleur : les meilleures vidéos, ressorties avec un nouveau crochet</h2>
          </div>
          {recycle.length ? (
            <div className="ca-scripts">
              {recycle.map((r) => (
                <article key={r.id} className="sb-card ca-agent">
                  <h3>{r.title}</h3>
                  <p className="sb-muted">
                    Publiée le {r.publishOn} · {(r.views ?? 0).toLocaleString("fr-CA")} vues · ancien crochet : « {r.hook ?? "—"} »
                  </p>
                  {isAdmin ? <RecycleButton id={r.id} hook={r.newHook} /> : <p className="sb-muted">Nouveau crochet proposé : « {r.newHook ?? "—"} » (JP décide).</p>}
                </article>
              ))}
            </div>
          ) : (
            <p className="sb-empty">Rien à ressortir pour l&apos;instant : il faut des vidéos publiées depuis au moins {RECYCLE_AFTER_DAYS} jours avec leurs vues lues (dès la fin janvier).</p>
          )}
        </section>

        <section className="sb-card" id="comment">
          <div className="sb-card-head">
            <h2>Ajouter, voir ou arrêter un agent</h2>
          </div>
          <ol className="ca-howto">
            <li>
              <strong>Voir</strong> : chaque carte ci-haut dit ce que l&apos;agent a fait à son dernier passage ; « Voir » ouvre son travail.
            </li>
            <li>
              <strong>Arrêter</strong> : bouton « Arrêter » sur sa carte (il ne fait plus rien, même la nuit) ; « Remettre en marche » pour le relancer.
            </li>
            <li>
              <strong>Ses heures</strong> : dans l&apos;app Claude, menu « Tâches programmées » : le scénariste (7 h), les contacts du jour (7 h 30) et l&apos;apprentissage (21 h) ; ils tournent sur ton Mac avec ton abonnement, sans crédit d&apos;API.
            </li>
            <li>
              <strong>Ajouter</strong> : écris à Claude « ajoute un agent qui… » : il le range dans le cahier des agents (A05) et crée sa tâche programmée.
            </li>
            <li>
              <strong>Mac fermé</strong> : le site écrit quand même les scripts et la liste chaque matin à 7 h (sans IA), et publie chaque heure ce que tu as approuvé.
            </li>
          </ol>
        </section>
      </div>
    </div>
  );
}
