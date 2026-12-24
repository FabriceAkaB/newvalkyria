"use client";

import { Check, CircleAlert } from "lucide-react";
import Link from "next/link";

import { dollars } from "@/lib/launch-calculator";
import { envelopes, marketingPlan, perSignupCents, siteBudget, yearPay, type Deal, type FillPoint, type PayTruth } from "@/lib/launch-budget";
import { CONCEPT_STEPS, conceptMoney, type Concept, type ConceptStep } from "@/lib/launch-concepts";
import type { OfficerNote, PracticeCount } from "@/lib/launch-pilot";
import type { LaunchData, LaunchMoney, SectionKey } from "@/lib/season-launch";
import type { LaunchProjectView } from "@/lib/season-launch-repo";

/** Budget à négocier, détail des programmes, plan de pub et vrai salaire du lancement (JP, 23 déc. 2026). */

type MoneyField = (p: { value: number | null; onChange: (c: number | null) => void; label: string }) => React.ReactNode;
const shortDay = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "short", timeZone: "UTC" }) : null);
const hours = (n: number) => `${String(Math.round(n * 10) / 10).replace(".", ",")} h`;

/** Tout ce que JP doit savoir d'un programme, sans ouvrir sa fiche. */
export function ProgramFacts({ p }: { p: LaunchProjectView }) {
  const unit = p.sessions || 1;
  const facts: [string, string][] = [
    ["Dates", p.startDate && p.endDate ? `${shortDay(p.startDate)} au ${shortDay(p.endDate)}` : "À choisir"],
    ["Séances", p.sessions ? String(p.sessions) : "—"],
    ["Coachs par séance", p.staff ? `${p.staff}${p.perCoach ? `, 1 pour ${p.perCoach} enfants` : ""}` : "À choisir"],
    ["Coachs, une séance", p.coachCents ? dollars(Math.round(p.coachCents / unit)) : "—"],
    ["Coachs, la saison", p.coachCents ? dollars(p.coachCents) : "—"],
    ["Terrain", p.field.cents ? `${dollars(p.field.cents)}${p.field.contract ? "" : `, ${dollars(p.field.hourlyCents)} de l'heure`}` : "—"]
  ];
  return (
    <>
      <dl className="lb-facts">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {p.perCoach && p.perCoach > 14 ? (
        <p className="sl-warn" style={{ margin: 0, fontSize: "0.85rem" }}>
          1 coach pour {p.perCoach} enfants quand c&apos;est plein : les parents demandent plus d&apos;attention. Prévois {Math.ceil((p.staff * p.perCoach) / 12)} coachs, ou moins de places.
        </p>
      ) : null}
    </>
  );
}

export function BudgetChapter({ m, d, projects, today, busy, onDeal, onField, go, Money }: {
  m: LaunchMoney;
  d: LaunchData;
  projects: LaunchProjectView[];
  today: string;
  busy: boolean;
  onDeal: (key: string, p: Partial<Deal>) => void;
  onField: (id: string, cents: number) => void;
  go: (s: SectionKey) => void;
  Money: MoneyField;
}) {
  const e = envelopes(m, d.deals);
  const terrain = e.rows.find((r) => r.key === "terrain");
  const sites = siteBudget(
    projects.filter((p) => p.included && p.field.cents > 0).map((p) => ({ id: p.id, name: p.name, location: p.location, ...p.field })),
    terrain?.capCents ?? 0
  );
  return (
    <>
      <p style={{ margin: 0 }}>
        Pour te verser {dollars(m.jpSalaryCents)}
        {m.reserveCents ? ` et garder ${dollars(m.reserveCents)} en réserve` : ""}, tout le reste doit coûter au plus <strong>{dollars(e.spendableCents)}</strong>.{" "}
        {e.overCents ? <strong className="sl-warn">Aujourd&apos;hui, c&apos;est {dollars(e.overCents)} de trop.</strong> : <strong className="sl-ok">Ça tient.</strong>}
      </p>
      {e.overCents ? (
        <p style={{ margin: 0 }}>
          Négocier jusqu&apos;à 15 % de moins t&apos;en redonne {dollars(e.saveCents)}.{" "}
          {e.gapCents ? <>Les {dollars(e.gapCents)} qui manquent encore viendront de plus de filles, d&apos;un meilleur prix ou d&apos;un salaire en deux temps, pas de la négociation.</> : "Ça suffit pour ton salaire."}
        </p>
      ) : null}
      <ul className="lb-env">
        {e.rows.map((r) => (
          <li key={r.key}>
            <div className="lb-name">
              <button type="button" onClick={() => go(r.section)}>
                {r.label}
              </button>
              <small>
                Prévu {dollars(r.plannedCents)}
                {r.missing ? `, ${r.missing} prix à trouver` : ""}
              </small>
            </div>
            <Money label={r.chosen ? "Ton maximum" : "Maximum proposé"} value={Math.round(r.capCents / 100) * 100} onChange={(capCents) => onDeal(r.key, { capCents })} />
            <span className={r.roomCents < 0 ? "sl-warn" : "sl-ok"}>{r.roomCents < 0 ? `${dollars(-r.roomCents)} à faire baisser` : r.roomCents ? `${dollars(r.roomCents)} de marge` : "Juste"}</span>
            <button type="button" className={r.confirmedOn ? "admin-btn-ghost" : "admin-btn-ghost lb-wait"} aria-pressed={Boolean(r.confirmedOn)} onClick={() => onDeal(r.key, { confirmedOn: r.confirmedOn ? null : today })}>
              {r.confirmedOn ? (
                <>
                  <Check size={14} aria-hidden /> Prix écrit
                </>
              ) : (
                "Pas confirmé"
              )}
            </button>
          </li>
        ))}
      </ul>
      <p className="mda-muted" style={{ margin: 0 }}>Touche « Pas confirmé » quand tu as le prix par écrit. Vide un maximum pour revenir à celui proposé.</p>

      {sites.rows.length && terrain ? (
        <>
          <h3 className="sl-h3">Terrains : un cher et un moins cher se compensent</h3>
          <p style={{ margin: 0 }}>
            Tu loues {hours(sites.hours)}. Moyenne d&apos;aujourd&apos;hui : <strong>{dollars(sites.averageCents ?? 0)}</strong> de l&apos;heure. Ta moyenne à ne pas dépasser : <strong>{dollars(sites.targetHourlyCents ?? 0)}</strong>.
          </p>
          <ul className="lb-env lb-sites">
            {sites.rows.map((s) => (
              <li key={s.id}>
                <div className="lb-name">
                  <strong>{s.name}</strong>
                  <small>
                    {s.location || "Lieu à choisir"}, {hours(s.hours)}, {dollars(s.cents)}
                  </small>
                </div>
                <FieldPrice key={`${s.id}${s.contract ? s.cents : s.hourlyCents}`} label={s.contract ? "Contrat" : "Prix de l'heure"} cents={s.contract ? s.cents : s.hourlyCents} busy={busy} onSave={(c) => onField(s.id, c)} />
                <span>{s.maxHourlyCents === null ? "" : `Ici, jusqu'à ${dollars(s.maxHourlyCents)} de l'heure si les autres ne bougent pas`}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </>
  );
}

function FieldPrice({ label, cents, busy, onSave }: { label: string; cents: number; busy: boolean; onSave: (c: number) => void }) {
  return (
    <form
      className="lb-price"
      onSubmit={(e) => {
        e.preventDefault();
        const v = Number((new FormData(e.currentTarget).get("prix") as string).replace(/[\s $]/g, "").replace(",", "."));
        if (Number.isFinite(v) && v >= 0) onSave(Math.round(v * 100));
      }}
    >
      <label className="sl-f">
        <span>{label}</span>
        <input name="prix" className="admin-input" inputMode="decimal" defaultValue={String(cents / 100).replace(".", ",")} />
      </label>
      <button type="submit" className="admin-btn-ghost sl-add" disabled={busy}>
        Changer
      </button>
    </form>
  );
}

/** Le responsable financier, en haut de chaque chapitre : où en est le salaire, ce que ce chapitre coûte, quoi faire. */
export function OfficerBar({ t, payCents, rate, title, note, next, go, yearCents, onYear, Money }: { yearCents: number | null; onYear: (c: number | null) => void; Money: MoneyField; title: string; t: PayTruth; payCents: number; rate: number; note: OfficerNote; next: string | null; go: () => void }) {
  const year = yearCents ? yearPay(yearCents, payCents) : null;
  return (
    <section className="mda-card lb-officer" data-v={t.verdict} aria-label="Responsable financier">
      <div className="lb-pay">
        <small>Ton salaire si {rate} % des places sont remplies</small>
        <strong>{dollars(payCents)}</strong>
        <small>
          visé : {dollars(t.wantCents)}.{" "}
          <button type="button" onClick={go}>
            {t.verdict === "sur" ? "C'est solide" : t.verdict === "si" ? "Pas encore sûr" : "Ne tient pas encore"}
          </button>
        </small>
      </div>
      <div className="lb-says">
        <p>
          <strong>Responsable financier.</strong>{" "}
          {note.costCents !== null ? `${title} : ${dollars(note.costCents)}${note.missing ? `, et ${note.missing} montant${note.missing > 1 ? "s manquent" : " manque"}` : ""}. ` : ""}
          {!t.reachable && t.payFullCents !== null ? `Même avec toutes les places remplies, il te resterait ${dollars(t.payFullCents)}.` : t.toFind ? `Il reste ${t.toFind} inscriptions à trouver.` : ""}
        </p>
        {note.best ? (
          <p>
            Ce qui rapporte le plus : <b>{note.best.title}</b>, <span className="sl-ok">+{dollars(note.best.gainCents)}</span>. {note.best.watch}
          </p>
        ) : null}
        {next ? (
          <p>
            À faire ensuite : <b>{next}</b>
          </p>
        ) : null}
      </div>
      <div className="lb-year">
        <Money label="Sur un an, tu veux te payer" value={yearCents} onChange={onYear} />
        {year ? (
          <p>
            {dollars(year.perMonthCents)} par mois. Cette saison en paie <b>{dollars(year.seasonCents)}</b> ({year.pct} %){year.otherCents ? <> ; les autres saisons doivent payer <b>{dollars(year.otherCents)}</b></> : ""}.
          </p>
        ) : (
          <p>Écris le montant : tu verras ce que cette saison en paie et ce qui reste aux autres.</p>
        )}
      </div>
    </section>
  );
}

export function PracticesToBuild({ c, shared, onShared }: { c: PracticeCount; shared: boolean; onShared: (on: boolean) => void }) {
  const warned = c.rows.filter((r) => r.warning);
  return (
    <div className="lb-practice">
      <p style={{ margin: 0 }}>
        <strong>{c.left}</strong> pratique{c.left > 1 ? "s" : ""} à monter{c.perWeek ? `, environ ${c.perWeek} par semaine d'ici le début` : ""}.
        <small>
          {c.give} pratiques à donner dans toutes les villes, {c.ready} déjà montée{c.ready > 1 ? "s" : ""}.{c.campDays ? ` Plus ${c.campDays} journées de camp.` : ""}
        </small>
      </p>
      <label className="sl-check">
        <input type="checkbox" checked={shared} onChange={(e) => onShared(e.target.checked)} />
        <span>La même pratique sert dans toutes les villes</span>
      </label>
      {warned.map((r) => (
        <small key={r.id} className="sl-warn">
          {r.name} : {r.warning}
        </small>
      ))}
    </div>
  );
}

const VERDICT: Record<PayTruth["verdict"], string> = { sur: "Oui, tu peux vraiment te le verser.", si: "Pas encore sûr.", non: "Non, pas avec ce plan." };

export function PayTruthCard({ t, camps }: { t: PayTruth; camps: boolean }) {
  return (
    <section className="mda-card lb-truth" data-v={t.verdict}>
      <h2>Te verser {dollars(t.wantCents)} : {VERDICT[t.verdict]}</h2>
      <dl className="lb-facts">
        <div>
          <dt>Avec les filles déjà comptées ({t.counted})</dt>
          <dd>{t.payTodayCents === null ? "—" : dollars(t.payTodayCents)}</dd>
        </div>
        <div>
          <dt>Inscriptions pour ne rien perdre</dt>
          <dd>{t.breakEven ?? "—"}</dd>
        </div>
        <div>
          <dt>Inscriptions pour ton salaire</dt>
          <dd>{t.needed ?? "—"}</dd>
        </div>
        <div>
          <dt>{t.reachable ? "Il en reste à trouver" : "Toutes les places remplies"}</dt>
          <dd>{t.reachable ? (t.toFind ?? "—") : t.payFullCents === null ? "—" : dollars(t.payFullCents)}</dd>
        </div>
      </dl>
      {t.reasons.length ? (
        <ul>
          {t.reasons.map((r) => (
            <li key={r}>
              <CircleAlert size={16} aria-hidden /> {r}
            </li>
          ))}
        </ul>
      ) : null}
      <small>Filles comptées : les sûres et la moitié des « peut-être » des sondages.{camps ? " Une semaine de camp compte pour une inscription." : ""}</small>
    </section>
  );
}

/** Les programmes tels qu'ils partiront : prix, dates, lieu. Ce qui manque se voit. */
export function FinalPrograms({ projects }: { projects: LaunchProjectView[] }) {
  return (
    <div className="mda-table-wrap" style={{ overflowX: "auto" }}>
      <table className="mda-table">
        <thead>
          <tr>
            <th>Programme</th>
            <th>Prix</th>
            <th>Dates</th>
            <th>Lieu</th>
            <th>Places</th>
          </tr>
        </thead>
        <tbody>
          {projects.map((p) => (
            <tr key={p.id}>
              <td>
                <Link href={`/admin/lancement/projet?scenario=${p.id}`}>{p.name}</Link>
              </td>
              <td>{p.priceCents ? dollars(p.priceCents) : <span className="sl-warn">à fixer</span>}</td>
              <td>{p.startDate && p.endDate ? `${shortDay(p.startDate)} au ${shortDay(p.endDate)}` : <span className="sl-warn">à choisir</span>}</td>
              <td>{p.location || <span className="sl-warn">à trouver</span>}</td>
              <td>{p.capacity || <span className="sl-warn">à fixer</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function MarketingPlan({ d, points, t }: { d: LaunchData; points: FillPoint[]; t: PayTruth }) {
  const steps = marketingPlan(d.opensOn, d.startsOn);
  const each = perSignupCents(points);
  const ads = (d.ads.adsCents ?? 0) + (d.ads.retargetCents ?? 0);
  return (
    <>
      <p style={{ margin: 0 }}>
        {t.reachable && t.toFind ? <>Pour ton salaire, il reste <strong>{t.toFind} inscriptions</strong> à trouver. </> : !t.reachable && t.free ? <>Il reste <strong>{t.free} places</strong> à remplir. </> : null}
        {each && each > 0 ? <>En moyenne, camps compris, une inscription de plus laisse {dollars(Math.round(each))} : une pub qui coûte plus que ça par famille te fait perdre de l&apos;argent.</> : null}
        {ads && each && each > 0 ? <> Ta pub de {dollars(ads)} doit donc amener au moins <strong>{Math.ceil(ads / each)} familles</strong>.</> : null}
      </p>
      {steps.length ? (
        <ol className="lb-steps">
          {steps.map((s) => (
            <li key={s.key}>
              <div>
                <strong>{s.title}</strong>
                <small>
                  {shortDay(s.from)} au {shortDay(s.to)}
                </small>
                <b>{ads ? dollars(Math.round(ads * s.share)) : `${Math.round(s.share * 100)} % de la pub`}</b>
              </div>
              <p>
                <strong>Payant.</strong> {s.paid}
              </p>
              <p>
                <strong>Contenu.</strong> {s.organic}
              </p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mda-muted">Choisis l&apos;ouverture des inscriptions et le début de la saison dans Programmes : le plan se place tout seul.</p>
      )}
    </>
  );
}

export function ConceptsChapter({ list, onChange, Money, Num, Text, Pick }: {
  list: Concept[];
  onChange: (l: Concept[]) => void;
  Money: MoneyField;
  Num: (p: { value: number | null; onChange: (n: number | null) => void; label: string }) => React.ReactNode;
  Text: (p: { value: string; onChange: (s: string) => void; label: string; max?: number }) => React.ReactNode;
  Pick: (p: { value: ConceptStep; options: { key: ConceptStep; label: string }[]; onChange: (v: ConceptStep) => void; label: string }) => React.ReactNode;
}) {
  return (
    <>
      <p className="mda-muted" style={{ margin: 0 }}>Du contenu pour ton compte, qui peut devenir un service. Mets un prix pour voir ce que ça vaut par heure de ton temps. Rien ne compte dans ton salaire tant que ce n&apos;est pas prouvé.</p>
      {list.map((c) => {
        const set = (p: Partial<Concept>) => onChange(list.map((x) => (x.id === c.id ? { ...x, ...p } : x)));
        const m = conceptMoney(c);
        return (
          <details key={c.id} className="sl-prod">
            <summary>
              <span>
                <strong>{c.title || "Nouveau concept"}</strong>
                <small>{CONCEPT_STEPS.find((s) => s.key === c.step)!.label}</small>
              </span>
              <span className="sl-amt">
                <b>{m ? dollars(m.cents) : "—"}</b>
                <small>{m?.perHourCents ? `${dollars(m.perHourCents)} de l'heure` : "pas chiffré"}</small>
              </span>
            </summary>
            <div style={{ padding: "0 12px", display: "grid", gap: 6, fontSize: "0.9rem" }}>
              <p style={{ margin: 0 }}>{c.how}</p>
              {c.later ? <p style={{ margin: 0, color: "var(--adm-text-2)" }}>Plus tard : {c.later}</p> : null}
            </div>
            <div className="sl-grid">
              <Text label="Nom" max={160} value={c.title} onChange={(title) => set({ title })} />
              <Text label="Comment ça se passe" max={600} value={c.how} onChange={(how) => set({ how })} />
              <Text label="Plus tard, comment le déléguer" max={600} value={c.later} onChange={(later) => set({ later })} />
              <Pick label="Où on en est" value={c.step} options={CONCEPT_STEPS} onChange={(step) => set({ step })} />
              <Money label="Prix par personne" value={c.priceCents} onChange={(priceCents) => set({ priceCents })} />
              <Num label="Personnes dans la saison" value={c.people} onChange={(people) => set({ people })} />
              <Num label="Tes heures par personne" value={c.hours} onChange={(hours) => set({ hours })} />
            </div>
          </details>
        );
      })}
      <div className="sl-foot">
        <button type="button" className="admin-btn-ghost sl-add" onClick={() => onChange([...list, { id: Math.random().toString(36).slice(2, 10), title: "", how: "", later: "", step: "essayer", priceCents: null, people: null, hours: null }])}>
          Ajouter un concept
        </button>
        <Link className="admin-btn-ghost sl-add" href="/admin/moi/tournages">
          Mes tournages
        </Link>
        <Link className="admin-btn-ghost sl-add" href="/trouver-son-groupe" target="_blank">
          Voir le tunnel de questions
        </Link>
      </div>
    </>
  );
}

export const BUDGET_CSS = `
.admin-shell .lb-facts { display: grid; gap: 12px 16px; grid-template-columns: repeat(auto-fit, minmax(118px, 1fr)); margin: 10px 0; }
.admin-shell .lb-facts dt { font-size: 0.78rem; color: var(--adm-text-3); }
.admin-shell .lb-facts dd { margin: 0; font-size: 0.92rem; color: var(--adm-text); font-variant-numeric: tabular-nums; }
.admin-shell .lb-env { list-style: none; margin: 0; padding: 0; }
.admin-shell .lb-env > li { display: grid; grid-template-columns: minmax(0, 1.6fr) 140px minmax(120px, 0.9fr) 140px; gap: 14px; align-items: center; padding: 12px 0; border-top: 1px solid var(--adm-line); font-size: 0.88rem; font-variant-numeric: tabular-nums; }
.admin-shell .lb-sites > li { grid-template-columns: minmax(0, 1.2fr) 230px minmax(0, 1fr); }
.admin-shell .lb-name { display: grid; gap: 2px; min-width: 0; }
.admin-shell .lb-name button { justify-self: start; padding: 0; border: 0; background: none; color: var(--adm-text); font: inherit; font-weight: 600; text-align: left; cursor: pointer; text-decoration: underline; text-decoration-color: var(--adm-border); text-underline-offset: 3px; }
.admin-shell .lb-env > li > button { min-height: 44px; display: inline-flex; gap: 6px; align-items: center; justify-content: center; }
.admin-shell .lb-env > li > button[aria-pressed="true"] { color: var(--adm-good); }
.admin-shell .lb-price { display: flex; gap: 8px; align-items: end; }
.admin-shell .lb-price .sl-f { flex: 1; }
.admin-shell .lb-truth { display: grid; gap: 8px; margin: 0; border-left: 4px solid var(--adm-warn); }
.admin-shell .lb-truth[data-v="sur"] { border-left-color: var(--adm-good); }
.admin-shell .lb-truth[data-v="non"] { border-left-color: var(--adm-bad); }
.admin-shell .lb-truth h2 { margin: 0; font-size: 1.15rem; font-weight: 600; color: var(--adm-text); text-wrap: balance; }
.admin-shell .lb-truth dd { font-size: 1.4rem; font-weight: 600; }
.admin-shell .lb-truth ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; font-size: 0.9rem; }
.admin-shell .lb-truth li { display: flex; gap: 8px; align-items: flex-start; }
.admin-shell .lb-truth li svg { color: var(--adm-warn); flex-shrink: 0; margin-top: 2px; }
.admin-shell .lb-steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 190px), 1fr)); }
.admin-shell .lb-steps li { display: grid; gap: 8px; align-content: start; padding-top: 12px; border-top: 2px solid var(--adm-border); font-size: 0.88rem; }
.admin-shell .lb-steps li > div { display: grid; gap: 1px; }
.admin-shell .lb-steps p { margin: 0; color: var(--adm-text-2); }
.admin-shell .lb-steps b { font-variant-numeric: tabular-nums; }
.admin-shell .lb-officer { margin: 0; display: grid; grid-template-columns: 230px minmax(0, 1fr); gap: 20px; align-items: center; }
.admin-shell .lb-year { grid-column: 1 / -1; display: grid; grid-template-columns: 210px minmax(0, 1fr); gap: 20px; align-items: end; padding-top: 14px; border-top: 1px solid var(--adm-line); font-size: 0.9rem; color: var(--adm-text-2); }
.admin-shell .lb-year p { margin: 0 0 10px; }
.admin-shell .lb-year b { color: var(--adm-text); }
.admin-shell .lb-pay { display: grid; gap: 2px; padding-right: 20px; border-right: 1px solid var(--adm-line); }
.admin-shell .lb-pay strong { font-size: 1.9rem; line-height: 1.15; font-weight: 600; color: var(--adm-text); font-variant-numeric: tabular-nums; }
.admin-shell .lb-pay button { padding: 0; border: 0; background: none; font: inherit; font-weight: 600; color: var(--adm-warn); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.admin-shell .lb-officer[data-v="sur"] .lb-pay button { color: var(--adm-good); }
.admin-shell .lb-officer[data-v="non"] .lb-pay button { color: var(--adm-bad); }
.admin-shell .lb-says { display: grid; gap: 6px; font-size: 0.9rem; line-height: 1.5; color: var(--adm-text-2); }
.admin-shell .lb-says p { margin: 0; }
.admin-shell .lb-says b, .admin-shell .lb-says strong { color: var(--adm-text); font-weight: 600; }
.admin-shell .lb-practice { display: grid; gap: 10px; padding: 14px; border-radius: 10px; background: var(--adm-surface-2); }
.admin-shell .lb-practice p strong { font-size: 1.6rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.admin-shell .lb-practice p small { display: block; }
.admin-shell .lb-groups { display: grid; gap: 16px 28px; grid-template-columns: repeat(3, minmax(0, 1fr)); }
.admin-shell .lb-groups h2 { margin: 0 0 4px; padding: 0 10px; font-size: 0.8rem; font-weight: 600; color: var(--adm-text-3); }
.admin-shell .lb-nav { display: grid; gap: 2px; margin: 0; padding: 0; list-style: none; }
.admin-shell .lb-nav button { width: 100%; min-height: 48px; display: flex; gap: 10px; align-items: center; padding: 6px 10px; text-align: left; border: 0; border-radius: 8px; background: transparent; color: var(--adm-text); font: inherit; font-size: 0.92rem; cursor: pointer; }
.admin-shell .lb-nav button:hover { background: var(--adm-surface-2); }
.admin-shell .lb-nav button[aria-current="step"] { background: var(--adm-accent-soft); color: var(--adm-accent); }
.admin-shell .lb-nav strong { font-weight: 600; }
.admin-shell .lb-nav i { font-style: normal; width: 22px; height: 22px; flex-shrink: 0; display: grid; place-items: center; border-radius: 999px; border: 1px solid var(--adm-border); font-size: 0.75rem; color: var(--adm-text-2); }
.admin-shell .lb-nav i[data-ok] { background: var(--adm-good); border-color: transparent; color: var(--adm-surface); }
.admin-shell .lb-nav small { margin-left: auto; white-space: nowrap; text-align: right; font-variant-numeric: tabular-nums; }
.admin-shell .lb-next { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.admin-shell .lb-next button { min-height: 44px; }
@media (max-width: 820px) {
  .admin-shell .lb-env > li, .admin-shell .lb-sites > li { grid-template-columns: 1fr 1fr; }
  .admin-shell .lb-env .lb-name, .admin-shell .lb-sites > li > * { grid-column: 1 / -1; }
}
@media (max-width: 1180px) { .admin-shell .lb-groups { grid-template-columns: minmax(0, 1fr); gap: 12px; } }
@media (max-width: 720px) {
  .admin-shell .lb-officer { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .admin-shell .lb-year { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .admin-shell .lb-pay { border-right: 0; padding: 0 0 12px; border-bottom: 1px solid var(--adm-line); }
}
`;
