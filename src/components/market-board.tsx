"use client";

import "@/components/market-board.css";

import { Check, Copy } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { AGES, inviteText, type Market, type MarketView, type TeamLead } from "@/lib/market";

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const s = (n: number) => (n > 1 ? "s" : "");

function CopyText({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="admin-btn-ghost" onClick={() => navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 2500); }, () => window.prompt("Copie ce texte :", text))}>
      {done ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} {done ? "Copié" : label}
    </button>
  );
}
const Shield = ({ url, club }: { url?: string; club: string }) =>
  // eslint-disable-next-line @next/next/no-img-element
  url ? <img src={url} alt="" loading="lazy" /> : <span aria-hidden>{club.replace(/^(FC|AS|CS|CF) /, "").slice(0, 2).toUpperCase()}</span>;

export function MarketBoard({ market, view, shields }: { market: Market; view: MarketView; shields: Record<string, string> }) {
  const [all, setAll] = useState(false);
  const invite = all ? view.invite : view.invite.slice(0, 8);
  const reach = view.invite.reduce((n, t) => n + t.left, 0);
  const max = Math.max(...view.clubs.map((c) => c.total), 1);
  const empty = view.clubs.filter((c) => !c.enrolled);
  return (
    <div className="mk">
      <header>
        <p className="mda-eyebrow">Lancement, marché potentiel</p>
        <h1 className="mda-h1">{view.total} filles de U9 à U12 jouent dans les Laurentides</h1>
        <p className="mda-lead">{view.enrolled} sont déjà inscrites chez nous, soit {pct(view.enrolled, view.total)} %. Chaque fille compte une seule fois. Équipes régionales seulement : les filles du soccer local s&apos;ajoutent à ce nombre.</p>
      </header>

      <section className="mk-ages" aria-label="Par âge">
        {view.ages.map((a) => (
          <div key={a.age} className="mda-card">
            <p className="mk-num">{a.total}</p>
            <p><strong>{a.age}</strong>, nées en {a.born}</p>
            <i className="mk-bar" aria-hidden><i style={{ width: `${pct(a.enrolled, a.total)}%` }} /></i>
            <p className="mda-muted">{a.enrolled} à nous, {pct(a.enrolled, a.total)} %</p>
          </div>
        ))}
      </section>

      <section className="mda-card">
        <h2 className="mda-h2">Qui peut nous amener des coéquipières</h2>
        <p className="mda-sub">{reach} places dans les équipes où joue une de nos inscrites sont prises par des filles pas encore passées chez nous. On demande à nos familles, jamais directement aux autres : <Link href="/admin/relances/amene-ton-amie">Amène ton amie</Link>.</p>
        <ul className="mk-teams">
          {invite.map((t: TeamLead) => (
            <li key={`${t.name}${t.age}`}>
              <span className="mk-shield"><Shield url={shields[t.club]} club={t.club} /></span>
              <div>
                <strong>{t.club}, {t.name}</strong>
                <p>{t.enrolled.map((g) => g.name).join(", ")}</p>
                {t.known.length ? <p className="mda-muted">Déjà passées, pas inscrites : {t.known.map((g) => g.name).join(", ")}</p> : null}
              </div>
              <p className="mk-left"><b>{t.left}</b> à inviter</p>
              <CopyText text={inviteText(t.enrolled[0].name, t.left)} label="Texto" />
            </li>
          ))}
        </ul>
        {view.invite.length > 8 ? <button type="button" className="admin-btn-ghost" onClick={() => setAll(!all)}>{all ? "Voir moins" : `Voir les ${view.invite.length} équipes`}</button> : null}
      </section>

      <section className="mda-card">
        <h2 className="mda-h2">Club par club</h2>
        <p className="mda-sub">{empty.length ? `Personne de chez nous encore, dans ces âges : ${empty.map((c) => `${c.club} (${c.total})`).join(", ")}.` : "On a au moins une joueuse dans chaque club."}</p>
        <ul className="mk-clubs">
          {view.clubs.map((c) => (
            <li key={c.club}>
              <span className="mk-shield"><Shield url={shields[c.club]} club={c.club} /></span>
              <div>
                <p><strong>{c.club}</strong> <span className="mda-muted">{c.total} fille{s(c.total)}, {c.enrolled} à nous</span></p>
                <i className="mk-bar" style={{ width: `${Math.max(6, (c.total / max) * 100)}%` }} aria-hidden><i style={{ width: `${pct(c.enrolled, c.total)}%` }} /></i>
                <p className="mda-muted">{AGES.filter((a) => c.by[a]).map((a) => `${a} : ${c.by[a]}`).join(", ")}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {view.revive.length ? (
        <section className="mda-card">
          <h2 className="mda-h2">Déjà passées chez nous, à ramener</h2>
          <ul className="mk-list">{view.revive.map((t) => <li key={t.name}><strong>{t.club}, {t.name}</strong> : {t.known.map((g) => g.name).join(", ")}</li>)}</ul>
        </section>
      ) : null}

      <p className="mda-muted">Relevé du {day(market.readOn)}. {market.source} On garde seulement des nombres : aucun nom d&apos;une enfant qui n&apos;est pas chez nous. À l&apos;été {market.year + 1}, chaque groupe monte d&apos;un âge.</p>
    </div>
  );
}
