import { DAY_NAMES, hoursLabelOf, timeLabel } from "@/lib/launch-schedule";
import { seasonWeek, type ClashKind, type WeekProgram } from "@/lib/season-week";

const CLASH: Record<ClashKind, string> = { jp: "Tu es attendu aux deux", terrain: "Le même terrain, à la même heure", equipe: "En même temps : il faut deux équipes de coachs" };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const list = (days: number[]) => days.map((d) => DAY_NAMES[d - 1]).join(", ");

/** Le calendrier de la semaine du simulateur : ce qu'on offre, et quand JP travaille. */
export function SeasonWeekBoard({ season, programs, current }: { season: string; programs: WeekProgram[]; current: string | null }) {
  const w = seasonWeek(programs);
  return (
    <section className="mda-card sw" id="semaine">
      <style>{CSS}</style>
      <div>
        <h2>Calendrier de la semaine, {season || "sans saison"}</h2>
        <p className="ps-hint">Une semaine type : tes lancements et tes simulations. Touche un programme pour changer son jour, son heure ou son lieu.</p>
      </div>
      <div className="sw-key">
        <span><i data-jp="" /> JP travaille</span>
        <span><i /> Donné par l&apos;équipe</span>
        <span><i data-sim="" /> Simulation</span>
      </div>
      <p className="sw-total">
        <b>{hoursLabelOf(w.jpHours)}</b> par semaine pour toi{w.jpCampHours ? <>, et <b>{hoursLabelOf(w.jpCampHours)}</b> de plus pendant les semaines de camp</> : null}
      </p>
      {w.blocks.length ? (
        <div className="sw-week">
          {DAY_NAMES.map((name, i) => {
            const mine = w.blocks.filter((b) => b.day === i + 1);
            return (
              <div key={name} data-empty={mine.length ? undefined : ""}>
                <h3>{cap(name)}</h3>
                {mine.map((b) => (
                  <a key={b.id} href={b.id === current ? "#horaire" : `/admin/lancement/simulation?scenario=${b.id}#horaire`} data-jp={b.jp ? "" : undefined} data-sim={b.launched ? undefined : ""}>
                    <b>{b.start ? `${timeLabel(b.start)} à ${timeLabel(b.end)}` : "Heure à fixer"}</b>
                    <strong>{b.name}</strong>
                    <span>{b.location || "Lieu à choisir"}{b.camp ? ", semaines de camp" : ""}</span>
                    {b.jp ? <em>{b.jp === "seul" ? "JP" : "JP et l'équipe"}</em> : null}
                  </a>
                ))}
              </div>
            );
          })}
        </div>
      ) : <p>Aucun programme de cette saison n&apos;a encore de jour.</p>}
      {w.clashes.length ? (
        <ul className="sw-clash">
          {w.clashes.map((c) => <li key={c.names.join()} data-kind={c.kind}><strong>{cap(c.days.length === 5 && c.days[4] === 5 ? "du lundi au vendredi" : list(c.days))}</strong> : {c.names.join(" et ")}. {CLASH[c.kind]}.</li>)}
        </ul>
      ) : null}
      {w.blocks.length ? <p>Soirs sans programme : {list(w.freeEvenings) || "aucun"}. Tes soirs libres : {list(w.jpFreeEvenings) || "aucun"}.</p> : null}
      {w.unplaced.length ? (
        <div>
          <h3>Jour à choisir</h3>
          <ul className="sw-open">
            {w.unplaced.map((p) => <li key={p.id}><a href={p.id === current ? "#horaire" : `/admin/lancement/simulation?scenario=${p.id}#horaire`}>{p.name}</a>{p.jp ? <em>JP{p.hours ? `, ${hoursLabelOf(p.hours)} par séance` : ""}</em> : null}</li>)}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

const CSS = `
.admin-shell .ps .sw { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); scroll-margin-top: 80px; }
.admin-shell .sw p, .admin-shell .sw ul, .admin-shell .sw h3 { margin: 0; }
.admin-shell .sw h3 { font-size: 0.88rem; font-weight: 600; color: var(--adm-text-2); }
.admin-shell .sw-key { display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 0.85rem; color: var(--adm-text-2); }
.admin-shell .sw-key i { display: inline-block; width: 14px; height: 14px; border-radius: 4px; vertical-align: -2px; border: 1px solid var(--adm-accent); background: var(--adm-accent-soft); }
.admin-shell .sw-key i[data-jp] { border-color: var(--adm-warn); background: var(--adm-warn); }
.admin-shell .sw-key i[data-sim] { border-style: dashed; background: none; }
.admin-shell .sw-total b { font-size: 1.4rem; font-weight: 700; color: var(--adm-text); font-variant-numeric: tabular-nums; }
.admin-shell .sw-week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); border: 1px solid var(--adm-line); border-radius: 12px; overflow: hidden; }
.admin-shell .sw-week > div { min-width: 0; padding: 10px 8px; display: grid; gap: 8px; align-content: start; }
.admin-shell .sw-week > div + div { border-left: 1px solid var(--adm-line); }
.admin-shell .ps .sw-week a { display: grid; gap: 4px; padding: 10px 8px; border: 1px solid var(--adm-accent); border-left-width: 4px; border-radius: 10px; background: var(--adm-accent-soft); color: var(--adm-text); text-decoration: none; font-size: 0.85rem; line-height: 1.3; overflow-wrap: anywhere; }
.admin-shell .ps .sw-week a[data-jp] { border-color: var(--adm-warn); background: color-mix(in srgb, var(--adm-warn) 14%, var(--adm-surface)); }
.admin-shell .ps .sw-week a[data-sim] { border-style: dashed; border-left-style: solid; }
.admin-shell .sw-week b { font-size: 0.8rem; font-variant-numeric: tabular-nums; }
.admin-shell .sw em { justify-self: start; padding: 2px 8px; border-radius: 6px; font-style: normal; font-weight: 600; font-size: 0.8rem; color: var(--adm-surface); background: var(--adm-warn); }
.admin-shell .sw-clash, .admin-shell .sw-open { list-style: none; padding: 0; display: grid; gap: 6px; }
.admin-shell .sw-clash li { padding: 10px 12px; border-radius: 10px; border: 1px solid var(--adm-warn); color: var(--adm-text); }
.admin-shell .sw-clash li[data-kind="jp"], .admin-shell .sw-clash li[data-kind="terrain"] { border-color: var(--adm-bad); }
.admin-shell .sw-open li { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; min-height: 44px; border-top: 1px solid var(--adm-line); }
@media (max-width: 1080px) {
  .admin-shell .sw-week { grid-template-columns: minmax(0, 1fr); }
  .admin-shell .sw-week > div { padding: 12px; }
  .admin-shell .sw-week > div + div { border-left: 0; border-top: 1px solid var(--adm-line); }
  .admin-shell .sw-week > div[data-empty] { display: none; }
}
`;
