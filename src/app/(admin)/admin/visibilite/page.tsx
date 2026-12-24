import Link from "next/link";

import { AdminTopbar } from "@/components/admin-topbar";
import { ChannelIcon } from "@/components/channel-icon";
import { VisibilityForm } from "@/components/visibility-form";
import { requireAdmin } from "@/lib/admin-auth";
import { missingRows, NETWORK_LABEL, nextBattles, US, type KeywordRow, type Standing } from "@/lib/visibility";
import { getVisibility } from "@/lib/visibility-repo";

export const metadata = { title: "Notre visibilité — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const num = (n: number | null) => (n === null ? "—" : n.toLocaleString("fr-CA"));
const nth = (n: number) => (n === 1 ? "1er" : `${n}e`);
const day = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", timeZone: "UTC" }) : "—");
const small = { margin: 0, fontSize: "0.8125rem", color: "var(--adm-text-2)", lineHeight: 1.5 } as const;

function Move({ m }: { m: KeywordRow["move"] }) {
  if (m === null) return <span style={{ color: "var(--adm-text-3)" }}>1er relevé</span>;
  if (m === "entre") return <b style={{ color: "var(--adm-good)" }}>Entré en 1re page</b>;
  if (m === "sorti") return <b style={{ color: "var(--adm-bad)" }}>Sorti de la 1re page</b>;
  if (m === 0) return <span>Pareil</span>;
  return <b style={{ color: m > 0 ? "var(--adm-good)" : "var(--adm-bad)" }}>{m > 0 ? `+${m}` : `−${-m}`} place{Math.abs(m) > 1 ? "s" : ""}</b>;
}

function NetworkCard({ s, report }: { s: Standing & { gained: number | null }; report: { situation: string; actions: string[] } | null }) {
  const top = Math.max(1, ...s.table.map((t) => t.followers));
  return (
    <section className="mda-card" style={{ display: "grid", gap: 12, minWidth: 0, alignContent: "start" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
        <h3 className="mda-h2" style={{ margin: 0, display: "flex", alignItems: "center", gap: 10 }}><ChannelIcon id={s.network} size={32} />{NETWORK_LABEL[s.network]}</h3>
        <strong style={{ fontSize: "1.5rem", color: "var(--adm-text)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{s.rank === null ? "—" : <>{nth(s.rank)} <span style={{ fontSize: "0.875rem", fontWeight: 500, color: "var(--adm-text-2)" }}>sur {s.of}</span></>}</strong>
      </div>
      {s.rank === null ? (
        <p style={small}>{s.ours === null ? "Pas encore lu." : `Nous avons ${num(s.ours)} abonnés. Les voisins ne sont pas encore lus : pas de classement.`}</p>
      ) : (
        <>
          <p style={small}>Nous : <b style={{ color: "var(--adm-text)" }}>{num(s.ours)}</b>{s.gained === null ? "" : ` (${s.gained >= 0 ? "+" : "−"}${Math.abs(s.gained)} depuis le dernier relevé)`}. Moyenne des autres : <b style={{ color: "var(--adm-text)" }}>{num(s.average)}</b>. Au milieu du groupe : {num(s.median)}.{s.next ? ` Le prochain à dépasser : ${s.next.name} (${num(s.next.followers)}).` : " Personne devant nous."}</p>
          <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
            {s.table.map((t) => {
              const us = t.name === US;
              return (
                <li key={t.name} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: "2px 12px", fontSize: "0.8125rem", color: us ? "var(--adm-text)" : "var(--adm-text-2)", fontWeight: us ? 700 : 400 }}>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.name}{t.posts !== null ? <span style={{ fontWeight: 400, color: "var(--adm-text-3)" }}> · {num(t.posts)} publications</span> : null}</span>
                  <span style={{ fontVariantNumeric: "tabular-nums" }}>{num(t.followers)}</span>
                  <span aria-hidden style={{ gridColumn: "1 / -1", height: 6, borderRadius: 3, background: "var(--adm-surface-3)", overflow: "hidden" }}><span style={{ display: "block", height: "100%", minWidth: 3, width: `${(t.followers / top) * 100}%`, background: us ? "var(--adm-accent)" : "var(--adm-text-3)" }} /></span>
                </li>
              );
            })}
          </ol>
        </>
      )}
      {report ? (
        <div style={{ display: "grid", gap: 6, paddingTop: 12, borderTop: "1px solid var(--adm-line)", fontSize: "0.875rem", color: "var(--adm-text)" }}>
          <p style={{ margin: 0 }}>{report.situation}</p>
          <ul style={{ margin: 0, paddingLeft: 18, listStyle: "disc", display: "grid", gap: 4 }}>{report.actions.map((a) => <li key={a}>{a}</li>)}</ul>
        </div>
      ) : null}
    </section>
  );
}

/** Notre visibilité (JP, 24 déc. 2026) : les mots que les parents tapent, notre rang, et notre place sur les réseaux. */
export default async function VisibilityPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const v = await getVisibility();
  const s = v.summary;
  const battles = nextBattles(v.rows);
  const top = v.rows.filter((r) => r.top).sort((a, b) => (a.position ?? 99) - (b.position ?? 99));
  const missing = missingRows(v.rows);
  const tiles: [string, string, string][] = [
    ["Mots où on est 1er", `${s.first}`, `sur ${s.read} suivis`],
    ["Dans les 3 premiers", `${s.top3}`, `sur ${s.read}`],
    ["En 1re page", `${s.page1}`, `sur ${s.read}`],
    ["Absents", `${s.read - s.page1}`, "pas en 1re page de Google"]
  ];
  const rows = [...v.rows].sort((a, b) => (a.position ?? 99) - (b.position ?? 99) || Number(b.typed) - Number(a.typed));
  return (
    <>
    <AdminTopbar />
    <div className="admin-content">
    <div className="admin-section mda" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16 }}>
      <header>
        <h1 className="mda-h1" style={{ margin: 0 }}>On nous trouve sur {s.page1} recherches sur {s.read}</h1>
        <p className="mda-lead" style={{ margin: "4px 0 0" }}>Notre rang sur Google et notre place sur les réseaux, face aux clubs et académies de la région. Relevé chaque lundi.</p>
      </header>
      <div className="mda-card" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 150px), 1fr))", gap: 16 }}>
        {tiles.map(([label, value, hint]) => (
          <div key={label}>
            <span style={{ display: "block", fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>{label}</span>
            <strong style={{ fontSize: "1.75rem", color: "var(--adm-text)", fontVariantNumeric: "tabular-nums" }}>{value}</strong>
            <span style={{ display: "block", fontSize: "0.8125rem", color: "var(--adm-text-3)" }}>{hint}</span>
          </div>
        ))}
      </div>

      {v.report ? (
        <section className="mda-card" style={{ display: "grid", gap: 10 }}>
          <h2 className="mda-h2" style={{ margin: 0 }}>Le rapport de la semaine</h2>
          <p style={{ margin: 0, color: "var(--adm-text)", lineHeight: 1.6, maxWidth: "75ch" }}>{v.report.summary}</p>
          {v.report.google.length ? <ul style={{ margin: 0, paddingLeft: 20, listStyle: "disc", display: "grid", gap: 6, color: "var(--adm-text)" }}>{v.report.google.map((g) => <li key={g}>{g}</li>)}</ul> : null}
          <p style={small}>Écrit le {day(v.report.on)}. Le prochain arrive lundi matin. Le détail par réseau est <a href="#reseaux" style={{ color: "var(--adm-accent)" }}>plus bas</a>.</p>
        </section>
      ) : null}

      <section id="top" className="mda-card" style={{ minWidth: 0, scrollMarginTop: 80 }}>
        <h2 className="mda-h2" style={{ margin: "0 0 4px", display: "flex", alignItems: "center", gap: 10 }}><ChannelIcon id="google" size={32} />Les 10 recherches « filles » qui comptent</h2>
        <p style={{ ...small, marginBottom: 12 }}>Notre rang sur Google, le {day(s.on)}.</p>
        <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 380px), 1fr))", columnGap: 32 }}>
          {top.map((r) => (
            <li key={r.q} style={{ display: "grid", gridTemplateColumns: "64px minmax(0, 1fr)", gap: 12, alignItems: "baseline", padding: "10px 0", borderTop: "1px solid var(--adm-line)" }}>
              <strong style={{ fontSize: r.position ? "1.375rem" : "0.875rem", fontVariantNumeric: "tabular-nums", color: r.position === null ? "var(--adm-bad)" : r.position <= 3 ? "var(--adm-good)" : "var(--adm-text)" }}>{!r.on ? "—" : r.position === null ? "Absents" : nth(r.position)}</strong>
              <span style={{ color: "var(--adm-text)" }}>{r.q}<span style={{ display: "block", fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>{r.why}</span></span>
            </li>
          ))}
        </ol>
      </section>

      {missing.length ? (
        <section id="absents" className="mda-card" style={{ minWidth: 0, scrollMarginTop: 80 }}>
          <h2 className="mda-h2" style={{ margin: "0 0 4px" }}>Là où on n&apos;est pas : est-ce que ça vaudrait la peine ?</h2>
          <p style={{ ...small, marginBottom: 12 }}>Le plus payant d&apos;abord.</p>
          <div className="mda-scroll">
            <table className="mda-table" style={{ minWidth: 760 }}>
              <thead><tr><th>Recherche</th><th>Intérêt</th><th>Pourquoi</th><th>Qui est 1er</th><th>À faire</th></tr></thead>
              <tbody>
                {missing.map((r) => (
                  <tr key={r.q}>
                    <td style={{ fontWeight: 600 }}>{r.q}</td>
                    <td><span className="mda-pill" data-tone={r.worth === "fort" ? "good" : r.worth === "moyen" ? "info" : undefined}>{r.worth === "fort" ? "Fort" : r.worth === "moyen" ? "Moyen" : "Faible"}</span></td>
                    <td>{r.why}</td>
                    <td>{r.ahead[0] ?? "—"}</td>
                    <td>{r.todo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {battles.length ? (
        <section className="mda-card" style={{ display: "grid", gap: 10 }}>
          <h2 className="mda-h2" style={{ margin: 0 }}>Où gagner des places d&apos;abord</h2>
          <ol style={{ margin: 0, paddingLeft: 22, listStyle: "decimal", display: "grid", gap: 8, color: "var(--adm-text)" }}>
            {battles.map((b) => <li key={b.q}><b>{b.q}</b> <span style={{ color: "var(--adm-text-2)" }}>({b.position === null ? "absents" : nth(b.position)}) : {b.todo}</span></li>)}
          </ol>
        </section>
      ) : null}

      <section id="mots" className="mda-card" style={{ minWidth: 0, scrollMarginTop: 80 }}>
        <h2 className="mda-h2" style={{ margin: "0 0 4px" }}>Tous les mots-clés suivis</h2>
        <p style={{ ...small, marginBottom: 12 }}>Relevé du {day(s.on)}, fait comme un parent qui cherche, sans compte. Un site compte une fois, la carte et l&apos;IA de Google ne comptent pas. Le rang change un peu selon l&apos;endroit d&apos;où on cherche. « Tapé » : Google propose ces mots quand un parent commence à écrire.</p>
        <div className="mda-scroll">
          <table className="mda-table" style={{ minWidth: 860 }}>
            <thead><tr><th>Mot-clé</th><th className="r">Rang</th><th>Depuis</th><th>Devant nous</th><th>À faire</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.q}>
                  <td>
                    <a href={`https://www.google.ca/search?q=${encodeURIComponent(r.q)}&hl=fr&gl=ca&pws=0`} target="_blank" rel="noreferrer" style={{ color: "var(--adm-text)", fontWeight: 600 }}>{r.q}</a>
                    {r.typed ? <span className="mda-pill" data-tone="info" style={{ marginLeft: 6, whiteSpace: "nowrap" }}>Tapé</span> : null}
                    <span style={{ display: "block", fontSize: "0.8125rem", color: "var(--adm-text-3)" }}>{r.page.startsWith("/") ? <a href={`https://www.newvalkyria.com${r.page}`} target="_blank" rel="noreferrer" style={{ color: "inherit" }}>{r.page}</a> : r.page}</span>
                  </td>
                  <td className="r" style={{ whiteSpace: "nowrap" }}>{!r.on ? "—" : r.position === null ? <span style={{ color: "var(--adm-bad)" }}>Absents</span> : <strong style={{ fontSize: "1.0625rem", color: r.position <= 3 ? "var(--adm-good)" : "var(--adm-text)" }}>{nth(r.position)}</strong>}</td>
                  <td style={{ whiteSpace: "nowrap" }}><Move m={r.move} /></td>
                  <td>{r.ahead.join(", ") || (r.position === 1 ? "Personne" : "—")}</td>
                  <td>{r.todo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="reseaux" style={{ display: "grid", gap: 12, minWidth: 0, scrollMarginTop: 80 }}>
        <div>
          <h2 className="mda-h2" style={{ margin: 0 }}>Notre place sur les réseaux</h2>
          <p style={small}>Face aux clubs et académies de la région à qui un parent nous compare. Abonnés lus sur leurs pages publiques le {day(v.networks.map((n) => n.on).filter(Boolean).sort().at(-1) ?? null)}.</p>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 16 }}>{v.networks.map((n) => <NetworkCard key={n.network} s={n} report={v.report?.networks.find((x) => x.network === n.network) ?? null} />)}</div>
      </section>

      {v.tasks.length ? (
        <section className="mda-card" style={{ display: "grid", gap: 8 }}>
          <h2 className="mda-h2" style={{ margin: 0 }}>Ce qui bloque notre autorité</h2>
          <p style={small}>Les avis Google, la fiche validée et les liens des autres sites pèsent plus que nos textes.</p>
          <ul style={{ margin: 0, paddingLeft: 20, listStyle: "disc", display: "grid", gap: 6, color: "var(--adm-text)", fontSize: "0.9375rem" }}>
            {[...v.tasks].sort((a, b) => Number(b.ref.startsWith("google")) - Number(a.ref.startsWith("google"))).map((t) => <li key={t.ref}>{t.title}</li>)}
          </ul>
          <Link href="/admin/aujourdhui" style={{ color: "var(--adm-accent)", fontSize: "0.875rem" }}>Voir mes tâches</Link>
        </section>
      ) : null}

      <details className="mda-card">
        <summary style={{ cursor: "pointer", fontWeight: 600, color: "var(--adm-text)" }}>Noter un chiffre moi-même</summary>
        <div style={{ marginTop: 12 }}><VisibilityForm /></div>
      </details>
    </div>
    </div>
    </>
  );
}
