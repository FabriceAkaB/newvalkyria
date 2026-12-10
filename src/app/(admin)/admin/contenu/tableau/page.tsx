import "@/components/social-board.css";

import Link from "next/link";

import {
  LinkSelect,
  ReferencesForm,
  RefreshButton,
  WinnerButton,
} from "@/components/social-board";
import { requireAdmin } from "@/lib/admin-auth";
import { familyOf, funnelLabel, PLAN90_START } from "@/lib/content-plan-90";
import { longDate, shortDate } from "@/lib/content-format";
import { fmtInt, networkLabel } from "@/lib/marketing-posts-core";
import {
  addDaysIso,
  bestReels,
  CONNECTIONS,
  followerGoals,
  FOLLOWER_GOAL_DEADLINE,
  followerSummary,
  followersPerDay,
  headline,
  hookIdOf,
  linkCandidates,
  mondayOf,
  nextTests,
  planResults,
  postTitle,
  referenceHits,
  reusesToFill,
  weekRanking,
  winnersHistory,
  type PlanResult,
  type WinnerBy,
} from "@/lib/social-board-core";
import { LABO_FROM, LABO_TO, LABO_VERDICTS, VERDICT_LABEL } from "@/lib/labo-formats";
import { getLaboResults, getSocialBoard } from "@/lib/social-board-repo";
import { familiesByNetwork, formatWatch, totalsOf } from "@/lib/social-publications";

export const metadata = {
  title: "Création de contenu — Tableau de bord",
  robots: "noindex",
};
export const dynamic = "force-dynamic";

const pct = (x: number | null) => (x === null ? null : `${Math.round(x)} %`);
const secs = (x: number | null | undefined) =>
  x === null || x === undefined ? null : `${Math.round(Number(x))} s`;
const times = (x: number | null) =>
  x === null
    ? null
    : `${x >= 10 ? Math.round(x) : x.toFixed(1).replace(".", ",")}× sa normale`;
const scoreLabel = (r: PlanResult, by: WinnerBy) =>
  by === "retention"
    ? `${pct(r.retention)} qui restent · ${fmtInt(r.views)} vues`
    : `${fmtInt(r.views)} vues${r.retention !== null ? ` · ${pct(r.retention)} qui restent` : ""}`;
const atTime = (iso: string) =>
  new Date(iso).toLocaleString("fr-CA", {
    timeZone: "America/Toronto",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

/** Espace Contenu › Tableau de bord (JP, 9 déc. 2026 : « comme le Hook Board », relié à nos vrais comptes) :
 *  bonjour et grands chiffres, meilleurs reels, abonnés par jour, prochain test de crochet, ce qui cartonne chez les
 *  autres, futurs posts du calendrier 90 jours, statistiques par réseau et crochets gagnants. Lu chaque matin à 7 h. */
export default async function TableauPage() {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const [d, labo] = await Promise.all([getSocialBoard(), getLaboResults().catch(() => null)]);
  const { today, posts, stats, rows } = d;
  const connected = d.statuses.filter((s) => s.connected);
  const missing = CONNECTIONS.filter(
    (c) => !d.statuses.find((s) => s.id === c.id)?.connected,
  );

  const head = headline(posts, PLAN90_START);
  const watched = totalsOf(posts.filter((p) => p.posted_on >= PLAN90_START));
  const followers = followerSummary(stats, PLAN90_START);
  const week = followerSummary(stats, addDaysIso(today, -7));
  const perDay = followersPerDay(stats, today, 30);
  const goals = followerGoals(followers, week, today);
  const best = bestReels(posts, 6);
  const results = planResults(rows, posts);
  const thisMonday = mondayOf(today);
  const lastWeek = weekRanking(results, addDaysIso(thisMonday, -7));
  const thisWeek = weekRanking(results, thisMonday);
  const winner = lastWeek.ranked[0] ?? null;
  const toFill = reusesToFill(rows, thisMonday);
  const history = winnersHistory(results, today);
  const next = nextTests(rows, results, today, 3);
  const hits = referenceHits(d.references.posts);
  const name = role === "gerante" ? "Christine" : "JP";

  const linked = new Set(rows.map((r) => r.postGroupId).filter(Boolean));
  const toLink = posts
    .filter(
      (p) =>
        p.source === "api" &&
        !linked.has(p.group_id) &&
        p.posted_on >= addDaysIso(today, -21) &&
        p.posted_on >= PLAN90_START,
    )
    .slice(0, 12)
    .map((p) => {
      const { candidates } = linkCandidates(p, rows);
      const opts = candidates.length
        ? candidates
        : rows.filter(
            (r) =>
              r.publishOn &&
              r.publishOn >= addDaysIso(p.posted_on, -2) &&
              r.publishOn <= addDaysIso(p.posted_on, 2),
          );
      return {
        post: p,
        options: opts.map((r) => ({
          id: r.id,
          label: `${r.publishOn ? shortDate(r.publishOn) : ""} · ${r.title}`,
        })),
      };
    });

  const upcoming = rows.filter(
    (r) =>
      r.publishOn &&
      r.publishOn >= today &&
      r.publishOn <= addDaysIso(today, 2),
  );
  const days = [...new Set(upcoming.map((r) => r.publishOn!))];

  const since30 = addDaysIso(today, -29);
  const fam30 = d.forms ? familiesByNetwork(d.forms, since30) : null;
  const netRows = (["instagram", "facebook", "youtube", "tiktok"] as const).map(
    (network) => {
      const f = followers.byNetwork.find((x) => x.network === network);
      const w = week.byNetwork.find((x) => x.network === network);
      const mine = posts.filter(
        (p) => p.network === network && p.posted_on >= since30,
      );
      const sum = (k: "views" | "saves" | "shares") => {
        const v = mine
          .map((p) => p[k])
          .filter((x): x is number => x !== null && x !== undefined);
        return v.length ? v.reduce((a, b) => a + Number(b), 0) : null;
      };
      const views = sum("views");
      const fam = fam30?.rows.find((x) => x.network === network) ?? null;
      return {
        network,
        watch: totalsOf(mine).watchSeconds,
        trials: fam ? fam.trials : null,
        followers: f?.followers ?? null,
        week: w?.gained ?? null,
        posts: mine.length,
        views,
        avg: views !== null && mine.length ? views / mine.length : null,
        saves: sum("saves"),
        shares: sum("shares"),
      };
    },
  );

  const maxBar = Math.max(1, ...perDay.map((p) => Math.abs(p.gained ?? 0)));
  const hasBars = perDay.some((p) => p.gained !== null);

  return (
    <div className="admin-content">
      <div className="sb">
        <header className="sb-head">
          <div>
            <p className="sb-eyebrow">
              {d.lastSync
                ? `Tes stats au ${atTime(d.lastSync)} · mise à jour automatique chaque matin à 7 h`
                : "Mise à jour automatique chaque matin à 7 h, dès qu'un réseau est branché"}
            </p>
            <h1>Bonjour {name}</h1>
            <p className="sb-lead">
              {head.views !== null || followers.gained !== null ? (
                <>
                  <strong>{fmtInt(head.views)}</strong> vues sur tes{" "}
                  {head.videos} vidéo{head.videos > 1 ? "s" : ""}
                  {followers.gained !== null ? (
                    <>
                      {" "}
                      et{" "}
                      <strong>
                        {followers.gained >= 0 ? "+" : ""}
                        {fmtInt(followers.gained)}
                      </strong>{" "}
                      abonnés
                    </>
                  ) : null}{" "}
                  depuis le{" "}
                  {longDate(
                    followers.from && followers.from > PLAN90_START
                      ? followers.from
                      : PLAN90_START,
                  )}
                  .
                </>
              ) : connected.length ? (
                "Tes réseaux sont branchés : les premiers chiffres arrivent à la prochaine lecture (ou « Actualiser maintenant »)."
              ) : (
                <>
                  Aucun réseau n&apos;est encore branché : rien n&apos;est
                  inventé ici, les chiffres arrivent dès le premier branchement.{" "}
                  {role === "admin" ? (
                    <Link href="/admin/contenu/tableau/branchements">
                      Brancher Instagram, Facebook, YouTube et TikTok →
                    </Link>
                  ) : (
                    "JP s'occupe des branchements."
                  )}
                </>
              )}
            </p>
          </div>
          {connected.length ? <RefreshButton /> : null}
        </header>

        <nav className="sb-jump" aria-label="Aller à">
          <a href="#reels">Vue d&apos;ensemble</a>
          <a href="#futurs">Mes futurs posts</a>
          <a href="#statistiques">Mes statistiques</a>
          <a href="#winners">Reels winners</a>
          <Link href="/admin/contenu/tableau/publications">Mes publications</Link>
        </nav>

        <section className="sb-kpis" aria-label="Les grands chiffres">
          <div className="sb-kpi sb-tone-accent">
            <p className="sb-kpi-label">Abonnés (4 réseaux)</p>
            <p className="sb-kpi-value">{fmtInt(followers.total)}</p>
            <p className="sb-kpi-sub">
              {followers.gained !== null ? (
                <>
                  <span className="up">
                    {followers.gained >= 0 ? "+" : ""}
                    {fmtInt(followers.gained)}
                  </span>{" "}
                  depuis le {shortDate(followers.from!)}
                </>
              ) : followers.total !== null ? (
                "Un 2e relevé montrera les nouveaux"
              ) : (
                "Pas encore de relevé"
              )}
            </p>
          </div>
          <div className="sb-kpi sb-tone-warn">
            <p className="sb-kpi-label">Vues de tes vidéos</p>
            <p className="sb-kpi-value">{fmtInt(head.views)}</p>
            <p className="sb-kpi-sub">
              {head.videos
                ? `${head.videos} vidéo${head.videos > 1 ? "s" : ""} depuis le ${shortDate(PLAN90_START)}`
                : "Aucune vidéo lue pour l'instant"}
            </p>
          </div>
          <div className="sb-kpi sb-tone-good">
            <p className="sb-kpi-label">Temps regardé</p>
            <p className="sb-kpi-value">{formatWatch(watched.watchSeconds)}</p>
            <p className="sb-kpi-sub">
              {watched.avgWatchSeconds !== null
                ? `${Math.round(watched.avgWatchSeconds)} s en moyenne par vue`
                : "Instagram, Facebook et YouTube le donnent"}
            </p>
          </div>
          <div className="sb-kpi sb-tone-info">
            <p className="sb-kpi-label">Enregistrements</p>
            <p className="sb-kpi-value">{fmtInt(head.saves)}</p>
            <p className="sb-kpi-sub">
              {head.shares !== null
                ? `${fmtInt(head.shares)} partages`
                : "Instagram les donne ; TikTok et YouTube non"}
            </p>
          </div>
          <div className="sb-kpi sb-kpi-record">
            <p className="sb-kpi-label">Ton record</p>
            <p className="sb-kpi-value">
              {head.record ? fmtInt(head.record.views) : "—"}
            </p>
            <p className="sb-kpi-sub">
              {head.record
                ? `${networkLabel(head.record.network)} · ${shortDate(head.record.day)}`
                : "La vidéo la plus vue apparaîtra ici"}
            </p>
          </div>
        </section>

        {labo ? (
          <section className="sb-card" id="labo">
            <div className="sb-card-head">
              <h2>Labo des formats : le verdict de chaque format</h2>
              <span className="sb-muted">
                du {shortDate(LABO_FROM)} au {shortDate(LABO_TO)} · verdicts le {longDate(LABO_VERDICTS)}
              </span>
            </div>
            <p className="sb-sub" style={{ margin: "0 0 10px" }}>
              Chaque essai est lu 72 h après sa sortie. La médiane des 3 essais d&apos;un format est comparée à la médiane du labo
              {labo.verdicts.lab.read
                ? ` (${labo.verdicts.lab.read} essai${labo.verdicts.lab.read > 1 ? "s" : ""} lu${labo.verdicts.lab.read > 1 ? "s" : ""} : ${pct(labo.verdicts.lab.retention) ?? "—"} qui restent, ${labo.verdicts.lab.sharesPer1000 === null ? "—" : labo.verdicts.lab.sharesPer1000.toFixed(1).replace(".", ",")} partages et enregistrements pour 1 000 vues, ${labo.verdicts.lab.views === null ? "—" : fmtInt(Math.round(labo.verdicts.lab.views))} vues)`
                : " (aucun essai lu pour l'instant)"}
              . Gagnant : au-dessus sur au moins 2 mesures, dont la rétention.{labo.late ? ` ${labo.late} relevé${labo.late > 1 ? "s" : ""} lu${labo.late > 1 ? "s" : ""} après 96 h.` : ""}
            </p>
            <ul className="sb-list">
              {labo.verdicts.results.map((r) => (
                <li key={r.format.id}>
                  <span>
                    <strong>
                      {r.format.id} · {r.format.name}
                    </strong>{" "}
                    : {VERDICT_LABEL[r.verdict]}
                    {r.verdict === "en-cours" ? ` (${r.read} essai${r.read > 1 ? "s" : ""} lu${r.read > 1 ? "s" : ""} sur 3)` : ""}
                  </span>
                  <span className="sb-sub">
                    Rétention {pct(r.retention) ?? "—"}
                    {r.above.retention === null ? "" : r.above.retention ? " ↑" : " ↓"} · partages + enregistrements{" "}
                    {r.sharesPer1000 === null ? "—" : r.sharesPer1000.toFixed(1).replace(".", ",")} pour 1 000 vues
                    {r.above.sharesPer1000 === null ? "" : r.above.sharesPer1000 ? " ↑" : " ↓"} · vues {r.views === null ? "—" : fmtInt(Math.round(r.views))}
                    {r.above.views === null ? "" : r.above.views ? " ↑" : " ↓"}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="sb-card" id="objectifs">
          <div className="sb-card-head">
            <h2>Objectif d&apos;un an : la référence du soccer pour filles</h2>
            <span className="sb-muted">d&apos;ici le {longDate(FOLLOWER_GOAL_DEADLINE)}</span>
          </div>
          <ul className="sb-list">
            {goals.map((g) => (
              <li key={g.network}>
                <span>
                  <strong>{networkLabel(g.network)}</strong> : {fmtInt(g.followers)} sur {fmtInt(g.goal)} abonnés
                  {g.pct !== null ? ` (${g.pct} %)` : ""}
                </span>
                <span className="sb-sub">
                  {g.perWeekNeeded === null
                    ? "Pas encore de relevé : le rythme à tenir s'affichera au premier branchement."
                    : g.missing === 0
                      ? "Objectif atteint."
                      : `Il manque ${fmtInt(g.missing)} abonnés : ${fmtInt(g.perWeekNeeded)} par semaine à gagner${g.lastWeek !== null ? ` · cette semaine : ${g.lastWeek >= 0 ? "+" : ""}${fmtInt(g.lastWeek)} (${g.onTrack ? "dans le rythme" : "en retard"})` : ""}.`}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <div className="sb-grid">
          <section className="sb-card" id="reels">
            <div className="sb-card-head">
              <h2>Tes reels qui marchent le mieux</h2>
              <Link href="/admin/contenu/tableau/publications?tri=vues&type=video">Toutes les publications →</Link>
            </div>
            {best.length ? (
              <div className="sb-reels">
                {best.map(({ post: p, retention, timesNormal }) => (
                  <a
                    key={p.id}
                    className="sb-reel"
                    href={p.url ?? undefined}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <div className="sb-thumb">
                      {p.thumbnail_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.thumbnail_url}
                          alt=""
                          referrerPolicy="no-referrer"
                          loading="lazy"
                        />
                      ) : (
                        <div className="sb-thumb-none">{postTitle(p)}</div>
                      )}
                      {retention !== null ? (
                        <span className="sb-pill">{pct(retention)} restent</span>
                      ) : timesNormal !== null && timesNormal >= 1.5 ? (
                        <span className="sb-pill">{times(timesNormal)}</span>
                      ) : null}
                      <span className="sb-views">{fmtInt(p.views)} vues</span>
                    </div>
                    <div className="sb-reel-meta">
                      <strong>{networkLabel(p.network)}</strong> ·{" "}
                      {shortDate(p.posted_on)}
                      {p.avg_watch_seconds
                        ? ` · regardé ${secs(p.avg_watch_seconds)}`
                        : ""}
                      <br />
                      {postTitle(p)}
                    </div>
                  </a>
                ))}
              </div>
            ) : (
              <p className="sb-empty">
                Tes meilleures vidéos apparaîtront ici avec leurs vues, le % de
                gens qui restent et la date, dès que les premières publications
                sont lues (premières publications : lundi).
              </p>
            )}
          </section>

          <section className="sb-card" id="autres">
            <div className="sb-card-head">
              <h2>Ce qui cartonne chez les autres</h2>
              <span className="sb-muted">
                {d.references.at
                  ? `Lu le ${atTime(d.references.at)}`
                  : "Instagram"}
              </span>
            </div>
            {hits.length ? (
              <ul className="sb-list" style={{ marginBottom: 14 }}>
                {hits.map((h) => (
                  <li key={h.id} className="sb-hit">
                    <span className="sb-times">
                      {h.times >= 10
                        ? Math.round(h.times)
                        : h.times.toFixed(1).replace(".", ",")}
                      ×
                    </span>
                    <span>
                      <a
                        className="sb-link"
                        href={h.permalink ?? undefined}
                        target="_blank"
                        rel="noreferrer"
                      >
                        @{h.username} · {h.mediaType}
                      </a>
                      <span className="sb-sub" style={{ display: "block" }}>
                        {fmtInt(h.value)}{" "}
                        {h.metric === "views" ? "vues" : "J'aime"} (sa normale :{" "}
                        {fmtInt(h.normal)})
                        {h.postedAt
                          ? ` · ${shortDate(h.postedAt.slice(0, 10))}`
                          : ""}
                      </span>
                      <span
                        style={{
                          display: "block",
                          fontSize: 13,
                          color: "var(--adm-text-2)",
                        }}
                      >
                        {postTitle({ caption: h.caption })}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sb-empty" style={{ marginBottom: 14 }}>
                Les publications des comptes suivis qui font au moins 2 fois
                leur normale (leur médiane) ressortiront ici. Lues par Instagram
                une fois Instagram branché ; seuls les comptes professionnels
                publics se lisent.
              </p>
            )}
            <ReferencesForm usernames={d.references.usernames} />
          </section>

          <section className="sb-card sb-tone-warn" id="abonnes">
            <div className="sb-card-head">
              <h2>Abonnés gagnés par jour</h2>
              <span className="sb-muted">30 derniers jours, 4 réseaux</span>
            </div>
            {hasBars ? (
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
                      style={{
                        height: `${(Math.abs(p.gained ?? 0) / maxBar) * 100}%`,
                      }}
                    />
                  ))}
                </div>
                <div className="sb-bars-x">
                  <span>{shortDate(perDay[0].day)}</span>
                  <span>aujourd&apos;hui</span>
                </div>
              </>
            ) : (
              <p className="sb-empty">
                Une barre par jour dès que deux relevés d&apos;abonnés se
                suivent : la lecture du matin en prend un chaque jour pour
                chaque réseau branché.
              </p>
            )}
          </section>

          <section className="sb-card sb-tone-accent" id="test">
            <div className="sb-card-head">
              <h2>Ton prochain test</h2>
              <Link href="/admin/contenu/calendrier">Calendrier →</Link>
            </div>
            {winner ? (
              <div className="sb-callout">
                Gagnant de la semaine passée :{" "}
                <strong>« {winner.row.hook} »</strong>
                <br />
                <span className="sb-muted">
                  {scoreLabel(winner, lastWeek.by)} · {lastWeek.ranked.length}{" "}
                  tests comparés
                </span>
                {toFill.length ? (
                  <div style={{ marginTop: 10 }}>
                    <WinnerButton
                      planRowId={winner.row.id}
                      monday={thisMonday}
                      count={toFill.length}
                    />
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="sb-muted" style={{ marginBottom: 12 }}>
                Le gagnant de la semaine sort le lundi, quand au moins un test
                de la semaine passée a de vraies vues et est relié au
                calendrier.
              </p>
            )}
            {next.upcoming.length ? (
              <ul className="sb-list">
                {next.upcoming.map((r) => (
                  <li key={r.id}>
                    <span>
                      <strong>{hookIdOf(r.title)}</strong> « {r.hook} »
                    </span>
                    <span className="sb-sub">
                      {shortDate(r.publishOn!)} ·{" "}
                      {r.title.replace(/ \(version.*$/, "")}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sb-muted">
                Aucun test de crochet à venir dans le calendrier.
              </p>
            )}
            {next.bestFamily ? (
              <p className="sb-muted" style={{ marginTop: 12 }}>
                Ce qui retient le mieux jusqu&apos;ici :{" "}
                <strong>
                  {familyOf(next.bestFamily.family)?.label ??
                    next.bestFamily.family}
                </strong>{" "}
                (
                {next.bestFamily.by === "retention"
                  ? `${pct(next.bestFamily.score)} qui restent`
                  : `${fmtInt(next.bestFamily.score)} vues`}{" "}
                en moyenne sur {next.bestFamily.tests} publications). Garde ce
                genre de sujet pour le prochain tournage.
              </p>
            ) : null}
          </section>
        </div>

        <section className="sb-card" id="statistiques">
          <div className="sb-card-head">
            <h2>Mes statistiques</h2>
            <span className="sb-muted">
              Abonnés aujourd&apos;hui, publications des 30 derniers jours
            </span>
          </div>
          <div className="sb-table-wrap">
            <table className="sb-table">
              <thead>
                <tr>
                  <th>Réseau</th>
                  <th>Abonnés</th>
                  <th>7 jours</th>
                  <th>Publications</th>
                  <th>Vues</th>
                  <th>Vues par publication</th>
                  <th>Temps regardé</th>
                  <th>Enregistrements</th>
                  <th>Partages</th>
                  <th>Essais demandés</th>
                </tr>
              </thead>
              <tbody>
                {netRows.map((r) => {
                  const branched = d.statuses.find(
                    (s) =>
                      s.connected &&
                      CONNECTIONS.find((c) => c.id === s.id)?.networks.includes(
                        r.network,
                      ),
                  );
                  return (
                    <tr key={r.network}>
                      <td>
                        {networkLabel(r.network)}
                        {!branched ? (
                          <span className="sb-muted"> · pas branché</span>
                        ) : null}
                      </td>
                      <td>{fmtInt(r.followers)}</td>
                      <td>
                        {r.week === null
                          ? "—"
                          : `${r.week >= 0 ? "+" : ""}${fmtInt(r.week)}`}
                      </td>
                      <td>{r.posts}</td>
                      <td>{fmtInt(r.views)}</td>
                      <td>{fmtInt(r.avg)}</td>
                      <td>{formatWatch(r.watch)}</td>
                      <td>{fmtInt(r.saves)}</td>
                      <td>{fmtInt(r.shares)}</td>
                      <td>{r.trials === null ? "—" : r.trials}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="sb-muted" style={{ marginTop: 10 }}>
            Essais demandés = familles qui ont rempli le formulaire d&apos;essai en disant nous avoir connus par ce réseau
            (30 derniers jours). Chaque publication, son temps regardé et ce qu&apos;elle rapporte :{" "}
            <Link href="/admin/contenu/tableau/publications">Mes publications</Link>. Un réseau pas branché s&apos;entre
            encore à la main dans <Link href="/admin/reseaux">Réseaux sociaux</Link>.
          </p>
        </section>

        <div className="sb-grid">
          <section className="sb-card" id="futurs">
            <div className="sb-card-head">
              <h2>Mes futurs posts</h2>
              <Link href="/admin/contenu/calendrier">Tout le calendrier →</Link>
            </div>
            {days.length ? (
              <div className="sb-days">
                {days.map((day) => (
                  <div key={day}>
                    <p className="sb-day">{longDate(day)}</p>
                    <ul className="sb-list">
                      {upcoming
                        .filter((r) => r.publishOn === day)
                        .map((r) => (
                          <li key={r.id}>
                            <span>{r.title}</span>
                            <span className="sb-sub">
                              {r.funnel ? `${funnelLabel(r.funnel)} · ` : ""}«{" "}
                              {r.hook} »
                            </span>
                          </li>
                        ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <p className="sb-empty">
                Rien de planifié dans les 3 prochains jours.
              </p>
            )}
          </section>

          <section className="sb-card" id="winners">
            <div className="sb-card-head">
              <h2>Reels winners</h2>
              <span className="sb-muted">
                Le crochet qui a le mieux retenu chaque semaine (rétention, sinon
                vues)
              </span>
            </div>
            {thisWeek.ranked.length ? (
              <>
                <p className="sb-day">Cette semaine, en cours</p>
                <ul className="sb-list" style={{ marginBottom: 12 }}>
                  {thisWeek.ranked.slice(0, 3).map((r, i) => (
                    <li key={r.row.id}>
                      <span>
                        {i + 1}. « {r.row.hook} »
                      </span>
                      <span className="sb-sub">{scoreLabel(r, thisWeek.by)}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            {history.length ? (
              <ul className="sb-list">
                {history.map((h) => (
                  <li key={h.monday}>
                    <span>
                      Semaine du {shortDate(h.monday)} : « {h.winner.row.hook} »
                    </span>
                    <span className="sb-sub">
                      {scoreLabel(h.winner, h.by)} · {h.tests} tests ·{" "}
                      {h.winner.row.title.replace(/ \(version.*$/, "")}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sb-empty">
                Chaque lundi, le crochet gagnant de la semaine s&apos;ajoute ici
                avec ses vraies vues. Il faut que les publications soient reliées
                au calendrier (toutes seules quand le crochet est dans la légende,
                sinon juste en dessous).
              </p>
            )}
          </section>
        </div>

        {toLink.length ? (
          <section className="sb-card" id="relier">
            <div className="sb-card-head">
              <h2>À relier au calendrier ({toLink.length})</h2>
              <span className="sb-muted">Pour savoir quel crochet a gagné</span>
            </div>
            <ul className="sb-list">
              {toLink.map(({ post: p, options }) => (
                <li
                  key={p.id}
                  style={{
                    gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.2fr)",
                    gap: 12,
                    alignItems: "center",
                    display: "grid",
                  }}
                >
                  <span>
                    {networkLabel(p.network)} · {shortDate(p.posted_on)} ·{" "}
                    {fmtInt(p.views)} vues
                    <span className="sb-sub" style={{ display: "block" }}>
                      {postTitle(p)}
                    </span>
                  </span>
                  <LinkSelect postId={p.id} options={options} current={null} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {missing.length && role === "admin" ? (
          <p className="sb-muted">
            Pas encore branché : {missing.map((m) => m.label).join(", ")}.{" "}
            <Link href="/admin/contenu/tableau/branchements">
              Voir quoi faire →
            </Link>
          </p>
        ) : null}
      </div>
    </div>
  );
}
