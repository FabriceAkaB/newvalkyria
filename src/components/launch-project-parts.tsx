"use client";

import { AlertTriangle, CheckCircle2, CircleDashed, XCircle } from "lucide-react";

import { Pill } from "@/components/mandalart/ui";
import { dollars, type LaunchResults } from "@/lib/launch-calculator";
import type { Signal } from "@/lib/launch-plan";
import { dayLabel, timeLabel, type ConflictGroup } from "@/lib/launch-schedule";

/** Petits éléments de la fiche d'un projet (Lancer un projet) : champs, conflits d'horaire, jauge des places, voyants. */

export const parse = (s: string): number => {
  const n = Number(s.replace(/[\s  $%]/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
export const toCents = (s: string) => Math.round(parse(s) * 100);
export const optional = (s: string) => (s.trim() === "" ? null : parse(s));
export const showNum = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");
export const showCents = (c: number) => (c ? showNum(c / 100) : "");
export const money2 = (c: number) => `${(c / 100).toLocaleString("fr-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("fr-CA")} ${n > 1 ? many : one}`;
export const hoursLabel = (h: number) => `${showNum(h)} h`;

export function Field({
  label,
  value,
  onChange,
  placeholder,
  unit,
  hint,
  wide,
  type = "text",
  inputMode = "decimal",
  maxLength,
  id
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  unit?: string;
  hint?: React.ReactNode;
  wide?: boolean;
  type?: "text" | "date" | "time";
  inputMode?: "decimal" | "numeric" | "text";
  maxLength?: number;
  id?: string;
}) {
  return (
    <label className="lc-field" data-wide={wide ? "" : undefined}>
      <span className="lc-field-label">{label}</span>
      <span className="lc-input-wrap" data-unit={unit ? unit.length : undefined}>
        <input
          id={id}
          className="admin-input"
          type={type}
          inputMode={type === "text" ? inputMode : undefined}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="off"
          maxLength={maxLength}
        />
        {unit ? <span className="lc-unit">{unit}</span> : null}
      </span>
      {hint ? <span className="lc-hint">{hint}</span> : null}
    </label>
  );
}

const SOURCE_LABEL = { academie: "horaire de l’académie", jp: "activité de JP", projet: "autre projet" } as const;

/** Conflits du projet ouvert : même lieu à la même heure (terrain pris deux fois) ou même heure ailleurs
 *  (les éducateurs, JP et les familles ne peuvent pas être aux deux). Une lecture manquée n'est jamais « aucun conflit ». */
export function ConflictList({ groups, academyError, projectsError }: { groups: ConflictGroup[]; academyError: string | null; projectsError: string | null }) {
  const errors = [academyError, projectsError].filter(Boolean).join(" ; ");
  const missed =
    academyError && projectsError
      ? "L’horaire de l’académie et les autres projets n’ont pas pu être lus"
      : academyError
        ? "L’horaire de l’académie n’a pas pu être lu"
        : projectsError
          ? "Les autres projets n’ont pas pu être lus"
          : null;
  const unchecked = missed ? (
    <p className="lc-sched-line" data-tone="warn" style={{ marginTop: 16 }}>
      <AlertTriangle size={16} aria-hidden="true" />
      <span>
        {missed} ({errors}) : ces conflits-là ne sont pas vérifiés. Recharge la page dans un moment.
      </span>
    </p>
  ) : null;
  if (!groups.length) {
    if (unchecked) return unchecked;
    return (
      <p className="lc-sched-line" data-tone="good" style={{ marginTop: 16 }}>
        <CheckCircle2 size={16} aria-hidden="true" />
        <span>Aucun conflit : rien d’autre à l’académie ni dans les autres projets à ces heures-là.</span>
      </p>
    );
  }
  const dates = new Set(groups.flatMap((g) => g.dates)).size;
  const same = groups.some((g) => g.sameLocation);
  const shown = groups.slice(0, 6);
  return (
    <div className="lc-conflicts">
      {unchecked}
      <p className="lc-sched-line" data-tone={same ? "bad" : "warn"}>
        <AlertTriangle size={16} aria-hidden="true" />
        <span>
          <strong>{count(dates, "journée")} en conflit</strong>
          {same ? " : le même terrain serait pris deux fois à la même heure." : " : une autre activité a lieu à la même heure, ailleurs."}
        </span>
      </p>
      <ul>
        {shown.map((g) => (
          <li key={g.key}>
            <Pill tone={g.sameLocation ? "bad" : "warn"}>{g.sameLocation ? "Même lieu" : "Même heure"}</Pill>
            <div style={{ minWidth: 0 }}>
              <p className="lc-conflict-title">{g.b.title}</p>
              <p className="lc-hint" style={{ margin: 0 }}>
                {timeLabel(g.b.start)} à {timeLabel(g.b.end)}
                {g.b.location ? ` · ${g.b.location}` : ""} · {SOURCE_LABEL[g.b.source]}
              </p>
              <p className="lc-hint" style={{ margin: 0 }}>
                {count(g.dates.length, "date")} : {g.dates.slice(0, 4).map((d) => dayLabel(d, false)).join(", ")}
                {g.dates.length > 4 ? "…" : ""}
              </p>
            </div>
          </li>
        ))}
      </ul>
      {groups.length > shown.length ? (
        <p className="lc-hint" style={{ margin: 0 }}>
          Et {count(groups.length - shown.length, "autre activité", "autres activités")} : voir le <a href="/admin/lancement/calendrier">calendrier des projets</a>.
        </p>
      ) : null}
    </div>
  );
}

/** Prévu par rapport au budget salaires : ce qui reste ou ce qui dépasse. */
export function BudgetBar({ planned, budget }: { planned: number; budget: number }) {
  const left = budget - planned;
  const over = left < 0;
  const pct = budget > 0 ? Math.min(100, (planned / budget) * 100) : 100;
  return (
    <div className="lc-budget">
      <div className="lc-budget-track" role="img" aria-label={`Salaires prévus ${dollars(planned)} sur un budget de ${dollars(budget)}`}>
        <span style={{ width: `${pct}%`, background: over ? "var(--adm-bad)" : "var(--adm-accent)" }} />
      </div>
      <p className="lc-hint" style={{ margin: 0, color: over ? "var(--adm-bad)" : "var(--adm-text-2)" }}>
        {dollars(planned)} prévus sur un budget de {dollars(budget)} : {over ? `dépasse de ${dollars(-left)}` : left === 0 ? "budget pile atteint" : `il reste ${dollars(left)}`}
      </p>
    </div>
  );
}

export function Kpi({ label, value, detail, tone }: { label: string; value: string; detail: string; tone?: "good" | "bad" }) {
  return (
    <div className="lc-kpi" style={tone ? { boxShadow: `inset 3px 0 0 var(--adm-${tone})` } : undefined}>
      <p className="mda-label" style={{ marginTop: 0, color: "var(--adm-text-3)" }}>{label}</p>
      <p className="mda-num" style={{ margin: "4px 0 2px" }}>{value}</p>
      <p className="lc-hint" style={{ margin: 0 }}>{detail}</p>
    </div>
  );
}

const SIGNAL_ICON = { good: CheckCircle2, warn: AlertTriangle, bad: XCircle, unknown: CircleDashed } as const;
const SIGNAL_WORD = { good: "Oui", warn: "À surveiller", bad: "Non", unknown: "À compléter" } as const;

/** Les 4 voyants de la réponse : une icône et un mot (jamais la couleur seule), puis le détail. */
export function SignalList({ signals }: { signals: Signal[] }) {
  return (
    <ul className="lc-signals">
      {signals.map((s) => {
        const Icon = SIGNAL_ICON[s.tone];
        return (
          <li key={s.key} data-tone={s.tone}>
            <Icon size={18} aria-hidden="true" />
            <div style={{ minWidth: 0 }}>
              <p className="lc-signal-label">
                {s.label} <span className="lc-signal-word">· {SIGNAL_WORD[s.tone]}</span>
              </p>
              <p className="lc-hint" style={{ margin: 0 }}>{s.detail}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Barre des places : zone de perte (sous le nombre pour ne rien perdre), zone de profit sous 50 %, zone de 50 % et plus ;
 *  repère du scénario pessimiste (70 %) et point des inscrites à ce jour (ou probables d'après le sondage). */
export function FillGauge({ r, capacity, presales, probable, promised = null }: { r: LaunchResults; capacity: number; presales: number | null; probable: number | null; promised?: number | null }) {
  if (!r.ready || capacity <= 0) return null;
  const pos = (n: number) => Math.max(0, Math.min(100, (n / capacity) * 100));
  const be = r.breakEvenCount;
  const mc = r.marginCount;
  const lossEnd = be === null ? 100 : pos(be);
  const goodStart = mc === null ? 100 : Math.max(lossEnd, pos(mc));
  const zones = [
    { z: "loss", w: lossEnd, title: be === null ? "Perte à tout remplissage" : `Perte sous ${count(be, "inscrite")}` },
    { z: "mid", w: goodStart - lossEnd, title: "Profit, mais marge sous 50 %" },
    { z: "good", w: 100 - goodStart, title: mc === null ? "" : `50 % de marge et plus dès ${count(mc, "inscrite")}` }
  ].filter((x) => x.w > 0.01);

  const legend: { sw: string; text: string }[] = [];
  if (be === null) legend.push({ sw: "loss", text: "Perte à tout remplissage : le prix ne couvre pas le coût par inscrite" });
  else if (be > 0) legend.push({ sw: "loss", text: be > capacity ? `Perte sur toutes les places (il en faudrait ${be})` : `Perte sous ${count(be, "inscrite")}` });
  const firstProfit = be === null ? null : Math.max(be, 1);
  if (firstProfit !== null && firstProfit <= capacity && (mc === null || mc > firstProfit)) {
    const text =
      mc === null || mc > capacity
        ? `Profit, mais moins de 50 % de marge, dès ${count(firstProfit, "inscrite")}`
        : mc - 1 === firstProfit
          ? `Profit, mais moins de 50 % de marge, avec ${count(firstProfit, "inscrite")}`
          : `Profit, mais moins de 50 % de marge, de ${firstProfit} à ${mc - 1} inscrites`;
    legend.push({ sw: "mid", text });
  }
  if (mc !== null && mc <= capacity) legend.push({ sw: "good", text: `50 % de marge et plus dès ${count(mc, "inscrite")}` });
  const dot = presales ?? probable;
  const dotLabel = presales !== null ? `Inscrites à ce jour : ${presales}` : probable !== null ? (promised !== null ? `À compter d’après les sondages : ${probable}, dont ${promised} places déjà promises` : `Probables d’après le sondage : ${probable}`) : "";

  return (
    <div className="lc-gauge">
      <div className="lc-track" role="img" aria-label={`Places : ${capacity}. ${legend.map((l) => l.text).join(". ")}. Scénario pessimiste : ${r.pessimisticCount} inscrites.${dotLabel ? ` ${dotLabel}.` : ""}`}>
        {zones.map((z, idx) => (
          <span key={z.z} className="lc-zone" data-z={z.z} data-first={idx === 0 ? "" : undefined} data-last={idx === zones.length - 1 ? "" : undefined} style={{ width: `${z.w}%` }} title={z.title} />
        ))}
        <span className="lc-mark" style={{ left: `${pos(r.pessimisticCount)}%` }} title={`Scénario pessimiste : ${count(r.pessimisticCount, "inscrite")} (70 %)`} />
        {dot !== null ? <span className="lc-dot" style={{ left: `${pos(dot)}%` }} title={dotLabel} /> : null}
      </div>
      <div className="lc-axis">
        <span>0</span>
        <span>{count(capacity, "place")}</span>
      </div>
      <ul className="lc-legend">
        {legend.map((l) => (
          <li key={l.sw}>
            <span className="lc-sw lc-zone" data-z={l.sw} />
            {l.text}
          </li>
        ))}
        <li>
          <span className="lc-sw" style={{ width: 2, height: 14, borderRadius: 2, background: "var(--adm-text)", margin: "0 4px" }} />
          Scénario pessimiste : {count(r.pessimisticCount, "inscrite")} (70 %)
        </li>
        {dot !== null ? (
          <li>
            <span className="lc-sw" style={{ borderRadius: 999, background: "var(--adm-accent)" }} />
            {dotLabel}
          </li>
        ) : null}
      </ul>
    </div>
  );
}

// ── Mise en page de la fiche (couleurs : jetons --adm-* de l'admin, jour et nuit) ──

export const LAUNCH_CSS = `
.admin-shell .lc { display: flex; flex-direction: column; gap: 24px; }
.admin-shell .lc-head { display: flex; flex-direction: column; gap: 8px; }
.admin-shell .lc-back { display: flex; flex-wrap: wrap; gap: 4px 20px; }
.admin-shell .lc-back a { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; font-size: 0.9rem; font-weight: 500; color: var(--adm-accent); text-decoration: none; }
.admin-shell .lc-back a:hover { text-decoration: underline; }
.admin-shell .lc-home { min-height: 44px; display: inline-flex; align-items: center; }
.admin-shell .lc-head-meta { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; font-size: 0.85rem; color: var(--adm-text-2); }
.admin-shell .lc-layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 380px); gap: 24px; align-items: start; }
.admin-shell .lc-col { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.admin-shell .lc-aside { position: sticky; top: 16px; max-height: calc(100vh - 32px); overflow-y: auto; }
.admin-shell .lc-step { scroll-margin-top: 72px; }
.admin-shell .lc-step-head { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 4px; }
.admin-shell .lc-step-n { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 999px; background: var(--adm-surface-3); color: var(--adm-text-2); font-size: 0.8rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.admin-shell .lc-step-n[data-done="true"] { background: var(--adm-good-soft); color: var(--adm-good); }
.admin-shell .lc-step-head .mda-h2 { margin: 2px 0 0; }
.admin-shell .lc-todo { display: inline-flex; align-items: center; gap: 6px; margin: 4px 0 0; font-size: 0.8rem; color: var(--adm-warn); }
.admin-shell .lc-nav { position: sticky; top: 0; z-index: 5; display: flex; gap: 6px; flex-wrap: wrap; padding: 8px 0; background: var(--adm-bg); }
.admin-shell .lc-nav a { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--adm-border); color: var(--adm-text-2); font-size: 0.8rem; text-decoration: none; white-space: nowrap; }
.admin-shell .lc-nav a[aria-current="step"] { border-color: transparent; background: var(--adm-accent-soft); color: var(--adm-text); font-weight: 600; }
.admin-shell .lc-nav a > svg { color: var(--adm-good); }
.admin-shell .lc-nav-mobile { display: none; }
.admin-shell .lc-fields { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 16px; }
.admin-shell .lc-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.admin-shell .lc-field[data-wide] { grid-column: 1 / -1; }
.admin-shell .lc-field-label { font-size: 0.8rem; font-weight: 500; color: var(--adm-text-2); }
.admin-shell .lc-hint { font-size: 0.75rem; line-height: 1.4; color: var(--adm-text-3); }
.admin-shell .lc-input-wrap { position: relative; display: block; }
.admin-shell .lc-input-wrap .admin-input, .admin-shell .lc-select, .admin-shell .lc-text { width: 100%; min-height: 44px; padding: 0 12px; font-size: 0.95rem; font-variant-numeric: tabular-nums; }
.admin-shell .lc-area { width: 100%; min-height: 72px; padding: 10px 12px; font-size: 0.95rem; line-height: 1.45; resize: vertical; }
.admin-shell .lc-input-wrap[data-unit="1"] .admin-input { padding-right: 28px; }
.admin-shell .lc-input-wrap[data-unit="3"] .admin-input { padding-right: 44px; }
.admin-shell .lc-input-wrap[data-unit="4"] .admin-input { padding-right: 52px; }
.admin-shell .lc-input-wrap[data-unit="1"] .admin-input, .admin-shell .lc-input-wrap[data-unit="3"] .admin-input, .admin-shell .lc-input-wrap[data-unit="4"] .admin-input { text-align: right; }
.admin-shell .lc-unit { position: absolute; right: 12px; top: 50%; transform: translateY(-50%); font-size: 0.8rem; color: var(--adm-text-3); pointer-events: none; }
.admin-shell .lc-block { display: flex; flex-direction: column; gap: 12px; padding: 16px 0; border-top: 1px solid var(--adm-line); }
.admin-shell .lc-block:first-of-type { margin-top: 12px; }
.admin-shell .lc-block-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.admin-shell .lc-block-title { font-size: 0.95rem; font-weight: 600; color: var(--adm-text); margin: 0; }
.admin-shell .lc-amount { font-size: 0.85rem; color: var(--adm-text-2); font-variant-numeric: tabular-nums; }
.admin-shell .lc-total { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding-top: 16px; border-top: 1px solid var(--adm-line); font-size: 0.9rem; font-weight: 500; color: var(--adm-text-2); }
.admin-shell .lc-total strong { font-size: 1.2rem; font-weight: 600; color: var(--adm-text); font-variant-numeric: tabular-nums; }
.admin-shell .lc-seg { display: inline-flex; flex-wrap: wrap; align-self: flex-start; gap: 2px; padding: 3px; border-radius: var(--adm-radius-sm); background: var(--adm-surface-2); border: 1px solid var(--adm-border); }
.admin-shell .lc-seg button { min-height: 38px; padding: 0 14px; border: 0; border-radius: 6px; background: transparent; color: var(--adm-text-2); font-size: 0.85rem; cursor: pointer; }
.admin-shell .lc-seg button[aria-pressed="true"] { background: var(--adm-surface-3); color: var(--adm-text); font-weight: 600; }
.admin-shell .lc-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.admin-shell .lc-chip { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; min-height: 36px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--adm-border); background: transparent; color: var(--adm-text-2); font-size: 0.8rem; cursor: pointer; font-variant-numeric: tabular-nums; }
.admin-shell .lc-chip[aria-pressed="true"] { border-color: transparent; background: var(--adm-accent-soft); color: var(--adm-text); }
.admin-shell .lc-chip:disabled { opacity: 0.45; cursor: not-allowed; }
.admin-shell .lc-zero { align-self: flex-start; min-height: 32px; padding: 0 10px; font-size: 0.75rem; }
.admin-shell .lc-rows { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.admin-shell .lc-row { display: grid; gap: 8px; align-items: center; }
.admin-shell .lc-row > .admin-input, .admin-shell .lc-row > select { width: 100%; min-height: 44px; padding: 0 10px; font-size: 0.9rem; }
.admin-shell .lc-row-coach { grid-template-columns: minmax(0, 1.6fr) minmax(72px, 0.8fr) minmax(88px, 0.9fr) minmax(96px, 0.9fr) 44px; }
.admin-shell .lc-row-incl { grid-template-columns: minmax(0, 1.6fr) minmax(0, 1.2fr) 120px 44px; }
.admin-shell .lc-row-opt { grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) 110px 90px 110px 44px; }
.admin-shell .lc-row-cost { grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr) 120px 44px; }
.admin-shell .lc-row-head { font-size: 0.75rem; font-weight: 500; color: var(--adm-text-3); }
.admin-shell .lc-row-head .r, .admin-shell .lc-coach-pay { text-align: right; }
.admin-shell .lc-coach-pay { display: flex; flex-direction: column; font-variant-numeric: tabular-nums; }
.admin-shell .lc-coach-pay strong { font-size: 0.95rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .lc-icon-btn { display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; border: 0; border-radius: var(--adm-radius-sm); background: transparent; color: var(--adm-text-3); cursor: pointer; }
.admin-shell .lc-icon-btn:hover { background: var(--adm-surface-2); color: var(--adm-text); }
.admin-shell .lc-fund { display: flex; flex-direction: column; gap: 12px; padding: 16px; border-radius: var(--adm-radius); border: 1px solid var(--adm-line); background: var(--adm-surface-2); }
.admin-shell .lc-fund-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 12px; }
.admin-shell .lc-fund-grid label { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.admin-shell .lc-fund-grid select, .admin-shell .lc-fund-grid input { width: 100%; min-height: 44px; padding: 0 10px; font-size: 0.9rem; }
.admin-shell .lc-budget { display: flex; flex-direction: column; gap: 8px; }
.admin-shell .lc-budget-track { height: 8px; border-radius: 999px; background: var(--adm-surface-3); overflow: hidden; }
.admin-shell .lc-budget-track span { display: block; height: 100%; border-radius: 999px; }
.admin-shell .lc-check { display: flex; gap: 12px; align-items: flex-start; font-size: 0.88rem; color: var(--adm-text); cursor: pointer; min-height: 44px; padding: 10px 0; }
.admin-shell .lc-check input { width: 18px; height: 18px; margin-top: 2px; accent-color: var(--adm-accent); flex: none; }
.admin-shell .lc-preview { padding: 16px 20px; border-radius: var(--adm-radius); background: var(--adm-surface-2); border: 1px solid var(--adm-line); }
.admin-shell .lc-preview ul { margin: 8px 0 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 6px; font-size: 0.9rem; color: var(--adm-text); }
.admin-shell .lc-preview li { display: flex; gap: 8px; align-items: flex-start; }
.admin-shell .lc-preview li > svg { flex: none; margin-top: 2px; color: var(--adm-good); }
.admin-shell .lc-answer { display: flex; flex-direction: column; gap: 16px; }
.admin-shell .lc-verdict { font-size: 2rem; line-height: 1.1; font-weight: 700; letter-spacing: -0.01em; margin: 4px 0 0; }
.admin-shell .lc-signals { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.admin-shell .lc-signals li { display: grid; grid-template-columns: 18px minmax(0, 1fr); gap: 10px; align-items: start; }
.admin-shell .lc-signals li > svg { margin-top: 1px; color: var(--adm-text-3); }
.admin-shell .lc-signals li[data-tone="good"] > svg { color: var(--adm-good); }
.admin-shell .lc-signals li[data-tone="warn"] > svg { color: var(--adm-warn); }
.admin-shell .lc-signals li[data-tone="bad"] > svg { color: var(--adm-bad); }
.admin-shell .lc-signal-label { margin: 0; font-size: 0.85rem; font-weight: 500; color: var(--adm-text); }
.admin-shell .lc-signal-word { font-weight: 400; color: var(--adm-text-2); }
.admin-shell .lc-next { display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border-radius: var(--adm-radius-sm); background: var(--adm-accent-soft); color: var(--adm-text); font-size: 0.85rem; text-decoration: none; }
.admin-shell .lc-next > svg { flex: none; margin-top: 2px; color: var(--adm-accent); }
.admin-shell .lc-decide { display: flex; flex-direction: column; gap: 8px; }
.admin-shell .lc-decide-row { display: flex; flex-wrap: wrap; gap: 8px; }
.admin-shell .lc-decide-row .admin-btn-primary, .admin-shell .lc-decide-row .admin-btn-ghost { min-height: 44px; padding: 0 16px; }
.admin-shell .lc-plan { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.admin-shell .lc-plan li { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto; gap: 12px; align-items: start; padding: 12px 0; border-top: 1px solid var(--adm-line); }
.admin-shell .lc-plan li:first-child { border-top: 0; }
.admin-shell .lc-plan input[type="checkbox"] { width: 20px; height: 20px; margin: 2px 0 0; accent-color: var(--adm-accent); }
.admin-shell .lc-plan-title { margin: 0; font-size: 0.9rem; font-weight: 500; color: var(--adm-text); }
.admin-shell .lc-plan li[data-done="true"] .lc-plan-title { color: var(--adm-text-3); text-decoration: line-through; }
.admin-shell .lc-plan select { min-height: 40px; padding: 0 8px; font-size: 0.85rem; }
.admin-shell .lc-late { color: var(--adm-bad); font-weight: 500; }
.admin-shell .lc-hero-num { display: flex; align-items: baseline; gap: 8px; margin: 12px 0 4px; }
.admin-shell .lc-gauge { margin-top: 20px; }
.admin-shell .lc-track { position: relative; display: flex; gap: 2px; height: 12px; }
.admin-shell .lc-zone { display: block; height: 100%; border-radius: 3px; }
.admin-shell .lc-zone[data-first] { border-top-left-radius: 999px; border-bottom-left-radius: 999px; }
.admin-shell .lc-zone[data-last] { border-top-right-radius: 999px; border-bottom-right-radius: 999px; }
.admin-shell .lc-zone[data-z="loss"] { background: color-mix(in srgb, var(--adm-bad) 65%, transparent); }
.admin-shell .lc-zone[data-z="mid"] { background: color-mix(in srgb, var(--adm-warn) 65%, transparent); }
.admin-shell .lc-zone[data-z="good"] { background: color-mix(in srgb, var(--adm-good) 65%, transparent); }
.admin-shell .lc-mark { position: absolute; top: -6px; bottom: -6px; width: 2px; margin-left: -1px; border-radius: 2px; background: var(--adm-text); }
.admin-shell .lc-dot { position: absolute; top: 50%; width: 12px; height: 12px; margin: -6px 0 0 -6px; border-radius: 999px; background: var(--adm-accent); box-shadow: 0 0 0 2px var(--adm-surface); }
.admin-shell .lc-axis { display: flex; justify-content: space-between; margin-top: 8px; font-size: 0.75rem; color: var(--adm-text-3); font-variant-numeric: tabular-nums; }
.admin-shell .lc-legend { list-style: none; margin: 12px 0 0; padding: 0; display: grid; gap: 6px; font-size: 0.8rem; color: var(--adm-text-2); }
.admin-shell .lc-legend li { display: flex; align-items: center; gap: 8px; }
.admin-shell .lc-sw { flex: none; width: 10px; height: 10px; border-radius: 3px; }
.admin-shell .lc-kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 16px; }
.admin-shell .lc-kpi { min-width: 0; padding: 16px; border-radius: var(--adm-radius); background: var(--adm-surface); border: 1px solid var(--adm-line); }
.admin-shell .lc-kpi .mda-num { font-size: 1.4rem; font-variant-numeric: tabular-nums; }
.admin-shell .lc-details { margin-top: 16px; border-top: 1px solid var(--adm-line); padding-top: 12px; }
.admin-shell .lc-details > summary { cursor: pointer; min-height: 40px; display: flex; align-items: center; font-size: 0.85rem; font-weight: 500; color: var(--adm-text-2); }
.admin-shell .lc-rules { list-style: none; margin: 8px 0 0; padding: 0; }
.admin-shell .lc-rule { display: grid; grid-template-columns: 24px minmax(0, 1fr); gap: 12px; padding: 10px 0; border-top: 1px solid var(--adm-line); }
.admin-shell .lc-rule:first-child { border-top: 0; }
.admin-shell .lc-icon { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 999px; font-size: 0.75rem; font-weight: 700; }
.admin-shell .lc-icon[data-ok="true"] { background: var(--adm-good-soft); color: var(--adm-good); }
.admin-shell .lc-icon[data-ok="false"] { background: var(--adm-bad-soft); color: var(--adm-bad); }
.admin-shell .lc-icon[data-ok="null"] { background: var(--adm-surface-3); color: var(--adm-text-3); }
.admin-shell .lc-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.admin-shell .lc-actions .admin-btn-primary, .admin-shell .lc-actions .admin-btn-ghost { min-height: 44px; padding: 0 18px; }
.admin-shell .lc-actions .admin-btn-primary:disabled, .admin-shell .lc-decide-row button:disabled { opacity: 0.45; cursor: not-allowed; filter: none; }
.admin-shell .lc-msg { margin: 0; font-size: 0.82rem; }
.admin-shell .lc .mda-table th, .admin-shell .lc .mda-table td.r { white-space: nowrap; font-variant-numeric: tabular-nums; }
.admin-shell .lc-link { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; font-size: 0.85rem; font-weight: 500; color: var(--adm-accent); text-decoration: none; }
.admin-shell .lc-link:hover { text-decoration: underline; }
.admin-shell .lc-days button { min-width: 48px; padding: 0 10px; }
.admin-shell .lc-skip { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.admin-shell .lc-skip .lc-input-wrap { width: 200px; }
.admin-shell .lc-skip .admin-btn-ghost { min-height: 44px; padding: 0 16px; }
.admin-shell .lc-sched { display: flex; flex-direction: column; gap: 8px; margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--adm-line); }
.admin-shell .lc-sched-line { display: flex; gap: 8px; align-items: flex-start; margin: 0; font-size: 0.88rem; line-height: 1.45; color: var(--adm-text); }
.admin-shell .lc-sched-line > svg { flex: none; margin-top: 2px; color: var(--adm-text-3); }
.admin-shell .lc-sched-line[data-tone="good"] > svg { color: var(--adm-good); }
.admin-shell .lc-sched-line[data-tone="warn"] > svg { color: var(--adm-warn); }
.admin-shell .lc-sched-line[data-tone="bad"] > svg { color: var(--adm-bad); }
.admin-shell .lc-suggest { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; padding: 12px 16px; border-radius: var(--adm-radius-sm); background: var(--adm-surface-2); font-size: 0.85rem; color: var(--adm-text-2); }
.admin-shell .lc-suggest .admin-btn-ghost { min-height: 40px; padding: 0 14px; }
.admin-shell .lc-conflicts { display: flex; flex-direction: column; gap: 12px; margin-top: 16px; }
.admin-shell .lc-conflicts ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.admin-shell .lc-conflicts li { display: grid; grid-template-columns: 104px minmax(0, 1fr); gap: 12px; align-items: start; padding: 10px 0; border-top: 1px solid var(--adm-line); }
.admin-shell .lc-conflicts li .mda-pill { justify-self: start; }
.admin-shell .lc-conflict-title { margin: 0 0 2px; font-size: 0.88rem; font-weight: 500; color: var(--adm-text); overflow-wrap: anywhere; }
.admin-shell .lc-conflicts a { color: var(--adm-accent); }
.admin-shell .lc-versions { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.admin-shell .lc-versions li { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; padding: 10px 0; border-top: 1px solid var(--adm-line); font-size: 0.88rem; }
.admin-shell .lc-versions li:first-child { border-top: 0; }
.admin-shell .lc-versions a { color: var(--adm-text); font-weight: 500; }
.admin-shell .lc-dock { display: none; }
@media (max-width: 1080px) {
  .admin-shell .lc-layout { grid-template-columns: minmax(0, 1fr); }
  .admin-shell .lc-aside { position: static; max-height: none; overflow: visible; order: -1; }
  .admin-shell .lc-aside .lc-save { display: none; }
  .admin-shell .lc { padding-bottom: 80px; }
  .admin-shell .lc-nav { display: none; }
  .admin-shell .lc-nav-mobile { position: sticky; top: 0; z-index: 5; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 0; background: var(--adm-bg); font-size: 0.85rem; color: var(--adm-text-2); }
  .admin-shell .lc-nav-mobile a { display: inline-flex; align-items: center; gap: 4px; min-height: 44px; padding: 0 12px; border-radius: var(--adm-radius-sm); border: 1px solid var(--adm-border); color: var(--adm-text); text-decoration: none; white-space: nowrap; }
  .admin-shell .lc-dock { display: flex; position: fixed; left: 0; right: 0; bottom: 0; z-index: 40; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 16px calc(10px + env(safe-area-inset-bottom)); background: var(--adm-surface); border-top: 1px solid var(--adm-border); box-shadow: var(--adm-shadow); }
  .admin-shell .lc-dock .admin-btn-primary { min-height: 44px; padding: 0 18px; }
}
@media (max-width: 640px) {
  .admin-shell .lc-kpis { grid-template-columns: 1fr; gap: 8px; }
  .admin-shell .lc-kpi { padding: 12px; }
  .admin-shell .lc-row { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 44px; padding-bottom: 12px; border-bottom: 1px solid var(--adm-line); }
  .admin-shell .lc-row > :first-child { grid-column: 1 / 3; }
  .admin-shell .lc-row > :last-child { grid-column: 3; grid-row: 1; }
  .admin-shell .lc-row-opt > :nth-child(n + 2):not(:last-child), .admin-shell .lc-row-coach > :nth-child(n + 2):not(:last-child) { grid-column: auto; }
  .admin-shell .lc-row-head { display: none; }
  .admin-shell .lc-conflicts li { grid-template-columns: minmax(0, 1fr); gap: 6px; }
  .admin-shell .lc-days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); width: 100%; }
  .admin-shell .lc-days button { min-width: 0; padding: 0 2px; font-size: 0.8rem; }
  .admin-shell .lc-plan li { grid-template-columns: 28px minmax(0, 1fr); }
  .admin-shell .lc-plan li > :last-child { grid-column: 2; }
  .admin-shell .lc-verdict { font-size: 1.6rem; }
}
`;
