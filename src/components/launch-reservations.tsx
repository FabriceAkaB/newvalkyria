"use client";

import "@/components/season-year.css";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { postJson } from "@/lib/admin-post";
import { STATUS, type ReservationRow } from "@/lib/launch-reservations";
import type { ReservationsView } from "@/lib/launch-reservations-repo";

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", timeZone: "UTC" }).replace(/^1 /, "1er ");
const s = (n: number) => (n > 1 ? "s" : "");

function Row({ r, season, today, isAdmin }: { r: ReservationRow; season: string; today: string; isAdmin: boolean }) {
  const router = useRouter();
  const [count, setCount] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const send = async (body: Record<string, unknown>, ok: string) => {
    setBusy(true);
    try {
      await postJson("/api/admin/reservations-lancement", { id: r.id, ...body });
      setMsg({ ok: true, text: ok });
      setCount("");
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Pas enregistré. Réessaie." });
    } finally {
      setBusy(false);
    }
  };
  const tracker = { goal: r.goalGuessed ? null : r.goal, decideOn: r.decideGuessed ? null : r.decideOn, log: r.log };
  const n = Number(count);
  const valid = count.trim() !== "" && Number.isInteger(n) && n >= 0 && n <= 5000;
  const w = (x: number) => `${Math.min(100, (x / Math.max(r.goal, r.count, 1)) * 100)}%`;
  const word = r.camp ? "semaine réservée" : "réservation";
  const words = r.camp ? "semaines réservées" : "réservations";
  return (
    <li className="fc">
      <header><h3>{r.name}</h3><span className="mda-pill" data-tone={STATUS[r.status].tone}>{STATUS[r.status].label}</span></header>
      <p><b className="sy-big">{r.count}</b> {r.count > 1 ? words : word} sur {r.goal} pour {r.base ? "le but" : "ouvrir"}{r.toFind ? `, il en manque ${r.toFind}` : ""}.</p>
      <span className="rv-bar" role="img" aria-label={`${r.count} sur ${r.goal}, ${r.shouldBe} attendues aujourd'hui`}>
        <i style={{ width: w(r.count) }} />
        {r.shouldBe && r.count < r.goal ? <em style={{ left: `calc(${w(r.shouldBe)} - 2px)` }} /> : null}
      </span>
      <p className="mda-muted">{r.shouldBe && r.status !== "ouvre" ? `Aujourd'hui, il en faudrait ${r.shouldBe} (le trait). ` : ""}Sondages : sur qui compter, {r.expected} ({r.sure} sûre{s(r.sure)} et la moitié de {r.probable} peut-être).{r.paid !== null ? ` Payées dans le site : ${r.paid}.` : ""}</p>
      {r.costs === "trop-peu" ? <p style={{ color: "var(--adm-bad)" }}>Attention : à {r.goal}, les coûts ne sont pas couverts. Il en faut au moins {r.breakEven}.</p> : r.costs === "provisoire" ? <p style={{ color: "var(--adm-warn)" }}>Avec les coûts déjà écrits, il en faut au moins {r.breakEven}. Il manque encore des coûts dans sa fiche, donc le vrai nombre sera plus haut.</p> : r.costs === "inconnus" ? <p style={{ color: "var(--adm-warn)" }}>Ses coûts ne sont pas tous écrits : on ne sait pas encore si {r.goal} suffit.</p> : <p className="mda-muted">Ses coûts sont couverts à partir de {r.breakEven}{r.base ? "" : ". Un nouvel endroit part à 16, soit 8 par plage"}.</p>}
      <p>{r.base ? "Programme de base : il ouvre." : `On décide le ${day(r.decideOn)} : assez de réservations, on ouvre ; sinon, on continue d'annoncer et on ouvre plus tard.`}</p>
      <form className="sy-row" onSubmit={(e) => { e.preventDefault(); if (valid) void send({ action: "suivi", season, tracker: { ...tracker, log: [...r.log, { on: today, count: n }] } }, "Noté."); }}>
        <input className="admin-input" inputMode="numeric" aria-label={`Total des ${words}, ${r.name}`} placeholder="Total aujourd'hui" value={count} onChange={(e) => setCount(e.target.value)} style={{ width: 160, minHeight: 44, fontSize: "1rem" }} />
        <button className="admin-btn-primary" disabled={busy || !valid}>Noter</button>
      </form>
      <details>
        <summary>But, date de décision{r.log.length ? " et semaines passées" : ""}</summary>
        <div className="fc-fields">
          <label>{r.base ? "But" : "Nombre pour ouvrir"}{r.goalGuessed ? ", à confirmer" : ""}<input className="admin-input" type="number" min={1} max={5000} defaultValue={r.goal} disabled={busy} onBlur={(e) => { const g = Math.round(Number(e.target.value)); if (g > 0 && g !== r.goal) void send({ action: "suivi", season, tracker: { ...tracker, goal: g } }, "But enregistré."); }} /></label>
          <label>On décide le{r.decideGuessed ? ", à confirmer" : ""}<input className="admin-input" type="date" defaultValue={r.decideOn} disabled={busy} onBlur={(e) => { if (e.target.value && e.target.value !== r.decideOn) void send({ action: "suivi", season, tracker: { ...tracker, decideOn: e.target.value } }, "Date enregistrée."); }} /></label>
        </div>
        {r.log.length ? <ul className="fc-notes">{[...r.log].reverse().slice(0, 12).map((x) => <li key={x.on}><small>{day(x.on)}</small> {x.count}</li>)}</ul> : null}
        {isAdmin ? <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => send({ action: "base", base: !r.base }, "Changé.")}>{r.base ? "Le faire attendre d'être prêt" : "En faire un programme de base"}</button> : null}
      </details>
      {msg ? <p role="status" style={{ color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>{msg.text}</p> : null}
    </li>
  );
}

/** Les vraies réservations : la base d'abord, puis les lieux qui attendent d'être prêts. */
export function LaunchReservations({ view: v, isAdmin }: { view: ReservationsView; isAdmin: boolean }) {
  const row = (r: ReservationRow) => <Row key={`${r.id}|${r.goal}|${r.decideOn}`} r={r} season={v.season} today={v.today} isAdmin={isAdmin} />;
  const open = v.today >= v.dates.opensOn;
  return (
    <div className="sy">
      <header>
        <p className="mda-eyebrow">Lancement, {v.season}</p>
        <h1 className="mda-h1">{v.baseTotal.count} réservation{s(v.baseTotal.count)} sur {v.baseTotal.goal} pour tes programmes de base</h1>
        <p className="mda-lead">{open ? `La vente est ouverte depuis le ${day(v.dates.opensOn)}. Aujourd'hui, il en faudrait ${v.baseTotal.shouldBe}.` : `La vente ouvre le ${day(v.dates.opensOn)}, dans ${v.weeksLeft} semaine${s(v.weeksLeft)}.`} D&apos;après les sondages, tu peux compter sur {v.baseTotal.expected}.</p>
      </header>
      <section className="mda-card sy-season">
        <header><h2>La base : ça ouvre</h2><p className="mda-muted">Une réservation, c&apos;est une famille qui a payé ou versé un dépôt. Un « oui » de sondage ne compte pas ici.</p></header>
        {v.base.length ? <ol className="fc-list">{v.base.map(row)}</ol> : <p>Aucun programme de base choisi.</p>}
      </section>
      <section className="mda-card sy-season">
        <header><h2>On ouvre seulement quand c&apos;est prêt</h2><p className="mda-muted">Nouveaux lieux, camps et cliniques : la pub remplit d&apos;abord la liste d&apos;attente. On ouvre à 16 filles (8 par plage), 20 c&apos;est très bien, et seulement si les coûts sont couverts, avant ou pendant la saison. Aucun terrain payé avant.</p></header>
        {v.waiting.length ? <ol className="fc-list">{v.waiting.map(row)}</ol> : <p>Rien en attente.</p>}
      </section>
      <p className="mda-muted">Dès que la saison est créée dans le site, les inscriptions payées se comptent toutes seules. D&apos;ici là, note le total chaque lundi. <Link href="/admin/relances/prospects">Qui appeler</Link></p>
    </div>
  );
}
