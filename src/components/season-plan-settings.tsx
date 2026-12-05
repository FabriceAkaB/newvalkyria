"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { dollars } from "@/lib/launch-calculator";
import { DEFAULT_SEASON_SETTINGS, NO_SEASON, SEASON_FILLS, type SeasonLine, type SeasonSettings } from "@/lib/season-budget";

const toCents = (s: string) => Math.round((Number(s.replace(/\s/g, "").replace(",", ".")) || 0) * 100);
const showCents = (c: number) => (c ? String(Math.round(c) / 100).replace(".", ",") : "");

/** Les réglages d'un plan de saison (déplacés de la fiche du projet, 4 déc. 2026) : quels programmes comptent, le
 *  remplissage, ton salaire, les autres charges, ce que vaut ton heure et la saison comptable liée. Chaque choix
 *  s'enregistre tout seul, puis la page se recalcule. */
export function SeasonPlanSettings({
  season,
  initial,
  lines,
  accountingSeasons
}: {
  season: string;
  initial: SeasonSettings | null;
  lines: (SeasonLine & { why: string | null })[];
  accountingSeasons: { id: string; label: string }[];
}) {
  const router = useRouter();
  const [settings, setSettings] = useState<SeasonSettings>(initial ?? DEFAULT_SEASON_SETTINGS);
  const [salary, setSalary] = useState(showCents(settings.jpSalaryCents));
  const [other, setOther] = useState(showCents(settings.otherChargesCents));
  const [hourValue, setHourValue] = useState(showCents(settings.jpHourValueCents));
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const dirty = useRef(false);

  useEffect(() => {
    if (!dirty.current) return;
    const t = setTimeout(async () => {
      setState("saving");
      try {
        const res = await fetch("/api/admin/calculateur", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "season", season, settings }) });
        if (!res.ok) throw new Error();
        setState("saved");
        dirty.current = false;
        router.refresh();
      } catch {
        setState("error");
      }
    }, 900);
    return () => clearTimeout(t);
  }, [settings, season, router]);

  const update = (patch: Partial<SeasonSettings>) => {
    dirty.current = true;
    setState("idle");
    setSettings((s) => ({ ...s, ...patch }));
  };
  const excluded = new Set(settings.excluded);

  return (
    <section className="mda-card" aria-labelledby="sp-settings">
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-start", justifyContent: "space-between" }}>
        <div>
          <h2 className="mda-h2" id="sp-settings" style={{ margin: 0 }}>
            Tes réglages pour {season}
          </h2>
          <p className="mda-sub" style={{ margin: "4px 0 0" }}>
            Coche les projets sur lesquels tu mises : leurs bénéfices s’additionnent, puis ton salaire et les charges de la saison.
          </p>
        </div>
        <div className="sps-seg" role="group" aria-label="Remplissage">
          {SEASON_FILLS.map((f) => (
            <button key={f.key} type="button" aria-pressed={settings.fill === f.key} onClick={() => update({ fill: f.key })}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <ul className="sps-list">
        {lines.map((l) => {
          const counted = !excluded.has(l.id);
          return (
            <li key={l.id}>
              <label>
                <input
                  type="checkbox"
                  checked={counted && l.live}
                  disabled={!l.live}
                  onChange={(e) => update({ excluded: e.target.checked ? settings.excluded.filter((x) => x !== l.id) : [...settings.excluded, l.id] })}
                />
                <span>
                  <strong>{l.name}</strong>
                  <span className="mda-muted"> · {l.why ?? `${l.count} inscriptions, ${dollars(l.profitCents)} de bénéfice`}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      <div className="sps-fields">
        <label>
          <span>Ton salaire pour la saison</span>
          <span className="sps-unit">
            <input className="admin-input" inputMode="decimal" value={salary} placeholder="0" onChange={(e) => (setSalary(e.target.value), update({ jpSalaryCents: toCents(e.target.value) }))} />$
          </span>
          <small>Coût total pour l’entreprise</small>
        </label>
        <label>
          <span>Autres charges de la saison</span>
          <span className="sps-unit">
            <input className="admin-input" inputMode="decimal" value={other} placeholder="0" onChange={(e) => (setOther(e.target.value), update({ otherChargesCents: toCents(e.target.value) }))} />$
          </span>
          <small>Comptable, logiciels, assurance générale…</small>
        </label>
        <label>
          <span>Ce que vaut ton heure</span>
          <span className="sps-unit">
            <input className="admin-input" inputMode="decimal" value={hourValue} placeholder="50" onChange={(e) => (setHourValue(e.target.value), update({ jpHourValueCents: toCents(e.target.value) }))} />$/h
          </span>
          <small>Pour le coût d’opportunité de ton temps</small>
        </label>
        <label>
          <span>Saison comptable liée</span>
          <select className="admin-input" value={settings.seasonKey ?? ""} onChange={(e) => update({ seasonKey: e.target.value || null })}>
            <option value="">Pas encore liée</option>
            {accountingSeasons.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
          <small>Pour comparer le budget aux dépenses de Revenus</small>
        </label>
      </div>
      {season === NO_SEASON ? (
        <p className="mda-muted" style={{ margin: "12px 0 0", fontSize: "0.8125rem" }}>
          Pour séparer l’été 2027 et l’hiver 2027-2028 : ouvre chaque projet et choisis sa période à l’étape 1.
        </p>
      ) : null}
      <p className="mda-muted" role="status" style={{ margin: "12px 0 0", fontSize: "0.8125rem" }}>
        {state === "saving" ? "Enregistrement…" : state === "saved" ? "Enregistré." : state === "error" ? "Pas enregistré : réessaie dans un moment." : "Chaque choix s’enregistre tout seul."}
      </p>
      <style>{CSS}</style>
    </section>
  );
}

const CSS = `
.sps-seg { display: inline-flex; border: 1px solid var(--adm-border); border-radius: 8px; overflow: hidden; }
.sps-seg button { min-height: 40px; padding: 0 12px; border: 0; background: var(--adm-surface); color: var(--adm-text-2); font: inherit; font-size: 0.8125rem; cursor: pointer; }
.sps-seg button + button { border-left: 1px solid var(--adm-border); }
.sps-seg button[aria-pressed="true"] { background: var(--adm-accent-soft); color: var(--adm-accent); font-weight: 600; }
.sps-list { list-style: none; margin: 16px 0 0; padding: 0; display: grid; gap: 2px; }
.sps-list label { display: flex; gap: 10px; align-items: center; min-height: 44px; padding: 4px 8px; border-radius: 8px; cursor: pointer; font-size: 0.875rem; }
.sps-list label:hover { background: var(--adm-surface-2); }
.sps-list input { width: 18px; height: 18px; accent-color: var(--adm-accent); flex: none; }
.sps-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px; margin-top: 16px; }
.sps-fields label { display: grid; gap: 4px; font-size: 0.8125rem; color: var(--adm-text-2); }
.sps-fields label > span:first-child { color: var(--adm-text); font-weight: 500; }
.sps-fields small { font-size: 0.75rem; color: var(--adm-text-3); }
.sps-unit { display: flex; align-items: center; gap: 6px; color: var(--adm-text-2); }
.sps-unit input { flex: 1; min-height: 44px; text-align: right; font-variant-numeric: tabular-nums; }
.sps-fields select { min-height: 44px; }
`;
