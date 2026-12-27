"use client";

import Link from "next/link";
import { ArrowUpRight, CheckCircle2, ExternalLink, MapPin, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";

import {
  CAMP_GRANT,
  CHRISTMAS_BOXES,
  computeProgram,
  computeSector,
  computeTotals,
  fmtCAD,
  fmtPct,
  SCOPE_ORDER,
  SECTOR_MODELS,
  type CaptureKey,
  type FillKey,
  type FormatKey,
  type ProgramDef,
  type RadiusKey,
  type RefKey,
  type ScopeKey,
  type SectorKey,
} from "@/lib/plan-maitre-ete-2027";

import "./plan-maitre-ete-2027.css";

export interface TerrainSyncRow {
  program: string;
  rateLabel: string;
  budgetLabel: string;
  strategy: string;
  statusLabel?: string;
  statusTone?: "good" | "warn" | "neutral";
}

export interface ExtraScenarioSummary {
  id: string;
  name: string;
  price: number;
  capacity: number;
  margin70: number | null;
  months: number;
  jpLed: boolean;
}

interface Props {
  programs: ProgramDef[];
  extraScenarios: ExtraScenarioSummary[];
  syncedCount: number;
  /** Charges connues de la saison, sans les pourcentages ; null = pas lu. */
  fixedOverhead: number | null;
  /** Part des ventes rendue aux familles (0,054 = 5,4 %). */
  salesShare: number;
  /** Ce que la dernière saison laisse à payer ; null = pas lu. */
  pastCatchUp: number | null;
  /** Charges encore sans montant dans le lancement. */
  missingCharges: string[];
  /** Valeur à vie moyenne, par enfant et par famille ; null = pas lue. */
  lifetime: { child: number; family: number } | null;
  terrainRows: TerrainSyncRow[];
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="pm-control">
      <span className="pm-control-label">{label}</span>
      <div className="pm-seg" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function PlanMaitreEte2027({
  programs,
  extraScenarios,
  syncedCount,
  fixedOverhead: overheadRead,
  salesShare,
  pastCatchUp: catchUpRead,
  missingCharges,
  lifetime,
  terrainRows,
}: Props) {
  const pastCatchUp = catchUpRead ?? 0;
  const [format, setFormat] = useState<FormatKey>("18x1.25");
  const [fillKey, setFillKey] = useState<FillKey>("85");
  const [refKey, setRefKey] = useState<RefKey>("30");
  const [scope, setScope] = useState<ScopeKey>("all");
  const [withGrant, setWithGrant] = useState<boolean>(false);
  const [pauseXmas, setPauseXmas] = useState<boolean>(true);

  const [sectorKey, setSectorKey] = useState<SectorKey>("terrebonne");
  const [radiusKey, setRadiusKey] = useState<RadiusKey>("20");
  const [captureKey, setCaptureKey] = useState<CaptureKey>("3.5");

  const fillPct = Number(fillKey) / 100;
  const refNewPct = Number(refKey) / 100;

  const activeRows = useMemo(() => {
    const maxIdx = SCOPE_ORDER.indexOf(scope);
    return programs
      .filter((p) => SCOPE_ORDER.indexOf(p.group) <= maxIdx)
      .map((p) => computeProgram(p, format, fillPct, refNewPct, withGrant));
  }, [programs, format, fillPct, refNewPct, scope, withGrant]);

  const fixedOverhead = (overheadRead ?? 0) + activeRows.reduce((n, x) => n + x.netRev, 0) * salesShare;

  const totals = useMemo(
    () => computeTotals(activeRows, pauseXmas, withGrant, fixedOverhead, pastCatchUp),
    [activeRows, pauseXmas, withGrant, fixedOverhead, pastCatchUp]
  );

  const sortedProfitBars = useMemo(() => {
    const list = [...activeRows].sort((a, b) => b.profit - a.profit);
    const max = Math.max(1, ...list.map((r) => Math.abs(r.profit)));
    return list.map((r) => ({
      id: r.def.id,
      label: r.def.shortName,
      value: Math.round(r.profit),
      display: fmtCAD(r.profit),
      pctWidth: Math.min(100, Math.round((Math.abs(r.profit) / max) * 100)),
      meta: `${r.players}/${r.def.cap} pl · marge ${fmtPct(r.margin)}`,
      bad: r.profit < 0,
    }));
  }, [activeRows]);

  const marginCols = useMemo(() => {
    const maxScale = Math.max(85, ...activeRows.map((r) => Math.ceil(r.margin * 100) + 5));
    return {
      maxScale,
      refBottomPct: Math.min(95, (50 / maxScale) * 100),
      items: activeRows.map((r) => {
        const pct = Math.max(0, r.margin * 100);
        return {
          id: r.def.id,
          label: r.def.shortName,
          pct,
          display: fmtPct(r.margin),
          heightPct: Math.min(100, (pct / maxScale) * 100),
          tone: r.margin >= 0.5 ? "good" : r.margin >= 0.4 ? "warn" : "bad",
        };
      }),
    };
  }, [activeRows]);

  const budgetBars = useMemo(() => {
    const items = [
      { label: "Éducateurs (+16 % DAS)", value: Math.round(totals.coachCost), meta: "Plancher 25 $/h" },
      { label: "Rattrapage saison passée", value: pastCatchUp, meta: "Dettes gyms & paies" },
      { label: "Terrains (été)", value: Math.round(totals.fieldCost), meta: "25–50 $/h budgété" },
      { label: "Frais fixes entreprise", value: fixedOverhead, meta: "Assur., comptable, remb." },
      { label: "Kits & matériel", value: Math.round(totals.kitCost), meta: "Boîte Fuzhou + chandail" },
      { label: "Marketing, assur. & Roses", value: Math.round(totals.mktAndOther), meta: "Acquisition & partenaires" },
      { label: "Frais Stripe (2,9 %+0,30$)", value: Math.round(totals.stripeCost), meta: "Traitement cartes" },
    ];
    if (totals.xmas > 0) {
      items.push({ label: "Boîtes de Noël", value: totals.xmas, meta: "100 × 100 $" });
    }
    const sorted = items.sort((a, b) => b.value - a.value);
    const max = Math.max(1, ...sorted.map((i) => i.value));
    return sorted.map((i, idx) => ({
      ...i,
      display: fmtCAD(i.value),
      pctWidth: Math.min(100, Math.round((i.value / max) * 100)),
      metaText: `${i.meta} · ${totals.netRev > 0 ? fmtPct(i.value / totals.netRev) : "0 %"} du CA`,
      emphasis: idx === 0,
    }));
  }, [totals, fixedOverhead, pastCatchUp]);

  const rosemereCompare = useMemo(() => {
    const rose = programs.find((p) => p.id === "rosemere") ?? programs[0];
    return [
      computeProgram(rose, format, 0.7, 0, false),
      computeProgram(rose, format, 0.85, 0.3, false),
      computeProgram(rose, format, 1.0, 0.5, false),
    ];
  }, [programs, format]);

  const sectorCalc = useMemo(
    () => computeSector(sectorKey, radiusKey, captureKey),
    [sectorKey, radiusKey, captureKey]
  );

  const sectorPriorityRows = useMemo(() => {
    return (Object.keys(SECTOR_MODELS) as SectorKey[])
      .map((k) => {
        const c = computeSector(k, radiusKey, captureKey);
        return {
          id: k,
          label: c.model.label,
          rate: c.model.fieldRateLabel,
          clubs: c.activeRings.length,
          pool: c.totalGirls,
          recruits: c.expectedPlayers,
          capacity: c.blocksSupported,
        };
      })
      .sort((a, b) => b.recruits - a.recruits);
  }, [radiusKey, captureKey]);

  return (
    <div className="pm">
      <header className="pm-head">
        <div>
          <h1 className="mda-h1" style={{ margin: 0 }}>
            Plan maître Été 2027 — New Valkyria
          </h1>
          <p className="mda-lead" style={{ margin: "6px 0 0" }}>
            Tous les chiffres concordent avec tes fiches enregistrées dans le simulateur : ratio 1:8 (1:10 Élite), +16 % DAS, Stripe 2,9 % + 0,30 $, kits sans double comptage et marge cible ≥ 50 %.
          </p>
        </div>
        <div className="pm-head-actions">
          <span className="mda-pill" data-tone={syncedCount > 0 ? "good" : "neutral"}>
            <CheckCircle2 size={14} aria-hidden style={{ marginRight: 4 }} />
            {syncedCount > 0
              ? `${syncedCount} fiche${syncedCount > 1 ? "s" : ""} synchronisée${syncedCount > 1 ? "s" : ""} depuis /admin/lancement`
              : "Modèle de référence Été 2027"}
          </span>
          <Link href="/admin/lancement/simulation" className="admin-btn-primary">
            <SlidersHorizontal size={15} aria-hidden />
            Ouvrir le simulateur
          </Link>
          <Link href="/admin/lancement/terrains" className="admin-btn-ghost">
            <MapPin size={15} aria-hidden />
            Contrats de terrain
          </Link>
        </div>
      </header>

      {overheadRead === null || catchUpRead === null ? (
        <div className="pm-callout" data-tone="warn" role="alert">
          <strong>Résultat incomplet</strong>
          <p>Les charges ou le rattrapage de la dernière saison n&apos;ont pas pu être lus : le montant disponible pour ton salaire est trop haut. Recharge la page.</p>
        </div>
      ) : null}

      <nav className="pm-toc" aria-label="Sections du plan maître">
        <a href="#synthese">1. Synthèse &amp; simulateur</a>
        <a href="#programmes">2. Programmes ({activeRows.length})</a>
        <a href="#budgets">3. Budgets par poste</a>
        <a href="#hormozi">4. Offre 25 % + 25 %</a>
        <a href="#marche">5. Marché potentiel</a>
        <a href="#terrains">6. Terrains &amp; réservations</a>
        <a href="#bilan">7. Bénéfice &amp; plan d&apos;action</a>
      </nav>

      {/* SECTION 1 */}
      <section id="synthese" className="mda-card pm-section">
        <div className="pm-section-head">
          <h2 className="mda-h2">1. Simulateur &amp; synthèse financière Été 2027</h2>
          <p className="pm-caption">
            Ajuste le format, le remplissage, la part de parrainages 25 % + 25 % et le périmètre pour voir l&apos;impact en direct sur ta marge et le cash disponible pour ton salaire.
          </p>
        </div>

        <div className="pm-controls">
          <Segmented
            label="Format saison (Élite garde 1h25)"
            value={format}
            onChange={setFormat}
            options={[
              { value: "18x1.25", label: "18 × 1h15" },
              { value: "16x1.25", label: "16 × 1h15" },
            ]}
          />
          <Segmented
            label="Remplissage"
            value={fillKey}
            onChange={setFillKey}
            options={[
              { value: "70", label: "70 %" },
              { value: "85", label: "85 %" },
              { value: "100", label: "100 %" },
            ]}
          />
          <Segmented
            label="Part parrainages 25 % + 25 %"
            value={refKey}
            onChange={setRefKey}
            options={[
              { value: "20", label: "20 %" },
              { value: "30", label: "30 %" },
              { value: "40", label: "40 %" },
              { value: "50", label: "50 %" },
            ]}
          />
          <Segmented
            label="Périmètre activé"
            value={scope}
            onChange={setScope}
            options={[
              { value: "core", label: "Core" },
              { value: "clinics", label: "+ Cliniques" },
              { value: "expansion", label: "+ LSL & MTL" },
              { value: "all", label: "Complet + Camp" },
            ]}
          />
        </div>

        <div className="pm-toggles">
          <label className="pm-toggle">
            <input
              type="checkbox"
              checked={pauseXmas}
              onChange={(e) => setPauseXmas(e.target.checked)}
            />
            <span>Mettre en pause les boîtes de Noël ({fmtCAD(CHRISTMAS_BOXES)})</span>
          </label>
          <label className="pm-toggle">
            <input
              type="checkbox"
              checked={withGrant}
              onChange={(e) => setWithGrant(e.target.checked)}
            />
            <span>Subvention Camp de jour de {fmtCAD(CAMP_GRANT)} confirmée par écrit</span>
          </label>
        </div>

        <div className="pm-kpis">
          <div className="pm-kpi">
            <span className="pm-kpi-label">Revenus nets encaissés</span>
            <span className="pm-kpi-val">{fmtCAD(totals.netRev)}</span>
            <span className="pm-kpi-sub">
              {totals.players} inscriptions / {totals.cap} places · rabais {fmtCAD(totals.discounts)}
            </span>
          </div>
          <div className="pm-kpi">
            <span className="pm-kpi-label">Contribution des programmes</span>
            <span className="pm-kpi-val" data-tone={totals.contribution > 0 ? "good" : "bad"}>
              {fmtCAD(totals.contribution)}
            </span>
            <span className="pm-kpi-sub">
              Après terrains, éducateurs (+16 % DAS), kits et Stripe
            </span>
          </div>
          <div className="pm-kpi">
            <span className="pm-kpi-label">Marge réelle pondérée</span>
            <span
              className="pm-kpi-val"
              data-tone={totals.margin >= 0.5 ? "good" : totals.margin >= 0.45 ? "warn" : "bad"}
            >
              {fmtPct(totals.margin)}
            </span>
            <span className="pm-kpi-sub">
              {totals.margin >= 0.5 ? "Cible ≥ 50 % respectée" : "Sous la cible de 50 %"}
            </span>
          </div>
          <div className="pm-kpi">
            <span className="pm-kpi-label">Disponible pour salaire JP</span>
            <span
              className="pm-kpi-val"
              data-tone={
                totals.availableForSalary >= 40000
                  ? "good"
                  : totals.availableForSalary > 0
                    ? "warn"
                    : "bad"
              }
            >
              {fmtCAD(totals.availableForSalary)}
            </span>
            <span className="pm-kpi-sub">
              Après frais fixes et remboursements ({fmtCAD(fixedOverhead)}) + rattrapage ({fmtCAD(pastCatchUp)})
              {totals.xmas > 0 ? ` + Noël (${fmtCAD(totals.xmas)})` : ""}
            </span>
          </div>
        </div>

        <div className="pm-grid-2">
          <div className="pm-chart-card">
            <div>
              <h3 className="pm-chart-title">Profit net par programme</h3>
              <p className="pm-chart-sub">Contribution après coûts directs (+16 % DAS, Stripe, kits)</p>
            </div>
            <div className="pm-bars">
              {sortedProfitBars.map((b, i) => (
                <div key={b.id} className="pm-bar-row">
                  <div className="pm-bar-top">
                    <span className="pm-bar-name">{b.label}</span>
                    <span className="pm-bar-val">{b.display}</span>
                  </div>
                  <div className="pm-bar-track">
                    <div
                      className="pm-bar-fill"
                      data-emphasis={i === 0 ? "true" : undefined}
                      data-tone={b.bad ? "bad" : undefined}
                      style={{ width: `${b.pctWidth}%` }}
                    />
                  </div>
                  <span className="pm-bar-meta">{b.meta}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pm-chart-card">
            <div>
              <h3 className="pm-chart-title">Marge réelle (%) par programme</h3>
              <p className="pm-chart-sub">Ligne pointillée = plancher de 50 % exigé par le CFO</p>
            </div>
            <div className="pm-cols-wrap">
              <div className="pm-cols">
                <div
                  className="pm-cols-ref"
                  style={{ bottom: `calc(26px + (100% - 52px) * ${marginCols.refBottomPct / 100})` }}
                  aria-hidden
                >
                  <span>Cible 50 %</span>
                </div>
                {marginCols.items.map((c) => (
                  <div key={c.id} className="pm-col">
                    <span className="pm-col-val">{c.display}</span>
                    <div className="pm-col-bar-wrap">
                      <div
                        className="pm-col-bar"
                        data-tone={c.tone}
                        style={{ height: `${Math.max(4, c.heightPct)}%` }}
                      />
                    </div>
                    <span className="pm-col-lbl" title={c.label}>
                      {c.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2 */}
      <section id="programmes" className="mda-card pm-section">
        <div className="pm-section-head">
          <h2 className="mda-h2">2. Les programmes — chiffres réels synchronisés avec /admin/lancement</h2>
          <p className="pm-caption">
            Chaque modification dans le simulateur se répercute ici automatiquement. Clique sur un programme synchronisé pour ouvrir sa fiche.
          </p>
        </div>

        <div className="pm-table-wrap">
          <table className="pm-table">
            <thead>
              <tr>
                <th>Programme</th>
                <th>Format &amp; blocs</th>
                <th>Éducateurs &amp; ratio</th>
                <th className="num">Prix / Kit</th>
                <th className="num">Places</th>
                <th className="num">Revenu net</th>
                <th className="num">Coûts (+16 % DAS)</th>
                <th className="num">Profit net</th>
                <th className="num">Marge</th>
              </tr>
            </thead>
            <tbody>
              {activeRows.map((r) => (
                <tr key={r.def.id}>
                  <td>
                    {r.def.scenarioId ? (
                      <Link
                        href={`/admin/lancement/simulation?scenario=${encodeURIComponent(r.def.scenarioId)}`}
                        className="pm-prog-link"
                      >
                        {r.def.name}
                        <ArrowUpRight size={13} aria-hidden />
                      </Link>
                    ) : (
                      <strong>{r.def.name}</strong>
                    )}
                    <span className="pm-sub">{r.def.lancementNote}</span>
                  </td>
                  <td>
                    <strong>{r.sessionsLabel}</strong>
                    <span className="pm-sub">{r.def.formatNote}</span>
                  </td>
                  <td>{r.def.coachesLabel}</td>
                  <td className="num">
                    {fmtCAD(r.def.price)}
                    <span className="pm-sub">Kit {fmtCAD(r.def.kit)}</span>
                  </td>
                  <td className="num">
                    {r.players} / {r.def.cap}
                  </td>
                  <td className="num">{fmtCAD(r.netRev)}</td>
                  <td className="num">{fmtCAD(r.totalCost)}</td>
                  <td className="num">
                    <span className={r.profit >= 0 ? "pm-tone-good" : "pm-tone-bad"}>
                      {fmtCAD(r.profit)}
                    </span>
                  </td>
                  <td className="num">
                    <span
                      className="mda-pill"
                      data-tone={r.margin >= 0.5 ? "good" : r.margin >= 0.4 ? "warn" : "bad"}
                    >
                      {fmtPct(r.margin)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={4}>Total ({activeRows.length} programmes activés)</td>
                <td className="num">
                  {totals.players} / {totals.cap}
                </td>
                <td className="num">{fmtCAD(totals.netRev)}</td>
                <td className="num">{fmtCAD(totals.totalCost)}</td>
                <td className="num">{fmtCAD(totals.contribution)}</td>
                <td className="num">{fmtPct(totals.margin)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        {extraScenarios.length > 0 ? (
          <div className="pm-callout">
            <strong>Autres fiches Été 2027 actives dans ton simulateur ({extraScenarios.length})</strong>
            <p>
              {extraScenarios.map((ex, idx) => (
                <span key={ex.id}>
                  {idx > 0 ? " · " : ""}
                  <Link
                    href={`/admin/lancement/simulation?scenario=${encodeURIComponent(ex.id)}`}
                    className="pm-prog-link"
                  >
                    {ex.name}
                  </Link>{" "}
                  ({fmtCAD(ex.price)}
                  {ex.months > 0 ? ` / ${ex.months} mois` : ""}, {ex.capacity} pl
                  {ex.jpLed ? ", donné par JP" : ""}
                  {ex.margin70 !== null ? `, marge 70 % : ${fmtPct(ex.margin70)}` : ""})
                </span>
              ))}
            </p>
          </div>
        ) : null}

        <div className="pm-callout">
          <strong>Les 3 ajustements au plus fort levier sur la marge</strong>
          <p>
            1) <strong>Camp de jour 3 h/j (9h–12h) à 249 $</strong> au lieu de 10 h/j à 250 $ : fait passer la marge réelle de 5,2 % à plus de 50 % même sans subvention (garde PM en option payante). 2) <strong>Clinique du vendredi 8 × 1h15 à 279 $</strong> (229 $ membre) au lieu de 8 × 2h à 249 $ : redresse la marge de 32,5 % à ≥ 50 %. 3) <strong>Boîte postale simple Fuzhou Shuanglin</strong> + uniforme neuf réservé aux nouvelles : +6 801 $ sauvés sur les boîtes et +5 229 $ sur les kits.
          </p>
        </div>
      </section>

      {/* SECTION 3 */}
      <section id="budgets" className="mda-card pm-section">
        <div className="pm-section-head">
          <h2 className="mda-h2">3. Tous les budgets détaillés par poste</h2>
          <p className="pm-caption">
            Où va chaque dollar encaissé : paie éducateurs (+16 % DAS), terrains, kits, marketing, Stripe, frais fixes et rattrapage.
          </p>
        </div>

        <div className="pm-grid-2">
          <div className="pm-chart-card">
            <h3 className="pm-chart-title">Répartition visuelle des sorties</h3>
            <div className="pm-bars">
              {budgetBars.map((b) => (
                <div key={b.label} className="pm-bar-row">
                  <div className="pm-bar-top">
                    <span className="pm-bar-name">{b.label}</span>
                    <span className="pm-bar-val">{b.display}</span>
                  </div>
                  <div className="pm-bar-track">
                    <div
                      className="pm-bar-fill"
                      data-emphasis={b.emphasis ? "true" : undefined}
                      style={{ width: `${b.pctWidth}%` }}
                    />
                  </div>
                  <span className="pm-bar-meta">{b.metaText}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pm-table-wrap">
            <table className="pm-table">
              <thead>
                <tr>
                  <th>Poste budgétaire</th>
                  <th className="num">Montant</th>
                  <th className="num">% du revenu net</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Paie éducateurs (+16 % charges)</td>
                  <td className="num">{fmtCAD(totals.coachCost)}</td>
                  <td className="num">{fmtPct(totals.netRev > 0 ? totals.coachCost / totals.netRev : 0)}</td>
                </tr>
                <tr>
                  <td>Location terrains d&apos;été</td>
                  <td className="num">{fmtCAD(totals.fieldCost)}</td>
                  <td className="num">{fmtPct(totals.netRev > 0 ? totals.fieldCost / totals.netRev : 0)}</td>
                </tr>
                <tr>
                  <td>Kits, chandails &amp; boîtes (Fuzhou)</td>
                  <td className="num">{fmtCAD(totals.kitCost)}</td>
                  <td className="num">{fmtPct(totals.netRev > 0 ? totals.kitCost / totals.netRev : 0)}</td>
                </tr>
                <tr>
                  <td>Marketing, assurances &amp; budget Roses</td>
                  <td className="num">{fmtCAD(totals.mktAndOther)}</td>
                  <td className="num">{fmtPct(totals.netRev > 0 ? totals.mktAndOther / totals.netRev : 0)}</td>
                </tr>
                <tr>
                  <td>Frais de carte Stripe (2,9 % + 0,30 $)</td>
                  <td className="num">{fmtCAD(totals.stripeCost)}</td>
                  <td className="num">{fmtPct(totals.netRev > 0 ? totals.stripeCost / totals.netRev : 0)}</td>
                </tr>
                <tr>
                  <td>Frais fixes et remboursements aux familles</td>
                  <td className="num">{fmtCAD(fixedOverhead)}</td>
                  <td className="num">{fmtPct(totals.netRev > 0 ? fixedOverhead / totals.netRev : 0)}</td>
                </tr>
                <tr>
                  <td>Rattrapage dettes saison passée</td>
                  <td className="num">{fmtCAD(pastCatchUp)}</td>
                  <td className="num">{fmtPct(totals.netRev > 0 ? pastCatchUp / totals.netRev : 0)}</td>
                </tr>
                <tr>
                  <td>Boîtes de Noël (100 × 100 $)</td>
                  <td className="num">{totals.xmas > 0 ? fmtCAD(totals.xmas) : "0 $ (en pause)"}</td>
                  <td className="num">{fmtPct(totals.netRev > 0 ? totals.xmas / totals.netRev : 0)}</td>
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <td>Bénéfice net disponible (salaire JP + réserve)</td>
                  <td className="num">
                    <span className={totals.availableForSalary > 0 ? "pm-tone-good" : "pm-tone-bad"}>
                      {fmtCAD(totals.availableForSalary)}
                    </span>
                  </td>
                  <td className="num">
                    <span className={totals.availableForSalary > 0 ? "pm-tone-good" : "pm-tone-bad"}>
                      {fmtPct(totals.netRev > 0 ? totals.availableForSalary / totals.netRev : 0)}
                    </span>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </section>

      {/* SECTION 4 */}
      <section id="hormozi" className="mda-card pm-section">
        <div className="pm-section-head">
          <h2 className="mda-h2">4. Mécanique 25 % + 25 % &amp; Offre Grand Slam (Alex Hormozi)</h2>
          <p className="pm-caption">
            Une fois le bloc ouvert, une joueuse additionnelle ne coûte que ~65 $ en frais variables (kit 45 $ + Stripe 20 $). Même avec 337,50 $ de rabais combiné par duo, chaque nouvelle recrue génère +272 $ de profit net immédiat dès l&apos;été 1.{lifetime ? ` Valeur à vie mesurée : ${fmtCAD(lifetime.child)} par enfant, ${fmtCAD(lifetime.family)} par famille.` : ""}
          </p>
        </div>

        <div className="pm-table-wrap">
          <table className="pm-table">
            <thead>
              <tr>
                <th>Scénario sur Rosemère ({rosemereCompare[0].def.cap} places)</th>
                <th className="num">Filles inscrites</th>
                <th className="num">Revenu net</th>
                <th className="num">Coûts totaux</th>
                <th className="num">Profit net</th>
                <th className="num">Marge réelle</th>
              </tr>
            </thead>
            <tbody>
              {[
                { label: "70 % plein prix (0 rabais)", row: rosemereCompare[0] },
                { label: "85 % avec 30 % d'amies référées (60 % ont −25 %)", row: rosemereCompare[1] },
                { label: "100 % en duo (100 % paient 506,25 $)", row: rosemereCompare[2] },
              ].map((sc) => (
                <tr key={sc.label}>
                  <td><strong>{sc.label}</strong></td>
                  <td className="num">{sc.row.players} / {sc.row.def.cap}</td>
                  <td className="num">{fmtCAD(sc.row.netRev)}</td>
                  <td className="num">{fmtCAD(sc.row.totalCost)}</td>
                  <td className="num">
                    <span className="pm-tone-good">{fmtCAD(sc.row.profit)}</span>
                  </td>
                  <td className="num">
                    <span className="mda-pill" data-tone={sc.row.margin >= 0.5 ? "good" : "warn"}>
                      {fmtPct(sc.row.margin)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="pm-grid-2">
          <div className="pm-list-card">
            <h3>3 garde-fous du 25 % + 25 %</h3>
            <ul>
              <li>Valide uniquement pour une <strong>nouvelle joueuse</strong> (jamais inscrite) — jamais deux anciennes entre elles.</li>
              <li><strong>Hors Académie Élite</strong> (ou plafonné à 20 % des places en Élite).</li>
              <li>Max <strong>1 rabais de 25 %</strong> sur la facture d&apos;été par famille : toute 2e ou 3e amie référée donne un crédit sur la Clinique du vendredi ou l&apos;Hiver 2027-2028.</li>
            </ul>
          </div>
          <div className="pm-list-card">
            <h3>Value Stack Grand Slam (~0 $ de coût marginal)</h3>
            <ul>
              <li>Kit physique propre à 45–55 $ (boîte postale Fuzhou + chandail + bas) au lieu de 113 $ (+6 801 $ sauvés sur la boîte + 5 229 $ si uniforme neuf pour nouvelles seulement).</li>
              <li>Vidéos &amp; rétroactions individuelles (+788 % de vues parents déjà prouvé).</li>
              <li>Bilan technique mi-saison + fin de saison + rabais membre de 50 $ sur la Clinique du vendredi.</li>
              <li>Garantie 2 séances satisfait ou remboursé pour convertir ton 70 % de nouvelles familles sans friction.</li>
            </ul>
          </div>
        </div>
      </section>

      {/* SECTION 5 */}
      <section id="marche" className="mda-card pm-section">
        <div className="pm-section-head">
          <h2 className="mda-h2">5. Calculateur de marché potentiel (succursales &amp; rayon de déplacement)</h2>
          <p className="pm-caption">
            Modèle succursales des Laurentides : hors FC Boréal, on ne mise jamais sur un seul club. On ouvre une succursale proche et on va chercher quelques joueuses dans chaque club accessible selon la distance réelle parcourue par tes familles de groupe régulier.
          </p>
        </div>

        <div className="pm-controls">
          <Segmented
            label="Secteur d'expansion"
            value={sectorKey}
            onChange={setSectorKey}
            options={(Object.keys(SECTOR_MODELS) as SectorKey[]).map((k) => ({
              value: k,
              label: SECTOR_MODELS[k].shortLabel,
            }))}
          />
          <Segmented
            label="Rayon de déplacement (groupes réguliers)"
            value={radiusKey}
            onChange={setRadiusKey}
            options={[
              { value: "15", label: "15 min (~12 km)" },
              { value: "20", label: "20 min (~18 km)" },
              { value: "25", label: "25 min (~25 km)" },
            ]}
          />
          <Segmented
            label="Capture réaliste par club"
            value={captureKey}
            onChange={setCaptureKey}
            options={[
              { value: "2", label: "2 % (prudent)" },
              { value: "3.5", label: "3,5 % (réaliste)" },
              { value: "5", label: "5 % (fort)" },
            ]}
          />
        </div>

        <div className="pm-kpis">
          <div className="pm-kpi">
            <span className="pm-kpi-label">Bassin féminin accessible</span>
            <span className="pm-kpi-val">{sectorCalc.totalGirls.toLocaleString("fr-CA")}</span>
            <span className="pm-kpi-sub">
              {sectorCalc.activeRings.length} clubs/zones dans {sectorCalc.maxMin} min ({sectorCalc.model.shortLabel})
            </span>
          </div>
          <div className="pm-kpi">
            <span className="pm-kpi-label">Recrues réalistes estimées</span>
            <span className="pm-kpi-val" data-tone={sectorCalc.expectedPlayers >= 28 ? "good" : sectorCalc.expectedPlayers >= 16 ? "warn" : "bad"}>
              {sectorCalc.expectedPlayers} filles
            </span>
            <span className="pm-kpi-sub">
              À {captureKey.replace(".", ",")} % de capture par club
            </span>
          </div>
          <div className="pm-kpi">
            <span className="pm-kpi-label">Moyenne par club</span>
            <span className="pm-kpi-val">{sectorCalc.avgPerClub.toFixed(1).replace(".", ",")}</span>
            <span className="pm-kpi-sub">Quelques joueuses par club, sans dépendre d&apos;un seul</span>
          </div>
          <div className="pm-kpi">
            <span className="pm-kpi-label">Capacité supportée</span>
            <span className="pm-kpi-val" style={{ fontSize: "1.15rem" }}>
              {sectorCalc.blocksSupported}
            </span>
            <span className="pm-kpi-sub">Terrain : {sectorCalc.model.fieldRateLabel}</span>
          </div>
        </div>

        <div className="pm-grid-2">
          <div className="pm-table-wrap">
            <table className="pm-table">
              <thead>
                <tr>
                  <th>Club / Zone ({sectorCalc.model.shortLabel})</th>
                  <th className="num">Trajet</th>
                  <th className="num">Bassin</th>
                  <th className="num">Recrues</th>
                </tr>
              </thead>
              <tbody>
                {sectorCalc.activeRings.map((r) => (
                  <tr key={r.clubOrZone}>
                    <td>
                      <strong>{r.clubOrZone}</strong>
                      <span className="pm-sub">{r.note}</span>
                    </td>
                    <td className="num">≤ {r.driveMin} min</td>
                    <td className="num">{r.girlsPool.toLocaleString("fr-CA")}</td>
                    <td className="num"><strong>{r.recruits}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pm-table-wrap">
            <table className="pm-table">
              <thead>
                <tr>
                  <th>Priorité par secteur (à {radiusKey} min · {captureKey.replace(".", ",")} %)</th>
                  <th className="num">Bassin</th>
                  <th className="num">Recrues</th>
                  <th>Capacité</th>
                </tr>
              </thead>
              <tbody>
                {sectorPriorityRows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <strong>{row.label}</strong>
                      <span className="pm-sub">{row.rate}</span>
                    </td>
                    <td className="num">{row.pool.toLocaleString("fr-CA")}</td>
                    <td className="num"><strong>{row.recruits}</strong></td>
                    <td>{row.capacity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="pm-callout">
          <strong>Ces bassins sont des hypothèses de départ</strong>
          <p>
            Ils ne viennent pas de ton relevé de joueuses. Pour choisir un lieu, fie-toi au{" "}
            <Link href="/admin/lancement/marche">Marché potentiel</Link>, compté club par club.
          </p>
        </div>

        <div className="pm-callout" data-tone="warn">
          <strong>Piège tarifaire des terrains en expansion</strong>
          <p>
            Attention aux taux municipaux hors-soirs/grands synthétiques qui mangent la marge de 50 % : <strong>Laval après 18h à 114 $/h</strong> (préférer naturel 32 $/h ou créneau &lt;18h à 70 $/h) et <strong>Montréal grand synthétique à 124 $/h</strong> (cibler petit synthétique 62 $/h ou terrain école 42–50 $/h). Toujours signer après le seuil GO en pré-ventes (16 inscrites).
          </p>
        </div>
      </section>

      {/* SECTION 6 */}
      <section id="terrains" className="mda-card pm-section">
        <div className="pm-section-head">
          <div className="pm-head">
            <div>
              <h2 className="mda-h2">6. Prix réels des terrains &amp; stratégie de réservation</h2>
              <p className="pm-caption">
                Verrouiller le Core avant le 1er février 2027 et garder zéro risque fixe sur l&apos;expansion jusqu&apos;au bilan pré-ventes du 17 avril.
              </p>
            </div>
            <Link href="/admin/lancement/terrains" className="admin-btn-ghost">
              Gérer les contrats
              <ExternalLink size={14} aria-hidden />
            </Link>
          </div>
        </div>

        <div className="pm-table-wrap">
          <table className="pm-table">
            <thead>
              <tr>
                <th>Programme / Lieu</th>
                <th>Taux horaire</th>
                <th>Budget saison</th>
                <th>Stratégie &amp; date limite</th>
                <th>Suivi contrats</th>
              </tr>
            </thead>
            <tbody>
              {terrainRows.map((row) => (
                <tr key={row.program}>
                  <td><strong>{row.program}</strong></td>
                  <td>{row.rateLabel}</td>
                  <td>{row.budgetLabel}</td>
                  <td>{row.strategy}</td>
                  <td>
                    {row.statusLabel ? (
                      <span className="mda-pill" data-tone={row.statusTone ?? "neutral"}>
                        {row.statusLabel}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECTION 7 */}
      <section id="bilan" className="mda-card pm-section">
        <div className="pm-section-head">
          <h2 className="mda-h2">7. Bénéfice complet Été 2027 &amp; plan d&apos;action immédiat</h2>
          <p className="pm-caption">
            Du profit par programme jusqu&apos;au cash net disponible pour ton salaire et ta réserve.
          </p>
        </div>

        <div className="pm-rows">
          <div className="pm-row">
            <span className="pm-row-lead">Entrées</span>
            <div className="pm-row-body">
              <span className="pm-row-title">
                Contribution totale des {activeRows.length} programmes activés
              </span>
              <span className="pm-row-detail">
                {totals.players} inscriptions sur {totals.cap} places · marge moyenne {fmtPct(totals.margin)}
              </span>
            </div>
            <div className="pm-row-right">
              <span className="pm-row-meta">{fmtCAD(totals.contribution)}</span>
              <span className="mda-pill" data-tone={totals.margin >= 0.5 ? "good" : "warn"}>
                {totals.margin >= 0.5 ? "Cible ≥ 50 % atteinte" : "Sous 50 %"}
              </span>
            </div>
          </div>

          <div className="pm-row">
            <span className="pm-row-lead">Fixes</span>
            <div className="pm-row-body">
              <span className="pm-row-title">Frais fixes et remboursements aux familles</span>
              <span className="pm-row-detail">
                {missingCharges.length ? `${missingCharges.length} lignes sans montant : ${missingCharges.join(", ")}` : "Toutes les lignes ont un montant"}
              </span>
            </div>
            <div className="pm-row-right">
              <span className="pm-row-meta">−{fmtCAD(fixedOverhead)}</span>
            </div>
          </div>

          <div className="pm-row">
            <span className="pm-row-lead">Dettes</span>
            <div className="pm-row-body">
              <span className="pm-row-title">Rattrapage saison passée (gyms, paies &amp; factures échues)</span>
              <span className="pm-row-detail">
                Inclut les engagements antérieurs à solder avant l&apos;automne
              </span>
            </div>
            <div className="pm-row-right">
              <span className="pm-row-meta">−{fmtCAD(pastCatchUp)}</span>
            </div>
          </div>

          <div className="pm-row">
            <span className="pm-row-lead">Option</span>
            <div className="pm-row-body">
              <span className="pm-row-title">Boîtes de Noël (100 × 100 $)</span>
              <span className="pm-row-detail">
                {totals.xmas > 0 ? "Activées dans le budget" : "Mises en pause pour protéger le cash-flow"}
              </span>
            </div>
            <div className="pm-row-right">
              <span className="pm-row-meta">{totals.xmas > 0 ? `−${fmtCAD(totals.xmas)}` : "0 $"}</span>
              <span className="mda-pill" data-tone={totals.xmas > 0 ? "warn" : "good"}>
                {totals.xmas > 0 ? "Actif" : "En pause"}
              </span>
            </div>
          </div>

          <div className="pm-row">
            <span className="pm-row-lead">Résultat</span>
            <div className="pm-row-body">
              <span className="pm-row-title">Cash net disponible pour salaire JP &amp; réserve</span>
              <span className="pm-row-detail">
                Après tous les coûts directs, frais fixes et rattrapage, avant les charges de l&apos;employeur sur ton salaire
              </span>
            </div>
            <div className="pm-row-right">
              <span className="pm-row-meta">{fmtCAD(totals.availableForSalary)}</span>
              <span
                className="mda-pill"
                data-tone={
                  totals.availableForSalary >= 40000
                    ? "good"
                    : totals.availableForSalary > 0
                      ? "warn"
                      : "bad"
                }
              >
                {totals.availableForSalary >= 40000
                  ? "Solide"
                  : totals.availableForSalary > 0
                    ? "Positif"
                    : "Déficitaire"}
              </span>
            </div>
          </div>
        </div>

        <ol className="pm-steps">
          {[
            {
              title: "Verrouiller les terrains Core avant le 1er février 2027",
              detail:
                "Hubert-Maisonneuve (Rosemère, viser 42 $/h) + 1 bloc à St-Jérôme + samedi Élite. Ne rien signer pour LSL, Montréal, Roses et Camp avant les pré-ventes.",
            },
            {
              title: "Garder les fiches synchronisées dans /admin/lancement",
              detail:
                "18 séances (1h15, Élite 1h25), ratios en blocs dos-à-dos (1:8 / 1:10), +16 % DAS, assurances, marketing et kit à 45–55 $ sans double comptage.",
            },
            {
              title: "Commander la boîte simple Fuzhou Shuanglin (+6 801 $)",
              detail:
                "Réserver l'uniforme/kit complet aux nouvelles joueuses et proposer les items additionnels en option payante pour les anciennes.",
            },
            {
              title: "Lancer la campagne 25 % + 25 % dès le 1er février",
              detail:
                "Viser 70 % de nouvelles joueuses hors Élite avec le mécanisme duo (nouvelle joueuse uniquement, max 1 rabais d'été par famille, crédits additionnels pour l'hiver).",
            },
            {
              title: "Compléter les frais fixes sans montant",
              detail:
                "Écrire un montant pour chaque charge du lancement et payer les factures échues, pour un résultat exact.",
            },
          ].map((st, idx) => (
            <li key={st.title} className="pm-step">
              <span className="pm-step-num">{idx + 1}</span>
              <div>
                <div className="pm-step-title">{st.title}</div>
                <p className="pm-step-detail">{st.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
