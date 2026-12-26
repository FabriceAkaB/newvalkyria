import "@/components/social-board.css";
import "@/components/personal-brand.css";

import Link from "next/link";

import { BrandCopy } from "@/components/brand-copy";
import { ShootCard } from "@/components/jp-shoots";
import { BrandSettings, FollowersForm, PostAddForm } from "@/components/personal-brand";
import { LinkSelect, ReferencesForm, RefreshButton, ScopeProvider } from "@/components/social-board";
import { requireAdmin } from "@/lib/admin-auth";
import { longDate, shortDate } from "@/lib/content-format";
import { fmtInt, networkLabel, type FollowerNetwork } from "@/lib/marketing-posts-core";
import { bioLink, brandGoals, BRAND_NETWORKS, nextVideos, profileUrl, publishedPerDay, rhythm, WEEKS_TO_GO_UP } from "@/lib/personal-brand";
import { getBrand } from "@/lib/personal-brand-repo";
import { addDaysIso, bestReels, CONNECTIONS, followerSummary, followersPerDay, headline, linkCandidates, postTitle, referenceHits } from "@/lib/social-board-core";
import { getSocialBoard } from "@/lib/social-board-repo";
import { familiesByNetwork, formatWatch, totalsOf } from "@/lib/social-publications";
import { getShoots } from "@/lib/video-shoots-repo";

export const metadata = { title: "Ma marque — Tableau de bord", robots: "noindex" };
export const dynamic = "force-dynamic";

const plural = (n: number) => (n > 1 ? "s" : "");

/** Espace JP › Ma marque (JP, 25 déc. 2026 : « le même système que l'académie, pour mon compte personnel ») : les
 *  chiffres de JP Coach, son rythme, sa prochaine vidéo, ses objectifs et ce qu'il amène à l'académie. Même moteur
 *  que le tableau de bord du contenu (social-board), dans un tiroir à part. */
export default async function MarquePage() {
  await requireAdmin({ roles: ["admin"] });
  const [d, brand, shoots] = await Promise.all([getSocialBoard("perso"), getBrand(), getShoots()]);
  const { today, posts, stats, rows } = d;
  const connected = d.statuses.filter((s) => s.connected);
  const isOn = (n: FollowerNetwork) => connected.some((s) => CONNECTIONS.find((c) => c.id === s.id)?.networks.includes(n));

  const since30 = addDaysIso(today, -29);
  const month = posts.filter((p) => p.posted_on >= since30);
  const head = headline(posts, since30);
  const watched = totalsOf(month).watchSeconds;
  const followers = followerSummary(stats, since30);
  const week = followerSummary(stats, addDaysIso(today, -7));
  const perDay = followersPerDay(stats, today, 30);
  const maxBar = Math.max(1, ...perDay.map((p) => Math.abs(p.gained ?? 0)));
  const goals = brandGoals(brand, followers.byNetwork, today);
  const r = rhythm(publishedPerDay(posts, rows), brand, today);
  const best = bestReels(posts, 6);
  const hits = referenceHits(d.references.posts);
  const fam = d.forms ? familiesByNetwork(d.forms, addDaysIso(today, -182)) : null;
  const famTotal = fam?.rows.reduce((t, x) => t + x.families, 0) ?? null;

  const mine = shoots.filter((s) => s.account === "jpcoach");
  const v = nextVideos(mine, today);
  const next = v.late[0] ?? v.dated[0] ?? null;

  const linked = new Set(rows.map((x) => x.postGroupId).filter(Boolean));
  const free = rows.filter((x) => !x.postGroupId && x.publishOn).map((x) => ({ id: x.id, title: x.title, label: `${shortDate(x.publishOn!)} · ${x.title}` }));
  const toLink = posts.filter((p) => p.source === "api" && !linked.has(p.group_id) && p.posted_on >= addDaysIso(today, -21) && p.posted_on >= brand.startOn).slice(0, 8);

  return (
    <ScopeProvider scope="perso">
      <div className="admin-content">
        <div className="sb">
          <header className="sb-head">
            <div>
              <p className="sb-eyebrow">JP Coach · ton compte à toi, jamais mélangé avec l&apos;académie</p>
              <h1>Bonjour JP</h1>
              <p className="sb-lead">
                {!r.started ? (
                  <>
                    Ta première vidéo sort le <strong>{longDate(brand.startOn)}</strong>. {v.dated.length} vidéo{plural(v.dated.length)} déjà au calendrier.
                  </>
                ) : (
                  <>
                    <strong>{r.week.done}</strong> vidéo{plural(r.week.done)} publiée{plural(r.week.done)} cette semaine sur {r.week.full}.
                  </>
                )}
              </p>
            </div>
            {connected.length ? (
              <RefreshButton />
            ) : (
              <Link className="sb-btn" href="/admin/moi/marque/branchements">
                Brancher mes comptes
              </Link>
            )}
          </header>

          <section className="sb-kpis" aria-label="Les grands chiffres">
            <div className="sb-kpi sb-tone-accent">
              <p className="sb-kpi-label">Abonnés</p>
              <p className="sb-kpi-value">{fmtInt(followers.total)}</p>
              <p className="sb-kpi-sub">
                {followers.gained !== null ? (
                  <>
                    <span className={followers.gained > 0 ? "up" : undefined}>
                      {followers.gained >= 0 ? "+" : ""}
                      {fmtInt(followers.gained)}
                    </span>{" "}
                    depuis le {shortDate(followers.from!)}
                  </>
                ) : followers.total !== null ? (
                  "Un 2e relevé montrera les nouveaux"
                ) : (
                  <a className="sb-link" href="#main">
                    Entre ton premier relevé
                  </a>
                )}
              </p>
            </div>
            <div className="sb-kpi sb-tone-warn">
              <p className="sb-kpi-label">Vues, 30 jours</p>
              <p className="sb-kpi-value">{fmtInt(head.views)}</p>
              <p className="sb-kpi-sub">{watched !== null ? `${formatWatch(watched)} regardées` : head.videos ? `sur ${head.videos} post${plural(head.videos)}` : "Aucune vidéo entrée"}</p>
            </div>
            <div className="sb-kpi sb-tone-good">
              <p className="sb-kpi-label">Rythme tenu</p>
              <p className="sb-kpi-value">
                {r.held} sur {WEEKS_TO_GO_UP}
              </p>
              <p className="sb-kpi-sub">
                {r.canGoUp ? `Tu peux passer à ${brand.perDay + 1} vidéos par jour` : `semaine${plural(r.held)} complète${plural(r.held)} à ${brand.perDay} vidéo${plural(brand.perDay)} par jour`}
              </p>
            </div>
            <div className="sb-kpi sb-tone-info">
              <p className="sb-kpi-label">Familles amenées</p>
              <p className="sb-kpi-value">{famTotal === null ? "—" : famTotal}</p>
              <p className="sb-kpi-sub">à l&apos;académie, 6 mois</p>
            </div>
            <div className="sb-kpi sb-kpi-record">
              <p className="sb-kpi-label">Ton record</p>
              <p className="sb-kpi-value">{head.record ? fmtInt(head.record.views) : "—"}</p>
              <p className="sb-kpi-sub">{head.record ? `${networkLabel(head.record.network)} · ${shortDate(head.record.day)}` : "Ta vidéo la plus vue"}</p>
            </div>
          </section>

          <section className="sb-card" id="prochaine">
            <div className="sb-card-head">
              <h2>{v.late.length ? "À publier, la date est passée" : "Ta prochaine vidéo"}</h2>
              <Link href="/admin/moi/marque/videos">Toutes mes vidéos →</Link>
            </div>
            {next ? <ShootCard s={next} tomorrow={addDaysIso(today, 1)} open calendar /> : <p className="sb-empty">Aucune vidéo avec une date. Choisis-en une dans Mes vidéos.</p>}
          </section>

          <div className="sb-grid">
            <section className="sb-card" id="main">
              <div className="sb-card-head">
                <h2>Entrer à la main</h2>
                <span className="sb-muted">{connected.length ? "Pour les réseaux pas branchés" : "En attendant le branchement"}</span>
              </div>
              <details className="pb-details" open={followers.total === null}>
                <summary>Mes abonnés</summary>
                <FollowersForm
                  today={today}
                  current={Object.fromEntries(followers.byNetwork.map((x) => [x.network, x.followers]))}
                  hint={followers.byNetwork.find((x) => x.network === "tiktok")?.followers === null ? "Regarde le chiffre exact dans l'app." : undefined}
                />
              </details>
              <details className="pb-details">
                <summary>Une vidéo publiée</summary>
                <PostAddForm today={today} videos={free} />
              </details>
            </section>

            <section className="sb-card" id="objectifs">
              <div className="sb-card-head">
                <h2>Mes objectifs</h2>
                <span className="sb-muted">{brand.goalDate ? `d'ici le ${longDate(brand.goalDate)} ${brand.goalDate.slice(0, 4)}` : "Pas encore de date"}</span>
              </div>
              {goals.some((g) => g.goal) ? (
                goals
                  .filter((g) => g.goal)
                  .map((g) => (
                    <div key={g.network} className="pb-goal">
                      <div>
                        <strong>{networkLabel(g.network)}</strong>
                        <span>
                          {fmtInt(g.followers)} sur {fmtInt(g.goal)}
                        </span>
                      </div>
                      <div className="pb-bar" aria-hidden>
                        <i style={{ width: `${g.pct ?? 0}%` }} />
                      </div>
                      <p className="sb-muted">
                        {g.pct === 100 ? "Objectif atteint." : g.perWeek !== null ? `${fmtInt(g.perWeek)} abonnés à gagner par semaine.` : g.followers === null ? "Entre un relevé pour voir le rythme à tenir." : "Mets une date pour voir le rythme à tenir."}
                      </p>
                    </div>
                  ))
              ) : (
                <p className="sb-empty">C&apos;est à toi de les choisir : écris un nombre d&apos;abonnés et une date, le site calcule combien il en faut par semaine.</p>
              )}
              <details className="pb-details" style={{ marginTop: 8 }}>
                <summary>Changer mes comptes, objectifs et rythme</summary>
                <BrandSettings brand={brand} />
              </details>
            </section>

            <section className="sb-card sb-tone-warn" id="abonnes">
              <div className="sb-card-head">
                <h2>Abonnés gagnés par jour</h2>
                <span className="sb-muted">30 derniers jours</span>
              </div>
              {perDay.some((p) => p.gained !== null) ? (
                <>
                  <div className="sb-bars">
                    {perDay.map((p) => (
                      <div
                        key={p.day}
                        className="sb-bar"
                        tabIndex={0}
                        data-empty={p.gained === null}
                        data-neg={(p.gained ?? 0) < 0}
                        data-tip={`${shortDate(p.day)} : ${p.gained === null ? "aucun relevé" : `${p.gained >= 0 ? "+" : ""}${p.gained}`}`}
                        style={{ height: `${(Math.abs(p.gained ?? 0) / maxBar) * 100}%` }}
                      />
                    ))}
                  </div>
                  <div className="sb-bars-x">
                    <span>{shortDate(perDay[0].day)}</span>
                    <span>aujourd&apos;hui</span>
                  </div>
                </>
              ) : (
                <p className="sb-empty">Les barres commencent dès ton deuxième relevé d&apos;abonnés.</p>
              )}
            </section>

            <section className="sb-card" id="liens">
              <div className="sb-card-head">
                <h2>Le lien à mettre dans ta bio</h2>
              </div>
              <div className="pb-links">
                {BRAND_NETWORKS.map((n) => (
                  <div key={n}>
                    <span>
                      {brand.handles[n] ? (
                        <a href={profileUrl(n, brand.handles[n]!)} target="_blank" rel="noreferrer">
                          {networkLabel(n)} · @{brand.handles[n]}
                        </a>
                      ) : (
                        networkLabel(n)
                      )}
                    </span>
                    <BrandCopy text={bioLink(n)} />
                  </div>
                ))}
              </div>
              <p className="sb-muted" style={{ marginTop: 12 }}>
                Il mène à <Link href="/admin/moi/marque/liens">ta page de liens</Link>, qui trie chaque personne. Une famille qui continue vers l&apos;académie compte dans tes chiffres, pas dans les siens.
              </p>
            </section>
          </div>

          {best.length ? (
            <section className="sb-card" id="reels">
              <div className="sb-card-head">
                <h2>Tes vidéos qui marchent le mieux</h2>
                <Link href="/admin/moi/marque/publications?tri=vues&periode=tout">Toutes mes publications →</Link>
              </div>
              <div className="sb-reels">
                {best.map(({ post: p, retention, timesNormal }) => (
                  <a key={p.id} className="sb-reel" href={p.url ?? undefined} target="_blank" rel="noreferrer">
                    <div className="sb-thumb">
                      {p.thumbnail_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.thumbnail_url} alt="" referrerPolicy="no-referrer" loading="lazy" />
                      ) : (
                        <div className="sb-thumb-none">{postTitle(p)}</div>
                      )}
                      {retention !== null ? (
                        <span className="sb-pill">{Math.round(retention)} % restent</span>
                      ) : timesNormal !== null && timesNormal >= 1.5 ? (
                        <span className="sb-pill">{timesNormal.toFixed(1).replace(".", ",")}× ta normale</span>
                      ) : null}
                      <span className="sb-views">{fmtInt(p.views)} vues</span>
                    </div>
                    <div className="sb-reel-meta">
                      <strong>{networkLabel(p.network)}</strong> · {shortDate(p.posted_on)}
                      <br />
                      {postTitle(p)}
                    </div>
                  </a>
                ))}
              </div>
            </section>
          ) : null}

          <section className="sb-card" id="statistiques">
            <div className="sb-card-head">
              <h2>Réseau par réseau</h2>
              <span className="sb-muted">Vidéos des 30 derniers jours, familles des 6 derniers mois</span>
            </div>
            <div className="sb-table-wrap">
              <table className="sb-table">
                <thead>
                  <tr>
                    <th>Réseau</th>
                    <th>Abonnés</th>
                    <th>7 jours</th>
                    <th>Vidéos</th>
                    <th>Vues</th>
                    <th>Partages</th>
                    <th>Familles</th>
                    <th>Essais</th>
                    <th>Inscriptions</th>
                  </tr>
                </thead>
                <tbody>
                  {BRAND_NETWORKS.map((n) => {
                    const f = followers.byNetwork.find((x) => x.network === n);
                    const w = week.byNetwork.find((x) => x.network === n)?.gained ?? null;
                    const here = month.filter((p) => p.network === n);
                    const t = totalsOf(here);
                    const fm = fam?.rows.find((x) => x.network === n);
                    return (
                      <tr key={n}>
                        <td>
                          {networkLabel(n)}
                          {isOn(n) ? null : <span className="sb-muted"> · à la main</span>}
                        </td>
                        <td>{fmtInt(f?.followers ?? null)}</td>
                        <td>{w === null ? "—" : `${w >= 0 ? "+" : ""}${fmtInt(w)}`}</td>
                        <td>{here.length}</td>
                        <td>{fmtInt(t.views)}</td>
                        <td>{fmtInt(t.shares)}</td>
                        <td>{fm ? fm.families : "—"}</td>
                        <td>{fm ? fm.trials : "—"}</td>
                        <td>{fm ? fm.inscriptions : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {toLink.length ? (
            <section className="sb-card" id="relier">
              <div className="sb-card-head">
                <h2>À relier à ton calendrier</h2>
              </div>
              <ul className="sb-list">
                {toLink.map((p) => {
                  const { candidates } = linkCandidates(p, rows);
                  return (
                    <li key={p.id}>
                      <span>
                        {networkLabel(p.network)} · {shortDate(p.posted_on)} · {postTitle(p)}
                      </span>
                      <LinkSelect postId={p.id} current={null} options={(candidates.length ? candidates : rows).map((x) => ({ id: x.id, label: `${x.publishOn ? `${shortDate(x.publishOn)} · ` : ""}${x.title}` }))} />
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          <section className="sb-card" id="autres">
            <div className="sb-card-head">
              <h2>Les coachs que je regarde</h2>
              <span className="sb-muted">Instagram</span>
            </div>
            {hits.length ? (
              <ul className="sb-list" style={{ marginBottom: 14 }}>
                {hits.map((h) => (
                  <li key={h.id} className="sb-hit">
                    <span className="sb-times">{h.times >= 10 ? Math.round(h.times) : h.times.toFixed(1).replace(".", ",")}×</span>
                    <span>
                      <a className="sb-link" href={h.permalink ?? undefined} target="_blank" rel="noreferrer">
                        @{h.username} · {h.mediaType}
                      </a>
                      <span className="sb-sub" style={{ display: "block" }}>
                        {fmtInt(h.value)} {h.metric === "views" ? "vues" : "J'aime"} (sa normale : {fmtInt(h.normal)})
                      </span>
                      <span style={{ display: "block", fontSize: 13, color: "var(--adm-text-2)" }}>{postTitle({ caption: h.caption })}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sb-muted" style={{ marginBottom: 12 }}>
                Leurs vidéos qui font au moins 2 fois leur normale sortiront ici une fois ton Instagram branché.
              </p>
            )}
            <ReferencesForm usernames={d.references.usernames} />
          </section>
        </div>
      </div>
    </ScopeProvider>
  );
}
