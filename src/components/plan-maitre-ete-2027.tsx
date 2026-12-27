"use client";

import "./plan-maitre-ete-2027.css";

import Link from "next/link";
import { AlertTriangle, ArrowRight, ChevronRight, Info } from "lucide-react";
import { Fragment, useMemo, useState, type ReactNode } from "react";

import { coverYear, payOfYear } from "@/lib/pay-by-year";
import { activeOf, type PayStore } from "@/lib/pay-store";
import {
  CAMP_GRANT, CHRISTMAS_BOXES, computeProgram, computeSector, computeTotals, fmtCAD, fmtPct, keptPrice, payHypothesis, programDetail, pageSalary, taxesOf, SCOPE_ORDER, SECTOR_MODELS,
  type CaptureKey, type DetailLine, type FillKey, type FormatKey, type MarketClub, type ProgramDef, type RadiusKey, type RefKey, type ScopeKey, type SectorKey, type TaxChoice
} from "@/lib/plan-maitre-ete-2027";
import { TAX_SOURCES, withTax } from "@/lib/sales-tax";
import { computeSalary, type SalaryInput } from "@/lib/salary-season";
import { seasonTitle } from "@/lib/season-title";

const YEAR = 2027;
const TARGET = 0.5;
const SCOPES: { value: ScopeKey; label: string }[] = [{ value: "core", label: "De base" }, { value: "clinics", label: "+ Cliniques" }, { value: "expansion", label: "+ LSL et Montréal" }, { value: "all", label: "Complet + Camp" }];
const STRATEGY: Record<string, string> = {
  "st-jerome": "Réserver 1 bloc avant le 1er février, garder une option sur le 2e",
  rosemere: "À réserver avant le 1er février",
  academie: "À réserver avant le 1er février",
  vendredi: "Demander les disponibilités, signer après les préventes",
  roses: "Réserver sans dépôt, signer quand le seuil est atteint",
  lsl: "Ne rien signer avant le bilan des préventes du 17 avril",
  montreal: "Ne rien signer avant le bilan des préventes du 17 avril",
  camp: "Valider le tarif de la ville ou de l'école avant de signer"
};
const LINKS = [
  ["/admin/lancement/simulation", "Simuler un programme"], ["/admin/lancement/saison", "Lancement complet"], ["/admin/lancement/horaire", "Horaire préliminaire"], ["/admin/lancement/terrains", "Contrats de terrain"],
  ["/admin/lancement/marche", "Marché potentiel"], ["/admin/lancement/annee", "Année par année"], ["/admin/lancement/salaire", "Ma paie"]
] as const;
const NAV = ["Simulateur et synthèse", "Les programmes", "Tous les budgets par poste", "Mécanique 25 % + 25 %", "Où ouvrir et combien ça rapporte", "Terrains et réservations", "Bénéfice complet et ta paie", "Plan d'action"];

const s = (n: number) => (n > 1 ? "s" : "");
const monthName = (m: string, style: "long" | "short" = "long") => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("fr-CA", { month: style, timeZone: "UTC" });
const dayName = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", timeZone: "UTC" });
const cents = (n: number) => n.toLocaleString("fr-CA", { style: "currency", currency: "CAD" });
const fromCents = (c: number) => fmtCAD(c / 100);
const toneOf = (margin: number) => (margin >= TARGET ? "good" : margin >= 0.4 ? "warn" : "bad");

interface Money { label: string; amount: number | null }
export interface PlanMaitreProps {
  programs: ProgramDef[];
  extraScenarios: { id: string; name: string; price: number; capacity: number; margin70: number | null; months: number; jpLed: boolean }[];
  syncedCount: number;
  scenariosRead: boolean;
  /** Charges du lancement ; `share` : une part des ventes ; `amount` null = pas de montant écrit ; la liste null = pas lue. */
  charges: (Money & { note: string; share: number | null })[] | null;
  /** Ce que la dernière saison laisse à payer ; null = pas lu. */
  catchUp: { total: number; lines: (Money & { detail: string; due: string | null; incoming: boolean })[] } | null;
  /** Le réglage du lancement : taxes en plus du prix, ou comprises. */
  taxMode: TaxChoice;
  /** Taxes de ventes déjà faites, peut-être dues au gouvernement ; null = rien ou pas lu. */
  oldTax: { amount: number; from: string } | null;
  lifetime: { child: number; family: number } | null;
  contracts: Record<string, { label: string; held: boolean; venue: string }>;
  past: { id: string; name: string; hours: number; total: number }[];
  clubs: MarketClub[];
  salary: (SalaryInput & { store: PayStore }) | null;
}

const H = ({ n }: { n: number }) => <h2>{n}. {NAV[n - 1]}</h2>;
function Tabs<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="pm-card pm-tabs" role="group" aria-label={label}>
      <span className="pm-tabs-label">{label}</span>
      <div>{options.map((o) => <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>)}</div>
    </div>
  );
}
function Switch({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return <label className="pm-card pm-switch"><input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} /><i aria-hidden /><span>{children}</span></label>;
}
function Kpi({ value, label, sub, tone, href }: { value: string; label: string; sub: string; tone?: "good" | "warn" | "bad"; href: string }) {
  return <a className="pm-kpi" href={href}><strong>{value}</strong><span>{label}</span><small data-tone={tone}>{sub}</small></a>;
}
function Note({ title, tone, children }: { title: string; tone?: "warn"; children: ReactNode }) {
  const Icon = tone ? AlertTriangle : Info;
  return <div className="pm-note" data-tone={tone}><Icon size={18} aria-hidden /><div><strong>{title}</strong><p>{children}</p></div></div>;
}
function Bars({ rows, show = fmtCAD }: { show?: (n: number) => string; rows: { id: string; label: string; value: number; meta: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  return (
    <div className="pm-card pm-bars">
      {rows.map((r) => (
        <div key={r.id}>
          <span>{r.label}</span>
          <span className="pm-track" aria-hidden><i data-bad={r.value < 0 || undefined} style={{ width: `${(Math.abs(r.value) / max) * 100}%` }} /></span>
          <span className="pm-bar-num"><b>{show(r.value)}</b><small>{r.meta}</small></span>
        </div>
      ))}
    </div>
  );
}
/** Un chiffre s'ouvre toujours sur ses lignes : le bouton est dans la première case, le détail juste dessous. */
function OpenRow({ id, open, onToggle, name, sub, cells, span, children }: { id: string; open: boolean; onToggle: (id: string) => void; name: string; sub?: string; cells: ReactNode; span: number; children: ReactNode }) {
  return (
    <Fragment>
      <tr>
        <th scope="row"><button type="button" className="pm-open" aria-expanded={open} aria-controls={`pm-${id}`} onClick={() => onToggle(id)}><ChevronRight size={16} aria-hidden /><span>{name}{sub ? <small>{sub}</small> : null}</span></button></th>
        {cells}
      </tr>
      {open ? <tr className="pm-detail" id={`pm-${id}`}><td colSpan={span}>{children}</td></tr> : null}
    </Fragment>
  );
}
function Lines({ lines, total }: { lines: { label: string; how?: string; amount: number | null }[]; total?: { label: string; amount: number } }) {
  if (!lines.length) return <p className="pm-soft">Rien à montrer ici.</p>;
  return (
    <dl className="pm-lines">
      {lines.map((l, i) => <div key={`${l.label}-${i}`}><dt>{l.label}{l.how ? <small>{l.how}</small> : null}</dt><dd>{l.amount === null ? "à remplir" : fmtCAD(l.amount)}</dd></div>)}
      {total ? <div className="pm-lines-total"><dt>{total.label}</dt><dd>{fmtCAD(total.amount)}</dd></div> : null}
    </dl>
  );
}

/** L'accueil de « Lancer un projet » (JP, 27 déc. 2026) : ses programmes, ses budgets, ses terrains et sa paie, un seul calcul pour toute la page. */
export function PlanMaitreEte2027({ programs: sheets, extraScenarios, syncedCount, scenariosRead, charges, catchUp, taxMode, oldTax, lifetime, contracts, past, clubs, salary }: PlanMaitreProps) {
  const [format, setFormat] = useState<FormatKey>("18x1.25");
  const [fillKey, setFillKey] = useState<FillKey>("85");
  const [refKey, setRefKey] = useState<RefKey>("30");
  const [scope, setScope] = useState<ScopeKey>("all");
  const [withGrant, setWithGrant] = useState(false);
  const [pauseXmas, setPauseXmas] = useState(true);
  const [mode, setMode] = useState<TaxChoice>(taxMode);
  const [campExempt, setCampExempt] = useState(false);
  const programs = useMemo(() => sheets.map((p) => keptPrice(p, mode, campExempt)), [sheets, mode, campExempt]);
  const [sectorKey, setSectorKey] = useState<SectorKey>("laval");
  const [radiusKey, setRadiusKey] = useState<RadiusKey>("15");
  const [captureKey, setCaptureKey] = useState<CaptureKey>("3.5");
  const [open, setOpen] = useState<string[]>([]);
  const toggle = (id: string) => setOpen((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const is = (id: string) => open.includes(id);

  const fill = Number(fillKey) / 100;
  const inScope = (k: ScopeKey) => programs.filter((p) => SCOPE_ORDER.indexOf(p.group) <= SCOPE_ORDER.indexOf(k));
  const rows = useMemo(
    () => programs.filter((p) => SCOPE_ORDER.indexOf(p.group) <= SCOPE_ORDER.indexOf(scope)).map((p) => computeProgram(p, format, fill, Number(refKey) / 100, withGrant)),
    [programs, scope, format, fill, refKey, withGrant]
  );
  const sales = rows.reduce((n, r) => n + r.netRev, 0);
  const tax = taxesOf(rows, campExempt);
  const chargeLines = (charges ?? []).map((c) => ({ label: c.label, how: c.share ? `${fmtPct(c.share)} des ventes. ${c.note}` : c.note, amount: c.share ? c.share * sales : c.amount }));
  const fixed = chargeLines.reduce((n, c) => n + (c.amount ?? 0), 0);
  const blanks = chargeLines.filter((c) => c.amount === null).length;
  const owed = catchUp?.total ?? 0;
  const t = computeTotals(rows, pauseXmas, withGrant, fixed + tax.cardFee, owed);
  const share = (n: number) => (t.netRev > 0 ? fmtPct(n / t.netRev) : "—");
  const good = t.margin >= TARGET;

  // Ta paie suit le budget de cette page ; `full` : la même, avec les achats du lancement complet (sa trousse à lui pour chaque fille).
  const { fieldCost, coachCost, totalCost, xmas, netRev } = t;
  const payOf = () => {
    if (!salary) return null;
    const plan = coverYear(salary, activeOf(salary.store).plan, YEAR);
    const h = payHypothesis(programs, rows, fill);
    const mine = pageSalary(salary, plan, { netRev, fieldCost, coachCost, otherCost: totalCost - fieldCost - coachCost + fixed + tax.cardFee + xmas });
    return { pay: payOfYear(computeSalary(salary, mine.plan, mine.hypothesis), mine.plan, YEAR), full: payOfYear(computeSalary(salary, plan, h), plan, YEAR) };
  };
  const pays = payOf();
  const pay = pays?.pay ?? null;
  const first = pay?.months.find((m) => m.canCents > 0) ?? null;
  const payTop = Math.max(1, ...(pay?.months.map((m) => Math.max(m.wantCents, m.canCents)) ?? []));

  const each = (f: (r: (typeof rows)[number]) => number, how: (r: (typeof rows)[number]) => string): DetailLine[] => rows.map((r) => ({ label: r.def.name, how: how(r), amount: f(r) })).filter((l) => l.amount);
  const posts: { id: string; label: string; meta: string; value: number; lines: { label: string; how?: string; amount: number | null }[]; note?: ReactNode }[] = [
    { id: "coachs", label: "Éducateurs, charges comprises", meta: "16 % de charges et vacances", value: t.coachCost, lines: each((r) => r.coachCost, (r) => `${r.hours.toLocaleString("fr-CA")} h · ${r.def.coachesLabel}`) },
    { id: "rattrapage", label: "Rattrapage de la dernière saison", meta: "Factures et paies à finir", value: owed, lines: (catchUp?.lines ?? []).map((l) => ({ label: l.label, how: [l.incoming ? "Argent à recevoir" : "", l.detail, l.due ? `pour le ${dayName(l.due)}` : ""].filter(Boolean).join(" · "), amount: l.amount === null ? null : l.incoming ? -Math.abs(l.amount) : l.amount })) },
    { id: "fixes", label: "Frais fixes et remboursements", meta: blanks ? `${blanks} ligne${s(blanks)} sans montant` : "Toutes les lignes sont remplies", value: fixed, lines: chargeLines, note: <Link href="/admin/lancement/saison#charges">Remplir les montants</Link> },
    { id: "terrains", label: "Terrains d'été", meta: "Heures × prix de chaque fiche", value: t.fieldCost, lines: each((r) => r.fieldCost, (r) => `${r.hours.toLocaleString("fr-CA")} h × ${r.def.fieldRate} $/h`) },
    { id: "kits", label: "Trousses et chandails", meta: "Prix de chaque fiche", value: t.kitCost, lines: each((r) => r.kitCost, (r) => `${r.players} filles × ${fmtCAD(r.def.kit)}`) },
    { id: "marketing", label: "Marketing, assurance et matériel", meta: "Prix de chaque fiche", value: t.mktAndOther, lines: each((r) => r.def.fixedOther + r.def.extraFixed, () => "D'après la fiche") },
    { id: "stripe", label: "Frais de carte", meta: "2,9 % + 0,30 $", value: t.stripeCost, lines: each((r) => r.stripeCost, (r) => `${r.players} paiements`) },
    { id: "carte-taxes", label: "Frais de carte sur les taxes", meta: "La carte prend aussi 2,9 % des taxes", value: tax.cardFee, lines: [{ label: "2,9 % des taxes perçues", how: `${fmtCAD(tax.total)} de taxes`, amount: tax.cardFee }] },
    { id: "noel", label: "Boîtes de Noël", meta: pauseXmas ? "En pause" : "100 × 100 $", value: t.xmas, lines: [{ label: pauseXmas ? "En pause : rien n'est compté" : "100 boîtes à 100 $", amount: t.xmas }] }
  ];
  const byCost = posts.filter((p) => p.value > 0).sort((a, b) => b.value - a.value);

  const top = Math.max(0.8, ...rows.map((r) => r.margin));
  const ticks = [0, top / 2, top];
  const rose = programs.find((p) => p.id === "rosemere") ?? programs[0];
  const duo = [["70 %, plein prix", 0.7, 0], ["85 %, 30 % d'amies référées", 0.85, 0.3], ["100 %, tout en duo", 1, 0.5]].map(([label, f, r]) => ({ label: label as string, row: computeProgram(rose, format, f as number, r as number, false) }));
  // Une joueuse de plus quand le bloc est ouvert : sa trousse et ses frais de carte, rien d'autre.
  const discount = rose.price * 0.25;
  const extra = rose.kit + (rose.price - discount) * 0.029 + 0.3;

  const sector = computeSector(sectorKey, radiusKey, captureKey, clubs);
  const site = programs.find((p) => p.id === "lsl") ?? rose;
  const sectors = (Object.keys(SECTOR_MODELS) as SectorKey[]).map((k) => {
      const c = computeSector(k, radiusKey, captureKey, clubs);
      const r = computeProgram(site, format, site.cap ? Math.min(1, c.expectedPlayers / site.cap) : 0, 0, false);
      return { ...c, profit: r.profit, players: r.players };
    }).sort((a, b) => b.expectedPlayers - a.expectedPlayers);
  const held = rows.filter((r) => contracts[r.def.id]?.held).length;
  const unread = [!scenariosRead && "tes fiches", !charges && "tes charges", !catchUp && "le rattrapage", !salary && "ta paie"].filter(Boolean).join(", ");

  return (
    <div className="pm">
      <header>
        <h1>Plan maître Été 2027</h1>
        <p>Tes {programs.length} programmes d&apos;été sur une page : ce qui rentre, ce qui sort, et ce que tu peux te payer. {syncedCount} viennent directement de tes fiches. Touche un chiffre ou une ligne pour voir son détail.</p>
      </header>
      {unread ? <Note title="Il manque des chiffres" tone="warn">On n&apos;a pas pu lire : {unread}. Les résultats plus bas sont donc trop hauts ou incomplets. Recharge la page.</Note> : null}

      <nav className="pm-card pm-nav" aria-label="Navigation rapide">
        <div><p>Navigation rapide</p><ol>{NAV.map((l, i) => <li key={l}><a href={`#s${i + 1}`}>{i + 1}. {l}</a></li>)}</ol></div>
        <div><p>Aller plus loin</p><ul>{LINKS.map(([href, l]) => <li key={href}><Link href={href}>{l}<ArrowRight size={14} aria-hidden /></Link></li>)}</ul></div>
      </nav>

      <section id="s1">
        <H n={1} />
        <div className="pm-two">
          <Tabs label="Séances par saison" value={format} onChange={setFormat} options={[{ value: "18x1.25", label: "18 séances" }, { value: "16x1.25", label: "16 séances" }]} />
          <Tabs label="Places remplies" value={fillKey} onChange={setFillKey} options={[{ value: "70", label: "70 %" }, { value: "85", label: "Objectif 85 %" }, { value: "100", label: "Complet 100 %" }]} />
          <Tabs label="Nouvelles filles référées" value={refKey} onChange={setRefKey} options={(["20", "30", "40", "50"] as const).map((v) => ({ value: v, label: `${v} %` }))} />
          <Tabs label="TPS et TVQ" value={mode} onChange={setMode} options={[{ value: "ajoutees", label: "En plus du prix" }, { value: "comprises", label: "Comprises dans le prix" }]} />
          <Tabs label="Programmes activés" value={scope} onChange={setScope} options={SCOPES.map((o) => ({ ...o, label: `${o.label} (${inScope(o.value).length})` }))} />
        </div>
        <p className="pm-soft">Change le format, le remplissage, les parrainages ou les programmes : toute la page se recalcule, ta paie aussi. Rien n&apos;est enregistré.</p>
        <div className="pm-two">
          <Switch on={pauseXmas} onChange={setPauseXmas}>Mettre en pause les boîtes de Noël (économise {fmtCAD(CHRISTMAS_BOXES)})</Switch>
          <Switch on={withGrant} onChange={setWithGrant}>Subvention du camp de {fmtCAD(CAMP_GRANT)} confirmée par écrit</Switch>
          <Switch on={campExempt} onChange={setCampExempt}>Camp exempté de taxes, confirmé par ton comptable</Switch>
        </div>
        <div className="pm-kpis" aria-live="polite">
          <Kpi href="#s2" value={fmtCAD(t.netRev)} label="Ventes, avant taxes" sub={`${t.players} / ${t.cap} places · rabais ${fmtCAD(-t.discounts)}`} />
          <Kpi href="#s2" value={fmtCAD(t.contribution)} label="Reste des programmes" sub={`Après ${fmtCAD(t.totalCost)} de coûts directs`} tone={t.contribution > 0 ? "good" : "bad"} />
          <Kpi href="#s2" value={fmtPct(t.margin)} label="Marge des programmes" sub={good ? "Ta cible de 50 % est atteinte" : "Sous ta cible de 50 %"} tone={toneOf(t.margin)} />
          <Kpi href="#s7" value={fmtCAD(t.availableForSalary)} label="Disponible pour ta paie, brut" sub={`Après ${fmtCAD(t.seasonCharges)} de frais et de rattrapage`} tone={t.availableForSalary > 0 ? "good" : "bad"} />
        </div>
        {pay ? (
          <div className="pm-kpis pm-pay">
            <Kpi href="#ta-paie" value={fromCents(pay.can.net)} label={`Ta paie possible en ${YEAR}, net`} sub={`${fromCents(pay.can.brut)} avant impôts`} tone={pay.can.net > 0 ? "good" : "bad"} />
            <Kpi href="#ta-paie" value={pay.auto ? "Le plus possible" : fromCents(pay.want.net)} label={`Ce que tu veux en ${YEAR}, net`} sub={pay.auto ? "Aucun montant écrit pour certains mois" : `${fromCents(pay.want.brut)} avant impôts`} />
            <Kpi href="#ta-paie" value={pay.auto ? "—" : fromCents(pay.missingNet)} label="Il manque, net" sub={pay.auto ? "Écris un montant dans Ma paie" : pay.missingNet > 100 ? "Pour te payer tout ton plan" : "Ton plan passe au complet"} tone={pay.auto ? undefined : pay.missingNet > 100 ? "warn" : "good"} />
            <Kpi href="#ta-paie" value={first ? monthName(first.month) : "Pas encore"} label="Première paie possible" sub={first ? `${fromCents(first.canCents)} net ce mois-là` : "L'argent ne suffit pas en 2027"} tone={first ? "good" : "bad"} />
          </div>
        ) : null}
        <div className="pm-kpis pm-tax">
          <Kpi href="#taxes" value={fmtCAD(tax.total)} label="Taxes à percevoir" sub="Au gouvernement, jamais à toi" tone="warn" />
          <Kpi href="#taxes" value={fmtCAD(tax.gst)} label="TPS, 5 %" sub="Au fédéral" />
          <Kpi href="#taxes" value={fmtCAD(tax.qst)} label="TVQ, 9,975 %" sub="Au Québec" />
          <Kpi href="#taxes" value={oldTax ? fmtCAD(oldTax.amount) : "—"} label="Peut-être dû pour 2026" sub={oldTax ? `Pas enlevé de ta paie : il resterait ${fmtCAD(t.availableForSalary - oldTax.amount)}` : "Rien à signaler, ou pas lu"} tone={oldTax ? "bad" : undefined} />
        </div>
        <div className="pm-two">
          <Bars rows={[...rows].sort((a, b) => b.profit - a.profit).map((r) => ({ id: r.def.id, label: r.def.shortName, value: r.profit, meta: `${fmtPct(r.margin)} · ${r.players}/${r.def.cap}` }))} />
          <figure className="pm-card pm-chart">
            <figcaption>Marge de chaque programme. Trait pointillé : ta cible de 50 %.</figcaption>
            <div className="pm-plot">
              {ticks.map((v) => <span key={v} className="pm-tick" style={{ bottom: `${(v / top) * 100}%` }}><small>{Math.round(v * 100)} %</small></span>)}
              <span className="pm-tick pm-target" style={{ bottom: `${(TARGET / top) * 100}%` }}><small>Cible 50 %</small></span>
              {rows.map((r) => <span key={r.def.id} className="pm-col" title={`${r.def.name} : ${fmtPct(r.margin)}`}><b>{Math.round(r.margin * 100)} %</b><i data-tone={toneOf(r.margin)} style={{ height: `${(Math.max(0, r.margin) / top) * 100}%` }} /></span>)}
            </div>
            <div className="pm-names" aria-hidden>{rows.map((r) => <span key={r.def.id}>{r.def.shortName}</span>)}</div>
          </figure>
        </div>
      </section>

      <section id="s2">
        <H n={2} />
        <p>Touche un programme pour voir son calcul, ligne par ligne.</p>
        <div className="pm-table"><table>
          <thead><tr><th scope="col">Programme</th><th scope="col">Format</th><th scope="col">Éducateurs</th><th scope="col" className="num">Prix / trousse</th><th scope="col" className="num">Avec taxes</th><th scope="col" className="num">Places</th><th scope="col" className="num">Ventes</th><th scope="col" className="num">Coûts</th><th scope="col" className="num">Reste</th><th scope="col" className="num">Marge</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <OpenRow key={r.def.id} id={r.def.id} open={is(r.def.id)} onToggle={toggle} name={r.def.name.replace(/\s+/g, " ").replace(/\( /g, "(").replace(/ \)/g, ")")} span={10}
                cells={<><td>{r.sessionsLabel}{r.def.kind === "season" ? ` · ${r.def.blocks} bloc${s(r.def.blocks)}` : ""}</td><td>{r.def.coachesLabel}</td><td className="num">{fmtCAD(r.def.price)} / {fmtCAD(r.def.kit)}</td><td className="num">{r.def.id === "camp" && campExempt ? "exempté" : cents(withTax(r.def.price))}</td><td className="num">{r.players} / {r.def.cap}</td><td className="num">{fmtCAD(r.netRev)}</td><td className="num">{fmtCAD(r.totalCost)}</td><td className="num"><b>{fmtCAD(r.profit)}</b></td><td className="num" data-tone={toneOf(r.margin)}>{fmtPct(r.margin)}</td></>}>
                <Lines lines={programDetail(r, withGrant)} total={{ label: "Reste", amount: r.profit }} />
                {r.def.scenarioId ? <p><Link href={`/admin/lancement/simulation?scenario=${encodeURIComponent(r.def.scenarioId)}`}>Changer ce programme dans le simulateur</Link></p> : <p className="pm-soft">Aucune fiche : ce sont des chiffres de départ.</p>}
              </OpenRow>
            ))}
          </tbody>
          <tfoot><tr><th scope="row">Total</th><td /><td /><td /><td /><td className="num">{t.players} / {t.cap}</td><td className="num">{fmtCAD(t.netRev)}</td><td className="num">{fmtCAD(t.totalCost)}</td><td className="num">{fmtCAD(t.contribution)}</td><td className="num" data-tone={toneOf(t.margin)}>{fmtPct(t.margin)}</td></tr></tfoot>
        </table></div>
        {extraScenarios.length ? <p className="pm-soft">Pas comptés ici, mais dans ton simulateur : {extraScenarios.map((x, i) => <Fragment key={x.id}>{i ? ", " : ""}<Link href={`/admin/lancement/simulation?scenario=${encodeURIComponent(x.id)}`}>{x.name}</Link> ({fmtCAD(x.price)}, {x.capacity} places)</Fragment>)}.</p> : null}
        <Note title="Les 3 corrections les plus rentables">1) Pré-académies et Élite en 2 blocs de suite : les mêmes éducateurs font deux groupes. 2) Roses en stage de 4 h par jour et camp en demi-journée de 3 h, avec la garde vendue en option. 3) Clinique du vendredi à 8 × 1 h 15 pour 279 $, au lieu de 8 × 2 h pour 249 $.</Note>
      </section>

      <section id="s3">
        <H n={3} />
        <p>Sur {fmtCAD(t.netRev)} de ventes, voici où va chaque dollar. Touche un poste pour l&apos;ouvrir.</p>
        <div className="pm-two">
          <Bars rows={byCost.map((p) => ({ id: p.id, label: p.label, value: p.value, meta: `${p.meta} · ${share(p.value)}` }))} />
          <div className="pm-table"><table>
            <thead><tr><th scope="col">Poste</th><th scope="col" className="num">Montant</th><th scope="col" className="num">Part des ventes</th></tr></thead>
            <tbody>{posts.map((p) => <OpenRow key={p.id} id={`poste-${p.id}`} open={is(`poste-${p.id}`)} onToggle={toggle} name={p.label} span={3} cells={<><td className="num">{fmtCAD(p.value)}</td><td className="num">{share(p.value)}</td></>}><Lines lines={p.lines} total={p.lines.length > 1 ? { label: "Total", amount: p.value } : undefined} />{p.note ? <p>{p.note}</p> : null}</OpenRow>)}</tbody>
            <tfoot>{withGrant && t.grantOffset ? <tr><th scope="row">Subvention du camp</th><td className="num">{fmtCAD(t.grantOffset)}</td><td /></tr> : null}<tr><th scope="row">Reste pour ta paie et la réserve</th><td className="num" data-tone={t.availableForSalary > 0 ? "good" : "bad"}>{fmtCAD(t.availableForSalary)}</td><td className="num">{share(t.availableForSalary)}</td></tr></tfoot>
          </table></div>
        </div>
      </section>

      <section id="s4">
        <H n={4} />
        <p>Une fois le bloc ouvert, une joueuse de plus coûte environ {fmtCAD(extra)} (trousse et frais de carte). Un duo te coûte {fmtCAD(discount * 2)} de rabais : la nouvelle amie laisse quand même {fmtCAD(rose.price - discount * 2 - extra)} dès le premier été.{lifetime ? ` Ensuite, un enfant rapporte ${fmtCAD(lifetime.child)} en moyenne chez nous, et une famille ${fmtCAD(lifetime.family)}.` : ""}</p>
        <div className="pm-table"><table>
          <thead><tr><th scope="col">Rosemère, {rose.cap} places</th><th scope="col" className="num">Filles</th><th scope="col" className="num">Ventes</th><th scope="col" className="num">Coûts</th><th scope="col" className="num">Reste</th><th scope="col" className="num">Marge</th></tr></thead>
          <tbody>{duo.map(({ label, row }, i) => <OpenRow key={label} id={`duo-${i}`} open={is(`duo-${i}`)} onToggle={toggle} name={label} span={6} cells={<><td className="num">{row.players} / {row.def.cap}</td><td className="num">{fmtCAD(row.netRev)}</td><td className="num">{fmtCAD(row.totalCost)}</td><td className="num"><b>{fmtCAD(row.profit)}</b></td><td className="num" data-tone={toneOf(row.margin)}>{fmtPct(row.margin)}</td></>}><Lines lines={programDetail(row)} total={{ label: "Reste", amount: row.profit }} /></OpenRow>)}</tbody>
        </table></div>
        <div className="pm-two">
          <div className="pm-card pm-list"><h3>3 garde-fous du 25 % + 25 %</h3><ul><li>Seulement pour une nouvelle joueuse, jamais inscrite chez nous.</li><li>Pas pour l&apos;Académie Élite, ou au plus 20 % de ses places.</li><li>Un seul rabais de 25 % par famille sur l&apos;été ; la 2e amie donne un crédit pour la suite.</li></ul></div>
          <div className="pm-card pm-list"><h3>Ce qui donne de la valeur sans coûter cher</h3><ul><li>Une trousse simple, à {fmtCAD(rose.kit)}.</li><li>Les vidéos et le retour personnel sur chaque fille.</li><li>Un bilan à la mi-saison et un à la fin.</li><li>Un prix de membre pour la clinique du vendredi.</li></ul></div>
        </div>
      </section>

      <section id="s5">
        <H n={5} />
        <p>D&apos;après ton relevé des clubs : les filles de 8 à 14 ans qui jouent déjà, autour de l&apos;endroit où on ouvrirait. On prend toujours le chiffre le plus prudent.</p>
        {clubs.length ? <>
          <div className="pm-two">
            <Tabs label="Où ouvrir" value={sectorKey} onChange={setSectorKey} options={(Object.keys(SECTOR_MODELS) as SectorKey[]).map((k) => ({ value: k, label: SECTOR_MODELS[k].shortLabel }))} />
            <Tabs label="Distance des familles" value={radiusKey} onChange={setRadiusKey} options={(["10", "15", "25"] as const).map((v) => ({ value: v, label: `${v} km` }))} />
          </div>
          <Tabs label="Part des filles qui viendraient (hypothèse)" value={captureKey} onChange={setCaptureKey} options={[{ value: "2", label: "Prudent : 2 %" }, { value: "3.5", label: "Cible : 3,5 %" }, { value: "5", label: "Fort : 5 %" }]} />
          <div className="pm-table"><table>
            <thead><tr><th scope="col">Club près de {sector.model.shortLabel}</th><th scope="col" className="num">Distance</th><th scope="col" className="num">Filles 8 à 14 ans</th><th scope="col" className="num">Viendraient</th><th scope="col" className="num">Leur encadrement</th></tr></thead>
            <tbody>{sector.rows.map((c) => <tr key={c.name}><th scope="row">{c.name}</th><td className="num">{c.km} km</td><td className="num">{c.girls.toLocaleString("fr-CA")}{c.counted ? "" : " (estimé)"}</td><td className="num">{c.recruits}</td><td className="num">{c.note === null ? "pas noté" : `${c.note.toLocaleString("fr-CA")} / 10`}</td></tr>)}{sector.rows.length ? null : <tr><td colSpan={5}>Aucun club à cette distance. Choisis une distance plus grande.</td></tr>}</tbody>
            <tfoot><tr><th scope="row">Total</th><td /><td className="num">{sector.totalGirls.toLocaleString("fr-CA")}</td><td className="num">{sector.expectedPlayers}</td><td className="num">{sector.verdict}</td></tr></tfoot>
          </table></div>
          <Note title="Plusieurs clubs, jamais un seul">Si un endroit dépend d&apos;un seul club et qu&apos;il répond peu, le groupe ne se remplit pas. Il vaut mieux ouvrir entre 3 à 5 clubs et aller chercher quelques filles dans chacun.</Note>
          <div className="pm-two">
            <Bars show={(n) => `${n} filles`} rows={sectors.map((x) => ({ id: x.model.id, label: x.model.shortLabel, value: x.expectedPlayers, meta: `dans ${x.rows.length} club${s(x.rows.length)} · ${x.verdict.toLowerCase()}` }))} />
            <div className="pm-card"><Note title="Piège des terrains à Laval et à Montréal" tone="warn">À Laval, un grand synthétique coûte 114 $/h après 18 h, contre 70 $/h avant 18 h et 32 $/h en naturel. À Montréal, un grand synthétique coûte 124 $/h, contre 62 $/h pour un petit. Vise les écoles, le petit terrain ou le naturel. Tarifs de 2026, à confirmer.</Note></div>
          </div>
          <div className="pm-table"><table>
            <thead><tr><th scope="col">Endroit</th><th scope="col" className="num">Filles à {radiusKey} km</th><th scope="col" className="num">Viendraient</th><th scope="col">Terrain</th><th scope="col" className="num">Encadrement</th><th scope="col" className="num">Reste par été, 1 site</th><th scope="col">Verdict</th></tr></thead>
            <tbody>{sectors.map((x, i) => <tr key={x.model.id}><th scope="row">{i + 1}. {x.model.label}</th><td className="num">{x.totalGirls.toLocaleString("fr-CA")}</td><td className="num">{x.expectedPlayers}</td><td>{x.model.fieldRateLabel}</td><td className="num">{x.note === null ? "pas noté" : `${(Math.round(x.note * 10) / 10).toLocaleString("fr-CA")} / 10`}</td><td className="num" data-tone={x.profit > 0 ? "good" : "bad"}>{fmtCAD(x.profit)}</td><td>{x.verdict}</td></tr>)}</tbody>
          </table></div>
          <p className="pm-soft">Le reste est pour un seul site de {site.cap} places, au plein prix, avec les coûts de ta fiche {site.shortName}. Un même club peut compter pour deux endroits. Les distances sont à vol d&apos;oiseau. <Link href="/admin/lancement/marche">Voir le relevé au complet</Link></p>
        </> : <Note title="Ton relevé ne se lit pas" tone="warn">Recharge la page, ou ouvre Marché potentiel.</Note>}
      </section>

      <section id="s6">
        <H n={6} />
        <div className="pm-table"><table>
          <thead><tr><th scope="col">Programme</th><th scope="col" className="num">Prix à l&apos;heure</th><th scope="col" className="num">Budget de l&apos;été</th><th scope="col">Où on en est</th><th scope="col">Quoi faire</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.def.id}><th scope="row">{r.def.shortName}</th><td className="num">{r.def.fieldContract !== undefined ? "Au contrat" : `${r.def.fieldRate} $/h`}</td><td className="num">{fmtCAD(r.fieldCost)} ({r.hours.toLocaleString("fr-CA")} h)</td><td data-tone={contracts[r.def.id]?.held ? "good" : "warn"}>{contracts[r.def.id]?.label ?? "Pas lu"}{contracts[r.def.id]?.venue ? ` : ${contracts[r.def.id].venue}` : ""}</td><td>{STRATEGY[r.def.id]}</td></tr>)}</tbody>
          {past.length ? <tbody><OpenRow id="past" open={is("past")} onToggle={toggle} name="Tes contrats de la dernière saison" sub={`${past.length} contrat${s(past.length)} pour comparer`} span={5} cells={<td colSpan={4} />}><Lines lines={past.map((p) => ({ label: p.name, how: p.hours ? `${p.hours.toLocaleString("fr-CA")} h, donc ${fmtCAD(p.total / p.hours)} de l'heure` : "", amount: p.total }))} /></OpenRow></tbody> : null}
        </table></div>
        <p className="pm-soft">{held} programme{s(held)} sur {rows.length} {held > 1 ? "ont" : "a"} son terrain réservé. <Link href="/admin/lancement/terrains">Gérer les contrats</Link></p>
      </section>

      <section id="s7">
        <H n={7} />
        <p>De ce que laissent les programmes jusqu&apos;à ce que tu peux te payer.</p>
        <div className="pm-table pm-steps-table"><table>
          <tbody>
            <OpenRow id="b1" open={is("b1")} onToggle={toggle} name="Reste des programmes" sub={`${t.players} inscriptions sur ${t.cap} places`} span={2} cells={<td className="num">{fmtCAD(t.contribution)}</td>}><Lines lines={rows.map((r) => ({ label: r.def.name, how: `Marge de ${fmtPct(r.margin)}`, amount: r.profit }))} total={{ label: "Total", amount: t.contribution }} /></OpenRow>
            {(["fixes", "carte-taxes", "rattrapage", "noel"] as const).map((id) => { const p = posts.find((x) => x.id === id)!; return <OpenRow key={id} id={`b-${id}`} open={is(`b-${id}`)} onToggle={toggle} name={p.label} sub={p.meta} span={2} cells={<td className="num">{fmtCAD(-p.value)}</td>}><Lines lines={p.lines} total={p.lines.length > 1 ? { label: "Total", amount: p.value } : undefined} />{p.note ? <p>{p.note}</p> : null}</OpenRow>; })}
          </tbody>
          <tfoot><tr><th scope="row">Disponible pour ta paie et la réserve, avant impôts</th><td className="num" data-tone={t.availableForSalary > 0 ? "good" : "bad"}>{fmtCAD(t.availableForSalary)}</td></tr>{oldTax ? <><tr><th scope="row">Si tu dois aussi les taxes de 2026</th><td className="num" data-tone="bad">{fmtCAD(-oldTax.amount)}</td></tr><tr><th scope="row">Il resterait</th><td className="num" data-tone={t.availableForSalary > oldTax.amount ? "good" : "bad"}>{fmtCAD(t.availableForSalary - oldTax.amount)}</td></tr></> : null}</tfoot>
        </table></div>

        <h3 id="taxes">Les taxes : jamais ton argent</h3>
        <p>Une compagnie qui vend de l&apos;entraînement de soccer doit percevoir la TPS et la TVQ, même pour des enfants. {mode === "ajoutees" ? "Ici, la famille les paie en plus du prix : ta marge ne change pas, sauf les frais de carte." : "Ici, elles sont dans ton prix : c'est toi qui les paies, et tes ventes baissent d'autant."} Mets-les dans un compte à part.</p>
        <div className="pm-table"><table>
          <thead><tr><th scope="col">Programme</th><th scope="col" className="num">Ventes avant taxes</th><th scope="col" className="num">Taxes à percevoir</th><th scope="col" className="num">Payé par les familles</th></tr></thead>
          <tbody>{tax.lines.map(({ row, tax: x }) => <tr key={row.def.id}><th scope="row">{row.def.shortName}</th><td className="num">{fmtCAD(row.netRev)}</td><td className="num">{x ? fmtCAD(x) : "exempté"}</td><td className="num">{fmtCAD(row.netRev + x)}</td></tr>)}</tbody>
          <tfoot><tr><th scope="row">Total</th><td className="num">{fmtCAD(t.netRev)}</td><td className="num" data-tone="warn">{fmtCAD(tax.total)}</td><td className="num">{fmtCAD(t.netRev + tax.total)}</td></tr></tfoot>
        </table></div>
        <div className="pm-two">
          <div className="pm-card pm-list"><h3>La règle, en bref</h3><ul>
            <li>Pratiques, cliniques et solos : taxables. L&apos;exemption pour les enfants est réservée aux organismes sans but lucratif et aux villes.</li>
            <li>Camp de jour : peut être exempté si son but principal est de garder les enfants. Un camp surtout d&apos;entraînement est taxable. On le compte taxable tant que ton comptable n&apos;a pas confirmé.</li>
            <li>Tu récupères les taxes payées sur tes achats (terrains, trousses) une fois inscrit. Ce n&apos;est pas compté ici : tu remettras donc un peu moins.</li>
          </ul><p>{TAX_SOURCES.map((x, i) => <Fragment key={x.url}>{i ? " · " : "Sources : "}<a href={x.url} target="_blank" rel="noreferrer">{x.label}</a></Fragment>)}</p></div>
          {oldTax ? <Note title={`Peut-être ${fmtCAD(oldTax.amount)} dus pour 2026`} tone="warn">Tes ventes ont dépassé 30 000 $ dans un seul trimestre, en {monthName(oldTax.from)} {oldTax.from.slice(0, 4)}. La règle compte les taxes dès la vente qui dépasse. C&apos;est une estimation, comme si elles étaient dans tes prix ; ton comptable confirme. Tu ne peux pas afficher de taxes aux familles avant d&apos;avoir tes numéros.</Note> : null}
        </div>

        <h3 id="ta-paie">Ta paie, mois par mois en {YEAR}</h3>
        {pay ? <>
          <p>Le calcul de Ma paie, avec le budget de cette page. {pay.auto ? "" : `Tu veux ${fromCents(pay.want.net)} net ; l'académie peut te verser ${fromCents(pay.can.net)}.`}</p>
          <div className="pm-table"><table>
            <thead><tr><th scope="col">Mois</th><th scope="col" className="num">Ce que tu veux, net</th><th scope="col" className="num">Possible, net</th><th scope="col"><span className="sr-only">Barre</span></th><th scope="col">Payé par</th></tr></thead>
            <tbody>{pay.months.map((m) => <tr key={m.month}><th scope="row">{monthName(m.month)}</th><td className="num">{pay.auto && !m.wantCents ? "—" : fromCents(m.wantCents)}</td><td className="num" data-tone={m.canCents >= m.wantCents - 100 && m.canCents > 0 ? "good" : m.wantCents ? "warn" : undefined}>{fromCents(m.canCents)}</td><td className="pm-month"><span className="pm-track" aria-hidden><i style={{ width: `${(m.canCents / payTop) * 100}%` }} /></span></td><td>{m.season ? seasonTitle(m.season) : "Aucune saison encore"}</td></tr>)}</tbody>
            <tfoot><tr><th scope="row">Total net</th><td className="num">{fromCents(pay.want.net)}</td><td className="num">{fromCents(pay.can.net)}</td><td /><td /></tr></tfoot>
          </table></div>
          <div className="pm-two">
            {pay.sheet ? <div className="pm-card pm-list"><h3>Tes impôts de {YEAR}, sur ce qui est possible</h3><Lines lines={[
              { label: "Salaire avant impôts", amount: pay.sheet.grossCents / 100 }, ...(pay.sheet.dividendCents ? [{ label: "Dividendes", amount: pay.sheet.dividendCents / 100 }] : []),
              { label: "Impôt fédéral", amount: -pay.sheet.federalCents / 100 }, { label: "Impôt du Québec", amount: -pay.sheet.quebecCents / 100 },
              { label: "Cotisations", how: "RRQ, RQAP, assurance-emploi et santé", amount: -(pay.sheet.rrqCents + pay.sheet.rqapCents + pay.sheet.eiCents + pay.sheet.healthCents) / 100 }
            ]} total={{ label: "Net, dans tes poches", amount: pay.sheet.netCents / 100 }} /></div> : null}
            <div className="pm-card pm-list"><h3>Pourquoi ce n&apos;est pas le même chiffre qu&apos;en haut</h3><ul>
              <li>« Disponible » est le total de l&apos;été, avant impôts. Ta paie est nette et se verse mois par mois, quand l&apos;argent est vraiment là.</li>
              <li>De mai à octobre, l&apos;été te paie. En novembre et décembre, c&apos;est l&apos;hiver suivant.</li>
              <li>Avec les achats de ton lancement complet, il te resterait {fromCents(pays!.full.can.net)} net en {YEAR} : il donne sa grosse trousse et sa boîte à chaque fille, même au camp, et compte les box de Noël. C&apos;est lui que Ma paie utilise.</li>
              <li>{pay.bankCents === null ? "Le solde de décembre n'est pas connu." : `Une fois payé, il resterait ${fromCents(pay.bankCents)} en banque à la fin de décembre. Cet argent est déjà pris par les coûts de l'hiver.`}</li>
            </ul><p><Link href="/admin/lancement/salaire">Changer ce que je veux dans Ma paie</Link></p></div>
          </div>
        </> : <Note title="Ta paie ne se lit pas" tone="warn">Recharge la page, ou ouvre Ma paie.</Note>}
      </section>

      <section id="s8">
        <H n={8} />
        <ol className="pm-steps">
          {([
            ["T'inscrire à la TPS et à la TVQ avant d'ouvrir les ventes", "Il te faut tes numéros avant de facturer les taxes en février. À régler avec Félix, avec ce que tu dois peut-être pour 2026.", "/admin/revenus/responsable", "Taxes"],
            ["Réserver les terrains de base avant le 1er février 2027", `Rosemère, Saint-Jérôme et le samedi de l'Élite. ${held} sur ${rows.length} réservé${s(held)} pour l'instant. Rien à signer ailleurs avant les préventes.`, "/admin/lancement/terrains", "Contrats de terrain"],
            ["Garder tes fiches à jour", "Prix, places, éducateurs, trousse : cette page se recalcule toute seule.", "/admin/lancement/simulation", "Simulateur"],
            ["Choisir la boîte de la saison", "Une boîte postale simple coûte moins cher que la boîte rigide. À trancher avant de commander.", "/admin/lancement/saison#livraison", "Boîte et livraison"],
            ["Lancer le 25 % + 25 % dès le 1er février", "Pour les nouvelles joueuses, hors Élite, un seul rabais par famille.", "/admin/lancement/reservations", "Réservations"],
            [blanks ? `Écrire les ${blanks} montants qui manquent dans tes frais fixes` : "Tes frais fixes sont tous remplis", blanks ? "Tant qu'ils manquent, le montant disponible pour ta paie est trop haut." : "Le résultat est complet de ce côté.", "/admin/lancement/saison#charges", "Charges"]
          ] as const).map(([title, detail, href, label]) => <li key={title}><strong>{title}</strong><p>{detail} <Link href={href}>{label}</Link></p></li>)}
        </ol>
      </section>
    </div>
  );
}
