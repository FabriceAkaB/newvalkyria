"use client";

import { FileText } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { dollars } from "@/lib/launch-calculator";
import { computeTrip, tournamentNet, TRIP_FRAME, type TripPlan, type TripTournament } from "@/lib/trip-plan";

const day = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "date à choisir");

function N({ label, value, onChange, suffix = "", scale = 1 }: { label: string; value: number; onChange: (n: number) => void; suffix?: string; scale?: number }) {
  const [t, setT] = useState(String(Math.round((value / scale) * 10_000) / 10_000).replace(".", ","));
  return (
    <label>
      <span>{label}</span>
      <span className="tp-in">
        <input
          className="admin-input"
          inputMode="decimal"
          value={t}
          onChange={(e) => {
            setT(e.target.value);
            const n = Number(e.target.value.replace(/\s/g, "").replace(",", "."));
            if (Number.isFinite(n) && n >= 0) onChange(n * scale);
          }}
        />
        {suffix}
      </span>
    </label>
  );
}

export function TripPlanView({ plan, documentUrl, raisedCents, leftCents }: { plan: TripPlan; documentUrl: string | null; raisedCents: number; leftCents: number }) {
  const router = useRouter();
  const [p, setP] = useState(plan);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const c = useMemo(() => computeTrip(p), [p]);
  const up = (x: Partial<TripPlan>) => (setP((o) => ({ ...o, ...x })), setDirty(true), setMsg(null));
  const tour = (id: string, x: Partial<TripTournament>) => up({ tournaments: p.tournaments.map((t) => (t.id === id ? { ...t, ...x } : t)) });

  const save = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/voyage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan: p }) });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Pas enregistré : réessaie dans un moment.");
      setDirty(false);
      setMsg("Enregistré.");
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="tp">
      <style>{CSS}</style>
      <header>
        <p className="mda-eyebrow">Élite 2015–2016 seulement · optionnel · hors des frais de saison</p>
        <h1 className="mda-h1">{p.title}</h1>
        <p className="mda-lead">
          Du {day(p.from)} au {day(p.to)}. {p.groups.map((g) => `${g.girls} filles ${g.label}`).join(" et ")}.
        </p>
      </header>

      <section className="mda-card">
        <h2 className="mda-h2">Le cadre du voyage</h2>
        <p style={{ margin: 0, color: c.girls < TRIP_FRAME.min || c.girls > TRIP_FRAME.max ? "var(--adm-warn)" : undefined }}>
          {c.girls} filles prévues. {c.girls < TRIP_FRAME.min ? `Il en manque ${TRIP_FRAME.min - c.girls} pour atteindre le minimum de ${TRIP_FRAME.min}.` : c.girls > TRIP_FRAME.max ? `C'est plus que le maximum de ${TRIP_FRAME.max}.` : `Dans la cible de ${TRIP_FRAME.min} à ${TRIP_FRAME.max} filles.`}
        </p>
        <ul className="tp-frame">
          {TRIP_FRAME.rules.map(([k, v]) => <li key={k}><strong>{k}</strong><span>{v}</span></li>)}
        </ul>
        <ol className="tp-steps">
          <li><strong>Matchs amicaux</strong><small>{p.friendlies} match{p.friendlies > 1 ? "s" : ""} pour prendre le rythme</small></li>
          <li><strong>Tournoi final</strong><small>Le point culminant du voyage</small></li>
        </ol>
        <div className="tp-grid">
          <N label="Nombre de matchs amicaux" value={p.friendlies} onChange={(n) => up({ friendlies: Math.min(10, Math.round(n)) })} />
        </div>
        <ul className="tp-checks">
          <li><label><input type="checkbox" checked={p.committeeReady} onChange={(e) => up({ committeeReady: e.target.checked })} /><span>Comité de parents formé (dès {TRIP_FRAME.committee})</span></label></li>
        </ul>
      </section>

      <section className="mda-card">
        <h2 className="mda-h2">Ce qu&apos;un parent paierait</h2>
        <p className="tp-big">{dollars(c.parentCents)}</p>
        <p style={{ margin: 0 }}>
          {dollars(c.grossCents)} au complet, moins {dollars(c.raisedPerGirlCents)} grâce aux tournois et aux levées de fonds. En {p.months} paiements : {dollars(c.monthlyCents)} par mois.
        </p>
        {c.missing.length ? <p style={{ margin: 0, color: "var(--adm-warn)" }}>Il manque : {c.missing.join(", ")}.</p> : null}
        <ul className="tp-rows">
          {c.scenarios.map((s) => (
            <li key={s.label}>
              <span>{s.label}</span>
              <b>{dollars(s.parentCents)}</b>
            </li>
          ))}
        </ul>
      </section>

      <section className="mda-card">
        <h2 className="mda-h2">Vraiment ramassé jusqu&apos;ici</h2>
        <p className="tp-big">{dollars(raisedCents)}</p>
        <p style={{ margin: 0 }}>
          {raisedCents ? `Avec cet argent seulement, un parent paierait ${dollars(leftCents)}. ` : ""}
          <Link href="/admin/financement">Voir le suivi et ajouter un montant</Link>
        </p>
      </section>

      <section className="mda-card">
        <h2 className="mda-h2">D&apos;où vient ce prix</h2>
        <ul className="tp-rows">
          {c.lines.map((l) => (
            <li key={l.label}>
              <span>
                {l.label}
                {l.detail ? <small>{l.detail}</small> : null}
              </span>
              <b>{dollars(l.cents)}</b>
            </li>
          ))}
          <li className="tp-total">
            <span>Prix complet d&apos;une joueuse<small>{dollars(c.groupCents)} pour les {c.girls} filles</small></span>
            <b>{dollars(c.grossCents)}</b>
          </li>
        </ul>
        <details>
          <summary>Changer les chiffres</summary>
          <div className="tp-grid">
            {p.groups.map((g, i) => (
              <N key={g.label} label={`Filles ${g.label}`} value={g.girls} onChange={(n) => up({ groups: p.groups.map((x, j) => (j === i ? { ...x, girls: Math.round(n) } : x)) })} />
            ))}
            <N label="Accompagnateurs" value={p.adults} onChange={(n) => up({ adults: Math.round(n) })} />
            <N label="Prix par joueuse" suffix="€" scale={100} value={p.playerEurCents} onChange={(n) => up({ playerEurCents: Math.round(n) })} />
            <N label="Prix par adulte" suffix="€" scale={100} value={p.adultEurCents} onChange={(n) => up({ adultEurCents: Math.round(n) })} />
            <N label="1 euro vaut" suffix="$" value={p.rate} onChange={(rate) => up({ rate })} />
            <N label="Billet d'avion" suffix="$" scale={100} value={p.flightCents} onChange={(n) => up({ flightCents: Math.round(n) })} />
            <N label="Assurance" suffix="$" scale={100} value={p.insuranceCents} onChange={(n) => up({ insuranceCents: Math.round(n) })} />
            <N label="Imprévus" suffix="%" scale={0.01} value={p.contingency} onChange={(contingency) => up({ contingency })} />
            <N label="Paiements par famille" value={p.months} onChange={(n) => up({ months: Math.max(1, Math.round(n)) })} />
          </div>
          <small>{p.rateNote}</small>
        </details>
      </section>

      <section className="mda-card">
        <h2 className="mda-h2">Tournois New Valkyria et levées de fonds</h2>
        <p style={{ margin: 0 }}>
          Ensemble, ils laisseraient {dollars(c.tournamentsCents)}. Chaque 1 000 $ ramassé baisse le prix de {c.girls ? dollars(Math.round(100_000 / c.girls)) : "—"} par famille. Ces montants sont des estimations à valider.
        </p>
        {p.tournaments.map((t) => (
          <details key={t.id}>
            <summary>
              <span>
                {t.label}
                <small>{t.when} · {t.teams} équipes à {dollars(t.feeCents)}</small>
              </span>
              <b>{dollars(tournamentNet(t))}</b>
            </summary>
            <div className="tp-grid">
              <N label="Équipes" value={t.teams} onChange={(n) => tour(t.id, { teams: Math.round(n) })} />
              <N label="Prix par équipe" suffix="$" scale={100} value={t.feeCents} onChange={(n) => tour(t.id, { feeCents: Math.round(n) })} />
              <N label="Commandites et cantine" suffix="$" scale={100} value={t.otherCents} onChange={(n) => tour(t.id, { otherCents: Math.round(n) })} />
              <N label="Terrain, arbitres, médailles" suffix="$" scale={100} value={t.costCents} onChange={(n) => tour(t.id, { costCents: Math.round(n) })} />
            </div>
          </details>
        ))}
        <div className="tp-grid">
          <N label="Autres levées de fonds" suffix="$" scale={100} value={p.fundsCents} onChange={(n) => up({ fundsCents: Math.round(n) })} />
        </div>
      </section>

      <section className="mda-card">
        <h2 className="mda-h2">À régler avant d&apos;annoncer un prix</h2>
        <ul className="tp-checks">
          {p.toConfirm.map((x) => (
            <li key={x.id}>
              <label>
                <input type="checkbox" checked={x.done} onChange={(e) => up({ toConfirm: p.toConfirm.map((y) => (y.id === x.id ? { ...y, done: e.target.checked } : y)) })} />
                <span>{x.label}</span>
              </label>
            </li>
          ))}
        </ul>
      </section>

      <section className="mda-card">
        <h2 className="mda-h2">Le devis</h2>
        <p style={{ margin: 0 }}>{p.organizer}</p>
        {documentUrl ? (
          <a className="admin-btn-ghost tp-doc" href={documentUrl} target="_blank" rel="noreferrer">
            <FileText size={16} aria-hidden /> Ouvrir le PDF
          </a>
        ) : null}
        <ul className="tp-rows">
          {p.installments.map((i) => (
            <li key={i.label}>
              <span>
                {i.label}
                <small>au plus tard le {day(i.date)}</small>
              </span>
              <b>{(i.playerEurCents / 100).toLocaleString("fr-CA")} € par fille</b>
            </li>
          ))}
        </ul>
      </section>

      <div className="tp-save">
        <button type="button" className="admin-btn-primary" disabled={!dirty || busy} onClick={save}>
          {busy ? "Enregistrement…" : "Enregistrer"}
        </button>
        <span role="status">{msg ?? (dirty ? "Changements pas encore enregistrés." : "")}</span>
      </div>
    </div>
  );
}

const CSS = `
.admin-shell .tp { display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .tp .mda-card { display: grid; gap: 12px; grid-template-columns: minmax(0, 1fr); margin: 0; }
.admin-shell .tp h2 { margin: 0; }
.admin-shell .tp small { display: block; color: var(--adm-text-3); font-size: 0.8rem; font-weight: 400; }
.admin-shell .tp-big { margin: 0; font-size: 2.2rem; font-weight: 700; font-variant-numeric: tabular-nums; }
.admin-shell .tp-rows, .admin-shell .tp-checks { list-style: none; margin: 0; padding: 0; }
.admin-shell .tp-rows li { display: flex; justify-content: space-between; gap: 16px; padding: 10px 0; border-top: 1px solid var(--adm-line); }
.admin-shell .tp-rows b { white-space: nowrap; font-variant-numeric: tabular-nums; }
.admin-shell .tp-total { font-weight: 700; }
.admin-shell .tp details { border-top: 1px solid var(--adm-line); }
.admin-shell .tp summary b { white-space: nowrap; }
.admin-shell .tp summary { display: flex; justify-content: space-between; align-items: center; gap: 16px; min-height: 48px; padding: 8px 0; cursor: pointer; }
.admin-shell .tp-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 170px), 1fr)); padding: 4px 0 8px; }
.admin-shell .tp-grid label { display: grid; gap: 4px; font-size: 0.85rem; }
.admin-shell .tp-in { display: flex; align-items: center; gap: 6px; }
.admin-shell .tp-in input { width: 100%; min-width: 0; min-height: 44px; font-size: 1rem; }
.admin-shell .tp-checks label { display: flex; gap: 10px; align-items: flex-start; padding: 10px 0; cursor: pointer; }
.admin-shell .tp-checks input { width: 20px; height: 20px; flex-shrink: 0; }
.admin-shell .tp-doc { justify-self: start; display: inline-flex; align-items: center; gap: 8px; min-height: 44px; }
.admin-shell .tp-frame, .admin-shell .tp-steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.admin-shell .tp-frame li { display: grid; gap: 2px; padding-top: 10px; border-top: 1px solid var(--adm-line); }
.admin-shell .tp-steps { grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); counter-reset: tp; }
.admin-shell .tp-steps li { counter-increment: tp; padding: 12px; border-radius: 10px; background: var(--adm-accent-soft); }
.admin-shell .tp-steps li::before { content: counter(tp) ". "; font-weight: 700; color: var(--adm-accent); }
.admin-shell .tp-save { display: flex; gap: 12px; align-items: center; }
`;
