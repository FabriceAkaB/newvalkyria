import Link from "next/link";

import { PrintButton } from "@/components/print-button";
import { requireAdmin } from "@/lib/admin-auth";
import { chapterState, CHAPTER_STATE, CHAPTERS, marketingPlan } from "@/lib/launch-budget";
import { dollars, STRIPE_PERCENT } from "@/lib/launch-calculator";
import { CHANNELS } from "@/lib/launch-channels";
import { inOrder } from "@/lib/launch-experience";
import { note, type Satisfaction } from "@/lib/launch-glance";
import { getSatisfaction } from "@/lib/launch-glance-repo";
import { launchOverview } from "@/lib/launch-overview";
import { nextMoney, practiceCount, salaryView } from "@/lib/launch-pilot";
import { irritantsOf, WHEN_LABEL } from "@/lib/parent-irritants";
import { SEASON_FILLS, type SeasonFill } from "@/lib/season-budget";
import { splitPay } from "@/lib/season-cash";
import { DELIVERY_MODES, goalHead, launchMoney, MEDIA_DAY_MODES, PRODUCT_FOR, productRow, SPONSOR_PLACES } from "@/lib/season-launch";
import { getLaunchView } from "@/lib/season-launch-repo";
import { getSponsorCare } from "@/lib/sponsor-care-repo";

export const metadata = { title: "Rapport de la saison — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const day = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).replace(/^1 /, "1er ") : "à choisir");
const month = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("fr-CA", { month: "long", year: "numeric", timeZone: "UTC" });
const money = (c: number | null) => (c === null ? "à trouver" : dollars(c));

/** Le rapport de la saison (JP, 23 déc. 2026 : « un document PDF qui m'explique en long et en large les spécificités de la
 *  saison, que je peux imprimer pour le présenter à la gérante »). Tout vient du lancement, rien n'est recopié.
 *  Deux versions : la complète, et celle de Christine sans salaire, paie, banque ni résultat. Aucun nom d'enfant. */
export default async function SeasonReportPage({ searchParams }: { searchParams: Promise<{ saison?: string; remplissage?: string; pour?: string }> }) {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const q = await searchParams;
  const isManager = role !== "admin";
  // La gérante n'a jamais la version complète, même en changeant l'adresse.
  const forManager = isManager || q.pour === "christine";
  const miss = (what: string) => (e: unknown) => (console.error(what, e), null);
  const [view, satisfaction, sponsors] = await Promise.all([getLaunchView(q.saison, true, true), getSatisfaction().catch(miss("satisfaction")), getSponsorCare().catch(miss("commanditaires"))]);
  const fill: SeasonFill = SEASON_FILLS.find((f) => f.key === q.remplissage)?.key ?? view.fill;
  const rate = Math.round(SEASON_FILLS.find((f) => f.key === fill)!.rate * 100);
  const d = view.data;
  const totals = view.fills[fill].totals;
  const m = launchMoney(totals, d, view.weeks, view.catchUp);
  const paid = splitPay(m.leftCents, m.jpSalaryCents);
  const overview = launchOverview(totals, d, m);
  const byCents = <T extends { cents: number }>(l: T[]) => [...l].sort((a, b) => b.cents - a.cents);
  const programs = view.projects.filter((p) => p.live && p.included);
  const developing = view.projects.filter((p) => p.live && p.developing);
  const places = programs.reduce((s, p) => s + p.capacity, 0);
  const practices = practiceCount(programs.map((p) => ({ id: p.id, name: p.name, camp: p.format === "camp", sessions: p.sessions, dated: p.dated })), { shared: d.sharedPractices, ready: view.practicesReady, today: view.today, startsOn: d.startsOn });
  const salary = salaryView(d, m, totals, view.season, view.next, view.today, view.catchUp, nextMoney(view.season, view.duo));
  const kit = d.products.map((p) => productRow(p, goalHead(m.head, d)));
  const steps = marketingPlan(d.opensOn, d.startsOn);
  const voices = view.clients?.voices.state ?? null;
  const solved = voices
    ? irritantsOf(voices)
        .map((i) => ({ title: i.title, kept: [...i.solutions, ...voices.custom.filter((c) => c.irritantId === i.id)].filter((s) => ["oui", "deja"].includes(voices.picks[s.id]?.choice)) }))
        .filter((i) => i.kept.length)
    : [];
  const problems = voices ? irritantsOf(voices).length : 0;
  const goals = CHANNELS.filter((c) => d.channels.goals[c.id]);
  const todo = view.gates.filter((g) => !g.ok);
  const media = MEDIA_DAY_MODES.find((x) => x.key === d.mediaDay.mode)!;
  const verdict = view.truth.verdict === "sur" ? "Ce plan tient." : view.truth.verdict === "si" ? "Ce plan peut tenir, à certaines conditions." : "Ce plan ne tient pas encore.";
  const href = (o: { fill?: string; who?: string }) => `/admin/lancement/saison/rapport?saison=${encodeURIComponent(view.season)}&remplissage=${o.fill ?? fill}${(o.who ?? (forManager ? "christine" : "")) === "christine" ? "&pour=christine" : ""}`;

  const parts: { title: string; body: React.ReactNode }[] = [
    {
      title: "En bref",
      body: (
        <>
          <p>
            {view.season} : {programs.length} programme{programs.length > 1 ? "s" : ""}, {places} places. Inscriptions le {day(d.opensOn)}, première pratique le {day(d.startsOn)}, fin le {day(d.endsOn)}.
          </p>
          <Facts
            rows={[
              ["Places à remplir", String(places)],
              [`Inscriptions visées (${rate} %)`, String(totals.signups)],
              ["Filles sûres d'après les sondages", String(view.surveyed.sure)],
              ["Filles « peut-être »", String(view.surveyed.probable)],
              ...(forManager
                ? []
                : ([
                    ["Ce que la saison rapporte", dollars(m.revenueCents)],
                    ["Ce qu'elle coûte", dollars(m.costCents + m.taxOutCents)],
                    ["Dettes de la saison d'avant", dollars(m.catchUp.totalCents)],
                    ["Salaire possible pour JP", `${dollars(paid.payCents)} sur ${dollars(m.jpSalaryCents)} visés`]
                  ] as [string, string][]))
            ]}
          />
          {forManager ? null : (
            <>
              <h3>{verdict}</h3>
              <ul>
                {(view.truth.reasons.length ? view.truth.reasons : ["Les inscriptions, les prix et la réserve y sont."]).map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </>
          )}
        </>
      )
    },
    {
      title: "Les dates importantes",
      body: <Table head={["Quand", "Quoi"]} rows={[...d.milestones].sort((a, b) => (a.on ?? "9").localeCompare(b.on ?? "9")).map((x) => [day(x.on), `${x.label}${x.done ? " (fait)" : ""}`])} />
    },
    {
      title: "Les programmes",
      body: (
        <>
          <Table
            head={["Programme", "Où et quand", "Places", "Prix", "Sûres", "Peut-être"]}
            right={2}
            rows={programs.map((p) => [p.name, [p.location, p.when].filter(Boolean).join(", ") || "à choisir", String(p.capacity), p.priceCents ? dollars(p.priceCents) : "à choisir", String(p.sure), String(p.probable)])}
          />
          {developing.length ? <p>En développement, pas encore comptés : {developing.map((p) => `${p.name} (${p.capacity} places)`).join(", ")}.</p> : null}
          <h3>Les groupes de l&apos;académie</h3>
          <Table head={["Groupe", "Objectif"]} right={1} rows={d.groups.list.map((g) => [g.name, `${g.goal} filles`])} />
          <h3>Les pratiques à préparer</h3>
          <p>
            {practices.give} pratiques à donner{practices.campDays ? ` et ${practices.campDays} jours de camp` : ""}. {practices.build} à monter, {practices.ready} déjà prêtes{practices.perWeek ? ` : environ ${practices.perWeek} par semaine d'ici le début` : ""}.
          </p>
          <List items={practices.rows.filter((r) => r.warning).map((r) => `${r.name} : ${r.warning}`)} />
        </>
      )
    },
    {
      title: "Ce que les parents nous disent",
      body: (
        <>
          {satisfaction ? <Voices s={satisfaction} /> : <p>Les sondages ne se lisent pas pour l&apos;instant.</p>}
          <h3>Ce qu&apos;on fait pour eux</h3>
          {solved.length ? (
            <>
              <p>
                {solved.length} problème{solved.length > 1 ? "s" : ""} sur {problems} {solved.length > 1 ? "ont" : "a"} au moins une solution choisie.
              </p>
              <Table head={["Le problème", "Notre réponse"]} rows={solved.map((i) => [i.title, <List key="l" items={i.kept.map((s) => `${s.text}${voices!.picks[s.id].choice === "deja" ? " (déjà en place)" : voices!.picks[s.id].when ? ` (${WHEN_LABEL[voices!.picks[s.id].when!].replace(/ \(.*/, "")})` : ""}`)} />])} />
            </>
          ) : (
            <p>{voices ? `Aucune solution choisie encore, sur ${problems} problèmes nommés.` : "Les problèmes des parents ne se lisent pas pour l'instant. Recharge la page avant d'imprimer."}</p>
          )}
        </>
      )
    },
    {
      title: "L'expérience client",
      body: view.experience ? (
        view.experience.map((a) => (
          <div key={a.id} className="rp-keep">
            <h3>{a.label}</h3>
            <p>
              {a.goal} {a.inPlace} choses déjà en place.
            </p>
            <List items={a.todo.map((t) => `${t.node.title}${t.before ? " (promis dès cette saison)" : ""}`)} />
          </div>
        ))
      ) : (
        <p>Le parcours ne se lit pas pour l&apos;instant.</p>
      )
    },
    {
      title: "Ce que chaque joueuse reçoit",
      body: (
        <>
          <Table
            head={forManager ? ["Article", "Pour qui", "À commander"] : ["Article", "Pour qui", "À commander", "Coût d'un", "Total"]}
            right={2}
            rows={kit.map((r) => [r.product.name, PRODUCT_FOR.find((f) => f.key === r.product.for)?.label ?? "", String(r.order), ...(forManager ? [] : [money(r.product.unitCents), money(r.costCents)])])}
          />
          <p>
            Boîte : {DELIVERY_MODES.find((x) => x.key === d.delivery.mode)?.label.toLowerCase()}. Média day : {media.label.toLowerCase()}
            {d.mediaDay.mode === "non" ? "" : `, ${d.mediaDay.on ? day(d.mediaDay.on) : "date à choisir"}`}.
          </p>
          <h3>Les moments de la saison</h3>
          <List items={d.experience.map((x) => (forManager ? x.label : `${x.label} : ${money(x.cents)}${x.per === "saison" ? "" : x.per === "coach" ? " par coach" : " par joueuse"}`))} />
        </>
      )
    },
    {
      title: "Les coachs",
      body: (
        <>
          <Table head={["Programme", "Coachs"]} rows={programs.map((p) => [p.name, p.coaches.length ? p.coaches.join(", ") : `${p.staff || "?"} à nommer`])} />
          <h3>Garder nos coachs</h3>
          <List items={d.team.keep.filter((x) => x.on).map((x) => x.label)} empty="Rien de retenu encore." />
          <h3>En trouver d&apos;autres</h3>
          <List items={d.team.recruit.filter((x) => x.on).map((x) => x.label)} empty="Rien de retenu encore." />
          <h3>Formations et évaluations</h3>
          <Table head={["Quand", "Quoi"]} rows={[...d.team.trainings, ...d.team.evaluations].sort((a, b) => (a.on ?? "9").localeCompare(b.on ?? "9")).map((x) => [day(x.on), x.label])} />
        </>
      )
    },
    {
      title: "Faire connaître la saison",
      body: (
        <>
          {steps.length ? <Table head={["Étape", "Dates", "Publications", "Pub payée"]} rows={steps.map((s) => [s.title, `Du ${day(s.from)} au ${day(s.to)}`, s.organic, s.paid])} /> : <p>Les dates d&apos;ouverture et de début sont à choisir.</p>}
          <h3>Objectif de chaque canal</h3>
          {goals.length ? <Table head={["Canal", "Inscriptions visées", "Comment"]} rows={goals.map((c) => [c.label, String(d.channels.goals[c.id]), c.how])} /> : <p>Aucun objectif choisi encore.</p>}
        </>
      )
    },
    {
      title: "Les commanditaires",
      body: (
        <>
          <p>{sponsors?.sponsors.length ? `Confirmés : ${sponsors.sponsors.map((s) => s.name).join(", ")}.` : "Aucun commanditaire confirmé."}</p>
          <p>Places sur le chandail : {SPONSOR_PLACES.map((s) => s.label.toLowerCase()).join(", ")}.</p>
        </>
      )
    },
    ...(forManager
      ? []
      : [
          {
            title: "L'argent",
            body: (
              <>
                <p>Avec {rate} % des places remplies.</p>
                <h3>Ce qui rentre</h3>
                <Table head={["D'où", "Combien"]} right={1} rows={byCents(overview.filter((c) => c.side === "in")).map((c) => [c.label, dollars(c.cents)])} total={["Total", dollars(m.revenueCents)]} />
                <h3>Ce qui sort</h3>
                <Table head={["Pour quoi", "Combien"]} right={1} rows={byCents(overview.filter((c) => c.side === "out" && c.key !== "salaire" && c.cents)).map((c) => [c.label, dollars(c.cents)])} />
                <p>Les frais de carte sont comptés à {(STRIPE_PERCENT * 100).toLocaleString("fr-CA")} % des ventes.</p>
                <h3>Selon les places remplies</h3>
                <Table
                  head={["Remplissage", "Inscriptions", "Rapporte", "JP se paie", "Reste"]}
                  right={1}
                  rows={SEASON_FILLS.map((f) => {
                    const x = launchMoney(view.fills[f.key].totals, d, view.weeks, view.catchUp);
                    const s = splitPay(x.leftCents, x.jpSalaryCents);
                    return [`${Math.round(f.rate * 100)} %`, String(view.fills[f.key].totals.signups), dollars(x.revenueCents), dollars(s.payCents), dollars(s.leftCents)];
                  })}
                />
              </>
            )
          },
          {
            title: "La banque, mois par mois",
            body: salary ? (
              <>
                <Table head={["Mois", "Rentre", "Sort", "Salaire", "En banque"]} right={1} rows={salary.plan.rows.map((r) => [month(r.month), dollars(r.inCents), dollars(r.outCents), dollars(r.payCents), dollars(r.balanceCents)])} />
                <p>Salaire sûr chaque mois : {dollars(salary.plan.safeMonthlyCents)}. Meilleur moment pour commencer : {month(salary.plan.best.from)}, avec {dollars(salary.plan.best.monthlyCents)} par mois.</p>
                {salary.plan.hole ? <p>Attention : même sans salaire, il manque {dollars(Math.abs(salary.plan.hole.cents))} en {month(salary.plan.hole.month)}.</p> : null}
              </>
            ) : (
              <p>Les dates de la saison sont à choisir.</p>
            )
          },
          ...(view.duo
            ? [
                {
                  title: "Les deux saisons de l'année",
                  body: (
                    <Table
                      head={["Saison", "Inscriptions", "Rapporte", "Coûte", "Dettes d'avant", "JP se paie"]}
                      right={1}
                      rows={inOrder(
                        { season: view.season, empty: !totals.included, signups: totals.signups, revenueCents: m.revenueCents, costCents: m.costCents + m.taxOutCents, payCents: paid.payCents, debtCents: m.catchUp.totalCents },
                        view.duo
                      ).map((s) => (s.empty ? [s.season, "pas remplie", "—", "—", "—", "—"] : [s.season, String(s.signups), dollars(s.revenueCents), dollars(s.costCents), dollars(s.debtCents), dollars(s.payCents)]))}
                    />
                  )
                }
              ]
            : [])
        ]),
    {
      title: "Où on en est",
      body: (
        <>
          <Table head={["Section", "État"]} rows={CHAPTERS.filter((c) => !forManager || !["budget", "salaire", "charges", "rapport"].includes(c.key)).map((c) => [c.title, CHAPTER_STATE[chapterState(c.sections, d.validated, view.gates)]])} />
          {forManager ? null : (
            <>
              <h3>Ce qu&apos;il reste à régler</h3>
              <List items={todo.map((g) => (g.detail ? `${g.label} : ${g.detail}` : g.label))} empty="Rien : la saison peut être créée." />
              {m.missing.length ? (
                <>
                  <h3>Montants à trouver</h3>
                  <List items={m.missing} />
                </>
              ) : null}
            </>
          )}
        </>
      )
    }
  ];

  return (
    <div className="admin-content rp-wrap">
      <style>{CSS}</style>
      <div className="rp-tools">
        {isManager ? (
          <div className="rp-pick" role="group" aria-label="Saison">
            {view.seasons.slice(0, 3).map((s) => (
              <Link key={s} href={`/admin/lancement/saison/rapport?saison=${encodeURIComponent(s)}`} aria-current={s === view.season ? "page" : undefined}>
                {s}
              </Link>
            ))}
          </div>
        ) : (
          <Link href={`/admin/lancement/saison?saison=${encodeURIComponent(view.season)}`} className="admin-btn-ghost">
            Retour au lancement
          </Link>
        )}
        {isManager ? null : <div className="rp-pick" role="group" aria-label="Version du rapport">
          <Link href={href({ who: "jp" })} aria-current={!forManager ? "page" : undefined}>
            Complète
          </Link>
          <Link href={href({ who: "christine" })} aria-current={forManager ? "page" : undefined}>
            Pour Christine
          </Link>
        </div>}
        <div className="rp-pick" role="group" aria-label="Places remplies">
          {SEASON_FILLS.map((f) => (
            <Link key={f.key} href={href({ fill: f.key })} aria-current={f.key === fill ? "page" : undefined}>
              {Math.round(f.rate * 100)} %
            </Link>
          ))}
        </div>
        <PrintButton label="Imprimer ou garder en PDF" />
      </div>
      <p className="rp-hint">{isManager ? "La saison qui s'en vient : programmes, dates, coachs, ce que chaque fille reçoit et où on en est." : forManager ? "Cette version ne montre ni ton salaire, ni la paie des coachs, ni la banque, ni ce que la saison rapporte." : "Cette version montre tout, ton salaire compris. Pour la gérante, choisis « Pour Christine »."}</p>
      <article className="rp">
        <div className="rp-cover">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={52} height={62} />
          <div>
            <h1>Rapport de la saison {view.season}</h1>
            <p>Académie New Valkyria, le {day(view.today)}. Chiffres prévus, qui changent avec le lancement.</p>
          </div>
        </div>
        {parts.map((p, i) => (
          <section key={p.title}>
            <h2>
              {i + 1}. {p.title}
            </h2>
            {p.body}
          </section>
        ))}
      </article>
    </div>
  );
}

function Voices({ s }: { s: Satisfaction }) {
  const girls = s.girls.at(-1);
  return (
    <>
      <Table head={["Sondage", "Familles", "Nous recommandent, sur 10"]} right={1} rows={s.seasons.map((x) => [x.label, String(x.responses), note(x.average)])} />
      {s.parts.length ? <p>Notes sur 5 : {s.parts.map((x) => `${x.label.toLowerCase()} ${note(x.average)}`).join(", ")}.</p> : null}
      {girls ? <p>Plaisir des filles, noté à la fin des pratiques de {month(girls.month)} : {note(girls.average)} sur 10.</p> : null}
    </>
  );
}
const Facts = ({ rows }: { rows: [string, string][] }) => (
  <dl>
    {rows.map(([k, v]) => (
      <div key={k}>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </div>
    ))}
  </dl>
);
const List = ({ items, empty }: { items: string[]; empty?: string }) =>
  items.length ? (
    <ul>
      {items.map((x, i) => (
        <li key={i}>{x}</li>
      ))}
    </ul>
  ) : empty ? (
    <p>{empty}</p>
  ) : null;
/** `right` : à partir de cette colonne, les chiffres s'alignent à droite. */
function Table({ head, rows, right = 99, total }: { head: string[]; rows: React.ReactNode[][]; right?: number; total?: string[] }) {
  if (!rows.length) return <p>Rien d&apos;inscrit encore.</p>;
  const cls = (i: number) => (i >= right ? "rp-n" : undefined);
  return (
    <div className="rp-scroll">
      <table>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={h} className={cls(i)}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, j) => (
            <tr key={j}>
              {r.map((c, i) => (
                <td key={i} className={cls(i)}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
          {total ? (
            <tr className="rp-total">
              {total.map((c, i) => (
                <td key={i} className={cls(i)}>
                  {c}
                </td>
              ))}
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

// Une feuille de papier : blanche de jour comme de nuit, avec ses propres encres.
const CSS = `
.rp-tools { display: flex; gap: 10px 14px; flex-wrap: wrap; align-items: center; }
.rp-tools > a { min-height: 44px; display: inline-flex; align-items: center; }
.rp-tools > button { margin-left: auto; min-height: 44px; }
.rp-pick { display: inline-flex; padding: 3px; gap: 2px; border-radius: 10px; background: var(--adm-surface-3); }
.rp-pick a { min-height: 40px; padding: 0 14px; display: inline-flex; align-items: center; border-radius: 8px; color: var(--adm-text-2); font-size: 0.9rem; text-decoration: none; }
.rp-pick a[aria-current] { background: var(--adm-surface); color: var(--adm-accent); font-weight: 600; }
.rp-hint { margin: 12px 0 18px; color: var(--adm-text-3); font-size: 0.88rem; }
.rp { --ink: #1f1a2b; --ink-2: #5a5368; --rule: #ded8e8; max-width: 820px; margin: 0 auto; padding: 48px 56px; background: #ffffff; color: var(--ink); border-radius: 6px; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12), 0 12px 32px rgba(0, 0, 0, 0.08); font-size: 0.95rem; line-height: 1.55; }
.rp-cover { display: flex; gap: 18px; align-items: center; padding-bottom: 22px; border-bottom: 3px solid #5b2a86; }
.rp h1 { margin: 0; font-size: 1.7rem; line-height: 1.2; font-weight: 700; color: var(--ink); text-wrap: balance; }
.rp-cover p { margin: 4px 0 0; color: var(--ink-2); }
.rp section { margin-top: 34px; }
.rp h2 { margin: 0 0 10px; font-size: 1.2rem; font-weight: 700; color: #5b2a86; }
.rp h3 { margin: 18px 0 6px; font-size: 0.98rem; font-weight: 600; color: var(--ink); }
.rp p { margin: 8px 0; color: var(--ink); }
.rp ul { margin: 6px 0; padding-left: 18px; list-style: disc; }
.rp li { margin: 3px 0; }
.rp td ul { margin: 0; }
.rp dl { margin: 14px 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 32px; }
.rp dl div { display: flex; justify-content: space-between; gap: 16px; padding: 8px 0; border-bottom: 1px solid var(--rule); }
.rp dt { color: var(--ink-2); }
.rp dd { margin: 0; font-weight: 600; text-align: right; font-variant-numeric: tabular-nums; }
.rp-scroll { overflow-x: auto; }
.rp table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
.rp th { text-align: left; font-weight: 600; color: var(--ink-2); padding: 7px 14px 7px 0; border-bottom: 1.5px solid var(--ink-2); vertical-align: bottom; }
.rp td { padding: 8px 14px 8px 0; border-bottom: 1px solid var(--rule); vertical-align: top; color: var(--ink); }
.rp .rp-n { text-align: right; padding-right: 0; padding-left: 14px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.rp th.rp-n { white-space: normal; }
.rp-total td { font-weight: 700; }
@media (max-width: 700px) {
  .rp { padding: 24px 18px; }
  .rp dl { grid-template-columns: minmax(0, 1fr); }
  .rp-tools > button { margin-left: 0; width: 100%; }
}
@media print {
  @page { size: Letter; margin: 16mm 15mm; }
  .admin-sidebar, .admin-hub, .rp-tools, .rp-hint { display: none !important; }
  .admin-shell, .admin-shell > *, .rp-wrap { background: #ffffff !important; margin: 0 !important; padding: 0 !important; max-width: none !important; min-height: 0 !important; }
  .rp { max-width: none; padding: 0; box-shadow: none; border-radius: 0; font-size: 10.5pt; }
  .rp-scroll { overflow: visible; }
  .rp h2, .rp h3 { break-after: avoid; }
  .rp tr, .rp li, .rp dl div { break-inside: avoid; }
  .rp thead { display: table-header-group; }
}
`;
