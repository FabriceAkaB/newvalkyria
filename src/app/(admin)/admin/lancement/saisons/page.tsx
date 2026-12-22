import Link from "next/link";

import { Pill } from "@/components/mandalart/ui";
import { PromisedRevenueCard } from "@/components/promised-revenue";
import { SeasonPlanSettings } from "@/components/season-plan-settings";
import { SeasonLaunchMoneyCard } from "@/components/season-launch-money";
import { requireAdmin } from "@/lib/admin-auth";
import { getLaunchSummary } from "@/lib/season-launch-repo";
import { VERDICT_LABEL, VERDICT_TONE, dollars, marginLabel } from "@/lib/launch-calculator";
import { getPromisedRevenue } from "@/lib/finance-officer-repo";
import { getAccountingSeasons, getSeasonSettings, getSpentBySeason, listScenarios, torontoToday } from "@/lib/launch-scenarios-repo";
import { RETURN_LABEL } from "@/lib/return-intents";
import { getReturnOverview, type ReturnOverview } from "@/lib/return-intents-repo";
import { DEFAULT_SEASON_SETTINGS, SEASON_FILLS, budgetVsSpent, seasonLabels, seasonOf, seasonTotals } from "@/lib/season-budget";

export const metadata = { title: "Plans de saison — Admin", robots: "noindex" };
export const dynamic = "force-dynamic";

const hours = (h: number) => `${String(Math.round(h * 10) / 10).replace(".", ",")} h`;

/** « Que va rapporter cette saison, et avec quel budget ? » Les hypothèses viennent des fiches de « Lancer un projet »
 *  (période choisie à l'étape 1) ; les réglages (projets comptés, remplissage, salaire, charges) se changent ici ; le
 *  budget par poste est l'enveloppe à respecter, comparée aux dépenses entrées dans Revenus. */
export default async function SeasonPlansPage({ searchParams }: { searchParams: Promise<{ saison?: string }> }) {
  await requireAdmin({ roles: ["admin"] });
  const sp = await searchParams;
  const today = torontoToday();
  const [scenarios, allSettings, accounting, spentBySeason, comeback, promised] = await Promise.all([
    listScenarios(200, today),
    getSeasonSettings(),
    getAccountingSeasons().catch(() => []),
    getSpentBySeason().catch(() => ({}) as Record<string, Record<string, number>>),
    getReturnOverview().catch(() => null),
    getPromisedRevenue()
  ]);
  const labels = seasonLabels(scenarios);

  if (!labels.length) {
    return (
      <div className="admin-content">
        <div className="admin-section mda">
          <section className="mda-card">
            <h1 className="mda-h1">Aucun plan de saison pour l’instant</h1>
            <p className="mda-lead">Chiffre un projet et choisis sa période (ex. « Été 2027 ») : le plan de la saison apparaît ici.</p>
            <Link className="admin-btn-primary" href="/admin/lancement/projet">
              Nouveau projet
            </Link>
          </section>
        </div>
      </div>
    );
  }

  const season = sp.saison && labels.includes(sp.saison) ? sp.saison : labels[0];
  const launch = await getLaunchSummary(season).catch(() => null);
  const settings = allSettings[season] ?? DEFAULT_SEASON_SETTINGS;
  const list = scenarios.filter((s) => seasonOf(s.inputs) === season);
  const t = seasonTotals(list, settings);
  const fill = SEASON_FILLS.find((f) => f.key === settings.fill)!;
  const linked = settings.seasonKey ? accounting.find((a) => a.id === settings.seasonKey) ?? { id: settings.seasonKey, label: settings.seasonKey } : null;
  const spent = linked ? spentBySeason[linked.id] ?? {} : {};
  // Du plus gros montant au plus petit (JP, 22 déc. 2026).
  const rows = budgetVsSpent(t.budget, spent).sort((a, b) => b.budgetCents - a.budgetCents);
  const totalBudget = rows.reduce((s, r) => s + r.budgetCents, 0);
  const totalSpent = rows.reduce((s, r) => s + r.spentCents, 0);
  const byId = new Map(list.map((s) => [s.id, s]));
  const leftTone = t.leftCents >= 0 ? "var(--adm-good)" : "var(--adm-bad)";
  const whyOut = (s: (typeof list)[number]) =>
    s.inputs.variantOf ? "Autre version d’un projet : pas comptée" : s.inputs.developing ? "En développement : compté à part" : s.inputs.decision?.status === "reporte" ? "Reporté : pas compté" : s.inputs.decision?.status === "annule" ? "Laissé tomber : pas compté" : null;
  const settingLines = t.lines.map((l) => ({ ...l, why: byId.get(l.id) ? whyOut(byId.get(l.id)!) : null }));

  return (
    <div className="admin-content">
      <div className="admin-section mda sp">
        <style>{CSS}</style>
        <header className="sp-head">
          <div>
            <p className="mda-eyebrow">Plan de saison · hypothèses des fiches projet · {fill.label}</p>
            <h1 className="mda-h1" style={{ color: leftTone }}>
              {season} : {dollars(t.leftCents)} dans l’entreprise
            </h1>
            <p className="mda-lead">
              {t.included} programme{t.included > 1 ? "s" : ""} compté{t.included > 1 ? "s" : ""}, {t.signups.toLocaleString("fr-CA")} inscriptions, {dollars(t.programProfitCents)} de bénéfice des programmes
              {t.jpSalaryCents ? `, moins ton salaire de ${dollars(t.jpSalaryCents)}` : ""}
              {t.otherChargesCents ? ` et ${dollars(t.otherChargesCents)} d’autres charges` : ""}.
              {t.fundingExpectedCents > 0 ? ` Si le financement demandé est confirmé : ${dollars(t.leftCents + t.fundingExpectedCents)}.` : ""}
            </p>
          </div>
          <a className="admin-btn-ghost sp-btn" href="#sp-settings">
            Mes réglages
          </a>
        </header>

        {labels.length > 1 ? (
          <nav className="sp-seasons" aria-label="Saisons">
            {labels.map((l) => (
              <Link key={l} href={`/admin/lancement/saisons?saison=${encodeURIComponent(l)}`} aria-current={l === season ? "page" : undefined}>
                {l}
              </Link>
            ))}
          </nav>
        ) : null}

        <div className="sp-kpis">
          <Kpi
            label="Revenus"
            value={dollars(t.revenueCents)}
            detail={
              t.grantCents
                ? `dont ${dollars(t.grantCents)} de financement confirmé${t.fundingExpectedCents ? `, ${dollars(t.fundingExpectedCents)} en attente` : ""}`
                : t.fundingExpectedCents
                  ? `+ ${dollars(t.fundingExpectedCents)} si le financement est confirmé`
                  : "inscriptions et frais"
            }
          />
          <Kpi label="Bénéfice des programmes" value={dollars(t.programProfitCents)} detail={t.margin === null ? "—" : `${marginLabel(t.margin)} de marge`} />
          <Kpi label="Ton salaire" value={dollars(t.jpSalaryCents)} detail={`au plus ${dollars(t.maxSalaryCents)} sans être dans le rouge`} />
          <Kpi
            label="Coût d’opportunité"
            value={dollars(t.opportunityCents)}
            detail={t.jpHours ? `${hours(t.jpHours)} à ${dollars(settings.jpHourValueCents)}/h · ${t.overOpportunityCents >= 0 ? `+${dollars(t.overOpportunityCents)} au-dessus` : `${dollars(t.overOpportunityCents)} en dessous`}` : "heures de JP non entrées"}
            tone={t.jpHours ? (t.overOpportunityCents >= 0 ? "good" : "bad") : undefined}
          />
        </div>

        <SeasonLaunchMoneyCard launch={launch} season={season} />
        {comeback ? <ComebackCard o={comeback} /> : null}
        <PromisedRevenueCard rows={promised} id="promis-projets" />

        <section className="mda-card-flush">
          <div className="mda-card-head">
            <div>
              <h2 className="mda-h2">Les hypothèses</h2>
              <p className="mda-sub" style={{ margin: 0 }}>Chaque projet tel que chiffré dans sa fiche, au remplissage de {fill.label}.</p>
            </div>
          </div>
          <div className="mda-scroll">
            <table className="mda-table" style={{ minWidth: 880 }}>
              <thead>
                <tr>
                  <th>Programme</th>
                  <th className="r">Prix</th>
                  <th className="r">Places</th>
                  <th className="r">Inscriptions</th>
                  <th className="r">Revenus</th>
                  <th className="r">Coûts</th>
                  <th className="r">Bénéfice</th>
                  <th className="r">Par heure de JP</th>
                  <th>Verdict</th>
                </tr>
              </thead>
              <tbody>
                {[...t.lines].sort((a, b) => Number(b.included) - Number(a.included) || b.revenueCents - a.revenueCents).map((l) => {
                  const s = byId.get(l.id)!;
                  const i = s.inputs;
                  const perHour = l.jpHours > 0 ? Math.round(l.profitCents / l.jpHours) : null;
                  return (
                    <tr key={l.id} style={l.included ? undefined : { opacity: 0.5 }}>
                      <td>
                        <Link href={`/admin/lancement/projet?scenario=${l.id}`} style={{ color: "var(--adm-text)", fontWeight: 500 }}>
                          {l.name}
                        </Link>
                        <span className="mda-muted" style={{ display: "block", fontSize: "0.75rem" }}>
                          {l.included ? "" : `${whyOut(s) ?? "Pas compté"} · `}
                          {i.format === "camp" ? `Camp : ${i.weeks} sem. × ${i.perWeek} places` : `${i.sessions} séances de ${hours(i.hoursPerSession)}`}
                          {s.results.grantCents ? ` · financement ${dollars(s.results.grantCents)}` : ""}
                          {s.results.fundingExpectedCents ? ` · ${dollars(s.results.fundingExpectedCents)} si confirmé` : ""}
                          {s.results.installmentExtraCents ? ` · frais de versements` : ""}
                        </span>
                      </td>
                      <td className="r">
                        {dollars(i.priceCents)}
                        {i.format === "camp" ? "/sem." : ""}
                      </td>
                      <td className="r">{l.capacity}</td>
                      <td className="r">{l.count}</td>
                      <td className="r">{dollars(l.revenueCents)}</td>
                      <td className="r">{dollars(l.costCents)}</td>
                      <td className="r" style={{ fontWeight: 600, color: l.profitCents >= 0 ? "var(--adm-good)" : "var(--adm-bad)" }}>{dollars(l.profitCents)}</td>
                      <td className="r" style={{ color: perHour !== null && perHour < settings.jpHourValueCents ? "var(--adm-bad)" : undefined }}>
                        {perHour === null ? "—" : `${dollars(perHour)}/h`}
                      </td>
                      <td>
                        <Pill tone={VERDICT_TONE[s.results.verdict]}>{VERDICT_LABEL[s.results.verdict]}</Pill>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <div className="sp-grid">
          <section className="mda-card-flush">
            <div className="mda-card-head">
              <div>
                <h2 className="mda-h2">Le budget de la saison</h2>
                <p className="mda-sub" style={{ margin: 0 }}>
                  L’enveloppe pour réussir la saison : on avance avec, et on la réduit sur le moment quand c’est possible.
                  {linked ? ` Dépensé : dépenses de « ${linked.label} » entrées dans Revenus.` : " Lie une saison comptable dans tes réglages (plus bas) pour voir le dépensé."}
                </p>
              </div>
            </div>
            <div className="mda-scroll">
              <table className="mda-table" style={{ minWidth: 560 }}>
                <thead>
                  <tr>
                    <th>Poste</th>
                    <th className="r">Budget</th>
                    {linked ? <th className="r">Dépensé</th> : null}
                    {linked ? <th className="r">Reste</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.category}>
                      <td>
                        {r.category}
                        <span className="mda-muted" style={{ display: "block", fontSize: "0.75rem" }}>{r.labels.join(", ") || "Pas prévu au budget"}</span>
                        {linked && r.budgetCents > 0 ? (
                          <span className="sp-bar" aria-hidden="true">
                            <span style={{ width: `${Math.min(100, (r.used ?? 0) * 100)}%`, background: r.leftCents < 0 ? "var(--adm-bad)" : "var(--adm-accent)" }} />
                          </span>
                        ) : null}
                      </td>
                      <td className="r">{dollars(r.budgetCents)}</td>
                      {linked ? <td className="r">{dollars(r.spentCents)}</td> : null}
                      {linked ? (
                        <td className="r" style={{ fontWeight: 600, color: r.leftCents < 0 ? "var(--adm-bad)" : "var(--adm-text)" }}>
                          {r.leftCents < 0 ? `dépasse de ${dollars(-r.leftCents)}` : dollars(r.leftCents)}
                        </td>
                      ) : null}
                    </tr>
                  ))}
                  <tr data-now="true">
                    <td style={{ fontWeight: 600 }}>Total</td>
                    <td className="r" style={{ fontWeight: 600 }}>{dollars(totalBudget)}</td>
                    {linked ? <td className="r" style={{ fontWeight: 600 }}>{dollars(totalSpent)}</td> : null}
                    {linked ? <td className="r" style={{ fontWeight: 600 }}>{dollars(totalBudget - totalSpent)}</td> : null}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="mda-card sp-sum" aria-label="Ce qui reste">
            <p className="mda-label" style={{ marginTop: 0 }}>Reste dans l’entreprise (avant impôts)</p>
            <p className="mda-num-xl" style={{ color: leftTone, margin: "4px 0 16px" }}>{dollars(t.leftCents)}</p>
            <dl className="sp-wf">
              <div>
                <dt>Revenus</dt>
                <dd>{dollars(t.revenueCents)}</dd>
              </div>
              <div>
                <dt>Coûts des programmes</dt>
                <dd>−{dollars(t.costCents)}</dd>
              </div>
              <div data-total="">
                <dt>Bénéfice des programmes</dt>
                <dd>{dollars(t.programProfitCents)}</dd>
              </div>
              <div>
                <dt>Ton salaire</dt>
                <dd>−{dollars(t.jpSalaryCents)}</dd>
              </div>
              <div>
                <dt>Autres charges</dt>
                <dd>−{dollars(t.otherChargesCents)}</dd>
              </div>
              <div data-total="">
                <dt>Reste dans l’entreprise</dt>
                <dd style={{ color: leftTone }}>{dollars(t.leftCents)}</dd>
              </div>
            </dl>
          </section>
        </div>

        <SeasonPlanSettings key={season} season={season} initial={allSettings[season] ?? null} lines={settingLines} accountingSeasons={accounting.map((a) => ({ id: a.id, label: a.label }))} />
      </div>
    </div>
  );
}

function Kpi({ label, value, detail, tone }: { label: string; value: string; detail: string; tone?: "good" | "bad" }) {
  return (
    <div className="sp-kpi">
      <p className="mda-label" style={{ marginTop: 0 }}>{label}</p>
      <p className="mda-num" style={{ margin: "4px 0", color: tone ? `var(--adm-${tone})` : undefined }}>{value}</p>
      <p className="mda-sub" style={{ margin: 0 }}>{detail}</p>
    </div>
  );
}

const CSS = `
.admin-shell .sp { display: flex; flex-direction: column; gap: 24px; }
.admin-shell .sp-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; }
.admin-shell .sp-btn { display: inline-flex; align-items: center; min-height: 44px; padding: 0 16px; }
.admin-shell .sp-seasons { display: flex; flex-wrap: wrap; gap: 8px; }
.admin-shell .sp-seasons a { min-height: 36px; display: inline-flex; align-items: center; padding: 0 14px; border-radius: 999px; border: 1px solid var(--adm-border); color: var(--adm-text-2); font-size: 0.85rem; text-decoration: none; }
.admin-shell .sp-seasons a[aria-current="page"] { background: var(--adm-accent-soft); border-color: transparent; color: var(--adm-text); font-weight: 600; }
.admin-shell .sp-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.admin-shell .sp-kpi { padding: 16px; border-radius: var(--adm-radius); background: var(--adm-surface); border: 1px solid var(--adm-line); min-width: 0; }
.admin-shell .sp-kpi .mda-num { font-size: 1.4rem; font-variant-numeric: tabular-nums; }
.admin-shell .sp-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 340px); gap: 24px; align-items: start; }
.admin-shell .sp-wf { margin: 0; display: flex; flex-direction: column; }
.admin-shell .sp-wf > div { display: flex; justify-content: space-between; gap: 12px; padding: 8px 0; border-top: 1px solid var(--adm-line); font-size: 0.85rem; color: var(--adm-text-2); }
.admin-shell .sp-wf > div:first-child { border-top: 0; }
.admin-shell .sp-wf > div[data-total] { font-weight: 600; color: var(--adm-text); }
.admin-shell .sp-wf dt, .admin-shell .sp-wf dd { margin: 0; }
.admin-shell .sp-wf dd { font-variant-numeric: tabular-nums; white-space: nowrap; }
.admin-shell .sp .mda-table td.r, .admin-shell .sp .mda-table th { white-space: nowrap; font-variant-numeric: tabular-nums; }
.admin-shell .sp-bar { display: block; height: 6px; margin-top: 6px; max-width: 220px; border-radius: 999px; background: var(--adm-surface-3); overflow: hidden; }
.admin-shell .sp-bar span { display: block; height: 100%; border-radius: 999px; }
@media (max-width: 960px) {
  .admin-shell .sp-kpis { grid-template-columns: 1fr 1fr; }
  .admin-shell .sp-grid { grid-template-columns: minmax(0, 1fr); }
}
`;

/** Qui revient la saison prochaine : la réponse des familles à « Comptez-vous la réinscrire ? » dans le sondage qui
 *  ouvre le bulletin (JP, 8 déc. 2026). Les « Oui » sont des joueuses confirmées : elles valident un programme avant
 *  même de le lancer et donnent le chiffre d'affaires déjà promis. */
function ComebackCard({ o }: { o: ReturnOverview }) {
  const t = o.totals;
  const total = t.oui + t.peutEtre + t.non + t.sansReponse;
  return (
    <section className="mda-card-flush" id="reinscriptions">
      <div className="mda-card-head">
        <div>
          <h2 className="mda-h2">Qui revient la saison prochaine</h2>
          <p className="mda-muted" style={{ margin: "2px 0 0" }}>
            Réponse des familles à « Comptez-vous la réinscrire ? », posée dans le sondage qui ouvre le bulletin (toutes les familles y répondent). Prix de cette saison.{" "}
            Chaque fille dans sa plage d&apos;été, les tournois, le voyage et le parrainage : <Link href="/admin/lancement/interet#demande">Clientes déjà là, projet par projet</Link>.
          </p>
        </div>
      </div>
      <div className="sp-kpis" style={{ padding: "0 20px 12px" }}>
        <Kpi label={RETURN_LABEL.oui} value={String(t.oui)} detail={`${dollars(t.promisedCents)} déjà promis`} tone={t.oui ? "good" : undefined} />
        <Kpi label={RETURN_LABEL["peut-etre"]} value={String(t.peutEtre)} detail={`probable : ${dollars(t.likelyCents)}`} />
        <Kpi label={RETURN_LABEL.non} value={String(t.non)} detail="à appeler pour comprendre" tone={t.non ? "bad" : undefined} />
        <Kpi label={RETURN_LABEL["sans-reponse"]} value={`${t.sansReponse} sur ${total}`} detail="répondent en ouvrant le bulletin" />
      </div>
      {t.oui + t.peutEtre + t.non ? (
        <table className="admin-table">
          <thead>
            <tr>
              <th>Programme de cette saison</th>
              <th style={{ textAlign: "right" }}>Confirmées</th>
              <th style={{ textAlign: "right" }}>Peut-être</th>
              <th style={{ textAlign: "right" }}>Non</th>
              <th style={{ textAlign: "right" }}>Sans réponse</th>
              <th style={{ textAlign: "right" }}>Déjà promis</th>
            </tr>
          </thead>
          <tbody>
            {o.programs.map((p) => (
              <tr key={p.program}>
                <td>{p.program}</td>
                <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{p.oui}</td>
                <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{p.peutEtre}</td>
                <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{p.non}</td>
                <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", color: "var(--adm-text-3)" }}>{p.sansReponse}</td>
                <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{dollars(p.promisedCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mda-muted" style={{ padding: "0 20px 16px", margin: 0 }}>
          Les réponses arrivent quand les familles ouvrent le bulletin de mi-saison (15 décembre).
        </p>
      )}
    </section>
  );
}

