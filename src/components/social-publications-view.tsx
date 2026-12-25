import "@/components/social-board.css";

import Link from "next/link";

import { ManualStatsForm } from "@/components/personal-brand";
import { ScopeProvider } from "@/components/social-board";
import { familyOf, funnelLabel } from "@/lib/content-plan-90";
import { shortDate } from "@/lib/content-format";
import { FOLLOWER_NETWORKS, fmtInt, networkLabel, type FollowerNetwork } from "@/lib/marketing-posts-core";
import { addDaysIso, CONNECTIONS, hookIdOf } from "@/lib/social-board-core";
import { getSocialBoard } from "@/lib/social-board-repo";
import { scopeHome, type SocialScope } from "@/lib/social-scope";
import {
  familiesByNetwork,
  formatWatch,
  isPublicationSort,
  networkTotals,
  PUBLICATION_SORTS,
  publicationRows,
  totalsOf,
  type PublicationSort,
} from "@/lib/social-publications";

const PERIODS = [
  { id: "7", label: "7 jours", days: 7 },
  { id: "30", label: "30 jours", days: 30 },
  { id: "90", label: "90 jours", days: 90 },
  { id: "tout", label: "Depuis le début", days: null },
] as const;
type PeriodId = (typeof PERIODS)[number]["id"];

const pct = (x: number | null, digits = 0) =>
  x === null ? "—" : `${x.toFixed(digits).replace(".", ",")} %`;
const secs = (x: number | null) => (x === null ? "—" : `${x < 10 ? x.toFixed(1).replace(".", ",") : Math.round(x)} s`);

export type PublicationsSearch = { periode?: string; reseau?: string; tri?: string; type?: string };

/** Mes publications, pour l'académie ou pour le compte personnel de JP (`scope`) (JP, 9 déc. 2026 : « les views, le watch time, par post et par
 *  publication »). Chaque publication avec ses vues, son temps regardé, sa rétention et son engagement, ouverte réseau
 *  par réseau, reliée au calendrier 90 jours ; et ce que chaque réseau rapporte en familles, essais et inscriptions. */
export async function SocialPublicationsView({ scope, sp }: { scope: SocialScope; sp: PublicationsSearch }) {
  const perso = scope === "perso";
  const home = scopeHome(scope);
  const calendar = perso ? `${home}/videos` : "/admin/contenu/calendrier";
  const period: PeriodId = PERIODS.some((p) => p.id === sp.periode) ? (sp.periode as PeriodId) : "30";
  const network = (FOLLOWER_NETWORKS as readonly string[]).includes(sp.reseau ?? "") ? (sp.reseau as FollowerNetwork) : null;
  const sort: PublicationSort = isPublicationSort(sp.tri) ? sp.tri : "recentes";
  const kind = sp.type === "video" ? "video" : "all";

  const d = await getSocialBoard(scope);
  const days = PERIODS.find((p) => p.id === period)!.days;
  const from = days ? addDaysIso(d.today, -(days - 1)) : "2000-01-01";
  const rows = publicationRows(d.posts, d.rows, { from, network, sort, kind });
  const total = totalsOf(rows.flatMap((r) => r.posts));
  const perNet = networkTotals(d.posts, from);
  const fam = d.forms ? familiesByNetwork(d.forms, from) : null;
  const connected = d.statuses.filter((s) => s.connected);

  const href = (o: Partial<PublicationsSearch>) => {
    const q = new URLSearchParams();
    const v = { periode: period, reseau: network ?? "", tri: sort, type: kind === "video" ? "video" : "", ...o };
    if (v.periode && v.periode !== "30") q.set("periode", v.periode);
    if (v.reseau) q.set("reseau", v.reseau);
    if (v.tri && v.tri !== "recentes") q.set("tri", v.tri);
    if (v.type) q.set("type", v.type);
    const s = q.toString();
    return `${home}/publications${s ? `?${s}` : ""}`;
  };
  const chip = (active: boolean, to: string, label: string) => (
    <Link key={label} href={to} className="sb-chip" aria-current={active ? "true" : undefined}>
      {label}
    </Link>
  );

  return (
    <ScopeProvider scope={scope}>
    <div className="admin-content">
      <div className="sb">
        <header className="sb-head">
          <div>
            <p className="sb-eyebrow">
              {days ? `Publications des ${days} derniers jours` : "Toutes les publications"}
              {network ? ` · ${networkLabel(network)}` : ""}
            </p>
            <h1>Mes publications</h1>
            <p className="sb-lead">
              Chaque publication avec ses vues et le temps que les gens passent à la regarder, réseau par réseau.
              {connected.length
                ? " Lu chaque matin à 7 h."
                : perso
                  ? " Pas encore branché : tes chiffres s'entrent à la main, publication par publication."
                  : " Aucun réseau n'est encore branché : les chiffres arrivent dès le premier branchement, rien n'est inventé."}
            </p>
          </div>
        </header>

        <nav className="sb-filters" aria-label="Filtres">
          <div className="sb-chips">{PERIODS.map((p) => chip(p.id === period, href({ periode: p.id }), p.label))}</div>
          <div className="sb-chips">
            {chip(!network, href({ reseau: "" }), "Tous les réseaux")}
            {FOLLOWER_NETWORKS.map((n) => chip(n === network, href({ reseau: n }), networkLabel(n)))}
          </div>
          <div className="sb-chips">
            {chip(kind !== "video", href({ type: "" }), "Tout")}
            {chip(kind === "video", href({ type: "video" }), "Vidéos seulement")}
            <span className="sb-chips-sep" aria-hidden />
            {PUBLICATION_SORTS.map((s) => chip(s.id === sort, href({ tri: s.id }), s.label))}
          </div>
        </nav>

        <section className="sb-kpis" aria-label="Les chiffres de la période">
          <div className="sb-kpi">
            <p className="sb-kpi-label">Publications</p>
            <p className="sb-kpi-value">{rows.length}</p>
            <p className="sb-kpi-sub">{rows.reduce((t, r) => t + r.posts.length, 0)} post{rows.reduce((t, r) => t + r.posts.length, 0) > 1 ? "s" : ""} sur les réseaux</p>
          </div>
          <div className="sb-kpi">
            <p className="sb-kpi-label">Vues</p>
            <p className="sb-kpi-value">{fmtInt(total.views)}</p>
            <p className="sb-kpi-sub">{total.reach !== null ? `${fmtInt(total.reach)} personnes jointes` : "Toutes les vues des posts"}</p>
          </div>
          <div className="sb-kpi">
            <p className="sb-kpi-label">Temps regardé</p>
            <p className="sb-kpi-value">{formatWatch(total.watchSeconds)}</p>
            <p className="sb-kpi-sub">{total.avgWatchSeconds !== null ? `${secs(total.avgWatchSeconds)} en moyenne par vue` : "Instagram, Facebook et YouTube le donnent"}</p>
          </div>
          <div className="sb-kpi">
            <p className="sb-kpi-label">Rétention</p>
            <p className="sb-kpi-value">{pct(total.retention)}</p>
            <p className="sb-kpi-sub">de la vidéo regardée en moyenne</p>
          </div>
          <div className="sb-kpi">
            <p className="sb-kpi-label">Engagement</p>
            <p className="sb-kpi-value">{pct(total.engagementRate, 1)}</p>
            <p className="sb-kpi-sub">j&apos;aime, commentaires, partages et enregistrements ÷ vues</p>
          </div>
        </section>

        <section className="sb-card">
          <div className="sb-card-head">
            <h2>Chaque réseau et ce qu&apos;il rapporte</h2>
            <span className="sb-muted">{days ? `${days} derniers jours` : "Depuis le début"}</span>
          </div>
          <div className="sb-table-wrap">
            <table className="sb-table">
              <thead>
                <tr>
                  <th>Réseau</th>
                  <th>Posts</th>
                  <th>Vues</th>
                  <th>Temps regardé</th>
                  <th>Temps moyen</th>
                  <th>Rétention</th>
                  <th>Engagement</th>
                  <th>Familles venues</th>
                  <th>Essais</th>
                  <th>Inscriptions</th>
                </tr>
              </thead>
              <tbody>
                {perNet.map((r) => {
                  const branched = d.statuses.some((s) => s.connected && CONNECTIONS.find((c) => c.id === s.id)?.networks.includes(r.network));
                  const f = fam?.rows.find((x) => x.network === r.network);
                  return (
                    <tr key={r.network}>
                      <td>
                        <Link href={href({ reseau: r.network })}>{networkLabel(r.network)}</Link>
                        {!branched ? <span className="sb-muted"> · pas branché</span> : null}
                      </td>
                      <td>{r.posts}</td>
                      <td>{fmtInt(r.views)}</td>
                      <td>{formatWatch(r.watchSeconds)}</td>
                      <td>{secs(r.avgWatchSeconds)}</td>
                      <td>{pct(r.retention)}</td>
                      <td>{pct(r.engagementRate, 1)}</td>
                      <td>{f ? f.families : "—"}</td>
                      <td>{f ? f.trials : "—"}</td>
                      <td>{f ? f.inscriptions : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="sb-muted" style={{ marginTop: 10 }}>
            {perso ? "Familles venues = formulaires de l'académie remplis depuis le lien de ta bio." : "Familles venues = formulaires où la famille a dit nous avoir connus par ce réseau (coché tout seul par le lien de la bio)."} {fam && fam.unknown ? `${fam.unknown} famille${fam.unknown > 1 ? "s ont" : " a"} répondu « réseaux sociaux » sans dire lequel. ` : ""}
            {fam === null ? "Lecture des formulaires impossible pour l'instant. " : ""}
            Le détail par canal est dans <Link href="/admin/acquisition">D&apos;où viennent nos familles</Link>.
          </p>
        </section>

        <section className="sb-card">
          <div className="sb-card-head">
            <h2>
              {rows.length} publication{rows.length > 1 ? "s" : ""}
            </h2>
            <span className="sb-muted">Touche une publication pour la voir réseau par réseau</span>
          </div>
          {rows.length === 0 ? (
            <p className="sb-empty">
              {connected.length
                ? "Aucune publication lue sur cette période. Change la période ou le réseau."
                : perso
                  ? "Aucune publication pour l'instant : ajoute la première dans Tableau de bord › Entrer à la main."
                  : "Aucune publication lue pour l'instant : branche un réseau dans Branchements, ou entre une publication à la main dans Réseaux sociaux."}
            </p>
          ) : (
            <ul className="sb-pubs">
              {rows.map((r) => {
                const hook = r.plan ? hookIdOf(r.plan.title) : null;
                return (
                  <li key={r.key}>
                    <details className="sb-pub">
                      <summary>
                        <span className="sb-pub-thumb">
                          {r.thumbnailUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={r.thumbnailUrl} alt="" loading="lazy" />
                          ) : (
                            <span>{r.video ? "Vidéo" : "Photo"}</span>
                          )}
                        </span>
                        <span className="sb-pub-main">
                          <span className="sb-pub-title">{r.title}</span>
                          <span className="sb-pub-sub">
                            {shortDate(r.day)} · {r.posts.map((p) => networkLabel(p.network)).join(", ")}
                            {r.plan ? [hook ? `crochet ${hook}` : "", funnelLabel(r.plan.funnel)].filter(Boolean).map((x) => ` · ${x}`).join("") : ""}
                          </span>
                        </span>
                        <span className="sb-pub-stats">
                          <span>
                            <strong>{fmtInt(r.views)}</strong> vues
                          </span>
                          <span>
                            <strong>{formatWatch(r.watchSeconds)}</strong> regardées
                          </span>
                          <span>
                            <strong>{pct(r.retention)}</strong> rétention
                          </span>
                          <span>
                            <strong>{pct(r.engagementRate, 1)}</strong> engagement
                          </span>
                        </span>
                      </summary>
                      <div className="sb-pub-body">
                        <div className="sb-table-wrap">
                          <table className="sb-table">
                            <thead>
                              <tr>
                                <th>Réseau</th>
                                <th>Vues</th>
                                <th>Temps regardé</th>
                                <th>Temps moyen</th>
                                <th>Rétention</th>
                                <th>J&apos;aime</th>
                                <th>Commentaires</th>
                                <th>Partages</th>
                                <th>Enregistrements</th>
                                <th>Abonnés gagnés</th>
                              </tr>
                            </thead>
                            <tbody>
                              {r.posts.map((p) => (
                                <tr key={p.id}>
                                  <td>
                                    {p.url ? (
                                      <a href={p.url} target="_blank" rel="noreferrer">
                                        {networkLabel(p.network)} ↗
                                      </a>
                                    ) : (
                                      networkLabel(p.network)
                                    )}
                                    {p.source !== "api" ? <span className="sb-muted"> · à la main</span> : null}
                                  </td>
                                  <td>{fmtInt(p.views)}</td>
                                  <td>{formatWatch(p.watchSeconds)}</td>
                                  <td>{secs(p.avg_watch_seconds ?? null)}</td>
                                  <td>{pct(p.retention)}</td>
                                  <td>{fmtInt(p.likes)}</td>
                                  <td>{fmtInt(p.comments)}</td>
                                  <td>{fmtInt(p.shares)}</td>
                                  <td>{fmtInt(p.saves)}</td>
                                  <td>{fmtInt(p.followers_gained)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <p className="sb-muted" style={{ marginTop: 8 }}>
                          {r.plan ? (
                            <>
                              {perso ? "Vidéo prévue" : "Calendrier 90 jours"} : {r.plan.title}
                              {familyOf(r.plan.family) ? ` · famille « ${familyOf(r.plan.family)!.label} »` : ""}.{" "}
                              <Link href={calendar}>Voir le calendrier</Link>
                            </>
                          ) : (
                            <>
                              Pas reliée au calendrier{perso ? "" : " 90 jours"}.{" "}
                              <Link href={`${home}#relier`}>La relier</Link>
                            </>
                          )}
                        </p>
                        {perso
                          ? r.posts
                              .filter((p) => !p.external_id)
                              .map((p) => <ManualStatsForm key={p.id} post={{ id: p.id, network: p.network, views: p.views, likes: p.likes, comments: p.comments, shares: p.shares, saves: p.saves, followers_gained: p.followers_gained }} />)
                          : null}
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
    </ScopeProvider>
  );
}
