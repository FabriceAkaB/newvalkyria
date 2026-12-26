"use client";

import { ArrowRight, Check, ChevronRight, BookOpen, CalendarDays, FileText, Plus } from "lucide-react";
import Link from "next/link";

import { ChannelIcon } from "@/components/channel-icon";
import { byCredibility } from "@/lib/project-credibility";
import { LevelPill } from "@/components/credibility-pill";
import { ProgramSeats } from "@/components/program-seats";
import { LineChart } from "@/components/line-chart";
import { CHAPTER_GROUPS, CHAPTER_STATE, CHAPTERS, type ChapterKey, type ChapterState, type PayTruth } from "@/lib/launch-budget";
import { dollars, VERDICT_LABEL, VERDICT_TONE } from "@/lib/launch-calculator";
import type { ChannelRow } from "@/lib/launch-channels";
import { inOrder, type AudienceExperience } from "@/lib/launch-experience";
import { note, satisfactionHeadline, type Satisfaction } from "@/lib/launch-glance";
import type { OverviewCategory } from "@/lib/launch-overview";
import type { OfficerNote, SalaryView } from "@/lib/launch-pilot";
import { SEASON_FILLS, unitMargin, type SeasonFill, type SeasonLine } from "@/lib/season-budget";
import { seatBar } from "@/lib/season-launch";
import type { LaunchProjectView, SeasonCard } from "@/lib/season-launch-repo";
import { careProgress, touchesOf } from "@/lib/sponsor-care";
import type { SponsorCareView } from "@/lib/sponsor-care-repo";

/** Le tableau de bord d'un lancement (JP, 23 déc. 2026, d'après son tableau Stripe) : ce que ça rapporte et ce qu'il se paie,
 *  les sections à compléter, puis la performance, une carte par question. Un clic ouvre la section. */

const month = (m: string, style: "short" | "long" = "short") => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("fr-CA", { month: style, ...(style === "long" ? { year: "numeric" } : {}), timeZone: "UTC" });
const pct = (n: number, total: number) => `${total ? Math.min(100, (n / total) * 100) : 0}%`;
const running = (xs: number[]) => xs.reduce<number[]>((out, x) => [...out, (out.at(-1) ?? 0) + x], []);

export interface DashboardProps {
  season: string;
  fill: SeasonFill;
  onFill: (f: SeasonFill) => void;
  revenueCents: number;
  signups: number;
  payCents: number;
  wantCents: number;
  leftCents: number;
  truth: PayTruth;
  note: OfficerNote;
  next: { label: string; chapter: ChapterKey } | null;
  states: Record<ChapterKey, ChapterState>;
  income: OverviewCategory[];
  out: OverviewCategory[];
  salary: SalaryView | null;
  /** Les mêmes mois à un autre remplissage, pour comparer. */
  compare: { label: string; salary: SalaryView } | null;
  projects: LaunchProjectView[];
  /** Tout ce qui est offert cette saison, simulations comprises. */
  offers: LaunchProjectView[];
  demandLabel: (key: string) => string;
  lines: SeasonLine[];
  busy: boolean;
  error: string | null;
  onCount: (id: string, on: boolean) => void;
  sure: number;
  probable: number;
  satisfaction: Satisfaction | null;
  channels: ChannelRow[];
  experience: AudienceExperience[] | null;
  sponsors: SponsorCareView | null;
  self: SeasonCard;
  duo: SeasonCard | null;
  go: (c: ChapterKey) => void;
}

export function LaunchDashboard(p: DashboardProps) {
  const rate = Math.round(SEASON_FILLS.find((f) => f.key === p.fill)!.rate * 100);
  const done = CHAPTERS.filter((c) => p.states[c.key] === "complete" || p.states[c.key] === "revoir").length;
  const rows = p.salary?.plan.rows ?? [];
  const cum = running(rows.map((r) => r.inCents));
  const cumB = p.compare ? running(p.compare.salary.plan.rows.map((r) => r.inCents)) : undefined;
  const low = rows.length ? rows.reduce((a, b) => (b.balanceCents < a.balanceCents ? b : a)) : null;
  const gains = p.income.filter((c) => c.cents > 0);
  const gained = gains.reduce((s, c) => s + c.cents, 0);
  const spend = [...p.out].filter((c) => c.key !== "salaire" && c.cents > 0).sort((a, b) => b.cents - a.cents);
  const spent = spend.reduce((s, c) => s + c.cents, 0);
  const touches = p.sponsors ? touchesOf(p.sponsors.sponsors, p.sponsors.care, p.sponsors.today) : [];
  const care = careProgress(touches);
  const last = p.satisfaction?.seasons.at(-1) ?? null;
  const places = p.projects.reduce((s, x) => s + x.capacity, 0);
  const experienceTodo = p.experience?.reduce((s, a) => s + a.todo.length, 0) ?? null;

  return (
    <div className="ld">
      <div className="ld-bar">
        <h2>Ton aperçu</h2>
        <div className="ld-seg" role="group" aria-label="Places remplies">
          {SEASON_FILLS.map((f) => (
            <button key={f.key} type="button" aria-pressed={p.fill === f.key} onClick={() => p.onFill(f.key)}>
              {Math.round(f.rate * 100)} %
            </button>
          ))}
        </div>
        <Link className="admin-btn-ghost ld-report" href={`/admin/lancement/saison/rapport?saison=${encodeURIComponent(p.season)}&remplissage=${p.fill}`}>
          <FileText size={16} aria-hidden /> Rapport à imprimer
        </Link>
        <Link className="admin-btn-ghost ld-report" href={`/admin/lancement/horaire?saison=${encodeURIComponent(p.season)}`}>
          <CalendarDays size={16} aria-hidden /> Horaire
        </Link>
        <Link className="admin-btn-ghost ld-report" href="/admin/lancement/guide">
          <BookOpen size={16} aria-hidden /> Notre façon de faire
        </Link>
      </div>

      <div className="ld-top">
        <div className="ld-frame">
          <div className="ld-two">
            <Card title="Ce que la saison rapporte" action="Détails" onAction={() => p.go("budget")}>
              <Big>{dollars(p.revenueCents)}</Big>
              <small>
                {p.signups} inscriptions, {rate} % des places
              </small>
            </Card>
            <Card title="Ce que tu te paies" action="Détails" onAction={() => p.go("salaire")}>
              <Big>{dollars(p.payCents)}</Big>
              <small>{p.payCents < p.wantCents ? `Tu vises ${dollars(p.wantCents)} : il manque ${dollars(p.wantCents - p.payCents)}` : `Et ${dollars(Math.max(0, p.leftCents))} restent dans la compagnie`}</small>
              <Link className="ld-more" href="/admin/lancement/salaire">Ouvrir Ma paie, mois par mois</Link>
            </Card>
          </div>
          <Card title="Argent rentré, mois après mois">
            {rows.length ? (
              <>
                <div className="ld-vs">
                  <div>
                    <small>À {rate} % des places</small>
                    <b>{dollars(cum.at(-1) ?? 0)}</b>
                  </div>
                  {cumB && p.compare ? (
                    <div data-b>
                      <small>{p.compare.label}</small>
                      <b>{dollars(cumB.at(-1) ?? 0)}</b>
                    </div>
                  ) : null}
                </div>
                <LineChart labels={rows.map((r) => month(r.month, "long"))} main={cum} compare={cumB} format={dollars} mainLabel={`À ${rate} %`} compareLabel={p.compare?.label} />
                {(cum.at(-1) ?? 0) > p.revenueCents ? <small>Avec l&apos;argent qui rentre des autres saisons.</small> : null}
              </>
            ) : (
              <Empty onClick={() => p.go("programmes")} text="Choisis les dates de la saison pour voir quand l'argent rentre." label="Choisir les dates" />
            )}
          </Card>
        </div>
        <aside className="ld-reco">
          <span>Responsable financier</span>
          <h3>{p.truth.verdict === "sur" ? "Ton salaire est solide" : p.truth.verdict === "si" ? "Ton salaire n'est pas encore sûr" : "Ce plan ne paie pas ton salaire"}</h3>
          <p>{p.truth.reasons[0] ?? "Les inscriptions, les prix et la réserve y sont."}</p>
          {p.note.best ? (
            <p>
              Ce qui rapporte le plus : <b>{p.note.best.title}</b>, <b className="ld-good">+{dollars(p.note.best.gainCents)}</b>.
            </p>
          ) : null}
          {p.next ? (
            <button type="button" onClick={() => p.go(p.next!.chapter)}>
              Prochaine étape : {CHAPTERS.find((c) => c.key === p.next!.chapter)!.title} <ChevronRight size={16} aria-hidden />
            </button>
          ) : null}
        </aside>
      </div>

      <Offers {...p} rate={rate} />

      <div className="ld-bar" id="sections">
        <h2>Les sections à remplir</h2>
        <span className="ld-count">
          <span>
            <b>{done}</b> sur {CHAPTERS.length} complétées
          </span>
          <i>
            <i style={{ width: pct(done, CHAPTERS.length) }} />
          </i>
        </span>
      </div>
      <div className="ld-sections">
        {CHAPTER_GROUPS.map((g) => (
          <div key={g}>
            <h3>{g}</h3>
            {CHAPTERS.filter((c) => c.group === g).map((c) => {
              const s = p.states[c.key];
              return (
                <button key={c.key} type="button" onClick={() => p.go(c.key)}>
                  <span className="ld-tick" data-s={s}>{s === "complete" || s === "revoir" ? <Check size={14} aria-hidden /> : null}</span>
                  <span>
                    <strong>{c.title}</strong>
                    <small>{c.question}</small>
                  </span>
                  <em data-s={s}>{CHAPTER_STATE[s]}</em>
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="ld-bar">
        <h2>Performance</h2>
      </div>
      <div className="ld-frame ld-grid">
        <Card title="D'où vient l'argent" action="Détails" onAction={() => p.go("budget")}>
          <Stack parts={gains.map((c, i) => ({ key: c.key, n: c.cents, tone: i, title: `${c.label} : ${dollars(c.cents)}` }))} total={gained} />
          <ul className="ld-list">
            {gains.map((c, i) => (
              <li key={c.key}>
                <span>
                  <i data-t={Math.min(i, 3)} /> {c.label}
                </span>
                <b>{dollars(c.cents)}</b>
              </li>
            ))}
            {p.income.filter((c) => c.cents < 0).map((c) => (
              <li key={c.key}>
                <span>
                  <i data-t="none" /> {c.label}
                </span>
                <b>{dollars(c.cents)}</b>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Où va l'argent" action="Détails" onAction={() => p.go("budget")}>
          <Big>{dollars(spent)}</Big>
          <ul className="ld-list">
            {spend.slice(0, 5).map((c) => (
              <li key={c.key}>
                <span>{c.label}</span>
                <b>{dollars(c.cents)}</b>
              </li>
            ))}
            {spend.length > 5 ? (
              <li>
                <span>Le reste</span>
                <b>{dollars(spend.slice(5).reduce((s, c) => s + c.cents, 0))}</b>
              </li>
            ) : null}
          </ul>
        </Card>
        <Card title="Argent en banque" action="Mois par mois" onAction={() => p.go("salaire")}>
          {low ? (
            <>
              <Big tone={low.balanceCents < 0 ? "bad" : undefined}>{dollars(low.balanceCents)}</Big>
              <small>au plus bas, en {month(low.month, "long")}</small>
              <LineChart labels={rows.map((r) => month(r.month, "long"))} main={rows.map((r) => r.balanceCents)} format={dollars} height={130} mainLabel="En banque" />
            </>
          ) : (
            <p className="mda-muted">Dates de la saison à choisir.</p>
          )}
        </Card>

        <Card title="Places remplies" action="Programmes" onAction={() => p.go("programmes")}>
          <Big>{p.sure + Math.floor(p.probable / 2)}</Big>
          <small>
            sur qui compter, pour {places} places. Sondages : {p.sure} sûres, {p.probable} peut-être.
          </small>
          {byCredibility(p.projects).map((x) => {
            const b = seatBar(x.capacity, x.sure, x.probable);
            return (
              <div key={x.id} className="ld-row">
                <span>
                  {x.name}
                  <b>
                    {b.sure} / {x.capacity}
                  </b>
                </span>
                <Stack parts={[{ key: "a", n: b.sure, tone: 0, title: `${b.sure} sûres` }, { key: "b", n: b.probable, tone: 1, title: `${b.probable} peut-être` }]} total={x.capacity} />
              </div>
            );
          })}
          <p className="ld-key">
            <i data-t="0" /> sûres <i data-t="1" /> peut-être
          </p>
        </Card>
        <Card title="Satisfaction des parents" action="Leurs problèmes" onAction={() => p.go("clients")}>
          {p.satisfaction && last ? (
            <>
              <Big>
                {note(last.average)} <span>sur 10</span>
              </Big>
              <small>{satisfactionHeadline(p.satisfaction).replace(/^[\d,]+ sur 10[,.]?\s*/, "").replace(/^./, (x) => x.toUpperCase())}</small>
              {p.satisfaction.seasons.map((s) => (
                <div key={s.label} className="ld-row">
                  <span>
                    {s.label}, {s.responses} familles <b>{note(s.average)}</b>
                  </span>
                  <Stack parts={[{ key: "a", n: s.tens, tone: 0, title: `${s.tens} notes de 10` }, { key: "b", n: s.nines, tone: 1, title: `${s.nines} notes de 9` }, { key: "c", n: s.lower, tone: 2, title: `${s.lower} notes de 8 ou moins` }]} total={s.responses} />
                </div>
              ))}
              <p className="ld-key">
                <i data-t="0" /> 10 <i data-t="1" /> 9 <i data-t="2" /> 8 ou moins
              </p>
              <ul className="ld-list">
                {p.satisfaction.parts.map((x) => (
                  <li key={x.key}>
                    <span>{x.label}</span>
                    <b>{note(x.average)} / 5</b>
                  </li>
                ))}
                {p.satisfaction.girls.at(-1) ? (
                  <li>
                    <span>Plaisir des filles, {month(p.satisfaction.girls.at(-1)!.month, "long")}</span>
                    <b>{note(p.satisfaction.girls.at(-1)!.average)} / 10</b>
                  </li>
                ) : null}
              </ul>
            </>
          ) : (
            <p className="mda-muted">Les sondages ne se lisent pas pour l&apos;instant.</p>
          )}
        </Card>
        <Card title="Expérience client" action="Améliorer" onAction={() => p.go("experience")}>
          {p.experience ? (
            <>
              <Big>{experienceTodo}</Big>
              <small>choses promises pour cette saison, pas encore en place</small>
              <ul className="ld-list">
                {p.experience.filter((a) => a.todo.length).map((a) => (
                  <li key={a.id}>
                    <span>{a.label}</span>
                    <b>{a.todo.length}</b>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mda-muted">Pas lue pour l&apos;instant.</p>
          )}
        </Card>

        <Card title="Canaux d'acquisition" action="Objectifs" onAction={() => p.go("marketing")} wide>
          <div className="ld-channels">
            {p.channels.map((c) => (
              <div key={c.id}>
                <ChannelIcon id={c.id} size={32} />
                <span>
                  <strong>{c.label}</strong>
                  <small>
                    {c.actual} venue{c.actual > 1 ? "s" : ""}
                    {c.goal ? ` sur ${c.goal} visées` : ", objectif à choisir"}
                  </small>
                </span>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Commanditaires" action="Suivi" onAction={() => p.go("voyage")}>
          {p.sponsors?.sponsors.length ? (
            <>
              <Big>
                {care.done} <span>sur {care.total} attentions</span>
              </Big>
              <small>{care.late ? `${care.late} en retard` : care.next ? `Prochaine : ${care.next.sponsor}` : "Tout est fait"}</small>
              <ul className="ld-list">
                {p.sponsors.sponsors.map((x) => {
                  const c = careProgress(touches.filter((t) => t.sponsorId === x.id));
                  return (
                    <li key={x.id}>
                      <span>{x.name}</span>
                      <b>
                        {c.done} / {c.total}
                      </b>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <p className="mda-muted">Aucun commanditaire confirmé.</p>
          )}
        </Card>
      </div>

      {p.duo ? <DuoCard a={p.self} b={p.duo} current={p.season} /> : null}
    </div>
  );
}

/** Les programmes offerts, leur prix à l'unité et leur marge ; on simule un projet d'ici et on y revient (JP, 24 déc. 2026). */
function Offers({ demandLabel, offers, lines, season, rate, busy, error, onCount }: DashboardProps & { rate: number }) {
  const list = byCredibility(offers);
  return (
    <section id="offres">
      <div className="ld-bar">
        <h2>Tes programmes, du plus crédible au plus risqué</h2>
        <Link className="admin-btn-primary ld-report" href={`/admin/lancement/simulation?saison=${encodeURIComponent(season)}`}>
          <Plus size={16} aria-hidden /> Simuler un projet
        </Link>
      </div>
      <p className="mda-muted" style={{ margin: "0 0 10px" }}>Solide : un programme de base, ou déjà fait chez nous avec assez de filles. Pari : il ouvre seulement quand c&apos;est prêt. Un « peut-être » compte pour la moitié.</p>
      {error ? <p role="alert" style={{ color: "var(--adm-bad)" }}>{error}</p> : null}
      {list.length ? (
        <>
          <ul className="ld-offers">
            {list.map((x) => {
              const u = unitMargin(lines.find((l) => l.id === x.id), x.ready);
              const camp = x.format === "camp";
              return (
                <li key={x.id}>
                  <div className="ld-offer">
                    <Link href={`/admin/lancement/simulation?scenario=${x.id}`}>{x.name}</Link>
                    <LevelPill p={x} />
                    <small>
                      {x.capacity ? `${x.capacity} places` : "Places à choisir"}
                      {x.sessions ? `, ${x.sessions} ${camp ? "jours" : "séances"}` : ""}
                    </small>
                  </div>
                  <div>
                    <small>Prix</small>
                    <b>{x.priceCents ? dollars(x.priceCents) : "À fixer"}</b>
                    <small>{camp ? "par semaine" : "par joueuse"}</small>
                  </div>
                  <div>
                    <small>Il te reste</small>
                    <b data-bad={(u && u.perSignupCents < 0) || undefined}>{u ? dollars(u.perSignupCents) : "—"}</b>
                    <small>{u ? `${u.pct} % de marge${x.provisional ? ", provisoire" : ""}` : "coûts à remplir"}</small>
                  </div>
                  <div className="ld-offer-end">
                    {x.ready ? <span className="mda-pill" data-tone={VERDICT_TONE[x.verdict]}>{VERDICT_LABEL[x.verdict]}</span> : <span className="mda-pill">À compléter</span>}
                    {x.developing ? (
                      <button type="button" className="admin-btn-ghost" disabled={busy || !x.ready} onClick={() => onCount(x.id, true)}>
                        Compter dans la saison
                      </button>
                    ) : x.included ? (
                      <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => onCount(x.id, false)}>
                        Mettre en simulation
                      </button>
                    ) : (
                      <small>Pas compté</small>
                    )}
                  </div>
                  <div className="ld-offer-seats">
                    {x.demandKey ? <ProgramSeats capacity={x.capacity} seats={x.seats} source={demandLabel(x.demandKey)} /> : <small>Aucun sondage relié à ce programme.</small>}
                  </div>
                </li>
              );
            })}
          </ul>
          <small>
            Marge à {rate} % des places, d&apos;après la fiche de chaque programme, avant ton salaire et les charges de la saison. Une simulation ne change pas les chiffres du haut.
          </small>
        </>
      ) : (
        <p className="mda-muted">Aucun programme pour cette saison. Commence par en simuler un.</p>
      )}
    </section>
  );
}

/** Les deux saisons de l'année, côte à côte, puis ensemble. */
function DuoCard({ a, b, current }: { a: SeasonCard; b: SeasonCard; current: string }) {
  const list = inOrder(a, b);
  const real = list.filter((s) => !s.empty);
  const sum = (f: (s: SeasonCard) => number) => real.reduce((t, s) => t + f(s), 0);
  return (
    <section>
      <div className="ld-bar">
        <h2>L&apos;année : tes deux saisons</h2>
        <Link className="admin-btn-ghost ld-report" href={`/admin/lancement/annee/${a.season.match(/20\d\d/)![0]}`}>L&apos;année et ma paie</Link>
        <Link className="admin-btn-ghost ld-report" href="/admin/lancement/terrains">Contrats de terrain</Link>
      </div>
      <div className="ld-frame ld-duo">
        {list.map((s) => (
          <div key={s.season} className="ld-card">
            <header>
              <h3>{s.season}</h3>
              {s.season === current ? <small>Tu es ici</small> : <Link href={`/admin/lancement/saison?saison=${encodeURIComponent(s.season)}`}>Ouvrir</Link>}
            </header>
            {s.empty ? (
              <>
                <p className="mda-muted" style={{ margin: 0 }}>Pas encore remplie. Ses programmes s&apos;ajoutent dans Lancer un projet, avec cette période.</p>
                <Link className="admin-btn-ghost ld-cta" href={`/admin/lancement/simulation?saison=${encodeURIComponent(s.season)}`}>
                  Ajouter un programme <ArrowRight size={16} aria-hidden />
                </Link>
              </>
            ) : (
              <ul className="ld-list">
                <li>
                  <span>Rapporte</span>
                  <b>{dollars(s.revenueCents)}</b>
                </li>
                <li>
                  <span>Coûte</span>
                  <b>{dollars(s.costCents)}</b>
                </li>
                {s.debtCents ? (
                  <li>
                    <span>Dettes d&apos;avant</span>
                    <b>{dollars(s.debtCents)}</b>
                  </li>
                ) : null}
                <li>
                  <span>Tu te paies</span>
                  <b>{dollars(s.payCents)}</b>
                </li>
                <li>
                  <span>Inscriptions</span>
                  <b>
                    {s.signups} / {s.places}
                  </b>
                </li>
              </ul>
            )}
          </div>
        ))}
        <div className="ld-card">
          <header>
            <h3>L&apos;année</h3>
          </header>
          <Big>{dollars(sum((s) => s.payCents))}</Big>
          <small>pour toi{real.length < 2 ? `, avec ${real[0]?.season ?? "aucune saison"} seulement` : ", les deux saisons ensemble"}</small>
          <ul className="ld-list">
            <li>
              <span>Rapporte en tout</span>
              <b>{dollars(sum((s) => s.revenueCents))}</b>
            </li>
            <li>
              <span>Reste dans la compagnie</span>
              <b>{dollars(sum((s) => s.leftCents))}</b>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}

function Card({ title, action, onAction, wide, children }: { title: string; action?: string; onAction?: () => void; wide?: boolean; children: React.ReactNode }) {
  return (
    <section className="ld-card" data-wide={wide || undefined}>
      <header>
        <h3>{title}</h3>
        {action ? (
          <button type="button" onClick={onAction}>
            {action}
          </button>
        ) : null}
      </header>
      {children}
    </section>
  );
}
const Big = ({ children, tone }: { children: React.ReactNode; tone?: "bad" }) => (
  <p className="ld-big" data-tone={tone}>
    {children}
  </p>
);
function Empty({ text, label, onClick }: { text: string; label: string; onClick: () => void }) {
  return (
    <div className="ld-empty">
      <p>{text}</p>
      <button type="button" className="admin-btn-ghost" onClick={onClick}>
        {label}
      </button>
    </div>
  );
}
function Stack({ parts, total }: { parts: { key: string; n: number; tone: number; title: string }[]; total: number }) {
  return (
    <div className="ld-stack" role="img" aria-label={parts.map((x) => x.title).join(", ")}>
      {parts.filter((x) => x.n > 0).map((x) => (
        <i key={x.key} data-t={Math.min(x.tone, 3)} style={{ width: pct(x.n, total) }} title={x.title} />
      ))}
    </div>
  );
}

export const DASHBOARD_CSS = `
.admin-shell .ld { display: grid; gap: 18px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .ld small { color: var(--adm-text-3); font-size: 0.82rem; }
.admin-shell .ld-bar { display: flex; align-items: center; gap: 12px 16px; flex-wrap: wrap; padding-bottom: 12px; border-bottom: 1px solid var(--adm-line); }
.admin-shell .ld-bar:not(:first-child) { margin-top: 18px; }
.admin-shell .ld-bar h2 { margin: 0; margin-right: auto; font-size: 1.25rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .ld-seg { display: inline-flex; padding: 3px; gap: 2px; border-radius: 10px; background: var(--adm-surface-3); }
.admin-shell .ld-seg button { min-height: 38px; min-width: 64px; border: 0; border-radius: 8px; background: transparent; color: var(--adm-text-2); font: inherit; font-size: 0.9rem; cursor: pointer; font-variant-numeric: tabular-nums; }
.admin-shell .ld-seg button[aria-pressed="true"] { background: var(--adm-surface); color: var(--adm-accent); font-weight: 600; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12); }
.admin-shell .ld-report { min-height: 44px; display: inline-flex; gap: 8px; align-items: center; }
.admin-shell .ld-top { display: grid; gap: 18px; grid-template-columns: minmax(0, 2.1fr) minmax(0, 1fr); align-items: start; }
.admin-shell .ld-frame { display: grid; gap: 8px; padding: 8px; border-radius: 14px; background: var(--adm-surface-2); }
.admin-shell .ld-two { display: grid; gap: 8px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.admin-shell .ld-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.admin-shell .ld-duo { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.admin-shell .ld-card { display: grid; gap: 8px; align-content: start; padding: 16px; border-radius: 8px; background: var(--adm-surface); min-width: 0; }
.admin-shell .ld-card[data-wide] { grid-column: span 2; }
.admin-shell .ld-card header { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; }
.admin-shell .ld-card h3 { margin: 0; font-size: 0.92rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .ld-card header button, .admin-shell .ld-card header a { padding: 10px 0 10px 10px; margin: -10px 0; border: 0; background: none; color: var(--adm-accent); font: inherit; font-size: 0.85rem; font-weight: 500; white-space: nowrap; cursor: pointer; }
.admin-shell .ld-more { color: var(--adm-accent); font-size: 0.85rem; font-weight: 500; text-decoration: none; min-height: 44px; display: inline-flex; align-items: center; }
.admin-shell .ld-big { margin: 0; font-size: 1.6rem; line-height: 1.2; font-weight: 600; color: var(--adm-text); }
.admin-shell .ld-big span { font-size: 0.9rem; font-weight: 400; color: var(--adm-text-3); }
.admin-shell .ld-big[data-tone="bad"] { color: var(--adm-bad); }
.admin-shell .ld-vs { display: flex; gap: 40px; margin-bottom: 8px; }
.admin-shell .ld-vs div { display: grid; }
.admin-shell .ld-vs b { font-size: 1.25rem; font-weight: 500; color: var(--adm-text); }
.admin-shell .ld-vs [data-b] b { color: var(--adm-text-3); }
.admin-shell .ld-reco { display: grid; gap: 10px; align-content: start; padding: 18px; border-radius: 12px; border: 1px solid var(--adm-line); background: var(--adm-surface-2); font-size: 0.92rem; line-height: 1.5; color: var(--adm-text-2); }
.admin-shell .ld-reco > span { justify-self: start; padding: 2px 8px; border: 1px solid var(--adm-border); border-radius: 6px; font-size: 0.8rem; }
.admin-shell .ld-reco h3 { margin: 0; font-size: 1.15rem; font-weight: 600; color: var(--adm-text); text-wrap: balance; }
.admin-shell .ld-reco p { margin: 0; }
.admin-shell .ld-reco b { color: var(--adm-text); font-weight: 600; }
.admin-shell .ld-reco .ld-good { color: var(--adm-good); }
.admin-shell .ld-reco button { display: inline-flex; align-items: center; gap: 4px; min-height: 44px; padding: 0; border: 0; background: none; color: var(--adm-accent); font: inherit; font-weight: 500; text-align: left; cursor: pointer; }
.admin-shell .ld-count { display: grid; gap: 6px; font-size: 0.88rem; color: var(--adm-text-2); }
.admin-shell .ld-count b { color: var(--adm-text); }
.admin-shell .ld-count > i { display: block; width: 180px; height: 6px; border-radius: 999px; background: var(--adm-surface-3); overflow: hidden; }
.admin-shell .ld-count > i > i { display: block; height: 100%; background: var(--adm-good); }
.admin-shell .ld-sections { display: grid; gap: 8px 28px; grid-template-columns: repeat(3, minmax(0, 1fr)); }
.admin-shell .ld-sections > div { display: grid; gap: 2px; align-content: start; }
.admin-shell .ld-sections h3 { margin: 0 0 4px; font-size: 0.8rem; font-weight: 500; color: var(--adm-text-3); }
.admin-shell .ld-sections button { display: grid; grid-template-columns: 24px minmax(0, 1fr) auto; gap: 10px; align-items: center; min-height: 58px; padding: 8px 10px; margin: 0 -10px; border: 0; border-radius: 10px; background: transparent; color: var(--adm-text); font: inherit; text-align: left; cursor: pointer; }
.admin-shell .ld-sections button:hover { background: var(--adm-surface-2); }
.admin-shell .ld-sections button > span:nth-child(2) { display: grid; gap: 1px; min-width: 0; }
.admin-shell .ld-sections strong { font-size: 0.94rem; font-weight: 600; }
.admin-shell .ld-sections small { line-height: 1.35; }
.admin-shell .ld-sections em { font-style: normal; font-size: 0.78rem; padding: 3px 8px; border-radius: 999px; background: var(--adm-surface-3); color: var(--adm-text-2); white-space: nowrap; }
.admin-shell .ld-sections em[data-s="complete"] { background: var(--adm-good-soft); color: var(--adm-good); }
.admin-shell .ld-sections em[data-s="revoir"] { background: var(--adm-warn-soft); color: var(--adm-warn); }
.admin-shell .ld-tick { width: 22px; height: 22px; border-radius: 999px; border: 1.5px solid var(--adm-border); display: grid; place-items: center; color: var(--adm-surface); }
.admin-shell .ld-tick[data-s="complete"] { background: var(--adm-good); border-color: transparent; }
.admin-shell .ld-tick[data-s="revoir"] { background: var(--adm-warn); border-color: transparent; }
.admin-shell .ld-offers { list-style: none; margin: 0 0 10px; padding: 0; }
.admin-shell .ld-offers li { display: grid; grid-template-columns: minmax(0, 2fr) minmax(90px, 0.7fr) minmax(130px, 0.9fr) 190px; gap: 8px 20px; align-items: center; padding: 14px 0; border-bottom: 1px solid var(--adm-line); }
.admin-shell .ld-offers li > div { display: grid; gap: 2px; min-width: 0; }
.admin-shell .ld-offer a { color: var(--adm-text); font-weight: 600; text-decoration: none; padding: 8px 0; margin: -8px 0; overflow-wrap: anywhere; }
.admin-shell .ld-offer a:hover { color: var(--adm-accent); }
.admin-shell .ld-offers .ld-offer-seats { grid-column: 1 / -1; }
.admin-shell .ld-offers b { font-size: 1.05rem; font-weight: 600; color: var(--adm-text); font-variant-numeric: tabular-nums; }
.admin-shell .ld-offers b[data-bad] { color: var(--adm-bad); }
.admin-shell .ld-offers .ld-offer-end { justify-items: end; gap: 6px; }
.admin-shell .ld-offer-end button { min-height: 40px; font-size: 0.85rem; white-space: nowrap; }
.admin-shell .ld-list { list-style: none; margin: 4px 0 0; padding: 0; }
.admin-shell .ld-list li { display: flex; justify-content: space-between; gap: 12px; padding: 9px 0; border-top: 1px solid var(--adm-line); font-size: 0.88rem; color: var(--adm-text-2); }
.admin-shell .ld-list li:first-child { border-top: 0; }
.admin-shell .ld-list b { font-weight: 600; color: var(--adm-text); font-variant-numeric: tabular-nums; white-space: nowrap; }
.admin-shell .ld-list i, .admin-shell .ld-key i { display: inline-block; width: 11px; height: 11px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; }
.admin-shell .ld-stack { display: flex; gap: 2px; height: 12px; border-radius: 4px; overflow: hidden; background: var(--adm-surface-3); }
.admin-shell .ld [data-t="0"] { background: var(--adm-accent); }
.admin-shell .ld [data-t="1"] { background: color-mix(in srgb, var(--adm-accent) 55%, var(--adm-surface)); }
.admin-shell .ld [data-t="2"] { background: color-mix(in srgb, var(--adm-accent) 28%, var(--adm-surface)); }
.admin-shell .ld [data-t="3"] { background: var(--adm-text-3); }
.admin-shell .ld [data-t="none"] { border: 1px solid var(--adm-border); box-sizing: border-box; }
.admin-shell .ld-key { margin: 0; font-size: 0.8rem; color: var(--adm-text-2); }
.admin-shell .ld-key i:not(:first-child) { margin-left: 12px; }
.admin-shell .ld-row { display: grid; gap: 5px; font-size: 0.85rem; color: var(--adm-text-2); }
.admin-shell .ld-row > span { display: flex; justify-content: space-between; gap: 12px; }
.admin-shell .ld-row b { color: var(--adm-text); font-weight: 600; white-space: nowrap; font-variant-numeric: tabular-nums; }
.admin-shell .ld-channels { display: grid; gap: 14px 20px; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); padding-top: 6px; }
.admin-shell .ld-channels > div { display: flex; gap: 12px; align-items: center; min-width: 0; }
.admin-shell .ld-channels > div > span:last-child { display: grid; min-width: 0; }
.admin-shell .ld-channels strong { font-size: 0.88rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .ld-empty { display: grid; gap: 10px; justify-items: start; }
.admin-shell .ld-empty p { margin: 0; color: var(--adm-text-2); }
.admin-shell .ld-cta { min-height: 44px; display: inline-flex; gap: 6px; align-items: center; justify-self: start; }
@media (max-width: 1180px) {
  .admin-shell .ld-grid, .admin-shell .ld-duo { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .admin-shell .ld-sections { grid-template-columns: minmax(0, 1fr); }
  .admin-shell .ld-top { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 700px) {
  .admin-shell .ld-grid, .admin-shell .ld-duo, .admin-shell .ld-two { grid-template-columns: minmax(0, 1fr); }
  .admin-shell .ld-card[data-wide] { grid-column: auto; }
  .admin-shell .ld-offers li { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .admin-shell .ld-offers .ld-offer { grid-column: 1 / -1; }
  .admin-shell .ld-offers .ld-offer-end { grid-column: 1 / -1; display: flex; justify-content: space-between; align-items: center; }
  .admin-shell .ld-offer-end button { min-height: 44px; }
  .admin-shell .ld-bar h2 { flex: 1 1 100%; }
  .admin-shell .ld-seg { flex: 1; }
  .admin-shell .ld-seg button { flex: 1; min-height: 44px; }
}
`;
