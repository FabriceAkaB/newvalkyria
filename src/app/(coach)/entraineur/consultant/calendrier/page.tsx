import Link from "next/link";

import { ConsultantShell, todayMontreal } from "@/components/consultant-shell";
import { requireConsultant } from "@/lib/coach-auth";
import { getConsultantCalendar } from "@/lib/consultant-repo";

export const metadata = { title: "Calendrier — Espace consultant" };
export const dynamic = "force-dynamic";

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const DAYS = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const dow = (iso: string) => (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7;

/** Tout ce qui a été fait et tout ce qui s'en vient, mois par mois (depuis le début de la saison). */
export default async function ConsultantCalendar({ searchParams }: { searchParams: Promise<{ mois?: string }> }) {
  const coachId = await requireConsultant();
  const today = todayMontreal();
  const raw = (await searchParams).mois;
  const month = raw && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : today.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const first = `${month}-01`;
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
  const items = await getConsultantCalendar(first, last);
  const cells: string[] = [];
  for (let d = addDays(first, -dow(first)); d <= last || dow(d) !== 0; d = addDays(d, 1)) cells.push(d);
  const btn = { textDecoration: "none" };
  return (
    <ConsultantShell coachId={coachId} eyebrow="Toutes les pratiques et tous les matchs" title={`${MONTHS[m - 1].charAt(0).toUpperCase()}${MONTHS[m - 1].slice(1)} ${y}`} sub="Touche une pratique ou un match pour voir le plan, les diapos, la vidéo, les rapports et les évaluations.">
      <nav style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <Link href={`/entraineur/consultant/calendrier?mois=${prev}`} className="admin-btn-ghost" style={btn}>← {MONTHS[(m + 10) % 12]}</Link>
        {month !== today.slice(0, 7) ? <Link href="/entraineur/consultant/calendrier" className="admin-btn-ghost" style={btn}>Ce mois-ci</Link> : null}
        <Link href={`/entraineur/consultant/calendrier?mois=${next}`} className="admin-btn-ghost" style={btn}>{MONTHS[m % 12]} →</Link>
      </nav>
      <div className="cal-grid" role="grid" aria-label={`Calendrier de ${MONTHS[m - 1]} ${y}`}>
        {DAYS.map((d) => <div key={d} className="cal-head" role="columnheader">{d}</div>)}
        {cells.map((d) => {
          const list = items.filter((i) => i.date === d);
          return (
            <div key={d} className="cal-day" data-out={d.slice(0, 7) !== month || undefined} data-today={d === today || undefined} data-empty={list.length === 0 || undefined} role="gridcell">
              <p className="cal-num"><span className="cal-dow">{DAYS[dow(d)]} </span>{Number(d.slice(8))}</p>
              {list.map((i) => {
                const kind = i.kind === "match" ? "match" : i.kind === "privee" ? "perso" : i.date < today ? "passee" : "prete";
                const body = <><b>{i.start}</b> {i.label}</>;
                return i.activityId ? (
                  <Link key={i.key} href={`/entraineur/consultant/activites/${i.activityId}`} className="cal-item" data-kind={kind}>{body}</Link>
                ) : (
                  <span key={i.key} className="cal-item" data-kind={kind}>{body}</span>
                );
              })}
            </div>
          );
        })}
      </div>
    </ConsultantShell>
  );
}
