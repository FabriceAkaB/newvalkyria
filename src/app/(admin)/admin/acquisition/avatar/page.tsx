import Link from "next/link";

import { CopyButton } from "@/components/content-agents";
import { Bar, Pill } from "@/components/mandalart/ui";
import { requireAdmin } from "@/lib/admin-auth";
import { GROUP_LABEL, PILLAR_THEMES, themeOf, VOICE_KIND_LABEL, type ThemeGroup, type ThemeStat, type VoiceKind } from "@/lib/avatar-core";
import { getAvatarPage } from "@/lib/avatar-repo";
import { PILLARS } from "@/lib/content-plan-90";

import { AvatarRefreshButton } from "../acquisition-actions";

export const metadata = { title: "Notre avatar client — Admin", robots: "noindex" };
export const dynamic = "force-dynamic";

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("fr-CA", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Toronto" }) : "—");
const at = (iso: string) => new Date(iso).toLocaleString("fr-CA", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "America/Toronto" });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
const TONE = { up: "warn", new: "accent", info: "info" } as const;

/** Qui lit l'avatar vivant, chaque jour. */
const READERS: { who: string; when: string; what: string; href: string }[] = [
  { who: "Veille du matin", when: "6 h", what: "cherche des tendances qui parlent à ses douleurs", href: "/admin/contenu/agents/vigie#veille" },
  { who: "Scénariste", when: "7 h", what: "3 scripts, chacun vise une douleur (« Vise : … ») avec les mots des parents", href: "/admin/contenu/agents/scripts" },
  { who: "Contacts du jour", when: "7 h 30", what: "les mots des parents et les freins à éviter dans chaque message", href: "/admin/relances/contacts" },
  { who: "Pubs", when: "dès le 1er févr.", what: "le ciblage (âges, villes) et les angles tirés des douleurs les plus nommées", href: "/admin/contenu/agents/pubs" },
  { who: "Brief de chaque agent", when: "à chaque passage", what: "run.sh brief : l'avatar vivant à la place de la fiche figée", href: "/admin/mandalart/agents#chaque-jour" }
];

function ThemeCard({ t, max }: { t: ThemeStat; max: number }) {
  const sources = (Object.entries(t.bySource) as [VoiceKind, number][]).filter(([, n]) => n > 0);
  return (
    <li id={`theme-${t.id}`} className="mda-task" style={{ display: "block", scrollMarginTop: 80 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
        <span className="mda-task-title" style={{ fontWeight: 600 }}>{t.label}</span>
        <span className="mda-tnum" style={{ whiteSpace: "nowrap", color: "var(--adm-text-2)" }}>
          <strong style={{ color: "var(--adm-text)" }}>{plural(t.mentions, "voix", "voix")}</strong> · {t.recent} ces 30 jours · dernière le {day(t.lastAt)}
        </span>
      </div>
      <div style={{ margin: "6px 0" }}>
        <Bar value={max ? t.mentions / max : 0} thin />
      </div>
      {t.pain ? (
        <p className="mda-task-meta" style={{ margin: "4px 0" }}>
          <span>
            <strong>Douleur</strong> : {t.pain} ({t.painMentions})
          </span>
          <span>
            <strong>Désir</strong> : {t.desire} ({t.desireMentions})
          </span>
        </p>
      ) : t.desire ? (
        <p className="mda-task-meta" style={{ margin: "4px 0" }}>
          <span>
            <strong>Ce qu&apos;elle veut</strong> : {t.desire}
          </span>
        </p>
      ) : null}
      {t.group === "frein" ? (
        <p className="mda-task-meta" style={{ margin: "4px 0" }}>
          <span>
            <strong>{t.retained.length ? "Ce qu'on a décidé" : "Ce qu'on répond"}</strong> : {t.reply ?? "—"}
          </span>
          {t.irritantParents ? (
            <Link href="/admin/avis/solutions" style={{ color: "var(--adm-accent)" }}>
              {plural(t.irritantParents, "parent")} dans Problèmes des parents
            </Link>
          ) : null}
        </p>
      ) : null}
      {t.quotes.length ? (
        <ul style={{ listStyle: "none", padding: 0, margin: "8px 0 0", display: "grid", gap: 6 }}>
          {t.quotes.map((q, i) => (
            <li key={i} style={{ borderLeft: `3px solid ${q.side === "douleur" ? "var(--adm-warn)" : "var(--adm-good)"}`, padding: "2px 0 2px 10px" }}>
              <span style={{ color: "var(--adm-text)" }}>« {q.text} »</span>
              <span className="mda-muted" style={{ display: "block", fontSize: "0.8rem" }}>
                {q.source} · {day(q.at)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {sources.length ? (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
          {sources.map(([k, n]) => (
            <Pill key={k} tone="info">
              {VOICE_KIND_LABEL[k]} : {n}
            </Pill>
          ))}
        </div>
      ) : null}
    </li>
  );
}

/** Notre avatar client vivant (JP, 18 déc. 2026) : à qui on parle, les mots à reprendre, ce qui a changé et d'où vient
 *  chaque info. Recalculé chaque matin (cron reseaux) d'après toutes les voix des parents et les inscriptions. */
export default async function AvatarPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const p = await getAvatarPage().catch(() => null);
  if (!p) {
    return (
      <div className="admin-content">
        <div className="admin-section mda" style={{ maxWidth: 1000 }}>
          <h1 className="mda-h1">Notre avatar client</h1>
          <p className="mda-lead">L&apos;avatar n&apos;a pas encore pu être calculé.</p>
          <AvatarRefreshButton />
        </div>
      </div>
    );
  }
  const a = p.avatar;
  const max = Math.max(1, ...a.themes.map((t) => t.mentions));
  const groups: ThemeGroup[] = ["fille", "attente", "frein"];
  const wordsText = p.brief.words.map((w) => `« ${w} »`).join("\n");
  const topChannel = a.channels.filter((c) => c.inscriptions > 0 && !/inconnu/i.test(c.label)).sort((x, y) => y.inscriptions - x.inscriptions)[0];
  const cards = [
    { num: a.ages.mode !== null ? `${a.ages.mode} ans` : "—", label: "Âge le plus fréquent", detail: a.ages.byAge.length ? `${a.ages.p25} à ${a.ages.p75} ans pour la moitié du milieu` : "Date de naissance à l'inscription" },
    { num: a.cities[0]?.label ?? "—", label: "Première ville", detail: a.cities[0] ? `${plural(a.cities[0].count, "fille")} sur ${a.girls}` : "Ville écrite à l'inscription" },
    { num: a.children.kids[0] ? `${a.children.kids[0].label} enfant${a.children.kids[0].label === "1" ? "" : "s"}` : "—", label: "Dans la famille, le plus souvent", detail: a.children.kids[0] ? `${a.children.kids[0].count} familles sur ${a.children.answers} (sondage du bulletin)` : "Sondage du bulletin" },
    { num: topChannel?.label ?? "—", label: "Nous a connus surtout par", detail: topChannel ? `${plural(topChannel.inscriptions, "inscription")} ; source connue pour ${a.knownSourcePct === null ? "—" : `${Math.round(a.knownSourcePct)} %`} des familles` : "« Comment nous avez-vous connus ? »" }
  ];

  return (
    <div className="admin-content">
      <div className="admin-section mda" style={{ maxWidth: 1000 }}>
        <header>
          <p className="mda-eyebrow">
            Recalculé le {at(a.computedAt)} · {plural(a.voices, "voix de parent", "voix de parents")} · {plural(a.girls, "fille inscrite", "filles inscrites")}
          </p>
          <h1 className="mda-h1">À qui on parle</h1>
          <p className="mda-lead" style={{ fontSize: "1.05rem", color: "var(--adm-text)" }}>{a.who}</p>
          <p className="mda-lead">
            Elle habite {a.where}. Chaque réponse de sondage, avis, idée, courriel et inscription nourrit ce portrait tout seul, chaque matin à 7 h. Les mots entre
            guillemets sont ceux des parents, sans nom d&apos;enfant : c&apos;est le langage à reprendre dans les scripts et les pubs. Le récit reste dans{" "}
            <code>docs/marketing/avatar-client.md</code>.
          </p>
          <div style={{ marginTop: 8 }}>
            <AvatarRefreshButton />
          </div>
        </header>

        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
          {cards.map((c) => (
            <div key={c.label} className="mda-card">
              <p className="mda-num" style={{ fontSize: "1.35rem" }}>{c.num}</p>
              <p className="mda-label">{c.label}</p>
              <p className="mda-muted" style={{ fontSize: "0.78rem", margin: "4px 0 0" }}>{c.detail}</p>
            </div>
          ))}
        </section>

        <section className="mda-card-flush">
          <div className="mda-card-head">
            <h2 className="mda-h2">Ce qui a changé</h2>
          </div>
          <ul className="mda-tasks">
            {p.changes.map((c, i) => (
              <li key={i} className="mda-task" style={{ gap: 10 }}>
                <Pill tone={TONE[c.tone]}>{c.tone === "up" ? "En hausse" : c.tone === "new" ? "Nouveau" : "Info"}</Pill>
                <span>{c.text}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="mda-card-flush">
          <div className="mda-card-head">
            <div>
              <h2 className="mda-h2">Les mots à reprendre</h2>
              <p className="mda-sub" style={{ margin: 0 }}>
                {p.brief.source === "vivant" ? "Tirés des voix les plus récentes, thème par thème." : "Trop peu de voix encore : les mots de la fiche du 16 déc."}
              </p>
            </div>
            {p.brief.words.length ? <CopyButton text={wordsText} label="Copier les mots" /> : null}
          </div>
          <ul className="mda-tasks">
            {p.brief.words.map((w, i) => (
              <li key={i} className="mda-task">
                « {w} »
              </li>
            ))}
          </ul>
        </section>

        {groups.map((g) => {
          const list = a.themes.filter((t) => t.group === g && (t.mentions > 0 || t.irritantParents > 0));
          return (
            <section key={g} className="mda-card-flush">
              <div className="mda-card-head">
                <div>
                  <h2 className="mda-h2">{GROUP_LABEL[g]}</h2>
                  <p className="mda-sub" style={{ margin: 0 }}>
                    {g === "fille"
                      ? "Ce que les parents vivent avec leur fille avant nous (douleur, trait orange) et ce qu'ils veulent voir (désir, trait vert). Les plus nommés d'abord."
                      : g === "attente"
                        ? "Ce qu'elle attend d'une académie : la preuve, le sérieux, les coachs, les matchs."
                        : "Ce qui la fait hésiter. La réponse prend la solution retenue par JP dans Problèmes des parents, sinon la réponse de la fiche."}
                  </p>
                </div>
              </div>
              {list.length ? (
                <ul className="mda-tasks">
                  {list.map((t) => (
                    <ThemeCard key={t.id} t={t} max={max} />
                  ))}
                </ul>
              ) : (
                <p style={{ padding: "16px 20px", margin: 0, color: "var(--adm-text-3)" }}>Aucune voix encore.</p>
              )}
            </section>
          );
        })}

        <section className="mda-card-flush">
          <div className="mda-card-head">
            <div>
              <h2 className="mda-h2">Ce que notre contenu vise</h2>
              <p className="mda-sub" style={{ margin: 0 }}>
                {p.coverage.targeted} contenus sur {p.coverage.total} visent une douleur ou un désir de l&apos;avatar (calendrier des 30 prochains jours, scripts du
                Scénariste des 14 derniers jours, réserve des Fêtes).
              </p>
            </div>
          </div>
          {p.coverage.gaps.length ? (
            <div style={{ padding: "12px 20px", boxShadow: "inset 3px 0 0 var(--adm-warn)" }}>
              <p style={{ margin: 0, fontWeight: 600 }}>Nommé souvent par les parents, aucun contenu prévu :</p>
              <p className="mda-muted" style={{ margin: "4px 0 0" }}>
                {p.coverage.gaps.map((g) => `${g.label} (${plural(g.mentions, "voix", "voix")})`).join(" · ")}
              </p>
            </div>
          ) : null}
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Thème</th>
                  <th>Voix des parents</th>
                  <th>Contenus qui le visent</th>
                </tr>
              </thead>
              <tbody>
                {p.coverage.byTheme
                  .filter((t) => t.mentions > 0 || t.content > 0)
                  .map((t) => (
                    <tr key={t.id}>
                      <td>
                        <a href={`#theme-${t.id}`} style={{ color: "var(--adm-accent)" }}>{t.label}</a>
                      </td>
                      <td className="mda-tnum">{t.mentions}</td>
                      <td className="mda-tnum" style={{ color: t.content === 0 && t.group !== "attente" ? "var(--adm-warn)" : undefined }}>{t.content}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <div style={{ padding: "12px 20px" }}>
            <p style={{ margin: "0 0 6px", fontWeight: 600 }}>Chaque pilier du calendrier 90 jours parle à :</p>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {PILLARS.map((pl) => (
                <li key={pl.id}>
                  <strong>{pl.label}</strong> ({pl.perWeek} par semaine) :{" "}
                  {(PILLAR_THEMES[pl.id] ?? [])
                    .map((id) => {
                      const t = a.themes.find((x) => x.id === id);
                      return `${themeOf(id)?.label ?? id} (${t?.mentions ?? 0})`;
                    })
                    .join(", ")}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mda-card-flush">
          <div className="mda-card-head">
            <h2 className="mda-h2">Qui le lit, tout seul</h2>
          </div>
          <ul className="mda-tasks">
            {READERS.map((r) => (
              <li key={r.who} className="mda-task" style={{ display: "block" }}>
                <Link href={r.href} className="mda-task-title" style={{ fontWeight: 600, color: "var(--adm-accent)" }}>
                  {r.who}
                </Link>{" "}
                <span className="mda-muted">({r.when})</span> : {r.what}
              </li>
            ))}
          </ul>
        </section>

        <section className="mda-card-flush">
          <div className="mda-card-head">
            <div>
              <h2 className="mda-h2">D&apos;où vient chaque info</h2>
              <p className="mda-sub" style={{ margin: 0 }}>Une donnée qui manque reste « — » : rien n&apos;est inventé.</p>
            </div>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <tbody>
                {a.facts.map((f) => (
                  <tr key={f.label}>
                    <td style={{ fontWeight: 600 }}>{f.label}</td>
                    <td>{f.value}</td>
                    <td className="mda-muted">{f.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mda-cols-2" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16, padding: "12px 20px" }}>
            <div>
              <p style={{ margin: "0 0 6px", fontWeight: 600 }}>Les voix lues</p>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {a.bySource.map((s) => (
                  <li key={s.label}>
                    {s.label} : {s.count} <span className="mda-muted">(dernière le {day(s.lastAt)})</span>
                  </li>
                ))}
              </ul>
              <p className="mda-muted" style={{ fontSize: "0.8rem" }}>Les courriels comptent dans les thèmes mais ne sont jamais cités.</p>
            </div>
            <div>
              <p style={{ margin: "0 0 6px", fontWeight: 600 }}>Âge des filles inscrites</p>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {a.ages.byAge.map((x) => (
                  <li key={x.label}>
                    {x.label} : {x.count}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p style={{ margin: "0 0 6px", fontWeight: 600 }}>Villes</p>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {a.cities.slice(0, 12).map((x) => (
                  <li key={x.label}>
                    {x.label} : {x.count}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p style={{ margin: "0 0 6px", fontWeight: 600 }}>Programmes</p>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {a.programs.map((x) => (
                  <li key={x.label}>
                    {x.label} : {x.count}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p style={{ margin: "0 0 6px", fontWeight: 600 }}>Comment elles nous ont connus</p>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {a.channels.filter((c) => c.inscriptions || c.trials).map((c) => (
                  <li key={c.label}>
                    {c.label} : {plural(c.inscriptions, "inscription")}, {plural(c.trials, "essai")}
                    {c.details.length ? <span className="mda-muted"> ({c.details.join(", ")})</span> : null}
                  </li>
                ))}
              </ul>
              <Link href="/admin/acquisition" style={{ color: "var(--adm-accent)", fontSize: "0.85rem" }}>
                Voir d&apos;où viennent nos familles
              </Link>
            </div>
            <div>
              <p style={{ margin: "0 0 6px", fontWeight: 600 }}>Ce que les familles écrivent (90 jours)</p>
              {a.inbox.length ? (
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {a.inbox.map((x) => (
                    <li key={x.label}>
                      {x.label} : {x.count}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mda-muted">—</p>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
