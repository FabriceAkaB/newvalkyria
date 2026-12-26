import "@/components/social-board.css";
import "@/components/social-evolution.css";

import Link from "next/link";

import { ChannelIcon } from "@/components/channel-icon";
import { ClientOrigins } from "@/components/client-origins";
import { LineChart } from "@/components/line-chart";
import { requireAdmin } from "@/lib/admin-auth";
import { fmtInt, networkLabel } from "@/lib/marketing-posts-core";
import { byOrigin, PERIODS, periodOf, weeks } from "@/lib/social-evolution";
import { getEvolution } from "@/lib/social-evolution-repo";
import { scopeHome, type SocialScope } from "@/lib/social-scope";

export const metadata = { title: "Évolution et clients, Création de contenu", robots: "noindex" };
export const dynamic = "force-dynamic";

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { timeZone: "UTC", day: "numeric", month: "short" });
const money = (c: number) => (c / 100).toLocaleString("fr-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
const signed = (n: number | null) => (n === null ? "—" : n > 0 ? `+${fmtInt(n)}` : fmtInt(n));

/** Évolution et clients (JP, 25 déc. 2026) : la courbe de chaque compte, le contenu en face des clients, qui vient d'où. */
export default async function EvolutionPage({ searchParams }: { searchParams: Promise<{ compte?: string; periode?: string }> }) {
  const admin = (await requireAdmin()) === "admin";
  const sp = await searchParams;
  const scope: SocialScope = admin && sp.compte === "perso" ? "perso" : "academie";
  const period = periodOf(sp.periode);
  const e = await getEvolution(admin, period.days);
  const cs = e.curves[scope].curves;
  const mine = e.clients.filter((c) => c.scope === scope);
  const from = new Date(Date.parse(`${e.today}T12:00:00Z`) - (period.days - 1) * 86_400_000).toISOString().slice(0, 10);
  const recent = mine.filter((c) => c.day >= from);
  const origins = byOrigin(recent);
  const wk = weeks(e.posts[scope], cs, mine, e.today, Math.min(12, Math.ceil(period.days / 7)));
  const href = (o: { compte?: SocialScope; periode?: string }) => `?compte=${o.compte ?? scope}&periode=${o.periode ?? period.id}`;
  return (
    <div className="admin-content">
      <div className="sb">
        <header className="sb-head">
          <div>
            <p className="sb-eyebrow">{scope === "perso" ? "JP Coach" : "New Valkyria"}</p>
            <h1>Évolution et clients</h1>
            <p className="sb-lead">Tes comptes montent ou pas, et quel contenu amène de vraies familles.</p>
          </div>
          <div className="ev-picks">
            {admin ? (
              <nav aria-label="Compte">
                <Link href={href({ compte: "academie" })} aria-current={scope === "academie"} scroll={false}>Académie</Link>
                <Link href={href({ compte: "perso" })} aria-current={scope === "perso"} scroll={false}>JP Coach</Link>
              </nav>
            ) : null}
            <nav aria-label="Période">
              {PERIODS.map((p) => (
                <Link key={p.id} href={href({ periode: p.id })} aria-current={p.id === period.id} scroll={false}>{p.label}</Link>
              ))}
            </nav>
          </div>
        </header>

        <div className="ev-curves">
          {cs.map((c) => (
            <section key={c.network} className="sb-card">
              <div className="ev-net">
                <ChannelIcon id={c.network} size={30} />
                <h2>{networkLabel(c.network)}</h2>
                <strong>{c.now === null ? "—" : fmtInt(c.now)}</strong>
              </div>
              {c.now === null ? (
                <p className="sb-empty">Pas encore branché. {admin ? <Link className="sb-link" href={`${scopeHome(scope)}/branchements`}>Brancher</Link> : null}</p>
              ) : c.days.length < 2 ? (
                <p className="sb-empty">Suivi depuis le {day(c.since!)} La courbe apparaît demain matin, avec un chiffre de plus chaque jour.</p>
              ) : (
                <>
                  <p className="sb-muted">{signed(c.gained)} abonné{Math.abs(c.gained ?? 0) > 1 ? "s" : ""} depuis le {day(c.days[0])}</p>
                  <LineChart labels={c.days.map(day)} main={c.followers} marks={c.posts} markLabel="Publications" mainLabel="Abonnés" height={140} fit />
                </>
              )}
            </section>
          ))}
        </div>
        {cs.some((c) => c.days.length > 1) ? <p className="sb-muted">Un petit trait en bas d&apos;une courbe : tu as publié ce jour-là.</p> : null}

        <section className="sb-card">
          <div className="sb-card-head"><h2>Semaine par semaine</h2></div>
{wk.length ? (<>
          <div className="ev-table">
            <table>
              <thead><tr><th>Semaine du</th><th>Publiées</th><th>Vues</th><th>Abonnés</th><th>Familles venues</th><th>Inscrites</th><th>La plus vue</th></tr></thead>
              <tbody>
                {wk.map((w) => (
                  <tr key={w.monday}>
                    <th scope="row">{day(w.monday)}</th>
                    <td>{w.posts}</td>
                    <td>{w.views === null ? "—" : fmtInt(w.views)}</td>
                    <td>{signed(w.gained)}</td>
                    <td>{w.clients}</td>
                    <td>{w.registered}</td>
                    <td className="ev-best">{w.best ? (w.best.url ? <a href={w.best.url} target="_blank" rel="noreferrer">{w.best.title}</a> : w.best.title) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="sb-muted">« Familles venues » : celles qui ont dit venir d&apos;un réseau, la semaine où elles sont arrivées.</p>
          </>) : <p className="sb-empty">Dès ta première publication, chaque semaine s&apos;affiche ici : ce que tu as publié, les vues, les abonnés gagnés et les familles venues.</p>}
        </section>

        <section className="sb-card">
          <div className="sb-card-head"><h2>Ce que chaque provenance rapporte</h2><span className="sb-muted">Familles arrivées depuis le {day(from)}</span></div>
          {origins.length ? (
            <div className="ev-table">
              <table>
                <thead><tr><th>Provenance</th><th>Familles</th><th>À l&apos;essai</th><th>Inscrites</th>{e.money ? <th>Argent reçu</th> : null}</tr></thead>
                <tbody>
                  {origins.map((o) => (
                    <tr key={o.origin}><th scope="row">{o.origin}</th><td>{o.clients}</td><td>{o.trials}</td><td>{o.registered}</td>{e.money ? <td>{o.cents ? money(o.cents) : "—"}</td> : null}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="sb-empty">{scope === "perso" ? "Personne n'est encore passé par ta page de liens. Dès que tes bios y mènent, chaque personne s'ajoute ici avec son réseau." : "Aucune famille arrivée dans cette période."}</p>
          )}
        </section>

        {mine.length ? <ClientOrigins key={scope} rows={mine} showMoney={e.money} /> : null}
      </div>
    </div>
  );
}
