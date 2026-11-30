"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import type { AccessRow } from "@/lib/family-access-admin";

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
type Filter = "toutes" | "verifier" | "compte" | "sans";

/** « Qui voit quoi ? » Une ligne par joueuse : son équipe dans MonClubSportif, ce que sa famille voit, son compte. */
export function FamilyAccessTable({ rows }: { rows: AccessRow[] }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("toutes");
  const count = (f: Filter) => rows.filter((r) => f === "toutes" || (f === "verifier" ? r.alert : f === "compte" ? r.accounts.length : !r.accounts.length)).length;
  const list = useMemo(
    () =>
      rows
        .filter((r) => filter === "toutes" || (filter === "verifier" ? r.alert : filter === "compte" ? r.accounts.length : !r.accounts.length))
        .filter((r) => !q.trim() || plain(`${r.firstName} ${r.lastName} ${r.parentName ?? ""} ${r.teams.join(" ")} ${r.groups.join(" ")}`).includes(plain(q.trim()))),
    [rows, q, filter]
  );
  const FILTERS: [Filter, string][] = [["toutes", "Toutes"], ["verifier", "À vérifier"], ["compte", "Avec un compte"], ["sans", "Sans compte"]];
  return (
    <section className="mda-card-flush">
      <div className="mda-card-head" style={{ flexWrap: "wrap", gap: 10 }}>
        <h2 className="mda-h2">Ce que chaque famille voit</h2>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {FILTERS.map(([k, label]) => (
            <button key={k} type="button" className={filter === k ? "admin-btn-primary" : "admin-btn-ghost"} onClick={() => setFilter(k)}>
              {label} · {count(k)}
            </button>
          ))}
        </div>
        <input className="admin-input" type="search" placeholder="Chercher une joueuse, un parent, une équipe" aria-label="Chercher" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: "100%" }} />
      </div>
      <ul className="mda-tasks">
        {list.map((r) => (
          <li key={r.key} className="mda-task" style={{ alignItems: "center" }}>
            <div className="mda-task-body">
              <p className="mda-task-title" style={{ fontWeight: 600 }}>
                {r.firstName} {r.lastName}
              </p>
              <div className="mda-task-meta">
                <span>{[...r.teams, ...r.groups].join(" · ") || "Aucune équipe dans MonClubSportif"}</span>
                <span>{r.upcoming} match{r.upcoming > 1 ? "s" : ""} à venir · {r.videos} vidéo{r.videos > 1 ? "s" : ""}</span>
                <span>{r.accounts.some((a) => a.verified) ? "Compte confirmé" : r.accounts.length ? "Compte pas confirmé : ne voit rien des matchs" : "Pas de compte"}</span>
              </div>
              {r.alert ? <p style={{ margin: "4px 0 0", fontSize: "0.82rem", color: "var(--adm-warn)" }}>{r.alert}</p> : null}
            </div>
            <Link href={`/admin/apercu/joueuse/${encodeURIComponent(r.key)}`} className="admin-btn-ghost" style={{ textDecoration: "none", whiteSpace: "nowrap" }}>
              Ce qu&apos;elle voit →
            </Link>
          </li>
        ))}
      </ul>
      {!list.length ? <p className="admin-empty-text" style={{ padding: 20, margin: 0 }}>Personne dans cette liste.</p> : null}
    </section>
  );
}
