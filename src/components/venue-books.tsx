"use client";

import { ArrowRight, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { CityInput } from "@/components/city-input";
import { API, Bar, Choice, longDay, newId, plural } from "@/components/venue-launch-parts";
import { postJson } from "@/lib/admin-post";
import { BOOK_STATES, cancelAlert, gateOf, nextStep, PROGRAM_KINDS, programLabel, progressOf, unitOf, type Method, type ProgramKind, type VenueBook } from "@/lib/venue-launch";
import type { OpenVenue } from "@/lib/venue-launch-facts";

/** Les livres de lancement : ceux qu'on prépare, ceux des lieux ouverts, et les lieux qui n'ont pas encore le leur. */
export function VenueBooks({ books, method, venues, today }: { books: VenueBook[]; method: Method; venues: OpenVenue[]; today: string }) {
  const router = useRouter();
  const [draft, setDraft] = useState({ id: "", name: "", city: "", program: "camp" as ProgramKind });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const create = async (body: Record<string, unknown>, which: string) => {
    setBusy(which);
    setError(null);
    try {
      const { book } = await postJson(API, { action: "create", ...body });
      router.push(`/admin/methode-lieux/${book.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Pas enregistré. Réessaie.");
      setBusy(null);
    }
  };
  const preparing = books.filter((b) => b.state === "prepare");
  const rest = books.filter((b) => b.state !== "prepare");

  return (
    <div className="vl">
      {error ? <p className="vl-warn" data-late="true" role="alert">{error}</p> : null}

      {preparing.length ? (
        <section className="vl-books" aria-label="Lieux en préparation">
          {preparing.map((b) => {
            const g = gateOf(b, method);
            const next = nextStep(b, method);
            const alert = cancelAlert(b, method, today);
            return (
              <article key={b.id} className="mda-card">
                <div className="vl-between">
                  <h3><Link href={`/admin/methode-lieux/${b.id}`}>{b.name}</Link></h3>
                  <span className="mda-pill" data-tone={g.key === "on-ouvre" ? "good" : "warn"}>{g.title}</span>
                </div>
                <small>{[programLabel(b.program), b.city, b.targetOn ? `ouverture visée le ${longDay(b.targetOn)}` : ""].filter(Boolean).join(" · ")}</small>
                {b.required ? (
                  <div>
                    <Bar value={g.reached} goal={b.required} label={`${g.reached} sur ${b.required}`} />
                    <small>{g.reached} sur {b.required} {unitOf(b.program)}, réservés</small>
                  </div>
                ) : null}
                <p>{g.detail}</p>
                {alert ? <p className="vl-warn" data-late={alert.late}>{alert.text}</p> : null}
                {next ? <p><small>Prochaine étape</small><br />{next.label}</p> : null}
                <Link className="admin-btn-ghost" href={`/admin/methode-lieux/${b.id}`}>Ouvrir le livre <ArrowRight size={16} aria-hidden /></Link>
              </article>
            );
          })}
        </section>
      ) : null}

      <details className="mda-card vl-sec" open={!books.length}>
        <summary><strong>Nouveau lieu à ouvrir</strong></summary>
        <form
          className="vl-body"
          onSubmit={(e) => {
            e.preventDefault();
            // Le même identifiant sert si on doit réessayer : jamais deux livres.
            const id = draft.id || newId();
            setDraft((d) => ({ ...d, id }));
            void create({ ...draft, id }, "nouveau");
          }}
        >
          <Choice label="Ce qu'on lance" value={draft.program} options={PROGRAM_KINDS} onPick={(program) => setDraft((d) => ({ ...d, program }))} />
          <div className="vl-grid">
            <label className="vl-f">Nom du lieu<input className="admin-input" required maxLength={100} value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} /></label>
            <label className="vl-f">Ville<CityInput value={draft.city} onChange={(city) => setDraft((d) => ({ ...d, city }))} /></label>
          </div>
          <button className="admin-btn-primary" style={{ justifySelf: "start" }} disabled={busy !== null || !draft.name.trim()}><Plus size={16} aria-hidden /> {busy === "nouveau" ? "Création…" : "Créer le livre"}</button>
        </form>
      </details>

      {rest.length ? (
        <section className="mda-card">
          <h2 className="mda-h2">Livres des lieux ouverts</h2>
          <ul className="vl-list">
            {rest.map((b) => {
              const p = progressOf(b, method);
              return (
                <li key={b.id} className="vl-between">
                  <div>
                    <Link href={`/admin/methode-lieux/${b.id}`}><strong>{b.name}</strong></Link>
                    <br />
                    <small>{[b.city, b.openedOn ? `depuis le ${longDay(b.openedOn)}` : "", b.log.length ? plural(b.log.length, "note") : "", b.lessons.length ? plural(b.lessons.length, "leçon") : "", b.legacy ? "" : `${p.done} étapes sur ${p.total}`].filter(Boolean).join(" · ")}</small>
                  </div>
                  <span className="mda-pill" data-tone={b.state === "ouvert" ? "good" : undefined}>{BOOK_STATES[b.state]}</span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {venues.length ? (
        <section className="mda-card">
          <div>
            <h2 className="mda-h2">Lieux déjà utilisés, sans livre</h2>
            <p className="mda-muted">Lus dans ton calendrier et tes contrats. Raconte comment tu les as ouverts pendant que c&apos;est frais.</p>
          </div>
          <ul className="vl-list">
            {venues.map((v) => (
              <li key={v.name} className="vl-between">
                <div>
                  <strong>{v.name}</strong>
                  <br />
                  <small>{[v.city, v.firstOn ? `1re séance le ${longDay(v.firstOn)}` : "", v.sessions ? plural(v.sessions, "séance") : "", v.rentals.length ? plural(v.rentals.length, "contrat") : ""].filter(Boolean).join(" · ")}</small>
                </div>
                <button
                  type="button"
                  className="admin-btn-ghost"
                  aria-label={`Créer le livre de ${v.name}`}
                  disabled={busy !== null}
                  onClick={() => create({ id: newId(), name: v.name.slice(0, 100), city: v.city, address: v.address.slice(0, 200), program: "soccer", legacy: true, openedOn: v.firstOn }, v.name)}
                >
                  {busy === v.name ? "Création…" : "Créer son livre"}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
