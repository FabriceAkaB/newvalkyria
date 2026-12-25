"use client";

import Link from "next/link";
import { useState } from "react";

import { LineChart } from "@/components/line-chart";
import { compare, PERIODS, type Glance } from "@/lib/client-value";

/** L'accueil en un coup d'œil, façon Stripe (JP, 24 déc. 2026) : est-ce qu'on ramène des filles, est-ce qu'on les
 *  inscrit, est-ce que nos partenaires nous en envoient, et combien rentre. Trait plein : maintenant ; pointillé : avant. */

const cash = (c: number) => (c / 100).toLocaleString("fr-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
const int = (n: number) => n.toLocaleString("fr-CA");
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "short", timeZone: "UTC" });
const small = { margin: 0, fontSize: "0.8125rem", color: "var(--adm-text-2)", lineHeight: 1.45 } as const;

/** 90 points se lisent mal : au-delà de 28 jours, on additionne par semaine. */
function squeeze(x: number[], labels: string[]): { v: number[]; l: string[] } {
  if (x.length <= 28) return { v: x, l: labels };
  const v: number[] = [];
  const l: string[] = [];
  for (let i = x.length % 7; i < x.length; i += 7) {
    v.push(x.slice(i, i + 7).reduce((a, b) => a + b, 0));
    l.push(`Semaine du ${labels[i]}`);
  }
  return { v, l };
}
function Card({ title, href, series, n, days, format = int, hint, big, sub }: { title: string; href: string; series: (number | null)[]; n: number; days: string[]; format?: (x: number) => string; hint?: string; big?: string; sub?: string }) {
  const c = compare(series, n);
  const labels = days.slice(-n).map(day);
  const now = squeeze(c.now, labels);
  const before = c.before ? squeeze(c.before, labels) : null;
  const up = c.previous !== null && c.total > c.previous;
  const down = c.previous !== null && c.total < c.previous;
  const known = series.slice(-n).some((x) => x !== null);
  return (
    <Link href={href} className="hg-card">
      <span className="hg-title">{title}</span>
      <span className="hg-row">
        <strong>{big ?? (known ? format(c.total) : "—")}</strong>
        {big ? null : c.pct !== null ? <b data-up={up} data-down={down}>{c.pct > 0 ? "+" : ""}{c.pct} %</b> : c.previous === 0 && c.total > 0 ? <b data-up>nouveau</b> : null}
      </span>
      <span style={small}>{sub ?? (c.previous !== null ? `${format(c.previous)} la période d'avant` : (hint ?? "Pas encore de période d'avant"))}</span>
      {known ? <LineChart labels={now.l} main={now.v} compare={before?.v} format={format} height={96} mainLabel="Maintenant" compareLabel="Avant" /> : <span className="hg-empty">Aucune donnée encore</span>}
    </Link>
  );
}

export interface TopFamily {
  parent: string;
  children: string;
  cents: number;
}
export function HomeGlance({ g, families, avgCents, avgChildCents, payments }: { g: Glance; families: TopFamily[] | null; avgCents: number | null; avgChildCents: number | null; payments: { paid: number; coming: number; failed: number } | null }) {
  const [n, setN] = useState<number>(28);
  const done = compare(g.trialsDone, n).total;
  const closed = compare(g.closed, n).total;
  const max = payments ? Math.max(1, payments.paid + payments.coming + payments.failed) : 1;
  return (
    <section aria-label="Où on en est" className="hg">
      <style>{CSS}</style>
      <div className="hg-head">
        <h2>Où on en est</h2>
        <div role="group" aria-label="Période" className="hg-pick">{PERIODS.map((p) => <button key={p.id} type="button" aria-pressed={n === p.id} onClick={() => setN(p.id)}>{p.label}</button>)}</div>
      </div>
      <div className="hg-grid">
        <Card title="Nouvelles filles inscrites" href="/admin/saison" series={g.newGirls} n={n} days={g.days} />
        <Card title="Essais demandés" href="/admin/relances/prospects" series={g.trials} n={n} days={g.days} />
        <Card title="Essais devenus inscriptions" href="/admin/relances/essais" series={g.closed} n={n} days={g.days} big={done ? `${closed} sur ${done}` : closed ? int(closed) : "—"} sub={done ? `${Math.round((closed / done) * 100)} % des essais faits` : "Aucun essai fait dans cette période"} />
        <Card title="Filles envoyées par nos partenaires" href="/admin/matchs/partenaires" series={g.partners} n={n} days={g.days} />
        {g.money ? <Card title="Argent reçu" href="/admin/revenus" series={g.money} n={n} days={g.days} format={cash} /> : null}
        <Card title="Visites du site" href="/admin/visites" series={g.visits} n={n} days={g.days} hint="Compteur démarré le 24 décembre" />
        <Card title="Vidéos regardées par les parents" href="/admin/matchs/videos#vues" series={g.videos} n={n} days={g.days} />
        {payments ? (
          <Link href="/admin/revenus/paiements" className="hg-card">
            <span className="hg-title">Versements de la saison</span>
            <span className="hg-bar" aria-hidden><i style={{ width: `${(payments.paid / max) * 100}%`, background: "var(--adm-accent)" }} /><i style={{ width: `${(payments.coming / max) * 100}%`, background: "var(--adm-info)" }} /><i style={{ width: `${(payments.failed / max) * 100}%`, background: "var(--adm-bad)" }} /></span>
            <dl className="hg-list">
              <div><dt><i style={{ background: "var(--adm-accent)" }} />Reçus</dt><dd>{cash(payments.paid)}</dd></div>
              <div><dt><i style={{ background: "var(--adm-info)" }} />À venir</dt><dd>{cash(payments.coming)}</dd></div>
              <div><dt><i style={{ background: "var(--adm-bad)" }} />Refusés</dt><dd>{cash(payments.failed)}</dd></div>
            </dl>
          </Link>
        ) : null}
        {families ? (
          <Link href="/admin/revenus/valeur" className="hg-card">
            <span className="hg-title">Valeur à vie d&apos;une famille</span>
            <span className="hg-row"><strong>{avgCents === null ? "—" : cash(avgCents)}</strong></span>
            <span style={small}>en moyenne depuis le début{avgChildCents === null ? "" : `, ${cash(avgChildCents)} par enfant`}</span>
            <dl className="hg-list">{families.map((f) => <div key={f.parent + f.cents}><dt>{f.parent}<small>{f.children}</small></dt><dd>{cash(f.cents)}</dd></div>)}</dl>
          </Link>
        ) : null}
      </div>
    </section>
  );
}
const CSS = `
.hg { margin: 0 0 24px; }
.hg-head { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.hg-head h2 { margin: 0; font-size: 1.1rem; font-weight: 600; color: var(--adm-text); }
.hg-pick { display: flex; gap: 4px; padding: 3px; border-radius: 10px; background: var(--adm-surface-3); }
.hg-pick button { min-height: 38px; padding: 0 14px; border: 0; border-radius: 8px; background: none; color: var(--adm-text-2); font: inherit; font-size: 0.875rem; font-weight: 600; cursor: pointer; }
.hg-pick button[aria-pressed="true"] { background: var(--adm-surface); color: var(--adm-text); box-shadow: var(--adm-shadow); }
.hg-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); }
.hg-card { display: grid; gap: 6px; align-content: start; min-width: 0; padding: 18px; border-radius: var(--adm-radius); border: 1px solid var(--adm-line); background: var(--adm-surface); box-shadow: var(--adm-shadow); color: inherit; text-decoration: none; }
.hg-card:hover { border-color: var(--adm-border); }
.hg-title { font-size: 0.875rem; font-weight: 600; color: var(--adm-text); }
.hg-row { display: flex; gap: 10px; align-items: baseline; }
.hg-row strong { font-size: 1.6rem; font-weight: 650; letter-spacing: -0.02em; color: var(--adm-text); font-variant-numeric: tabular-nums; line-height: 1.15; }
.hg-row b { font-size: 0.875rem; color: var(--adm-text-2); }
.hg-row b[data-up="true"] { color: var(--adm-good); }
.hg-row b[data-down="true"] { color: var(--adm-bad); }
.hg-card .lch { margin-top: 10px !important; }
.hg-empty { display: grid; place-items: center; height: 96px; margin-top: 10px; border: 1px dashed var(--adm-border); border-radius: 10px; color: var(--adm-text-3); font-size: 0.8125rem; }
.hg-bar { display: flex; gap: 2px; height: 14px; margin: 8px 0 4px; border-radius: 4px; overflow: hidden; background: var(--adm-surface-3); }
.hg-list { margin: 0; }
.hg-list div { display: flex; justify-content: space-between; gap: 12px; padding: 8px 0; border-top: 1px solid var(--adm-line); font-size: 0.875rem; }
.hg-list div:first-child { border-top: 0; }
.hg-list dt { min-width: 0; color: var(--adm-text); overflow-wrap: anywhere; }
.hg-list dt i { display: inline-block; width: 10px; height: 10px; margin-right: 8px; border-radius: 3px; }
.hg-list dt small { display: block; color: var(--adm-text-2); font-size: 0.8125rem; }
.hg-list dd { margin: 0; font-weight: 600; color: var(--adm-text); font-variant-numeric: tabular-nums; white-space: nowrap; }
`;
