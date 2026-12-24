"use client";

import { CalendarDays, Lightbulb, Plus, Sparkles, Trash2, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { safeFetch } from "@/lib/admin-post";
import { catalogCents, catalogLeft, toFundIdea, type CatalogIdea } from "@/lib/fund-catalog";
import { campaignCalendar, IDEA_STATUSES, ideaPotential, ideaRaised, isActivity, isTournamentIdea, sortIdeas, TRIP_PROJECT, type Campaign, type FundIdea, type FundMeeting, type FundProject, type IdeaStatus, type Pot } from "@/lib/fundraising";
import { dollars } from "@/lib/launch-calculator";

/** La campagne de financement d'un projet, pour que tout le monde comprenne : la cagnotte et la part de chacune, le
 *  calendrier (activités et réunions), puis la boîte à idées. */

const show = (n: number | null, scale = 1) => (n === null ? "" : String(n / scale).replace(".", ","));
const read = (s: string, scale = 1) => {
  const t = s.replace(/[\s $]/g, "").replace(",", ".");
  const n = Number(t);
  return t && Number.isFinite(n) && n >= 0 ? Math.round(n * scale) : null;
};
const day = (iso: string) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "");
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
const s = (n: number) => (n > 1 ? "s" : "");

/** Un geste = un enregistrement, puis la page relit les vrais totaux. */
function useAct() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const act = async (body: Record<string, unknown>, after?: () => void) => {
    setBusy(true);
    setErr(null);
    try {
      const res = await safeFetch("/api/admin/suivis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Pas enregistré : réessaie dans un moment.");
      after?.();
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  };
  return { busy, act, error: err ? <p role="alert" style={{ margin: 0, color: "var(--adm-bad)" }}>{err}</p> : null };
}

function Gifts({ idea }: { idea: FundIdea }) {
  const { busy, act, error } = useAct();
  const [amount, setAmount] = useState("");
  const [on, setOn] = useState(today());
  const [note, setNote] = useState("");
  const cents = read(amount, 100);
  return (
    <div>
      {idea.gifts.length ? (
        <ul className="fi-list">
          {idea.gifts.map((g) => (
            <li key={g.id}>
              <span>{g.note || "Montant reçu"}<small>{[day(g.on), g.by && `noté par ${g.by}`].filter(Boolean).join(" · ")}</small></span>
              <b>{dollars(g.cents)}</b>
              <button type="button" className="fi-x" aria-label={`Effacer ${dollars(g.cents)}`} disabled={busy} onClick={() => confirm(`Effacer ce montant de ${dollars(g.cents)} ?`) && act({ action: "gift-remove", ideaId: idea.id, giftId: g.id })}>
                <Trash2 size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <form
        className="fi-grid"
        onSubmit={(e) => {
          e.preventDefault();
          if (cents) void act({ action: "gift", ideaId: idea.id, cents, on, note }, () => (setAmount(""), setNote("")));
        }}
      >
        <label><span>Montant reçu ($)</span><input className="admin-input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
        <label><span>Reçu le</span><input className="admin-input" type="date" required value={on} onChange={(e) => setOn(e.target.value)} /></label>
        <label><span>De qui ou de quoi</span><input className="admin-input" maxLength={160} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <button type="submit" className="admin-btn-primary" disabled={busy || !cents}>Ajouter ce montant</button>
      </form>
      {error}
    </div>
  );
}

function Idea({ idea }: { idea: FundIdea }) {
  const { busy, act, error } = useAct();
  const [x, setX] = useState(idea);
  const p = ideaPotential(x);
  const active = isActivity(idea);
  const up = (y: Partial<FundIdea>) => setX({ ...x, ...y });
  return (
    <details>
      <summary>
        <span>
          <strong>{idea.title}</strong>
          <small>{active ? (idea.on ? day(idea.on) : idea.when ? `${idea.when}, date à choisir` : "date à choisir") : [IDEA_STATUSES.find((y) => y.key === idea.status)?.label, idea.by ? `idée de ${idea.by}` : ""].filter(Boolean).join(" · ")}</small>
        </span>
        <span style={{ textAlign: "right" }}>
          {active ? <b>{dollars(ideaRaised(idea))}</b> : null}
          <small>{p ? `${active ? "sur " : ""}${dollars(p.cents)}${p.atMost ? " au maximum" : ""}` : "à chiffrer"}</small>
        </span>
      </summary>
      <div className="fi-in">
        {idea.detail ? <p style={{ margin: 0, whiteSpace: "pre-line" }}>{idea.detail}</p> : null}
        {idea.before ? <p className="fi-before"><strong>À régler avant :</strong> {idea.before}</p> : null}
        {active ? <Gifts idea={idea} /> : (
          <div className="fi-act">
            <button type="button" className="admin-btn-primary" disabled={busy || (idea.status === "verifier")} onClick={() => act({ action: "idea", idea: { ...idea, status: "oui" } })}>On y va</button>
            {idea.status !== "non" ? <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => act({ action: "idea", idea: { ...idea, status: "non" } })}>Non</button> : null}
          </div>
        )}
        <details className="fi-edit">
          <summary>Changer</summary>
          <div className="fi-grid">
            <label><span>Nom</span><input className="admin-input" maxLength={120} value={x.title} onChange={(e) => up({ title: e.target.value })} /></label>
            <label><span>Date</span><input className="admin-input" type="date" value={x.on ?? ""} onChange={(e) => up({ on: e.target.value || null })} /></label>
            <label><span>État</span>
              <select className="admin-input" value={x.status} onChange={(e) => up({ status: e.target.value as IdeaStatus })}>
                {IDEA_STATUSES.map((y) => <option key={y.key} value={y.key}>{y.label}</option>)}
              </select>
            </label>
            {isTournamentIdea(x.id) ? null : (
              <>
                <label><span>Ramassé par fille ($)</span><input className="admin-input" inputMode="decimal" defaultValue={show(x.perGirlCents, 100)} onChange={(e) => up({ perGirlCents: read(e.target.value, 100) })} /></label>
                <label><span>Nombre de filles</span><input className="admin-input" inputMode="numeric" defaultValue={show(x.girls)} onChange={(e) => up({ girls: read(e.target.value) })} /></label>
                <label><span>Ce que ça coûte ($)</span><input className="admin-input" inputMode="decimal" placeholder="à trouver" defaultValue={show(x.costCents, 100)} onChange={(e) => up({ costCents: read(e.target.value, 100) })} /></label>
              </>
            )}
          </div>
          <label><span>Comment ça marche</span><textarea className="admin-input" rows={3} maxLength={800} value={x.detail} onChange={(e) => up({ detail: e.target.value })} /></label>
          <button type="button" className="admin-btn-primary" disabled={busy || !x.title.trim() || JSON.stringify(x) === JSON.stringify(idea)} onClick={() => act({ action: "idea", idea: x })}>Enregistrer</button>
        </details>
        {error}
      </div>
    </details>
  );
}

const EFFORT: Record<CatalogIdea["effort"], string> = { Facile: "peu de travail", Moyen: "travail moyen", Gros: "gros travail" };

function Suggestion({ c, girls }: { c: CatalogIdea; girls: number }) {
  const { busy, act, error } = useAct();
  const cents = catalogCents(c, girls);
  return (
    <details>
      <summary>
        <span>
          <strong>{c.title}</strong>
          <small>{c.pitch}</small>
          {c.pick ? <span className="mda-pill" data-tone="accent" style={{ marginTop: 6 }}>À lancer en premier</span> : null}
        </span>
        <span style={{ textAlign: "right" }}>
          <b>{cents === null ? "Coup de pouce" : dollars(cents)}</b>
          {cents === null ? null : <small>avant les coûts</small>}
          <small>{EFFORT[c.effort]}</small>
        </span>
      </summary>
      <div className="fi-in">
        <ol style={{ margin: 0, paddingLeft: 22, listStyle: "decimal" }}>{c.steps.map((x) => <li key={x}>{x}</li>)}</ol>
        <p style={{ margin: 0 }}><strong>Pourquoi ça marche :</strong> {c.why}</p>
        <p style={{ margin: 0 }}><strong>Notre calcul :</strong> {c.math}</p>
        {c.proof ? <p style={{ margin: 0 }}><strong>Ailleurs :</strong> {c.proof.text} <a href={c.proof.url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--adm-accent)", textDecoration: "underline" }}>{c.proof.site}</a></p> : null}
        <p className="fi-before"><strong>À régler avant :</strong> {c.before}</p>
        <div className="fi-act"><button type="button" className="admin-btn-primary" disabled={busy} onClick={() => act({ action: "idea", idea: toFundIdea(c, girls) })}>On la garde</button></div>
        {error}
      </div>
    </details>
  );
}

function Meeting({ m, onDone }: { m: FundMeeting | null; onDone?: () => void }) {
  const { busy, act, error } = useAct();
  const [x, setX] = useState(m ?? { id: "", on: "", time: "", place: "", topic: "", notes: "" });
  return (
    <form
      className="fi-in"
      onSubmit={(e) => {
        e.preventDefault();
        void act({ action: "meeting", ...x, id: x.id || undefined }, onDone);
      }}
    >
      <div className="fi-grid">
        <label><span>Date</span><input className="admin-input" type="date" required value={x.on} onChange={(e) => setX({ ...x, on: e.target.value })} /></label>
        <label><span>Heure</span><input className="admin-input" type="time" value={x.time} onChange={(e) => setX({ ...x, time: e.target.value })} /></label>
        <label><span>Lieu ou lien</span><input className="admin-input" maxLength={120} value={x.place} onChange={(e) => setX({ ...x, place: e.target.value })} /></label>
        <label><span>Sujet</span><input className="admin-input" maxLength={160} value={x.topic} onChange={(e) => setX({ ...x, topic: e.target.value })} /></label>
      </div>
      {m ? <label><span>Ce qui a été décidé</span><textarea className="admin-input" rows={3} maxLength={1000} value={x.notes} onChange={(e) => setX({ ...x, notes: e.target.value })} /></label> : null}
      <div className="fi-act">
        <button type="submit" className="admin-btn-primary" disabled={busy || !x.on}>Enregistrer</button>
        {m ? <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => confirm("Effacer cette réunion ?") && act({ action: "meeting-remove", id: m.id })}>Effacer</button> : null}
      </div>
      {error}
    </form>
  );
}

export function FundIdeas({ ideas, trip, pot, campaign, candidates }: { ideas: FundIdea[]; trip: FundProject; pot: Pot; campaign: Campaign; candidates: string[] }) {
  const { busy, act, error } = useAct();
  const [newIdea, setNewIdea] = useState("");
  const [girl, setGirl] = useState("");
  const [meeting, setMeeting] = useState(false);
  const calendar = campaignCalendar(ideas, campaign.meetings);
  const box = sortIdeas(ideas.filter((x) => !isActivity(x)));
  const staying = campaign.girls.filter((g) => !g.leftOn);
  const free = candidates.filter((c) => !campaign.girls.some((g) => g.name === c));
  const left = catalogLeft(ideas, trip.girls);
  const missing = Math.max(0, trip.goalCents - trip.raisedCents);
  return (
    <div className="fi">
      <style>{CSS}</style>
      <header>
        <p className="mda-eyebrow">{trip.title}</p>
        <h1 className="mda-h1">Campagne de financement</h1>
      </header>

      <section className="mda-card">
        <h2 className="mda-h2">Argent collecté grâce au projet</h2>
        <p className="fi-big">{dollars(pot.totalCents)}</p>
        <div className="fi-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={trip.pct} aria-label="Argent collecté sur l'objectif"><span style={{ width: `${trip.pct}%` }} /></div>
        <p style={{ margin: 0 }}>{trip.goalCents ? (missing ? `Il reste ${dollars(missing)} à ramasser pour atteindre l'objectif de ${dollars(trip.goalCents)}.` : `Objectif de ${dollars(trip.goalCents)} atteint.`) : "L'objectif apparaît dès qu'une activité est retenue."}</p>
        <dl className="fi-three">
          <div><dt>Prix du voyage, par joueuse</dt><dd>{dollars(pot.priceCents)}</dd></div>
          <div><dt>Part de chaque joueuse</dt><dd className="fi-good">−{dollars(pot.shareCents)}</dd></div>
          <div><dt>Reste à payer par famille</dt><dd>{dollars(pot.leftCents)}</dd></div>
        </dl>
        <small>{pot.planned ? `Calculé pour les ${pot.sharing} places prévues, tant qu'aucune joueuse n'est confirmée.` : `Partagé également entre les ${pot.sharing} joueuses confirmées.`}{pot.restCents ? ` ${(pot.restCents / 100).toFixed(2).replace(".", ",")} $ restent dans la cagnotte.` : ""}</small>
      </section>

      <section className="mda-card">
        <div className="fi-head">
          <h2 className="mda-h2"><CalendarDays size={18} aria-hidden /> Calendrier</h2>
          <button type="button" className="admin-btn-ghost" onClick={() => setMeeting(!meeting)}><Plus size={16} aria-hidden /> Ajouter une réunion</button>
        </div>
        {meeting ? <Meeting m={null} onDone={() => setMeeting(false)} /> : null}
        <div className="fi-rows">
          {calendar.map((c) =>
            c.kind === "activite" ? (
              <Idea key={`${c.idea.id}-${JSON.stringify(c.idea)}`} idea={c.idea} />
            ) : (
              <details key={`${c.meeting.id}-${JSON.stringify(c.meeting)}`}>
                <summary>
                  <span>
                    <strong>Réunion{c.meeting.topic ? ` : ${c.meeting.topic}` : ""}</strong>
                    <small>{[day(c.on), c.meeting.time.replace(":", " h "), c.meeting.place].filter(Boolean).join(" · ")}</small>
                  </span>
                  <small>{c.on < today() ? "passée" : "à venir"}</small>
                </summary>
                <Meeting m={c.meeting} />
              </details>
            )
          )}
        </div>
      </section>

      <section className="mda-card">
        <h2 className="mda-h2"><Lightbulb size={18} aria-hidden /> Boîte à idées</h2>
        <form
          className="fi-add"
          onSubmit={(e) => {
            e.preventDefault();
            if (newIdea.trim()) void act({ action: "idea", idea: { id: crypto.randomUUID(), title: newIdea, project: TRIP_PROJECT, status: "idee", girls: trip.girls || null } }, () => setNewIdea(""));
          }}
        >
          <input className="admin-input" aria-label="Ton idée" placeholder="Ton idée pour ramasser de l'argent" maxLength={120} value={newIdea} onChange={(e) => setNewIdea(e.target.value)} />
          <button type="submit" className="admin-btn-primary" disabled={busy || !newIdea.trim()}>Ajouter</button>
        </form>
        <div className="fi-rows">{box.map((x) => <Idea key={`${x.id}-${JSON.stringify(x)}`} idea={x} />)}</div>
      </section>

      {left.length ? (
        <section id="idees" className="mda-card">
          <div>
            <h2 className="mda-h2"><Sparkles size={18} aria-hidden /> Idées à essayer</h2>
            <p style={{ margin: "6px 0 0" }}>« On la garde » met l&apos;idée dans la boîte à idées, où tu choisis la date et le coût. Les montants sont des hypothèses{trip.girls ? ` pour ${trip.girls} filles` : ""}, pas des promesses.</p>
          </div>
          {([["prouvee", "Celles qui marchent le mieux ailleurs"], ["originale", "Les originales, à notre image"]] as const).map(([kind, title]) => {
            const list = left.filter((c) => c.kind === kind);
            return list.length ? (
              <div key={kind}>
                <h3 style={{ margin: "0 0 6px", fontSize: "1rem", fontWeight: 700 }}>{title}</h3>
                <div className="fi-rows">{list.map((c) => <Suggestion key={c.key} c={c} girls={trip.girls} />)}</div>
              </div>
            ) : null;
          })}
          <small>L&apos;académie est une entreprise : aucun reçu d&apos;impôt pour un don. Le dire clairement aux donateurs, et écrire que l&apos;argent va au voyage.</small>
        </section>
      ) : null}

      <section className="mda-card">
        <h2 className="mda-h2"><Users size={18} aria-hidden /> Joueuses du voyage ({staying.length})</h2>
        <p style={{ margin: 0 }}>L&apos;argent est à tout le groupe. Si une joueuse ne continue pas, sa part est partagée également entre les autres.</p>
        <form
          className="fi-add"
          onSubmit={(e) => {
            e.preventDefault();
            if (girl.trim()) void act({ action: "girl-add", name: girl }, () => setGirl(""));
          }}
        >
          <input className="admin-input" list="fi-girls" aria-label="Joueuse confirmée" placeholder="Prénom et initiale" maxLength={60} value={girl} onChange={(e) => setGirl(e.target.value)} />
          <datalist id="fi-girls">{free.map((c) => <option key={c} value={c} />)}</datalist>
          <button type="submit" className="admin-btn-primary" disabled={busy || !girl.trim()}>Confirmer</button>
        </form>
        {error}
        {staying.length ? (
          <ul className="fi-list">
            {staying.map((g) => (
              <li key={g.id}>
                <span>{g.name}</span>
                <b>{dollars(pot.shareCents)}</b>
                <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => confirm(`${g.name} ne continue pas ? Sa part de ${dollars(pot.shareCents)} sera partagée entre les ${staying.length - 1} autres.`) && act({ action: "girl-left", id: g.id, on: today() })}>Ne continue pas</button>
              </li>
            ))}
          </ul>
        ) : null}
        {pot.departures.length ? (
          <ul className="fi-list">
            {pot.departures.map((d) => (
              <li key={d.girl.id}>
                <span>
                  {d.girl.name} ne continue pas
                  <small>{day(d.girl.leftOn!)} · sa part de {dollars(d.shareCents)}{d.others ? ` donne ${dollars(d.eachCents)} de plus à chacune des ${d.others} autre${s(d.others)}` : " reste dans la cagnotte"}</small>
                </span>
                <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => act({ action: "girl-left", id: d.girl.id, on: null })}>Elle revient</button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}

const CSS = `
.admin-shell .fi { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); font-variant-numeric: tabular-nums; }
.admin-shell .fi .mda-card { display: grid; gap: 14px; margin: 0; grid-template-columns: minmax(0, 1fr); }
.admin-shell .fi h2 { margin: 0; display: flex; align-items: center; gap: 8px; }
.admin-shell .fi small { display: block; color: var(--adm-text-3); font-size: 0.82rem; font-weight: 400; }
.admin-shell .fi-big { margin: 0; font-size: clamp(2.4rem, 9vw, 3.2rem); line-height: 1.1; font-weight: 700; }
.admin-shell .fi-bar { height: 14px; border-radius: 7px; background: var(--adm-surface-2); border: 1px solid var(--adm-line); overflow: hidden; }
.admin-shell .fi-bar span { display: block; height: 100%; background: var(--adm-good); }
.admin-shell .fi-three { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr)); margin: 0; padding-top: 14px; border-top: 1px solid var(--adm-line); }
.admin-shell .fi-three dt { color: var(--adm-text-2); font-size: 0.9rem; }
.admin-shell .fi-three dd { margin: 0; font-size: 1.5rem; font-weight: 700; }
.admin-shell .fi-good { color: var(--adm-good); }
.admin-shell .fi-head { display: flex; flex-wrap: wrap; gap: 10px; justify-content: space-between; align-items: center; }
.admin-shell .fi-rows > details { border-top: 1px solid var(--adm-line); }
.admin-shell .fi summary { display: flex; justify-content: space-between; align-items: center; gap: 16px; min-height: 56px; padding: 8px 0; cursor: pointer; }
.admin-shell .fi summary > :first-child { min-width: 0; }
.admin-shell .fi summary > :last-child { flex-shrink: 0; }
.admin-shell .fi-in { display: grid; gap: 14px; padding: 4px 0 16px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .fi-before { margin: 0; padding: 12px 14px; border-radius: 10px; background: var(--adm-surface-2); border: 1px solid var(--adm-line); }
.admin-shell .fi-edit > summary { min-height: 44px; color: var(--adm-text-2); }
.admin-shell .fi-edit[open] { display: grid; gap: 12px; }
.admin-shell .fi-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 190px), 1fr)); }
.admin-shell .fi label { display: grid; gap: 4px; font-size: 0.85rem; }
.admin-shell .fi input, .admin-shell .fi select, .admin-shell .fi textarea { width: 100%; min-width: 0; min-height: 44px; font-size: 1rem; }
.admin-shell .fi button { min-height: 44px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; justify-self: start; }
.admin-shell .fi-grid button { align-self: end; justify-self: stretch; }
.admin-shell .fi-act { display: flex; flex-wrap: wrap; gap: 8px; }
.admin-shell .fi-add { display: flex; gap: 8px; }
.admin-shell .fi-list { list-style: none; margin: 0 0 12px; padding: 0; }
.admin-shell .fi-list li { display: flex; align-items: center; gap: 12px; padding: 8px 0; border-top: 1px solid var(--adm-line); }
.admin-shell .fi-list li > span { flex: 1; min-width: 0; }
.admin-shell .fi-x { width: 44px; border: 0; background: none; color: var(--adm-text-3); cursor: pointer; }
`;
