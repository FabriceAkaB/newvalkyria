import "@/components/social-board.css";
import "@/components/media-machine.css";

import Link from "next/link";

import { WhatToPost } from "@/components/media-machine";
import { requireAdmin } from "@/lib/admin-auth";
import { shortDate } from "@/lib/content-format";
import { networkLabel } from "@/lib/marketing-posts-core";
import { accountOf, isLate, planDays, planSummary, STEPS, stepOf, type PlanRow } from "@/lib/media-machine";
import { getMachine } from "@/lib/media-machine-repo";

export const metadata = { title: "La machine, Création de contenu", robots: "noindex" };
export const dynamic = "force-dynamic";

const SPANS = [14, 30, 90];
const TONE = { good: "Ça tourne", warn: "À faire", bad: "Bloqué" } as const;

/** La machine (JP, 25 déc. 2026) : la page du matin de tout le contenu. Voir media-machine.ts. */
export default async function MachinePage({ searchParams }: { searchParams: Promise<{ compte?: string; jours?: string }> }) {
  const role = await requireAdmin();
  const admin = role === "admin";
  const sp = await searchParams;
  const account = admin ? accountOf(sp.compte) : "newvalkyria";
  const span = SPANS.find((n) => String(n) === sp.jours) ?? 14;
  const m = await getMachine(admin, account);
  const days = planDays(m.rows, m.today, span);
  const sum = planSummary(m.rows, m.today, span);
  const late = m.rows.filter((r) => isLate(r, m.today) && r.publishOn! >= m.today);
  const href = (x: { compte?: string; jours?: number }) => `/admin/contenu/machine?${new URLSearchParams({ ...((x.compte ?? account) === "jpcoach" ? { compte: "jpcoach" } : {}), jours: String(x.jours ?? span) })}`;
  const line = (r: PlanRow, kind: "tournage" | "sortie") => {
    const step = STEPS[stepOf(r)];
    const nets = r.networks.map((n) => networkLabel(n)).join(", ");
    return (
      <li key={`${kind}${r.id}`}>
        <span>
          {kind === "tournage" ? <strong>Tournage : </strong> : null}
          {r.title}
          <small>{[r.postKind === "essai" ? "Reel d'essai" : "", kind === "sortie" ? nets : r.publishOn ? `sort le ${shortDate(r.publishOn)}` : ""].filter(Boolean).join(" · ")}</small>
          {r.hook && !r.title.includes(r.hook.slice(0, 20)) ? <small>« {r.hook.replace(/^[«\s]+|[»\s]+$/g, "")} »</small> : null}
        </span>
        <span className="mm-tag" data-tone={kind === "sortie" && isLate(r, m.today) ? "late" : step.tone}>{kind === "sortie" && isLate(r, m.today) ? `En retard : ${step.label.toLowerCase()}` : step.label}</span>
      </li>
    );
  };

  return (
    <div className="admin-content">
      <div className="sb">
        <header className="sb-head">
          <div>
            <p className="sb-eyebrow">{shortDate(m.today)}</p>
            <h1>La machine</h1>
            <p className="sb-lead">Ce qui buzze, ce qui attend ton OK, ce qui est planifié. La machine prépare, toi tu filmes et tu décides : rien ne part sans ton clic.</p>
          </div>
          {admin ? (
            <nav className="mm-tabs" aria-label="Compte">
              <Link className="sb-btn" href={href({ compte: "newvalkyria" })} aria-current={account === "newvalkyria" ? "page" : undefined}>New Valkyria</Link>
              <Link className="sb-btn" href={href({ compte: "jpcoach" })} aria-current={account === "jpcoach" ? "page" : undefined}>JP Coach</Link>
            </nav>
          ) : null}
        </header>

        <div className="mm-three">
          <section className="sb-card">
            <div className="sb-card-head"><h2>Ce qui buzze</h2><Link href="/admin/contenu/agents/vigie#veille">Tout voir</Link></div>
            {m.buzz ? (
              <>
                <p className="mm-p" style={{ marginBottom: 10 }}>{m.buzz.day === m.today ? "Ce matin" : `Rapport du ${shortDate(m.buzz.day)}, pas de ce matin`}</p>
                <ul className="mm-list">
                  {m.buzz.trends.slice(0, 3).map((t) => (
                    <li key={t.title}><p className="mm-p"><strong>{t.title}</strong><br />{t.analysis.why}</p></li>
                  ))}
                </ul>
              </>
            ) : <p className="mm-p">Aucun rapport encore.</p>}
          </section>
          <section className="sb-card">
            <div className="sb-card-head"><h2>Attend ton OK</h2><Link href="/admin/contenu/agents/scripts#file">Ouvrir la file</Link></div>
            {m.waiting.length ? (
              <ul className="mm-list">{m.waiting.slice(0, 5).map((r) => <li key={r.id}><p className="mm-p"><strong>{r.title}</strong>{r.publishOn ? <><br />Sortie prévue le {shortDate(r.publishOn)}</> : null}</p></li>)}</ul>
            ) : <p className="mm-p">Aucune vidéo montée à valider. {sum.filmer ? <><strong>{sum.filmer} à filmer</strong> d&apos;ici {span} jours.</> : null}</p>}
          </section>
          <section className="sb-card">
            <div className="sb-card-head"><h2>Familles venues des réseaux</h2><Link href="/admin/contenu/tableau/evolution">Qui est venu d&apos;où</Link></div>
            <p className="mm-big">{m.clients ? m.clients.yesterday : "—"}</p>
            <p className="mm-p">hier{m.clients ? <>, <strong>{m.clients.week}</strong> en 7 jours, <strong>{m.clients.month}</strong> en 30 jours</> : null}</p>
          </section>
        </div>

        <div className="mm-four">
          {m.modules.map((x) => (
            <Link key={x.id} href={x.href} className="sb-card">
              <span className="mm-tag" data-tone={x.tone}>{TONE[x.tone]}</span>
              <h3>{x.label}</h3>
              <p className="mm-p">{x.what}.</p>
              <p className="mm-p"><strong>{x.fact}</strong></p>
              {x.fix ? <p className="mm-p">{x.fix}</p> : null}
            </Link>
          ))}
        </div>

        <section className="sb-card" id="planifie">
          <div className="sb-card-head">
            <h2>Tout ce qui est planifié</h2>
            <nav className="mm-tabs" aria-label="Période">
              {SPANS.map((n) => <Link key={n} className="sb-btn" href={`${href({ jours: n })}#planifie`} aria-current={n === span ? "page" : undefined}>{n} jours</Link>)}
            </nav>
          </div>
          <p className="mm-p" style={{ marginBottom: 14 }}>
            <strong>{sum.total} vidéos</strong> à sortir : {sum.filmer} à filmer, {sum.monter} à monter, {sum.valider} à valider, {sum.partir} programmées.
            {late.length ? <> <strong>{late.length} en retard.</strong></> : null}
            {sum.last ? ` Calendrier rempli jusqu'au ${shortDate(sum.last)}` : ""}
          </p>
          {days.length ? (
            <ul className="mm-list">
              {days.map((d) => (
                <li key={d.date} className="mm-day">
                  <strong>{d.date === m.today ? "Aujourd'hui" : shortDate(d.date)}</strong>
                  <ul>{d.shoots.map((r) => line(r, "tournage"))}{d.posts.map((r) => line(r, "sortie"))}</ul>
                </li>
              ))}
            </ul>
          ) : <p className="mm-p">Rien de planifié sur cette période. Regarde « Quoi poster ensuite », juste en dessous.</p>}
        </section>

        <WhatToPost key={account} account={account} pieces={m.pieces} next={m.next.map((c) => ({ ...c, day: shortDate(c.date) }))} />
      </div>
    </div>
  );
}
