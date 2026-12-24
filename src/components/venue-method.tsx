"use client";

import { Check, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Choice, Field, LearnedLine, newId, plural, useSaver } from "@/components/venue-launch-parts";
import { dollars } from "@/lib/launch-calculator";
import { learnedFrom, PHASES, repeats, resultOf, stepFacts, type Method, type MethodStep, type VenueBook } from "@/lib/venue-launch";

const known = (v: number | null, f: (n: number) => string = (n) => n.toLocaleString("fr-CA")) => (v === null ? "—" : f(v));

/** La méthode commune : est-ce que ça se répète, les étapes nourries par les livres, et les lieux côte à côte. */
export function VenueMethod({ first, books }: { first: Method; books: VenueBook[] }) {
  const { value: method, save, status } = useSaver<Method>(first, (j) => j.method);
  const [adding, setAdding] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const learned = learnedFrom(books);
  const r = repeats(books);
  const results = books.filter((b) => b.state !== "abandonne").map(resultOf);
  const put = (s: MethodStep, ok?: string) => save({ action: "method-step", step: s }, ok);
  const off = method.steps.filter((s) => s.off);
  const general = learned.filter((l) => !l.step || !method.steps.some((s) => s.key === l.step && !s.off));

  return (
    <div className="vl">
      <section className="mda-card">
        <div>
          <p className="mda-eyebrow">Est-ce que ça se répète ?</p>
          <p className="vl-big" data-tone={r.key === "oui" ? "good" : undefined}>{r.title}</p>
        </div>
        <p>{r.detail}</p>
        <small>Un lieu réussi : assez d&apos;enfants pour ne pas perdre, des coûts à 10 % près du prévu, et il roule sans toi.</small>
      </section>

      <section className="mda-card">
        <div>
          <h2 className="mda-h2">Règle numéro un : pas de lieu sans assez de familles</h2>
          <p className="mda-muted">Proposé à chaque nouveau camp, par semaine. Ce sont des estimations avec un terrain à 25 $ l&apos;heure et 2 adultes : corrige-les.</p>
        </div>
        <div className="vl-three">
          <Field label="Pour ne pas perdre" kind="count" value={method.camp.breakEven} onSave={(v) => save({ action: "method-camp", camp: { breakEven: v } })} />
          <Field label="Présents visés" kind="count" value={method.camp.targetPresent} onSave={(v) => save({ action: "method-camp", camp: { targetPresent: v } })} />
          <Field label="Réservés pour ouvrir" kind="count" value={method.camp.required} onSave={(v) => save({ action: "method-camp", camp: { required: v } })} />
        </div>
      </section>

      {PHASES.map((p, i) => {
        const steps = method.steps.filter((s) => s.phase === p.key && !s.off);
        return (
          <section key={p.key} className="mda-card">
            <h2 className="mda-h2">{i + 1}. {p.label}</h2>
            <ul className="vl-list">
              {steps.map((s) => {
                const f = stepFacts(books, s.key);
                return (
                  <li key={s.key} className="vl-stack" style={{ gap: 6 }}>
                    <div className="vl-between">
                      <strong>{s.label}</strong>
                      {s.must ? <span className="mda-pill" data-tone="accent">Obligatoire</span> : null}
                    </div>
                    {s.how ? <small>{s.how}</small> : null}
                    {f.done || f.skipped ? <small>{[f.done ? `Fait dans ${plural(f.done, "livre")}` : "", f.skipped ? `sauté dans ${plural(f.skipped, "livre")}` : "", f.daysBefore !== null ? (f.daysBefore >= 0 ? `environ ${plural(f.daysBefore, "jour")} avant l'ouverture` : `environ ${plural(-f.daysBefore, "jour")} après l'ouverture`) : ""].filter(Boolean).join(" · ")}</small> : null}
                    {learned.filter((l) => l.step === s.key).map((l) => <LearnedLine key={l.bookId + l.id} l={l} />)}
                    <details>
                      <summary className="vl-link" style={{ display: "inline-flex", alignItems: "center" }}>Modifier</summary>
                      <div className="vl-stack" style={{ gap: 12, paddingTop: 4 }}>
                        <Field label="Étape" value={s.label} max={160} onSave={(v) => (v ? put({ ...s, label: String(v) }) : undefined)} />
                        <Field label="Comment on fait" kind="long" max={600} value={s.how} onSave={(v) => put({ ...s, how: String(v ?? "") })} />
                        <div className="vl-row">
                          <Choice label="Avant le premier jour" value={s.must} options={[{ key: true, label: "Obligatoire" }, { key: false, label: "Conseillée" }]} onPick={(must) => put({ ...s, must })} />
                          <button type="button" className="vl-link" onClick={() => put({ ...s, off: true }, "Étape retirée")}>Retirer de la méthode</button>
                        </div>
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
            {adding === p.key ? (
              <form
                className="vl-row"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (label.trim() && (await put({ key: `e-${newId().slice(0, 8)}`, phase: p.key, label: label.trim(), how: "", must: false, off: false }, "Étape ajoutée"))) (setLabel(""), setAdding(null));
                }}
              >
                <input className="admin-input" style={{ flex: "1 1 220px" }} aria-label="Nouvelle étape" autoFocus maxLength={160} value={label} onChange={(e) => setLabel(e.target.value)} />
                <button className="admin-btn-primary">Ajouter</button>
              </form>
            ) : (
              <button type="button" className="admin-btn-ghost" style={{ justifySelf: "start" }} onClick={() => (setAdding(p.key), setLabel(""))}><Plus size={16} aria-hidden /> Ajouter une étape</button>
            )}
          </section>
        );
      })}

      {general.length ? (
        <section className="mda-card">
          <h2 className="mda-h2">Appris en général</h2>
          {general.map((l) => <LearnedLine key={l.bookId + l.id} l={l} />)}
        </section>
      ) : null}

      <section>
        <h2 className="mda-h2" style={{ margin: "8px 0 12px" }}>Les lieux côte à côte</h2>
        {results.length ? (
          <div className="vl-books">
            {results.map((x) => (
              <article key={x.id} className="mda-card">
                <div className="vl-between">
                  <h3><Link href={`/admin/methode-lieux/${x.id}`}>{x.name}</Link></h3>
                  {x.legacy ? <span className="mda-pill">Avant la méthode</span> : null}
                </div>
                <dl className="vl-dl">
                  <dt>Jours pour ouvrir</dt><dd>{known(x.daysToOpen)}</dd>
                  <dt>Enfants réservés</dt><dd>{known(x.reached)}{x.required ? ` sur ${x.required}` : ""}</dd>
                  <dt>Enfants présents</dt><dd>{known(x.present)}</dd>
                  <dt>Coût réel</dt><dd>{known(x.actualCents, dollars)}</dd>
                  <dt>Il reste</dt><dd>{known(x.leftCents, dollars)}</dd>
                  {x.checks.map((c) => [<dt key={c.label}>{c.label}</dt>, <dd key={`${c.label}-v`} style={{ color: c.ok === null ? "var(--adm-text-3)" : c.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>{c.ok === null ? "—" : c.ok ? <><Check size={14} aria-hidden /> Oui</> : "Non"}</dd>])}
                </dl>
              </article>
            ))}
          </div>
        ) : (
          <p className="mda-muted">Rien à comparer encore : crée le livre d&apos;un premier lieu.</p>
        )}
      </section>

      {off.length ? (
        <details className="mda-card vl-sec">
          <summary><strong>Étapes retirées</strong><span>{off.length}</span></summary>
          <ul className="vl-list vl-body">
            {off.map((s) => (
              <li key={s.key} className="vl-between"><span>{s.label}</span><button type="button" className="vl-link" onClick={() => put({ ...s, off: false }, "Étape remise")}>Remettre</button></li>
            ))}
          </ul>
        </details>
      ) : null}
      {status}
    </div>
  );
}
