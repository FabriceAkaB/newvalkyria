"use client";

import { dollars } from "@/lib/launch-calculator";
import { note, satisfactionHeadline, type Satisfaction } from "@/lib/launch-glance";
import type { ChannelRow } from "@/lib/launch-channels";
import type { OverviewCategory } from "@/lib/launch-overview";
import type { SalaryView } from "@/lib/launch-pilot";
import type { ChapterKey } from "@/lib/launch-budget";
import { careProgress, touchesOf } from "@/lib/sponsor-care";
import type { SponsorCareView } from "@/lib/sponsor-care-repo";
import { seatBar } from "@/lib/season-launch";
import type { LaunchProjectView } from "@/lib/season-launch-repo";

/** La saison en un coup d'œil (JP, 23 déc. 2026) : quatre chiffres, puis un graphique par question. Chaque barre porte son
 *  chiffre : rien à deviner, et un clic ouvre le chapitre. */

const month = (m: string, style: "short" | "long" = "short") => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("fr-CA", { month: style, timeZone: "UTC" });
const pct = (n: number, total: number) => `${total ? (n / total) * 100 : 0}%`;

export function SeasonGlance({ satisfaction, projects, sure, probable, needed, payCents, wantCents, settled, problems, gatesDone, gates, out, salary, channels, sponsors, go }: {
  sponsors: SponsorCareView | null;
  satisfaction: Satisfaction | null;
  projects: LaunchProjectView[];
  sure: number;
  probable: number;
  needed: number | null;
  payCents: number;
  wantCents: number;
  settled: number | null;
  problems: number | null;
  gatesDone: number;
  gates: number;
  out: OverviewCategory[];
  salary: SalaryView | null;
  channels: ChannelRow[];
  go: (c: ChapterKey) => void;
}) {
  const places = projects.reduce((s, p) => s + p.capacity, 0);
  const counted = sure + Math.floor(probable / 2);
  const spend = [...out].filter((c) => c.side === "out" && c.key !== "salaire" && c.cents > 0).sort((a, b) => b.cents - a.cents);
  const top = spend.slice(0, 6);
  const rest = spend.slice(6).reduce((s, c) => s + c.cents, 0);
  const max = Math.max(1, ...top.map((c) => c.cents), rest);
  const rows = salary?.plan.rows ?? [];
  const peak = Math.max(1, ...rows.map((r) => Math.abs(r.balanceCents)));
  const low = rows.length ? rows.reduce((a, b) => (b.balanceCents < a.balanceCents ? b : a)) : null;
  const goals = channels.filter((c) => c.goal || c.actual);
  const goalMax = Math.max(1, ...goals.map((c) => Math.max(c.goal ?? 0, c.actual)));

  const touches = sponsors ? touchesOf(sponsors.sponsors, sponsors.care, sponsors.today) : [];
  const care = careProgress(touches);

  const tiles: { label: string; value: string; detail: string; to: ChapterKey }[] = [
    { label: "Inscriptions sur qui compter", value: String(counted), detail: `sur ${places} places${needed ? `, ${needed} pour ton salaire` : ""}`, to: "clients" },
    { label: "Ton salaire possible", value: dollars(payCents), detail: `visé : ${dollars(wantCents)}`, to: "salaire" },
    { label: "Problèmes des parents réglés", value: settled === null ? "—" : String(settled), detail: problems === null ? "pas lu" : `sur ${problems}`, to: "clients" },
    { label: "Points prêts pour lancer", value: String(gatesDone), detail: `sur ${gates}`, to: "rapport" }
  ];

  return (
    <div className="gl">
      <div className="gl-tiles">
        {tiles.map((t) => (
          <button key={t.label} type="button" onClick={() => go(t.to)}>
            <span>{t.label}</span>
            <strong>{t.value}</strong>
            <small>{t.detail}</small>
          </button>
        ))}
      </div>

      <section className="mda-card gl-wide">
        <h2>Les parents sont-ils contents ?</h2>
        {satisfaction && satisfaction.seasons.length ? (
          <>
            <p className="gl-say">{satisfactionHeadline(satisfaction)}</p>
            <div className="gl-sat">
              <div>
                <h3>« Recommanderiez-vous New Valkyria ? », sur 10</h3>
                {satisfaction.seasons.map((s) => (
                  <div key={s.label} className="gl-season">
                    <div className="gl-line">
                      <span>
                        {s.label} <small>{s.responses} familles</small>
                      </span>
                      <b>{note(s.average)}</b>
                    </div>
                    <div className="gl-stack" role="img" aria-label={`${s.label} : ${s.tens} familles à 10, ${s.nines} à 9, ${s.lower} à 8 ou moins`}>
                      {([["a", s.tens, "10"], ["b", s.nines, "9"], ["c", s.lower, "8 ou moins"]] as const).filter(([, n]) => n).map(([k, n, label]) => (
                        <i key={k} data-s={k} style={{ width: pct(n, s.responses) }} title={`${n} familles ont mis ${label}`} />
                      ))}
                    </div>
                    <small>
                      10 : {s.tens} · 9 : {s.nines} · 8 ou moins : {s.lower}
                    </small>
                  </div>
                ))}
                <p className="gl-key">
                  <i data-s="a" /> note de 10 <i data-s="b" /> note de 9 <i data-s="c" /> 8 ou moins
                </p>
              </div>
              <div>
                {satisfaction.parts.length ? (
                  <>
                    <h3>Ce qu&apos;ils notent sur 5, {satisfaction.partsFrom?.toLowerCase()}</h3>
                    {satisfaction.parts.map((p) => (
                      <Bar key={p.key} label={p.label} value={note(p.average)} width={(p.average / 5) * 100} title={`${p.responses} familles`} />
                    ))}
                  </>
                ) : null}
                {satisfaction.girls.length ? (
                  <>
                    <h3>Le plaisir des filles à la borne, sur 10</h3>
                    {satisfaction.girls.map((g) => (
                      <Bar key={g.month} label={month(g.month, "long")} value={note(g.average)} width={g.average * 10} title={`${g.responses} réponses`} />
                    ))}
                  </>
                ) : null}
              </div>
            </div>
            <small>Une seule question a été posée aux deux saisons : la recommandation. Le sondage de fin de saison s&apos;ajoutera ici tout seul.</small>
          </>
        ) : (
          <p className="mda-muted">Les sondages ne se lisent pas pour l&apos;instant.</p>
        )}
      </section>

      <section className="mda-card">
        <h2>Les places se remplissent ?</h2>
        <p className="gl-say">
          {sure} sûres et {probable} peut-être, d&apos;après les sondages.
        </p>
        {projects.map((p) => {
          const b = seatBar(p.capacity, p.sure, p.probable);
          return (
            <div key={p.id} className="gl-season">
              <div className="gl-line">
                <span>{p.name}</span>
                <b>
                  {b.sure} <small>sur {p.capacity}</small>
                </b>
              </div>
              <div className="gl-stack" role="img" aria-label={`${p.name} : ${b.sure} sûres, ${b.probable} peut-être, ${b.free} libres`}>
                {b.sure ? <i data-s="a" style={{ width: pct(b.sure, p.capacity) }} title={`${b.sure} sûres`} /> : null}
                {b.probable ? <i data-s="b" style={{ width: pct(b.probable, p.capacity) }} title={`${b.probable} peut-être`} /> : null}
              </div>
            </div>
          );
        })}
        <p className="gl-key">
          <i data-s="a" /> sûres <i data-s="b" /> peut-être
        </p>
      </section>

      <section className="mda-card">
        <h2>Où va l&apos;argent ?</h2>
        <p className="gl-say">{top[0] ? `Le plus gros : ${top[0].label.toLowerCase()}, ${dollars(top[0].cents)}.` : "Rien de chiffré encore."}</p>
        {top.map((c) => (
          <Bar key={c.key} label={c.label} value={dollars(c.cents)} width={(c.cents / max) * 100} />
        ))}
        {rest ? <Bar label="Tout le reste" value={dollars(rest)} width={(rest / max) * 100} /> : null}
      </section>

      <section className="mda-card gl-wide">
        <h2>L&apos;argent en banque, mois par mois</h2>
        {low ? (
          <>
            <p className="gl-say">
              {low.balanceCents < 0 ? `Attention à ${month(low.month, "long")} : il manquerait ${dollars(-low.balanceCents)}.` : `Au plus bas en ${month(low.month, "long")} : ${dollars(low.balanceCents)}.`}
              {salary!.wantMonthlyCents ? "" : " Ton salaire n'est pas encore compté."}
            </p>
            <div className="gl-months">
              {rows.map((r) => (
                <div key={r.month} title={`${month(r.month, "long")} : ${dollars(r.inCents)} rentrent, ${dollars(r.outCents)} sortent`}>
                  <b>{r.balanceCents < 0 ? "−" : ""}{Math.round(Math.abs(r.balanceCents) / 100_000)} k$</b>
                  <span className="gl-up">{r.balanceCents > 0 ? <i style={{ height: `${(r.balanceCents / peak) * 100}%` }} /> : null}</span>
                  <span className="gl-down">{r.balanceCents < 0 ? <i style={{ height: `${(-r.balanceCents / peak) * 100}%` }} /> : null}</span>
                  <small>{month(r.month)}</small>
                </div>
              ))}
            </div>
            <button type="button" className="admin-btn-ghost sl-add" onClick={() => go("salaire")}>
              Voir le tableau mois par mois
            </button>
          </>
        ) : (
          <p className="mda-muted">Choisis les dates de la saison dans Programmes.</p>
        )}
      </section>

      <section className="mda-card gl-wide">
        <h2>D&apos;où viennent les filles ?</h2>
        {goals.length ? (
          goals.map((c) => (
            <div key={c.id} className="gl-season">
              <div className="gl-line">
                <span>{c.label}</span>
                <b>
                  {c.actual} <small>sur {c.goal ?? 0} visées</small>
                </b>
              </div>
              <div className="gl-goal" title={`${c.actual} venues, ${c.goal ?? 0} visées`}>
                <span style={{ width: pct(c.goal ?? 0, goalMax) }} />
                <i style={{ width: pct(c.actual, goalMax) }} />
              </div>
            </div>
          ))
        ) : (
          <>
            <p className="gl-say">Aucun objectif encore. Dis combien de filles tu attends de chaque canal.</p>
            <button type="button" className="admin-btn-ghost sl-add" onClick={() => go("marketing")}>
              Choisir mes objectifs
            </button>
          </>
        )}
      </section>

      <section className="mda-card gl-wide">
        <h2>Prend-on soin de nos commanditaires ?</h2>
        {sponsors?.sponsors.length ? (
          <>
            <p className="gl-say">
              {care.late ? `${care.late} attention${care.late > 1 ? "s" : ""} en retard.` : care.next ? `Prochaine : ${care.next.sponsor}, ${care.next.title.toLowerCase()}.` : "Tout est fait."}
            </p>
            {sponsors.sponsors.map((x) => {
              const p = careProgress(touches.filter((t) => t.sponsorId === x.id));
              return <Bar key={x.id} label={x.name} value={`${p.done} sur ${p.total}`} width={(p.done / Math.max(1, p.total)) * 100} />;
            })}
            <button type="button" className="admin-btn-ghost sl-add" onClick={() => go("voyage")}>
              Voir quoi faire pour eux
            </button>
          </>
        ) : (
          <p className="mda-muted">Aucun commanditaire confirmé.</p>
        )}
      </section>
    </div>
  );
}

function Bar({ label, value, width, title }: { label: string; value: string; width: number; title?: string }) {
  return (
    <div className="gl-bar" title={title}>
      <span>{label}</span>
      <div>
        <i style={{ width: `${width > 0 ? Math.max(1, Math.min(100, width)) : 0}%` }} />
      </div>
      <b>{value}</b>
    </div>
  );
}

export const GLANCE_CSS = `
.admin-shell .gl { display: grid; gap: 14px; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
.admin-shell .gl > section { margin: 0; display: grid; gap: 12px; }
.admin-shell .gl-wide, .admin-shell .gl-tiles { grid-column: 1 / -1; }
.admin-shell .gl h2 { margin: 0; font-size: 1.05rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .gl h3 { margin: 6px 0 2px; font-size: 0.82rem; font-weight: 500; color: var(--adm-text-2); }
.admin-shell .gl small { color: var(--adm-text-3); font-weight: 400; }
.admin-shell .gl-say { margin: 0; color: var(--adm-text-2); }
.admin-shell .gl-tiles { display: grid; gap: 14px; grid-template-columns: repeat(4, minmax(0, 1fr)); }
.admin-shell .gl-tiles button { display: grid; gap: 2px; align-content: start; padding: 16px; text-align: left; border: 1px solid var(--adm-line); border-radius: 12px; background: var(--adm-surface); color: var(--adm-text-2); font: inherit; font-size: 0.85rem; cursor: pointer; }
.admin-shell .gl-tiles button:hover { border-color: var(--adm-border); background: var(--adm-surface-2); }
.admin-shell .gl-tiles strong { font-size: 1.9rem; line-height: 1.2; font-weight: 600; color: var(--adm-text); }
.admin-shell .gl-sat { display: grid; gap: 20px 40px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.admin-shell .gl-sat > div { display: grid; gap: 10px; align-content: start; }
.admin-shell .gl-season { display: grid; gap: 5px; }
.admin-shell .gl-line { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; font-size: 0.9rem; color: var(--adm-text); }
.admin-shell .gl-line b { font-weight: 600; white-space: nowrap; font-variant-numeric: tabular-nums; }
.admin-shell .gl-stack { display: flex; gap: 2px; height: 14px; border-radius: 4px; overflow: hidden; background: var(--adm-surface-3); }
.admin-shell .gl [data-s="a"] { background: var(--adm-accent); }
.admin-shell .gl [data-s="b"] { background: color-mix(in srgb, var(--adm-accent) 55%, var(--adm-surface)); }
.admin-shell .gl [data-s="c"] { background: color-mix(in srgb, var(--adm-accent) 26%, var(--adm-surface)); }
.admin-shell .gl-key { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 0; font-size: 0.8rem; color: var(--adm-text-2); }
.admin-shell .gl-key i { width: 11px; height: 11px; border-radius: 3px; }
.admin-shell .gl-key i:not(:first-child) { margin-left: 10px; }
.admin-shell .gl-bar { display: grid; grid-template-columns: minmax(0, 11rem) minmax(0, 1fr) 5rem; gap: 12px; align-items: center; font-size: 0.88rem; color: var(--adm-text); }
.admin-shell .gl-bar b { text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.admin-shell .gl-bar i { display: block; height: 12px; border-radius: 0 4px 4px 0; background: var(--adm-accent); }
.admin-shell .gl-months { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 6px; text-align: center; font-size: 0.78rem; }
.admin-shell .gl-months > div { display: grid; grid-template-rows: auto 90px 60px auto; min-width: 0; }
.admin-shell .gl-months b { font-weight: 500; color: var(--adm-text); font-variant-numeric: tabular-nums; white-space: nowrap; }
.admin-shell .gl-up { display: flex; align-items: flex-end; justify-content: center; border-bottom: 1px solid var(--adm-border); }
.admin-shell .gl-down { display: flex; align-items: flex-start; justify-content: center; }
.admin-shell .gl-up i { width: min(24px, 80%); background: var(--adm-accent); border-radius: 4px 4px 0 0; }
.admin-shell .gl-down i { width: min(24px, 80%); max-height: 100%; background: var(--adm-bad); border-radius: 0 0 4px 4px; }
.admin-shell .gl-goal { position: relative; height: 12px; }
.admin-shell .gl-goal span, .admin-shell .gl-goal i { position: absolute; inset: 0 auto 0 0; border-radius: 0 4px 4px 0; }
.admin-shell .gl-goal span { background: var(--adm-surface-3); }
.admin-shell .gl-goal i { background: var(--adm-accent); }
.admin-shell .gl-open { width: 100%; }
@media (max-width: 820px) {
  .admin-shell .gl, .admin-shell .gl-sat { grid-template-columns: minmax(0, 1fr); }
  .admin-shell .gl-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .admin-shell .gl-tiles strong { font-size: 1.45rem; }
  .admin-shell .gl-bar { grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; }
  .admin-shell .gl-bar > div { grid-column: 1 / -1; grid-row: 2; }
  .admin-shell .gl-months { grid-auto-columns: 52px; overflow-x: auto; padding-bottom: 6px; }
}
`;
