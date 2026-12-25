import type { Seats } from "@/lib/program-demand";
import { seatBar } from "@/lib/season-launch";

/** Places d'un programme d'après les réponses des parents : sûres, peut-être, libres ; un clic montre les prénoms. */
export function ProgramSeats({ capacity, seats, source }: { capacity: number; seats: Seats; source?: string }) {
  const b = seatBar(capacity, seats.sure.length, seats.probable.length);
  const w = (n: number) => ({ width: `${capacity ? (n / capacity) * 100 : 0}%` });
  const lists: [string, string[]][] = [["Sûres", seats.sure], ["Peut-être", seats.probable], ["Non", seats.non], ["Pas répondu", seats.silent]];
  const total = lists.reduce((s, [, l]) => s + l.length, 0);
  return (
    <div className="pg-seats">
      <style>{CSS}</style>
      {capacity > 0 ? (
        <div className="pg-bar" role="img" aria-label={`${b.sure} sûres, ${b.probable} peut-être, ${b.free} libres sur ${capacity} places`}>
          <i data-k="sure" style={w(b.sure)} />
          <i data-k="probable" style={w(b.probable)} />
        </div>
      ) : null}
      <p>
        <span><i data-k="sure" /> <b>{seats.sure.length}</b> sûres</span>
        <span><i data-k="probable" /> <b>{seats.probable.length}</b> peut-être</span>
        {capacity > 0 ? <span><i data-k="free" /> <b>{b.free}</b> places libres{b.over ? `, ${b.over} de trop` : ""}</span> : null}
        {seats.non.length ? <span><b>{seats.non.length}</b> non</span> : null}
        {seats.silent.length ? <span><b>{seats.silent.length}</b> pas répondu</span> : null}
      </p>
      {total ? (
        <details>
          <summary>Voir les filles</summary>
          {source ? <p>Réponses lues : {source}.</p> : null}
          {lists.filter(([, l]) => l.length).map(([label, l]) => (
            <p key={label}>
              <b>{label} ({l.length})</b> {l.join(", ")}
            </p>
          ))}
          {seats.elsewhere ? <p>{seats.elsewhere} de ces filles {seats.elsewhere > 1 ? "ont" : "a"} aussi coché un autre lieu ou une autre plage.</p> : null}
          {seats.moved ? <p>{seats.moved} filles de l&apos;avancé ont voté ici aussi : elles sont comptées dans l&apos;Académie.</p> : null}
        </details>
      ) : null}
    </div>
  );
}

const CSS = `
.admin-shell .pg-seats { display: grid; gap: 8px; min-width: 0; font-size: 0.85rem; color: var(--adm-text-2); }
.admin-shell .pg-seats p { margin: 0; line-height: 1.55; }
.admin-shell .pg-seats > p { display: flex; flex-wrap: wrap; gap: 4px 16px; }
.admin-shell .pg-seats b { font-size: inherit; font-weight: 600; color: var(--adm-text); }
.admin-shell .pg-bar { display: flex; gap: 2px; height: 10px; border-radius: 999px; overflow: hidden; background: var(--adm-surface-3); }
.admin-shell .pg-seats p i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 2px; }
.admin-shell .pg-seats [data-k="sure"] { background: var(--adm-accent); }
.admin-shell .pg-seats [data-k="probable"] { background: color-mix(in srgb, var(--adm-accent) 40%, var(--adm-surface)); }
.admin-shell .pg-seats [data-k="free"] { background: var(--adm-surface-3); box-shadow: inset 0 0 0 1px var(--adm-border); }
.admin-shell .pg-seats summary { min-height: 40px; display: inline-flex; align-items: center; color: var(--adm-accent); font-weight: 500; cursor: pointer; }
.admin-shell .pg-seats details[open] { display: grid; gap: 8px; }
.admin-shell .pg-seats details p { margin-bottom: 6px; }
`;
