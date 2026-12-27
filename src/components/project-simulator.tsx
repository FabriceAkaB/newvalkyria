"use client";

import { ArrowLeft, Check, CircleAlert, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { LevelPill } from "@/components/credibility-pill";
import { byCredibility } from "@/lib/project-credibility";
import { ProgramSeats } from "@/components/program-seats";
import { safeFetch } from "@/lib/admin-post";
import { EMPTY_INPUTS, PROGRAM_TITLES, computeLaunch, dollars, joinWords, marginLabel, normalizeInputs, roundMargin, TARGET_MARGIN } from "@/lib/launch-calculator";
import type { LaunchScenario } from "@/lib/launch-scenarios-repo";
import { NO_SEATS, ADVANCED, demandOptions, guessDemand, seatsFor, type SeatSource } from "@/lib/program-demand";
import { FILL_ROWS, formOf, hiddenCosts, inputsOf, officerVerdict, type SimForm } from "@/lib/project-simulator";

export interface SimRow {
  id: string;
  name: string;
  season: string;
  camp: boolean;
  priceCents: number;
  capacity: number;
  margin: number | null;
  launched: boolean;
  proven: boolean;
  base: boolean;
  /** Réponses des parents reliées à ce programme. */
  link: string | null;
}

const read = (s: string) => {
  const n = Number(s.replace(/[\s\u00a0\u202f$]/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const show = (n: number) => (n ? String(Math.round(n * 100) / 100).replace(".", ",") : "");
const apercu = (season: string) => `/admin/lancement/saison?saison=${encodeURIComponent(season)}`;

/** Un nombre tapé librement (« 12,50 ») ; `money` = en dollars à l'écran, en cents dans la fiche. */
function Num({ label, value, onChange, unit, money, whole }: { label: string; value: number; onChange: (n: number) => void; unit?: string; money?: boolean; whole?: boolean }) {
  const [text, setText] = useState(show(money ? value / 100 : value));
  return (
    <label className="ps-field">
      <span>{label}</span>
      <span className="ps-input">
        <input
          className="admin-input"
          inputMode="decimal"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const n = read(e.target.value);
            onChange(money ? Math.round(n * 100) : whole ? Math.round(n) : n);
          }}
        />
        {unit ? <small>{unit}</small> : null}
      </span>
    </label>
  );
}

export function ProjectSimulator({ today, scenario, season, seasons, rows, gone, demand, choices }: { demand: SeatSource | null; choices: Record<string, string>; today: string; scenario: LaunchScenario | null; season: string; seasons: string[]; rows: SimRow[]; gone: boolean }) {
  const router = useRouter();
  const [saved, setSaved] = useState(scenario);
  const base = useMemo(() => saved?.inputs ?? normalizeInputs({ ...EMPTY_INPUTS, season }), [saved, season]);
  const [first] = useState<SimForm>(() => (scenario ? formOf(scenario.name, scenario.inputs) : { ...formOf("", base), coaches: [{ name: "", hourlyCents: 0, hours: null }] }));
  const [f, setF] = useState(first);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const up = (p: Partial<SimForm>) => {
    setF((x) => ({ ...x, ...p }));
    setDirty(true);
    setMsg(null);
  };

  const inputs = useMemo(() => inputsOf(f, base, true), [f, base]);
  const r = useMemo(() => computeLaunch(inputs, today), [inputs, today]);
  const v = officerVerdict(r);
  const camp = f.format === "camp";
  const launched = Boolean(saved && !saved.inputs.developing && saved.inputs.season);
  const already = hiddenCosts(inputs);
  // Le nom suffit pour trouver les réponses des parents : « Académie », « Rosemère », « Roses »…
  const options = useMemo(() => (demand ? demandOptions(demand) : []), [demand]);
  const chosen = saved ? choices[saved.id] : undefined;
  const link = chosen === undefined ? guessDemand({ name: f.name, location: base.location, days: base.days, format: f.format }, options) : chosen || null;
  const split = link === ADVANCED || rows.some((x) => x.season === f.season && x.link === ADVANCED && x.id !== saved?.id);

  // Du plus crédible au plus risqué (JP, 26 déc. 2026) : déjà fait chez nous, puis les filles sûres ; jamais les « peut-être ».
  const ranked = useMemo(() => byCredibility(rows.map((x) => {
    const s = demand ? seatsFor(demand, x.link, rows.some((y) => y.season === x.season && y.link === ADVANCED)) : NO_SEATS;
    return { ...x, sure: s.sure.length, probable: s.probable.length };
  })), [rows, demand]);

  // Une page quittée avec des chiffres pas enregistrés : le navigateur demande d'abord.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const post = async (body: Record<string, unknown>) => {
    const res = await safeFetch("/api/admin/calculateur", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error ?? "Pas enregistré : réessaie dans un moment.");
    return json;
  };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" });
    } finally {
      setBusy(false);
    }
  };
  const save = (simulation: boolean) =>
    run(async () => {
      if (!f.name.trim()) throw new Error("Donne d'abord un nom au programme.");
      const { scenario: s } = await post({ action: "save", id: saved?.id ?? null, name: f.name.trim(), sourceKind: saved?.sourceKind ?? null, sourceId: saved?.sourceId ?? null, expectedUpdatedAt: saved?.updatedAt ?? null, inputs: inputsOf(f, base, simulation) });
      setSaved(s);
      setDirty(false);
      setMsg({ ok: true, text: simulation ? "Gardé en simulation. Les chiffres de la saison ne bougent pas." : `Enregistré : il compte maintenant dans ${f.season}.` });
      // L'adresse suit la fiche sans la rouvrir : recharger la page la retrouve au lieu d'en créer une deuxième.
      window.history.replaceState(null, "", `/admin/lancement/simulation?scenario=${s.id}`);
      router.refresh();
    });
  const remove = () =>
    run(async () => {
      if (!saved || !window.confirm(`Supprimer « ${saved.name} » pour toujours ?`)) return;
      await post({ action: "delete", id: saved.id });
      setDirty(false);
      window.location.assign("/admin/lancement/simulation");
    });

  const coach = (n: number, p: Partial<SimForm["coaches"][number]>) => up({ coaches: f.coaches.map((c, i) => (i === n ? { ...c, ...p } : c)) });
  const tone = v.ok === null ? undefined : v.ok ? "good" : "bad";

  return (
    <div className="ps">
      <style>{CSS}</style>
      <nav className="ps-top" aria-label="Retour">
        <a href={apercu(f.season || season)}>
          <ArrowLeft size={16} aria-hidden /> Aperçu {f.season || season}
        </a>
        {saved ? <a href={`/admin/lancement/simulation?saison=${encodeURIComponent(f.season || season)}`}>Nouvelle simulation</a> : null}
      </nav>
      {gone ? <p role="alert">Cette simulation n&apos;existe plus. En voici une nouvelle.</p> : null}

      <div className="ps-two">
        <div className="mda-card ps-form">
          <label className="ps-field">
            <span>Nom du programme</span>
            <input className="admin-input" list="ps-titles" value={f.name} maxLength={120} placeholder="Ex. Pré-académie Rosemère" onChange={(e) => up({ name: e.target.value })} />
            <datalist id="ps-titles">
              {PROGRAM_TITLES.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </label>
          <div className="ps-grid">
            <label className="ps-field">
              <span>Saison</span>
              <select className="admin-input" value={f.season} onChange={(e) => up({ season: e.target.value })}>
                {f.season ? null : <option value="">À choisir</option>}
                {seasons.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="ps-field">
              <span>Type</span>
              <select className="admin-input" value={f.format} onChange={(e) => up({ format: e.target.value as SimForm["format"] })}>
                <option value="program">Programme</option>
                <option value="camp">Camp à la semaine</option>
              </select>
            </label>
          </div>
          <div className="ps-grid">
            <Num label={camp ? "Prix d'une semaine" : "Prix pour une joueuse"} money unit="$" value={f.priceCents} onChange={(priceCents) => up({ priceCents })} />
            {camp ? <Num key="pw" label="Enfants par semaine" whole value={f.perWeek} onChange={(perWeek) => up({ perWeek })} /> : <Num key="pl" label="Nombre de joueuses" whole value={f.players} onChange={(players) => up({ players })} />}
            {camp ? <Num key="w" label="Nombre de semaines" whole value={f.weeks} onChange={(weeks) => up({ weeks })} /> : <Num key="s" label="Nombre de séances" whole value={f.sessions} onChange={(sessions) => up({ sessions })} />}
            <Num label={camp ? "Heures par jour" : "Durée d'une séance"} unit="h" value={f.hours} onChange={(hours) => up({ hours })} />
          </div>

          <h2>Ce que ça coûte</h2>
          <div className="ps-coaches">
            {f.coaches.map((c, i) => (
              // La position identifie la ligne : la liste se remonte quand sa longueur change.
              <div key={`${f.coaches.length}:${i}`}>
                <label className="ps-field">
                  <span>Coach {i + 1}</span>
                  <input className="admin-input" value={c.name} maxLength={80} placeholder="Nom (facultatif)" onChange={(e) => coach(i, { name: e.target.value })} />
                </label>
                <Num label="Taux" money unit="$ / h" value={c.hourlyCents} onChange={(hourlyCents) => coach(i, { hourlyCents })} />
                <button type="button" className="ps-x" aria-label={`Retirer le coach ${i + 1}`} onClick={() => up({ coaches: f.coaches.filter((_, j) => j !== i) })}>
                  <X size={16} aria-hidden />
                </button>
              </div>
            ))}
            {f.coaches.length < 20 ? (
              <button type="button" className="admin-btn-ghost ps-btn" onClick={() => up({ coaches: [...f.coaches, { name: "", hourlyCents: 0, hours: null }] })}>
                <Plus size={16} aria-hidden /> Ajouter un coach
              </button>
            ) : null}
          </div>
          <div className="ps-grid">
            {base.fieldMode === "contract" ? null : <Num label="Terrain" money unit="$ / h" value={f.fieldHourlyCents} onChange={(fieldHourlyCents) => up({ fieldHourlyCents })} />}
            <Num label={camp ? "Trousse, par inscription" : "Trousse, par joueuse"} money unit="$" value={f.kitCents} onChange={(kitCents) => up({ kitCents })} />
            <Num label="Publicité" money unit="$" value={f.marketingCents} onChange={(marketingCents) => up({ marketingCents })} />
            <Num label="Matériel" money unit="$" value={f.equipmentCents} onChange={(equipmentCents) => up({ equipmentCents })} />
            <Num label="Assurance" money unit="$" value={f.insuranceCents} onChange={(insuranceCents) => up({ insuranceCents })} />
            <Num label="Autres coûts" money unit="$" value={f.otherCents} onChange={(otherCents) => up({ otherCents })} />
          </div>
          {already.length ? <p className="ps-hint">Déjà comptés, à changer dans la fiche complète : {already.join(", ")}.</p> : null}
        </div>

        <aside className="mda-card ps-answer" data-tone={tone} aria-live="polite">
          <span className="ps-who">Responsable financier</span>
          <h2>
            {v.ok === null ? null : v.ok ? <Check size={20} aria-hidden /> : <CircleAlert size={20} aria-hidden />}
            {v.title}
          </h2>
          <p>{v.detail}</p>
          {v.fixes.length ? (
            <div>
              <strong>Pour arriver à 50 %, une seule suffit :</strong>
              <ul>
                {v.fixes.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {v.ok !== null ? (
            <table>
              <thead>
                <tr>
                  <th scope="col">{camp ? "Inscriptions" : "Joueuses"}</th>
                  <th scope="col">Rapporte</th>
                  <th scope="col">Coûte</th>
                  <th scope="col">Il reste</th>
                  <th scope="col">Marge</th>
                </tr>
              </thead>
              <tbody>
                {FILL_ROWS.map((k) => {
                  const s = r.scenarios.find((x) => x.key === k)!;
                  return (
                    <tr key={k}>
                      <th scope="row">{s.count}</th>
                      <td>{dollars(s.revenueCents)}</td>
                      <td>{dollars(s.costCents)}</td>
                      <td>{dollars(s.profitCents)}</td>
                      <td data-ok={s.margin !== null && roundMargin(s.margin) >= TARGET_MARGIN}>{marginLabel(s.margin)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : null}
          {v.ok !== null && v.missing.length ? <p className="ps-hint">Pas encore compté : {joinWords(v.missing)}. La vraie marge sera plus basse.</p> : null}
          {v.ok !== null ? <p className="ps-hint">Frais de carte compris. Avant taxes, ton salaire et les charges de la saison.</p> : null}

          {demand && f.name.trim() ? (
            <div className="ps-seats">
              <strong>Qui la veut déjà</strong>
              {link ? <ProgramSeats capacity={inputs.capacity} seats={seatsFor(demand, link, split)} source={options.find((o) => o.value === link)?.label} /> : <p className="ps-hint">Aucun sondage ne parle de ce programme. Mets la ville dans le nom, ou relie-le dans <a href={`${apercu(f.season || season)}#programmes`}>Programmes</a>.</p>}
            </div>
          ) : null}

          <div className="ps-save">
            <button type="button" className="admin-btn-primary ps-btn" disabled={busy || v.ok === null || !f.season || (launched && !dirty)} onClick={() => save(false)}>
              {launched ? (dirty ? "Enregistrer le lancement" : "Dans le lancement") : v.ok === false ? "Lancer quand même" : "Enregistrer comme lancement"}
            </button>
            <button type="button" className="admin-btn-ghost ps-btn" disabled={busy || Boolean(saved && !launched && !dirty)} onClick={() => save(true)}>
              {launched ? "Remettre en simulation" : saved && !dirty ? "Gardé en simulation" : "Garder en simulation"}
            </button>
          </div>
          <p className="ps-hint">Un lancement compte dans {f.season || "sa saison"}. Une simulation reste à part.</p>
          {msg ? (
            <p role="status" className="ps-msg" data-ok={msg.ok}>
              {msg.text} {msg.ok ? <a href={apercu(f.season || season)}>Voir l&apos;aperçu</a> : null}
            </p>
          ) : null}
          {saved ? (
            <div className="ps-more">
              <a href={`/admin/lancement/projet?scenario=${saved.id}`}>Fiche complète (lieu, dates, subventions)</a>
              <button type="button" disabled={busy} onClick={remove}>
                Supprimer
              </button>
            </div>
          ) : null}
        </aside>
      </div>

      <List title="Dans le lancement" rows={ranked.filter((x) => x.launched)} current={saved?.id} empty="Aucun programme dans un lancement." />
      <List title={`Mes simulations, ${f.season || "sans saison"}`} rows={ranked.filter((x) => !x.launched && x.season === f.season)} current={saved?.id} empty="Aucune simulation gardée pour cette saison." />
      <List title="Mes autres simulations" rows={ranked.filter((x) => !x.launched && x.season !== f.season)} current={saved?.id} empty="Aucune autre simulation." />
    </div>
  );
}

function List({ title, rows, current, empty }: { title: string; rows: (SimRow & { sure: number; probable: number })[]; current?: string; empty: string }) {
  return (
    <section>
      <h2 className="mda-h2">{title}</h2>
      {rows.length ? (
        <ul className="ps-list">
          {rows.map((x) => (
            <li key={x.id} data-on={x.id === current || undefined}>
              <span>
                {/* Un vrai lien : des chiffres pas enregistrés demandent avant de partir. */}
                <a href={`/admin/lancement/simulation?scenario=${x.id}`}>{x.name}</a>
                <small>
                  {x.season || "Sans saison"}
                  {x.capacity ? `, ${x.capacity} places` : ""}
                </small>
                <LevelPill p={x} />
              </span>
              <b>{x.priceCents ? `${dollars(x.priceCents)}${x.camp ? " / sem." : ""}` : "Prix à fixer"}</b>
              <em data-ok={x.margin === null ? undefined : roundMargin(x.margin) >= TARGET_MARGIN}>{x.margin === null ? "à compléter" : `${marginLabel(x.margin)} de marge`}</em>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mda-muted">{empty}</p>
      )}
    </section>
  );
}

const CSS = `
.admin-shell .ps { display: grid; gap: 24px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .ps a { color: var(--adm-accent); }
.admin-shell .ps-top { display: flex; flex-wrap: wrap; gap: 4px 20px; }
.admin-shell .ps-top a { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; font-size: 0.9rem; font-weight: 500; text-decoration: none; }
.admin-shell .ps-two { display: grid; gap: 18px; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); align-items: start; }
.admin-shell .ps .mda-card { margin: 0; }
.admin-shell .ps-form { display: grid; gap: 16px; }
.admin-shell .ps h2 { margin: 0; font-size: 1.05rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .ps-form h2 { margin-top: 8px; padding-top: 18px; border-top: 1px solid var(--adm-line); }
.admin-shell .ps-grid { display: grid; gap: 14px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.admin-shell .ps-field { display: grid; gap: 6px; align-content: start; font-size: 0.88rem; font-weight: 500; color: var(--adm-text-2); min-width: 0; }
.admin-shell .ps-field .admin-input { width: 100%; min-height: 44px; }
.admin-shell .ps-input { position: relative; display: block; }
.admin-shell .ps-input small { position: absolute; right: 12px; top: 50%; transform: translateY(-50%); color: var(--adm-text-3); pointer-events: none; }
.admin-shell .ps-coaches { display: grid; gap: 10px; justify-items: start; }
.admin-shell .ps-coaches > div { display: grid; width: 100%; gap: 10px; grid-template-columns: minmax(0, 1fr) 130px 44px; align-items: end; }
.admin-shell .ps-x { width: 44px; height: 44px; display: grid; place-items: center; border: 0; background: none; color: var(--adm-text-3); cursor: pointer; }
.admin-shell .ps-btn { min-height: 44px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
.admin-shell .ps-hint { margin: 0; font-size: 0.82rem; color: var(--adm-text-3); }
.admin-shell .ps-answer { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; position: sticky; top: 16px; color: var(--adm-text-2); }
.admin-shell .ps-answer p, .admin-shell .ps-answer ul { margin: 0; }
.admin-shell .ps-answer ul { list-style: disc; padding-left: 18px; margin-top: 4px; line-height: 1.6; }
.admin-shell .ps-answer strong { color: var(--adm-text); font-weight: 600; }
.admin-shell .ps-answer h2 { display: flex; gap: 8px; align-items: center; font-size: 1.2rem; }
.admin-shell .ps-answer[data-tone="good"] h2 { color: var(--adm-good); }
.admin-shell .ps-answer[data-tone="bad"] h2 { color: var(--adm-bad); }
.admin-shell .ps-who { justify-self: start; padding: 2px 8px; border: 1px solid var(--adm-border); border-radius: 6px; font-size: 0.8rem; }
.admin-shell .ps-answer table { width: 100%; border-collapse: collapse; font-size: 0.88rem; font-variant-numeric: tabular-nums; }
.admin-shell .ps-answer th, .admin-shell .ps-answer td { padding: 9px 4px; text-align: right; white-space: nowrap; border-bottom: 1px solid var(--adm-line); font-weight: 400; color: var(--adm-text); }
.admin-shell .ps-answer thead th { font-size: 0.78rem; color: var(--adm-text-3); }
.admin-shell .ps-answer th:first-child { text-align: left; }
.admin-shell .ps-answer td[data-ok] { font-weight: 600; }
.admin-shell .ps [data-ok="true"] { color: var(--adm-good); }
.admin-shell .ps [data-ok="false"] { color: var(--adm-bad); }
.admin-shell .ps-seats { display: grid; gap: 8px; padding-top: 14px; border-top: 1px solid var(--adm-line); }
.admin-shell .ps-save { display: flex; flex-wrap: wrap; gap: 10px; }
.admin-shell .ps-save button { flex: 1 1 190px; }
.admin-shell .ps-more { display: flex; flex-wrap: wrap; gap: 4px 18px; justify-content: space-between; align-items: center; padding-top: 8px; border-top: 1px solid var(--adm-line); font-size: 0.88rem; }
.admin-shell .ps-more a, .admin-shell .ps-more button { min-height: 44px; display: inline-flex; align-items: center; }
.admin-shell .ps-more button { border: 0; background: none; color: var(--adm-text-3); font: inherit; cursor: pointer; }
.admin-shell .ps-list { list-style: none; margin: 8px 0 0; padding: 0; }
.admin-shell .ps-list li { display: grid; grid-template-columns: minmax(0, 1fr) 120px 130px; gap: 4px 16px; align-items: center; padding: 12px 0; border-top: 1px solid var(--adm-line); }
.admin-shell .ps-list li > span { display: grid; gap: 2px; min-width: 0; }
.admin-shell .ps-list a { padding: 8px 0; margin: -8px 0; font-weight: 600; color: var(--adm-text); text-decoration: none; overflow-wrap: anywhere; }
.admin-shell .ps-list a:hover, .admin-shell .ps-list li[data-on] a { color: var(--adm-accent); }
.admin-shell .ps-list small { color: var(--adm-text-3); }
.admin-shell .ps-list b, .admin-shell .ps-list em { text-align: right; font-style: normal; font-weight: 600; font-size: 0.9rem; font-variant-numeric: tabular-nums; }
@media (max-width: 1080px) {
  .admin-shell .ps-two { grid-template-columns: minmax(0, 1fr); }
  .admin-shell .ps-answer { position: static; }
}
@media (max-width: 560px) {
  .admin-shell .ps-coaches > div { grid-template-columns: minmax(0, 1fr) 104px 44px; }
  .admin-shell .ps-answer table { font-size: 0.76rem; }
  .admin-shell .ps-answer th, .admin-shell .ps-answer td { padding: 9px 2px; }
  .admin-shell .ps-answer thead th { font-size: 0.7rem; }
  .admin-shell .ps-list li { grid-template-columns: minmax(0, 1fr) auto; }
  .admin-shell .ps-list li > span { grid-column: 1 / -1; }
  .admin-shell .ps-list b { text-align: left; }
}
`;
