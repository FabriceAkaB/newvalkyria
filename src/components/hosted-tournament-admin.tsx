"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, Copy, ExternalLink, Plus, Trash2 } from "lucide-react";

import { ClubBubble } from "@/components/match-bubbles";
import { postJson, safeFetch } from "@/lib/admin-post";
import { checkPlan, dueOf, FINISHES, fingerprint, hour, isOurs, money, parseRoster, planDay, playing, podium, poolSizes, publicView, ROLES, shifts, TEAM_STATUS, teamDays, toMin, type Score, type Team, type Tournament } from "@/lib/hosted-tournament";
import type { KnownClub } from "@/lib/hosted-tournament-repo";

/** Un tournoi qu'on organise, de l'idée au podium (JP, 24 déc. 2026). Tout s'enregistre tout seul. */

const API = "/api/admin/nos-tournois";
const small = { margin: 0, fontSize: "0.8125rem", color: "var(--adm-text-2)", lineHeight: 1.5 } as const;
const field = { display: "grid", gap: 4, fontSize: "0.8125rem", color: "var(--adm-text-2)", minWidth: 0 } as const;
const grid = (min: number) => ({ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${min}px), 1fr))`, gap: 12 }) as const;
const row = { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" } as const;
const cash = (c: number) => (c / 100).toLocaleString("fr-CA", { style: "currency", currency: "CAD", maximumFractionDigits: c % 100 ? 2 : 0 });
const uid = (p: string) => p + Math.random().toString(36).slice(2, 9);
const cents = (v: string) => Math.max(0, Math.round((Number(v.replace(/[^\d,.]/g, "").replace(",", ".")) || 0) * 100));
const TONE: Record<string, string | undefined> = { potentielle: undefined, invitee: "info", inscrite: "warn", payee: "good", refus: "bad" };

export function NewHostedTournament({ previous, today }: { previous: { id: string; name: string }[]; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (!open) return <button type="button" className="admin-btn-primary" style={{ justifySelf: "start", display: "inline-flex", alignItems: "center", gap: 6 }} onClick={() => setOpen(true)}><Plus size={16} aria-hidden /> Créer un tournoi</button>;
  return (
    <form
      className="mda-card"
      style={{ display: "grid", gap: 12 }}
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setBusy(true);
        setMsg(null);
        try {
          const r = await postJson(API, { action: "create", name: f.get("name"), date: f.get("date"), place: f.get("place"), from: f.get("from") || null }, { tries: 1 });
          router.push(`/admin/nos-tournois/${r.id}`);
        } catch (x) {
          setMsg(x instanceof Error ? x.message : "Erreur");
          setBusy(false);
        }
      }}
    >
      <div style={grid(200)}>
        <label style={field}>Nom<input className="admin-input" name="name" required minLength={3} placeholder="Ex. Coupe Valkyria de février" /></label>
        <label style={field}>Date<input className="admin-input" type="date" name="date" required min={today} /></label>
        <label style={field}>Lieu<input className="admin-input" name="place" placeholder="Ex. Complexe sportif Terrebonne" /></label>
        {previous.length ? <label style={field}>Partir de<select className="admin-input" name="from"><option value="">Un modèle neuf</option>{previous.map((p) => <option key={p.id} value={p.id}>Refaire « {p.name} »</option>)}</select></label> : null}
      </div>
      <div style={row}>
        <button className="admin-btn-primary" disabled={busy}>{busy ? "Un instant…" : "Créer"}</button>
        <button type="button" className="admin-btn-ghost" onClick={() => setOpen(false)}>Annuler</button>
        {msg ? <span role="alert" style={{ color: "var(--adm-bad)", fontSize: "0.875rem" }}>{msg}</span> : null}
      </div>
    </form>
  );
}

function CopyLink({ text, label }: { text: string; label: string }) {
  const [s, setS] = useState<"" | "ok" | "ko">("");
  return (
    <button type="button" className="admin-btn-ghost" style={{ display: "inline-flex", alignItems: "center", gap: 6 }} onClick={() => (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject(new Error())).then(() => setS("ok"), () => (setS("ko"), window.prompt("Copie le texte :", text)))}>
      {s === "ok" ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} {s === "ok" ? "Copié" : label}
    </button>
  );
}

const TABS = [["equipes", "Équipes"], ["reglages", "Réglages"], ["horaire", "Horaire"], ["jour", "Jour du tournoi"], ["benevoles", "Bénévoles"], ["argent", "Argent"]] as const;
type Tab = (typeof TABS)[number][0];
type Up = (f: (t: Tournament) => Tournament) => void;

export function HostedTournamentAdmin({ id, initial, rev: firstRev, scores: firstScores, token, scoreToken, clubs, logos: firstLogos, origin, today }: { logos: Record<string, string>; id: string; initial: Tournament; rev: number; scores: Score[]; token: string; scoreToken: string; clubs: KnownClub[]; origin: string; today: string }) {
  const router = useRouter();
  const [t, setT] = useState(initial);
  const [scores] = [firstScores];
  const [tab, setTab] = useState<Tab>("equipes");
  // Le blason d'un club : lu dans le carnet, ou ajouté ici à l'instant.
  const [logos, setLogos] = useState(firstLogos);
  const logoOf = (club: string) => logos[club] ?? clubs.find((c) => c.name === club)?.logo ?? null;
  const [state, setState] = useState<{ kind: "ok" | "busy" | "bad"; text: string }>({ kind: "ok", text: "Tout est enregistré" });
  const rev = useRef(firstRev);
  const dirty = useRef(false);
  const saving = useRef(false);
  const latest = useRef(t);
  const clear = useRef(false);

  const up: Up = (f) => {
    dirty.current = true;
    setState({ kind: "busy", text: "Enregistrement…" });
    setT((o) => f(o));
  };
  useEffect(() => {
    latest.current = t;
    if (!dirty.current) return;
    const run = async () => {
      if (saving.current || !dirty.current) return;
      saving.current = true;
      dirty.current = false;
      const data = latest.current;
      try {
        const r = await postJson(API, { action: "save", id, rev: rev.current, data, clearScores: clear.current }, { tries: 1 });
        rev.current = r.rev;
        if (clear.current) router.refresh();
        clear.current = false;
        setState({ kind: "ok", text: "Tout est enregistré" });
      } catch (x) {
        dirty.current = true;
        setState({ kind: "bad", text: x instanceof Error ? x.message : "Pas enregistré. Réessaie." });
      } finally {
        saving.current = false;
      }
      if (dirty.current && latest.current !== data) setTimeout(run, 400);
    };
    const h = setTimeout(run, 700);
    return () => clearTimeout(h);
  }, [t, id, router]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => dirty.current && e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const teams = playing(t);
  const stale = t.matches.length > 0 && t.scheduledFor !== fingerprint(t);
  const m = money(t);
  const follow = `${origin}/tournoi/${token}`;
  const plan = () => {
    if (scores.length && !window.confirm("Des scores sont déjà entrés. Refaire l'horaire efface ceux des matchs qui changent. Continuer ?")) return;
    clear.current = scores.length > 0;
    up((o) => ({ ...o, matches: planDay(o).matches, scheduledFor: fingerprint(o) }));
    setTab("horaire");
  };
  const steps: { done: boolean; text: string; tab: Tab }[] = [
    { done: teams.length >= 4, text: `${teams.length} équipe${teams.length > 1 ? "s" : ""} inscrite${teams.length > 1 ? "s" : ""}`, tab: "equipes" },
    { done: teams.length > 0 && m.unpaid === 0, text: m.unpaid ? `${m.unpaid} équipe${m.unpaid > 1 ? "s" : ""} pas payée${m.unpaid > 1 ? "s" : ""}` : "Tout est payé", tab: "argent" },
    { done: t.matches.length > 0 && !stale, text: !t.matches.length ? "Horaire à faire" : stale ? "Horaire à refaire" : `${t.matches.length} matchs à l'horaire`, tab: "horaire" },
    { done: shifts(t).length > 0 && shifts(t).every((s) => s.who), text: `${shifts(t).filter((s) => s.who).length} postes de bénévoles sur ${shifts(t).length}`, tab: "benevoles" },
    { done: t.open, text: t.open ? "Page des parents ouverte" : "Page des parents fermée", tab: "jour" }
  ];

  return (
    <div className="admin-section mda" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16 }}>
      <header style={{ display: "grid", gap: 8 }}>
        <Link href="/admin/nos-tournois" style={{ color: "var(--adm-accent)", fontSize: "0.875rem" }}>Tous nos tournois</Link>
        <div style={{ ...row, justifyContent: "space-between" }}>
          <h1 className="mda-h1" style={{ margin: 0 }}>{t.name || "Tournoi sans nom"}</h1>
          <span role="status" style={{ fontSize: "0.875rem", color: state.kind === "bad" ? "var(--adm-bad)" : "var(--adm-text-2)" }}>{state.text}</span>
        </div>
        <ul style={{ ...row, listStyle: "none", margin: 0, padding: 0 }}>
          {steps.map((s) => <li key={s.tab + s.text}><button type="button" className="mda-pill" data-tone={s.done ? "good" : "warn"} style={{ border: 0, cursor: "pointer", font: "inherit", fontSize: "0.8125rem", padding: "6px 12px" }} onClick={() => setTab(s.tab)}>{s.text}</button></li>)}
        </ul>
      </header>
      <div role="tablist" aria-label="Parties du tournoi" style={{ display: "flex", gap: 4, overflowX: "auto", borderBottom: "1px solid var(--adm-line)" }}>
        {TABS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} style={{ minHeight: 44, padding: "0 14px", border: 0, borderBottom: `2px solid ${tab === k ? "var(--adm-accent)" : "transparent"}`, background: "none", color: tab === k ? "var(--adm-accent)" : "var(--adm-text-2)", font: "inherit", fontWeight: 600, whiteSpace: "nowrap", cursor: "pointer" }}>{l}</button>)}
      </div>
      {tab === "equipes" ? <Teams t={t} up={up} clubs={clubs} today={today} logoOf={logoOf} onLogo={(club, url) => setLogos((l) => ({ ...l, [club]: url }))} /> : null}
      {tab === "reglages" ? <Settings t={t} up={up} id={id} onDeleted={() => router.push("/admin/nos-tournois")} /> : null}
      {tab === "horaire" ? <Schedule t={t} up={up} logoOf={logoOf} stale={stale} onPlan={plan} follow={follow} /> : null}
      {tab === "jour" ? <Day t={t} up={up} logoOf={logoOf} scores={scores} follow={follow} table={`${origin}/pointage/${scoreToken}`} /> : null}
      {tab === "benevoles" ? <Volunteers t={t} up={up} /> : null}
      {tab === "argent" ? <Money t={t} up={up} today={today} logoOf={logoOf} /> : null}
    </div>
  );
}

type LogoOf = (club: string) => string | null;
const Face = ({ x, logoOf, size = 36 }: { x: Pick<Team, "club" | "name">; logoOf: LogoOf; size?: number }) => <ClubBubble name={x.club || x.name} logo={logoOf(x.club || x.name)} ours={isOurs(x)} size={size} />;

function Teams({ t, up, clubs, today, logoOf, onLogo }: { t: Tournament; up: Up; clubs: KnownClub[]; today: string; logoOf: LogoOf; onLogo: (club: string, url: string) => void }) {
  const [cat, setCat] = useState(t.categories[0]?.id ?? "");
  const [open, setOpen] = useState<string | null>(null);
  const [d, setD] = useState({ name: "", club: "" });
  const current = t.categories.some((c) => c.id === cat) ? cat : (t.categories[0]?.id ?? "");
  const c = t.categories.find((x) => x.id === current);
  const mine = t.teams.filter((x) => x.categoryId === current);
  const years = (c?.years.match(/20\d\d/g) ?? []).map(Number);
  const [lo, hi] = [Math.min(...years), Math.max(...years)];
  const ideas = years.length ? clubs.filter((k) => !k.blocked && k.years.some((y) => y >= lo && y <= hi) && !mine.some((x) => x.club === k.name)) : [];
  const add = (club: KnownClub | null, name: string, clubName: string, status: Team["status"]) => {
    const team: Team = { id: uid("t"), categoryId: current, name: name || clubName, club: clubName || name, contactName: club?.contactName ?? "", email: club?.email ?? "", phone: club?.phone ?? "", status, paidCents: 0, paidOn: null, players: [], note: "" };
    up((o) => ({ ...o, teams: [...o.teams, team] }));
    return team.id;
  };
  const patch = (tid: string, p: Partial<Team>) => up((o) => ({ ...o, teams: o.teams.map((x) => (x.id === tid ? { ...x, ...p } : x)) }));
  const n = playing(t, current).length;
  const invite = (x: Team) => `Bonjour${x.contactName ? ` ${x.contactName.split(/\s+/)[0]}` : ""} ! New Valkyria organise « ${t.name} »${t.date ? `, le ${new Date(`${t.date}T12:00:00`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long" })}` : ""}${t.place ? `, à ${t.place}` : ""}. Catégorie ${c?.name}, ${c?.size} contre ${c?.size}, ${t.guaranteed} matchs garantis${t.priceCents ? `, ${cash(t.priceCents)} par équipe` : ""}. Est-ce que votre équipe embarque ?`;
  if (!c) return <p style={small}>Ajoute d&apos;abord une catégorie dans Réglages.</p>;
  return (
    <>
      <div style={row}>
        {t.categories.map((x) => <button key={x.id} type="button" className={x.id === current ? "admin-btn-primary" : "admin-btn-ghost"} aria-pressed={x.id === current} onClick={() => setCat(x.id)}>{x.name} · {playing(t, x.id).length}</button>)}
      </div>
      <section className="mda-card" style={{ display: "grid", gap: 12, minWidth: 0 }}>
        <p style={small}>{n < 2 ? "Il faut au moins 2 équipes inscrites pour faire des matchs." : `${n} équipes inscrites : ${poolSizes(n).length > 1 ? `${poolSizes(n).length} poules de ${[...new Set(poolSizes(n))].join(" et ")}` : "une seule poule"}.`} Seules les équipes inscrites ou payées vont à l&apos;horaire.</p>
        <form style={{ ...row, alignItems: "end" }} onSubmit={(e) => {
          e.preventDefault();
          if (!d.name.trim() && !d.club.trim()) return;
          const known = clubs.find((k) => k.name === d.club.trim()) ?? null;
          setOpen(add(known, d.name.trim(), d.club.trim(), "inscrite"));
          // Un nouveau club entre au carnet : une équipe à réinviter le mois prochain.
          if (d.club.trim() && !known) void safeFetch("/api/admin/matchs/adversaires", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "club_add", orgName: d.club.trim(), status: "discussion", note: `Inscrit au tournoi « ${t.name} ».` }) }).catch(() => null);
          setD({ name: "", club: "" });
        }}>
          <label style={{ ...field, flex: "1 1 200px" }}>Club<input className="admin-input" list="nv-clubs-tournoi" value={d.club} onChange={(e) => setD({ ...d, club: e.target.value })} placeholder="Du carnet, ou un nouveau" /></label>
          <label style={{ ...field, flex: "1 1 200px" }}>Nom de l&apos;équipe<input className="admin-input" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="Ex. ESM 2016 Bleues" /></label>
          <datalist id="nv-clubs-tournoi">{clubs.map((k) => <option key={k.name} value={k.name} />)}</datalist>
          <button className="admin-btn-primary" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Plus size={16} aria-hidden /> Ajouter l&apos;équipe</button>
        </form>
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {mine.map((x) => (
            <li key={x.id} style={{ borderTop: "1px solid var(--adm-line)", padding: "12px 0", display: "grid", gap: 10, minWidth: 0 }}>
              <div style={{ ...row, justifyContent: "space-between" }}>
                <span style={{ minWidth: 0, flex: "1 1 220px", display: "flex", gap: 12, alignItems: "center" }}><Face x={x} logoOf={logoOf} size={40} /><span style={{ minWidth: 0 }}><strong style={{ color: "var(--adm-text)", overflowWrap: "anywhere" }}>{x.name}</strong><span style={{ display: "block", ...small }}>{[x.club !== x.name ? x.club : "", x.players.length ? `${x.players.length} joueuse${x.players.length > 1 ? "s" : ""}` : "", x.phone || x.email].filter(Boolean).join(" · ")}</span></span></span>
                <span style={row}>
                  <span className="mda-pill" data-tone={TONE[x.status]}>{x.paidCents ? cash(x.paidCents) : TEAM_STATUS.find((s) => s.id === x.status)?.label}</span>
                  <select className="admin-input" aria-label={`Où en est ${x.name}`} value={x.status} style={{ width: "auto" }} onChange={(e) => { const status = e.target.value as Team["status"]; patch(x.id, status === "payee" ? { status, paidCents: x.paidCents || t.priceCents, paidOn: x.paidOn ?? today } : { status }); }}>{TEAM_STATUS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
                  <button type="button" className="admin-btn-ghost" aria-expanded={open === x.id} onClick={() => setOpen(open === x.id ? null : x.id)}>{open === x.id ? "Fermer" : "Fiche"}</button>
                </span>
              </div>
              {open === x.id ? (
                <div style={{ display: "grid", gap: 12, padding: 14, borderRadius: 10, background: "var(--adm-surface-2)" }}>
                  <div style={grid(180)}>
                    <label style={field}>Équipe<input className="admin-input" value={x.name} onChange={(e) => patch(x.id, { name: e.target.value })} /></label>
                    <label style={field}>Responsable<input className="admin-input" value={x.contactName} onChange={(e) => patch(x.id, { contactName: e.target.value })} /></label>
                    <label style={field}>Courriel<input className="admin-input" type="email" value={x.email} onChange={(e) => patch(x.id, { email: e.target.value })} /></label>
                    <label style={field}>Téléphone<input className="admin-input" type="tel" value={x.phone} onChange={(e) => patch(x.id, { phone: e.target.value })} /></label>
                  </div>
                  <Roster key={x.id} team={x} onChange={(players) => patch(x.id, { players })} />
                  <div style={row}>
                    <CopyLink text={invite(x)} label="Copier l'invitation" />
                    {isOurs(x) ? null : <LogoButton club={x.club || x.name} has={Boolean(logoOf(x.club || x.name))} onDone={(url) => onLogo(x.club || x.name, url)} />}
                    <button type="button" className="admin-btn-ghost" style={{ display: "inline-flex", alignItems: "center", gap: 6 }} onClick={() => window.confirm(`Retirer ${x.name} du tournoi ?`) && up((o) => ({ ...o, teams: o.teams.filter((y) => y.id !== x.id) }))}><Trash2 size={15} aria-hidden /> Retirer</button>
                  </div>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
        {!mine.length ? <p style={small}>Aucune équipe encore dans cette catégorie.</p> : null}
      </section>
      {ideas.length ? (
        <section className="mda-card" style={{ display: "grid", gap: 8 }}>
          <h2 className="mda-h2" style={{ margin: 0 }}>Équipes possibles, tirées de notre carnet</h2>
          <p style={small}>Ces clubs ont une équipe de ces années. Un clic l&apos;ajoute à la liste à inviter.</p>
          <div style={row}>{ideas.map((k) => <button key={k.name} type="button" className="admin-btn-ghost" style={{ display: "inline-flex", alignItems: "center", gap: 6 }} onClick={() => add(k, k.name, k.name, "potentielle")}><Plus size={14} aria-hidden /> <ClubBubble name={k.name} logo={k.logo} size={24} /> {k.name}</button>)}</div>
        </section>
      ) : null}
    </>
  );
}
/** Ajouter le blason d'un club : il va au carnet, et sert partout (matchs, tournois, familles). */
function LogoButton({ club, has, onDone }: { club: string; has: boolean; onDone: (url: string) => void }) {
  const [state, setState] = useState<string | null>(null);
  return (
    <label className="admin-btn-ghost" style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer", position: "relative" }}>
      {state ?? (has ? "Changer le blason" : "Ajouter le blason")}
      <input type="file" accept="image/png,image/jpeg,image/webp" style={{ position: "absolute", width: 1, height: 1, opacity: 0 }} onChange={async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        setState("Envoi…");
        // Un club déjà connu n'est jamais créé en double : la route rend sa clé.
        const r = await safeFetch("/api/admin/matchs/adversaires", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "club_add", orgName: club }) });
        const key = (await r.json().catch(() => null))?.key;
        if (!r.ok || !key) return setState("Raté. Réessaie.");
        const form = new FormData();
        form.set("orgKey", key);
        form.set("file", file);
        const up = await safeFetch("/api/admin/matchs/logo", { method: "POST", body: form });
        const j = await up.json().catch(() => null);
        if (!up.ok || !j?.url) return setState(j?.error ?? "Raté. Réessaie.");
        setState(null);
        onDone(j.url);
      }} />
    </label>
  );
}
function Roster({ team, onChange }: { team: Team; onChange: (p: Team["players"]) => void }) {
  const [text, setText] = useState(() => team.players.map((p) => `${p.number ? `${p.number} ` : ""}${p.name}`).join("\n"));
  return (
    <label style={field}>
      Joueuses, une par ligne, avec leur numéro si tu l&apos;as
      <textarea className="admin-input" rows={6} value={text} placeholder={"7 Prénom Nom\n10 Prénom Nom"} onChange={(e) => setText(e.target.value)} onBlur={() => onChange(parseRoster(text))} />
      <span>{parseRoster(text).length} joueuses. Colle la liste telle quelle. Elle reste entre nous, jamais sur la page des parents.</span>
    </label>
  );
}

function Settings({ t, up, id, onDeleted }: { t: Tournament; up: Up; id: string; onDeleted: () => void }) {
  const set = (p: Partial<Tournament>) => up((o) => ({ ...o, ...p }));
  const num = (label: string, k: "matchMin" | "changeMin" | "guaranteed", hint?: string) => <label style={field}>{label}<input className="admin-input" inputMode="numeric" value={t[k] || ""} onChange={(e) => set({ [k]: Math.min(90, Number(e.target.value.replace(/\D/g, ""))) })} />{hint ? <span>{hint}</span> : null}</label>;
  return (
    <>
      <section className="mda-card" style={{ display: "grid", gap: 14 }}>
        <h2 className="mda-h2" style={{ margin: 0 }}>La journée</h2>
        <div style={grid(180)}>
          <label style={field}>Nom<input className="admin-input" value={t.name} onChange={(e) => set({ name: e.target.value })} /></label>
          <label style={field}>Date<input className="admin-input" type="date" value={t.date} onChange={(e) => set({ date: e.target.value })} /></label>
          <label style={field}>Lieu<input className="admin-input" value={t.place} onChange={(e) => set({ place: e.target.value })} /></label>
          <label style={field}>Premier match<input className="admin-input" type="time" value={t.start} onChange={(e) => e.target.value && set({ start: e.target.value })} /></label>
          <label style={field}>Tout doit finir à<input className="admin-input" type="time" value={t.end} onChange={(e) => e.target.value && set({ end: e.target.value })} /></label>
          <label style={field}>Pause de<input className="admin-input" type="time" value={t.pauseFrom} onChange={(e) => set({ pauseFrom: e.target.value })} /></label>
          <label style={field}>à<input className="admin-input" type="time" value={t.pauseTo} onChange={(e) => set({ pauseTo: e.target.value })} /></label>
        </div>
        <div style={grid(180)}>
          {num("Minutes par match", "matchMin")}
          {num("Minutes entre deux matchs", "changeMin")}
          {num("Matchs garantis par équipe", "guaranteed", `Au moins ${t.guaranteed * t.matchMin} minutes de jeu`)}
          <label style={field}>Prix par équipe ($)<input className="admin-input" inputMode="decimal" defaultValue={t.priceCents ? String(t.priceCents / 100) : ""} onChange={(e) => set({ priceCents: cents(e.target.value) })} /></label>
        </div>
        <label style={field}>Terrains, un par ligne<textarea className="admin-input" rows={3} defaultValue={t.fields.join("\n")} onChange={(e) => { const fields = e.target.value.split("\n").map((x) => x.trim()).filter(Boolean); if (fields.length) set({ fields }); }} /></label>
        <label style={field}>Règles, montrées aux parents (facultatif)<textarea className="admin-input" rows={3} value={t.rules} onChange={(e) => set({ rules: e.target.value })} /></label>
      </section>
      <section className="mda-card" style={{ display: "grid", gap: 12 }}>
        <h2 className="mda-h2" style={{ margin: 0 }}>Les catégories</h2>
        {t.categories.map((c) => {
          const patch = (p: Partial<typeof c>) => up((o) => ({ ...o, categories: o.categories.map((x) => (x.id === c.id ? { ...x, ...p } : x)) }));
          const n = t.teams.filter((x) => x.categoryId === c.id).length;
          return (
            <div key={c.id} style={{ ...grid(150), paddingTop: 12, borderTop: "1px solid var(--adm-line)", alignItems: "end" }}>
              <label style={field}>Nom<input className="admin-input" value={c.name} onChange={(e) => patch({ name: e.target.value })} /></label>
              <label style={field}>Années de naissance<input className="admin-input" value={c.years} placeholder="2016-2017" onChange={(e) => patch({ years: e.target.value })} /></label>
              <label style={field}>Format<select className="admin-input" value={c.size} onChange={(e) => patch({ size: Number(e.target.value) })}>{[3, 4, 5, 6, 7, 8, 9, 11].map((s) => <option key={s} value={s}>{s} contre {s}</option>)}</select></label>
              <label style={field}>La fin<select className="admin-input" value={c.finish} onChange={(e) => patch({ finish: e.target.value as typeof c.finish })}>{FINISHES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
              <button type="button" className="admin-btn-ghost" disabled={n > 0} title={n ? "Retire d'abord ses équipes" : undefined} onClick={() => up((o) => ({ ...o, categories: o.categories.filter((x) => x.id !== c.id) }))}>Retirer</button>
            </div>
          );
        })}
        <button type="button" className="admin-btn-ghost" style={{ justifySelf: "start", display: "inline-flex", alignItems: "center", gap: 6 }} onClick={() => up((o) => ({ ...o, categories: [...o.categories, { id: uid("c"), name: "Nouvelle catégorie", years: "", size: 7, finish: "demi" }] }))}><Plus size={15} aria-hidden /> Ajouter une catégorie</button>
      </section>
      <button type="button" className="admin-btn-ghost" style={{ justifySelf: "start", color: "var(--adm-bad)" }} onClick={async () => {
        if (window.prompt(`Pour effacer ce tournoi, ses équipes et ses scores, écris son nom : ${t.name}`) !== t.name) return;
        await postJson(API, { action: "delete", id }, { tries: 1 });
        onDeleted();
      }}>Effacer ce tournoi</button>
    </>
  );
}

function Schedule({ t, up, stale, onPlan, follow, logoOf }: { logoOf: LogoOf; t: Tournament; up: Up; stale: boolean; onPlan: () => void; follow: string }) {
  const [edit, setEdit] = useState<string | null>(null);
  const v = useMemo(() => publicView(t, []), [t]);
  const problems = useMemo(() => checkPlan(t), [t]);
  const days = useMemo(() => teamDays(t), [t]);
  const name = new Map(t.teams.map((x) => [x.id, x.name]));
  const clubOf = (team: string) => t.teams.find((x) => x.name === team)?.club || team;
  const times = [...new Set(v.matches.map((m) => m.start))];
  const bad = new Set(problems.flatMap((p) => p.matchIds));
  const last = v.matches.length ? Math.max(...v.matches.map((m) => m.start)) + t.matchMin : 0;
  const n = playing(t).length;
  if (!v.matches.length)
    return (
      <section className="mda-card" style={{ display: "grid", gap: 12, justifyItems: "start" }}>
        <p style={{ margin: 0, color: "var(--adm-text)" }}>{n < 2 ? "Inscris au moins 2 équipes, puis l'horaire se fait en un clic." : `Prêt : ${n} équipes, ${t.fields.length} terrain${t.fields.length > 1 ? "s" : ""}, ${t.guaranteed} matchs garantis chacune.`}</p>
        <button type="button" className="admin-btn-primary" disabled={n < 2} onClick={onPlan}>Faire l&apos;horaire</button>
      </section>
    );
  return (
    <>
      {stale ? <p role="status" style={{ ...row, margin: 0, padding: "12px 14px", borderRadius: 10, background: "var(--adm-warn-soft)", color: "var(--adm-text)" }}><span style={{ flex: "1 1 240px" }}>Des équipes ou des réglages ont changé depuis cet horaire.</span><button type="button" className="admin-btn-primary" onClick={onPlan}>Refaire l&apos;horaire</button></p> : null}
      {problems.length ? (
        <ul style={{ listStyle: "none", margin: 0, padding: "12px 14px", borderRadius: 10, background: "var(--adm-bad-soft)", color: "var(--adm-text)", display: "grid", gap: 6 }}>{problems.map((p, i) => <li key={i} style={{ display: "flex", gap: 8 }}><AlertTriangle size={17} aria-hidden style={{ color: "var(--adm-bad)", flexShrink: 0, marginTop: 2 }} />{p.text}</li>)}</ul>
      ) : null}
      {problems.some((p) => /après l'heure/.test(p.text)) ? <p style={small}>Pour gagner du temps : un terrain de plus, des matchs plus courts, ou « Finale seulement » dans une catégorie.</p> : null}
      <section className="mda-card" style={{ minWidth: 0 }}>
        <div style={{ ...row, justifyContent: "space-between", marginBottom: 12 }}>
          <p style={{ margin: 0, color: "var(--adm-text)" }}><b>{v.matches.length} matchs</b>, de {hour(times[0])} à {hour(last)}. Chaque équipe en joue au moins <b>{Math.min(...days.map((d) => d.matches))}</b>.</p>
          <span style={row}><a className="admin-btn-ghost" style={{ textDecoration: "none" }} href={follow} target="_blank" rel="noreferrer">Voir et imprimer</a>{stale ? null : <button type="button" className="admin-btn-ghost" onClick={onPlan}>Refaire</button>}</span>
        </div>
        <div className="mda-scroll">
          <table className="mda-table" style={{ minWidth: 120 + t.fields.length * 210 }}>
            <thead><tr><th>Heure</th>{t.fields.map((f) => <th key={f}>{f}</th>)}</tr></thead>
            <tbody>
              {times.map((s) => (
                <tr key={s}>
                  <td style={{ fontWeight: 700, whiteSpace: "nowrap", verticalAlign: "top" }}>{hour(s)}</td>
                  {t.fields.map((f) => (
                    <td key={f} style={{ verticalAlign: "top" }}>
                      {v.matches.filter((m) => m.start === s && m.field === f).map((m) => (
                        <button key={m.id} type="button" onClick={() => setEdit(edit === m.id ? null : m.id)} aria-expanded={edit === m.id} style={{ display: "block", width: "100%", textAlign: "left", font: "inherit", fontSize: "0.875rem", padding: "8px 10px", borderRadius: 8, cursor: "pointer", color: "var(--adm-text)", background: bad.has(m.id) ? "var(--adm-bad-soft)" : m.phase === "poule" ? "var(--adm-surface-2)" : "var(--adm-accent-soft)", border: `1px solid ${edit === m.id ? "var(--adm-accent)" : "transparent"}` }}>
                          <span style={{ display: "block", fontSize: "0.75rem", color: "var(--adm-text-2)" }}>{m.category}{m.phase === "poule" ? "" : ` · ${m.label}`}</span>
                          {[m.a, m.b].map((s, k) => <span key={k} style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 4 }}><ClubBubble name={s.known ? clubOf(s.name) : null} logo={s.known ? logoOf(clubOf(s.name)) : null} ours={s.ours} size={24} /><span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{s.name}</span></span>)}
                        </button>
                      ))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {edit ? (() => {
          const m = t.matches.find((x) => x.id === edit);
          if (!m) return null;
          const patch = (p: Partial<typeof m>) => up((o) => ({ ...o, matches: o.matches.map((x) => (x.id === edit ? { ...x, ...p } : x)) }));
          const pm = v.matches.find((x) => x.id === edit)!;
          return (
            <div style={{ ...row, alignItems: "end", marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--adm-line)" }}>
              <strong style={{ flex: "1 1 200px", color: "var(--adm-text)" }}>{pm.a.name} contre {pm.b.name}</strong>
              <label style={field}>Heure<input className="admin-input" type="time" value={`${String(Math.floor(m.start / 60)).padStart(2, "0")}:${String(m.start % 60).padStart(2, "0")}`} onChange={(e) => { const x = toMin(e.target.value); if (x !== null) patch({ start: x }); }} /></label>
              <label style={field}>Terrain<select className="admin-input" value={m.field} onChange={(e) => patch({ field: Number(e.target.value) })}>{t.fields.map((f, i) => <option key={f} value={i}>{f}</option>)}</select></label>
              <button type="button" className="admin-btn-ghost" onClick={() => setEdit(null)}>Fermer</button>
            </div>
          );
        })() : <p style={{ ...small, marginTop: 10 }}>Touche un match pour changer son heure ou son terrain.</p>}
      </section>
      <details className="mda-card">
        <summary style={{ cursor: "pointer", fontWeight: 600, color: "var(--adm-text)" }}>La journée de chaque équipe</summary>
        <div className="mda-scroll" style={{ marginTop: 10 }}>
          <table className="mda-table" style={{ minWidth: 480 }}>
            <thead><tr><th>Équipe</th><th className="r">Matchs sûrs</th><th className="r">Premier</th><th className="r">Repos le plus court</th></tr></thead>
            <tbody>{days.map((d) => <tr key={d.teamId}><td style={{ fontWeight: 600 }}>{name.get(d.teamId)}</td><td className="r">{d.matches}</td><td className="r">{hour(d.first)}</td><td className="r">{d.minRest === null ? "—" : `${d.minRest} min`}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </>
  );
}

function Day({ t, up, scores, follow, table, logoOf }: { logoOf: LogoOf; t: Tournament; up: Up; scores: Score[]; follow: string; table: string }) {
  const map = new Map(scores.map((s) => [s.matchId, s]));
  const done = scores.filter((s) => s.done).length;
  const team = (id: string | null) => (id ? (t.teams.find((x) => x.id === id) ?? null) : null);
  return (
    <>
      <section className="mda-card" style={{ display: "grid", gap: 10 }}>
        <h2 className="mda-h2" style={{ margin: 0 }}>Le pointage</h2>
        <p style={small}>Un parent bénévole ouvre ce lien sur son téléphone, choisit son terrain et entre le score. Classements et finales se font tout seuls. Le lien marche la veille, le jour même et le lendemain ; pour toi, tout le temps.</p>
        <div style={row}>
          <a className="admin-btn-primary" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6 }} href={table} target="_blank" rel="noreferrer"><ExternalLink size={15} aria-hidden /> Ouvrir le pointage</a>
          <CopyLink text={table} label="Copier le lien des bénévoles" />
        </div>
        <p style={{ margin: 0, color: "var(--adm-text)" }}>{done} match{done > 1 ? "s" : ""} fini{done > 1 ? "s" : ""} sur {t.matches.length}.</p>
      </section>
      <section className="mda-card" style={{ display: "grid", gap: 10 }}>
        <h2 className="mda-h2" style={{ margin: 0 }}>La page des parents</h2>
        <p style={small}>Horaire, scores et classements en direct. Jamais un nom de joueuse, un contact ni un montant. {t.open ? "Elle est ouverte à ceux qui ont le lien." : "Elle est fermée : toi seul peux la voir."}</p>
        <div style={row}>
          <button type="button" className={t.open ? "admin-btn-ghost" : "admin-btn-primary"} onClick={() => up((o) => ({ ...o, open: !o.open }))}>{t.open ? "Fermer la page" : "Ouvrir aux parents"}</button>
          <a className="admin-btn-ghost" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6 }} href={follow} target="_blank" rel="noreferrer"><ExternalLink size={15} aria-hidden /> Voir la page</a>
          {t.open ? <CopyLink text={follow} label="Copier le lien" /> : null}
        </div>
      </section>
      {t.categories.map((c) => {
        const p = podium(t, c.id, map).map(team);
        return p[0] ? <section key={c.id} className="mda-card"><h2 className="mda-h2" style={{ margin: "0 0 8px" }}>{c.name}</h2><ol style={{ margin: 0, paddingLeft: 22, listStyle: "decimal", color: "var(--adm-text)" }}>{p.map((n, i) => (n ? <li key={i} style={{ padding: "4px 0" }}><span style={{ display: "inline-flex", gap: 10, alignItems: "center" }}><Face x={n} logoOf={logoOf} size={32} />{n.name}</span></li> : null))}</ol></section> : null;
      })}
    </>
  );
}

function Volunteers({ t, up }: { t: Tournament; up: Up }) {
  const need = shifts(t);
  const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const add = (role: string, f: string, from: string, to: string) => up((o) => ({ ...o, volunteers: [...o.volunteers, { id: uid("v"), name: "", phone: "", role, field: f, from, to, confirmed: false }] }));
  const missing = need.filter((s) => !s.who);
  return (
    <>
      <section className="mda-card" style={{ display: "grid", gap: 10 }}>
        <h2 className="mda-h2" style={{ margin: 0 }}>{missing.length ? `${missing.length} poste${missing.length > 1 ? "s" : ""} à combler` : "Tous les postes sont comblés"}</h2>
        <p style={small}>Une table par terrain, un accueil et les premiers soins, par quarts de trois heures au plus. Touche un poste vide pour y mettre un parent.</p>
        <div style={row}>
          {need.map((s, i) => <button key={i} type="button" disabled={Boolean(s.who)} onClick={() => add(s.role, s.field, clock(s.from), clock(s.to))} style={{ textAlign: "left", font: "inherit", fontSize: "0.8125rem", padding: "8px 12px", borderRadius: 10, border: "1px solid var(--adm-line)", cursor: s.who ? "default" : "pointer", color: "var(--adm-text)", background: s.who ? "var(--adm-good-soft)" : "var(--adm-warn-soft)" }}><b>{s.role}{s.field ? `, ${s.field}` : ""}</b><span style={{ display: "block" }}>{hour(s.from)} à {hour(s.to)} · {s.who ? s.who.name || "à nommer" : "personne"}</span></button>)}
        </div>
      </section>
      <section className="mda-card" style={{ display: "grid", gap: 12 }}>
        <h2 className="mda-h2" style={{ margin: 0 }}>Les parents bénévoles</h2>
        {t.volunteers.map((v) => {
          const patch = (p: Partial<typeof v>) => up((o) => ({ ...o, volunteers: o.volunteers.map((x) => (x.id === v.id ? { ...x, ...p } : x)) }));
          return (
            <div key={v.id} style={{ ...grid(130), paddingTop: 12, borderTop: "1px solid var(--adm-line)", alignItems: "end" }}>
              <label style={field}>Nom<input className="admin-input" value={v.name} onChange={(e) => patch({ name: e.target.value })} /></label>
              <label style={field}>Téléphone<input className="admin-input" type="tel" value={v.phone} onChange={(e) => patch({ phone: e.target.value })} /></label>
              <label style={field}>Rôle<select className="admin-input" value={v.role} onChange={(e) => patch({ role: e.target.value })}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select></label>
              <label style={field}>Terrain<select className="admin-input" value={v.field} onChange={(e) => patch({ field: e.target.value })}><option value="">Partout</option>{t.fields.map((f) => <option key={f}>{f}</option>)}</select></label>
              <label style={field}>De<input className="admin-input" type="time" value={v.from} onChange={(e) => e.target.value && patch({ from: e.target.value })} /></label>
              <label style={field}>à<input className="admin-input" type="time" value={v.to} onChange={(e) => e.target.value && patch({ to: e.target.value })} /></label>
              <label style={{ ...small, display: "flex", gap: 8, alignItems: "center", minHeight: 44 }}><input type="checkbox" checked={v.confirmed} onChange={(e) => patch({ confirmed: e.target.checked })} style={{ width: 20, height: 20, accentColor: "var(--adm-accent)" }} /> A confirmé</label>
              <button type="button" className="admin-btn-ghost" onClick={() => up((o) => ({ ...o, volunteers: o.volunteers.filter((x) => x.id !== v.id) }))}>Retirer</button>
            </div>
          );
        })}
        <button type="button" className="admin-btn-ghost" style={{ justifySelf: "start", display: "inline-flex", alignItems: "center", gap: 6 }} onClick={() => add(ROLES[0], "", t.start, t.end)}><Plus size={15} aria-hidden /> Ajouter un parent</button>
      </section>
    </>
  );
}

function Money({ t, up, today, logoOf }: { t: Tournament; up: Up; today: string; logoOf: LogoOf }) {
  const m = money(t);
  const teams = playing(t);
  const tiles: [string, string, string][] = [["Reçu", cash(m.received), `${m.teams - m.unpaid} équipe${m.teams - m.unpaid > 1 ? "s" : ""} payée${m.teams - m.unpaid > 1 ? "s" : ""}`], ["À recevoir", cash(m.owed), m.unpaid ? `${m.unpaid} équipe${m.unpaid > 1 ? "s" : ""}` : "personne"], ["Coûts", t.costs.length ? cash(m.costs) : "—", t.costs.length ? `${t.costs.length} dépense${t.costs.length > 1 ? "s" : ""}` : "à noter"], ["Ce qu'il reste", t.costs.length ? cash(m.left) : "—", m.breakEven ? `il faut ${m.breakEven} équipes pour ne rien perdre` : "ajoute le prix et les coûts"]];
  return (
    <>
      <div className="mda-card" style={grid(150)}>{tiles.map(([l, v, h]) => <div key={l}><span style={{ display: "block", ...small }}>{l}</span><strong style={{ fontSize: "1.5rem", color: "var(--adm-text)", fontVariantNumeric: "tabular-nums" }}>{v}</strong><span style={{ display: "block", ...small }}>{h}</span></div>)}</div>
      <section className="mda-card" style={{ minWidth: 0 }}>
        <h2 className="mda-h2" style={{ margin: "0 0 8px" }}>Les paiements des équipes</h2>
        <p style={{ ...small, marginBottom: 8 }}>Note ici quand l&apos;argent est vraiment arrivé. Le site ne facture personne.</p>
        {teams.map((x) => {
          const patch = (p: Partial<Team>) => up((o) => ({ ...o, teams: o.teams.map((y) => (y.id === x.id ? { ...y, ...p } : y)) }));
          const paid = x.paidCents >= t.priceCents && x.paidCents > 0;
          return (
            <div key={x.id} style={{ ...row, justifyContent: "space-between", padding: "10px 0", borderTop: "1px solid var(--adm-line)" }}>
              <span style={{ flex: "1 1 200px", minWidth: 0, color: "var(--adm-text)", fontWeight: 600, display: "flex", gap: 12, alignItems: "center" }}><Face x={x} logoOf={logoOf} /><span style={{ minWidth: 0 }}>{x.name}<span style={{ display: "block", ...small }}>{x.paidCents ? `${cash(x.paidCents)} reçus${x.paidOn ? `, le ${x.paidOn}` : ""}` : dueOf(t, x) ? "Rien reçu" : "Notre équipe : rien à payer"}</span></span></span>
              {!dueOf(t, x) && !x.paidCents ? null : paid ? <button type="button" className="admin-btn-ghost" onClick={() => patch({ status: "inscrite", paidCents: 0, paidOn: null })}>Annuler le paiement</button> : <><input className="admin-input" aria-label={`Montant reçu de ${x.name}`} inputMode="decimal" style={{ width: 110 }} defaultValue={x.paidCents ? String(x.paidCents / 100) : ""} placeholder={String(t.priceCents / 100)} onBlur={(e) => e.target.value && patch({ paidCents: cents(e.target.value), paidOn: today, status: cents(e.target.value) >= t.priceCents ? "payee" : "inscrite" })} /><button type="button" className="admin-btn-primary" disabled={!t.priceCents} onClick={() => patch({ status: "payee", paidCents: t.priceCents, paidOn: today })}>Paiement reçu</button></>}
            </div>
          );
        })}
        {!teams.length ? <p style={small}>Aucune équipe inscrite.</p> : null}
      </section>
      <section className="mda-card" style={{ display: "grid", gap: 10 }}>
        <h2 className="mda-h2" style={{ margin: 0 }}>Les coûts</h2>
        {t.costs.map((c) => {
          const patch = (p: Partial<typeof c>) => up((o) => ({ ...o, costs: o.costs.map((x) => (x.id === c.id ? { ...x, ...p } : x)) }));
          return <div key={c.id} style={{ ...row, alignItems: "end" }}><label style={{ ...field, flex: "1 1 200px" }}>Quoi<input className="admin-input" value={c.label} onChange={(e) => patch({ label: e.target.value })} /></label><label style={field}>Montant ($)<input className="admin-input" inputMode="decimal" style={{ width: 120 }} defaultValue={c.cents ? String(c.cents / 100) : ""} onChange={(e) => patch({ cents: cents(e.target.value) })} /></label><button type="button" className="admin-btn-ghost" aria-label={`Retirer ${c.label}`} onClick={() => up((o) => ({ ...o, costs: o.costs.filter((x) => x.id !== c.id) }))}><Trash2 size={15} aria-hidden /></button></div>;
        })}
        <div style={row}>{["Terrain", "Arbitres", "Médailles et trophées", "Premiers soins", "Autre"].filter((l) => l === "Autre" || !t.costs.some((c) => c.label === l)).map((l) => <button key={l} type="button" className="admin-btn-ghost" onClick={() => up((o) => ({ ...o, costs: [...o.costs, { id: uid("d"), label: l === "Autre" ? "" : l, cents: 0 }] }))}>+ {l}</button>)}</div>
      </section>
    </>
  );
}
