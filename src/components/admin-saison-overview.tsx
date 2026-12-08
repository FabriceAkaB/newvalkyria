"use client";

import { useEffect, useState } from "react";

import { AdminTopbar } from "@/components/admin-topbar";
import { birthYearBreakdown, birthYearOf } from "@/lib/birth-years";
import type { BirthCategory, Program, Registration, Season, TimeSlotTemplate } from "@/lib/season-admin-repo";

const SEEN_KEY_PREFIX = "nv_admin_saison_seen_";

interface Props {
  season: Season;
  categories: BirthCategory[];
  programs: Program[];
  slots: TimeSlotTemplate[];
  registrations: Registration[];
}

function playerName(r: Registration): string {
  const name = [r.player_first_name, r.player_last_name].filter(Boolean).join(" ");
  return name || "Sans nom";
}

function isHalfSeasonExpiringSoon(r: Registration): boolean {
  if (!r.is_half_season || !r.half_season_ends_on) return false;
  const end = new Date(r.half_season_ends_on);
  const now = new Date();
  const diffDays = (end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
  return diffDays <= 2;
}

export function AdminSaisonOverview({ season, categories, programs, slots, registrations }: Props) {
  const [seenSince, setSeenSince] = useState<number>(0);

  useEffect(() => {
    const key = SEEN_KEY_PREFIX + season.id;
    const stored = localStorage.getItem(key);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture ponctuelle d'un système externe (localStorage) au montage
    setSeenSince(stored ? parseInt(stored, 10) : 0);
    localStorage.setItem(key, String(Date.now()));
  }, [season.id]);

  const active = registrations.filter((r) => r.status !== "cancelled" && r.status !== "unavailable");
  const paid = active.filter((r) => r.status === "paid");
  const pending = active.filter((r) => r.status === "pending" || r.status === "confirmed");
  const waitlist = active.filter((r) => r.status === "waitlist");
  const trials = active.filter((r) => r.is_trial);
  const halfSeason = active.filter((r) => r.is_half_season);
  const expiringSoon = active.filter(isHalfSeasonExpiringSoon);
  const newRegs = active.filter((r) => new Date(r.created_at).getTime() > seenSince);
  const unassigned = active.filter((r) => !r.time_slot_template_id);

  const programById = new Map(programs.map((p) => [p.id, p]));
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  // Années de naissance d'après la vraie date de naissance (les catégories regroupent parfois deux années).
  const seasonYear = Number(String(season.starts_on ?? "").slice(0, 4)) || new Date().getFullYear();
  const births = birthYearBreakdown(
    paid.map((r) => ({ id: r.id, player_dob: r.player_dob, category_label: categoryById.get(r.category_id ?? "")?.label ?? r.category_id })),
    seasonYear
  );
  const regById = new Map(paid.map((r) => [r.id, r]));
  const namesOf = (ids: string[]) => ids.map((id) => regById.get(id)).filter((r): r is Registration => Boolean(r)).map(playerName).sort((a, b) => a.localeCompare(b, "fr")).join(", ");

  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section">
          <p className="admin-section-title" style={{ marginBottom: "0.3rem" }}>Vue d&apos;ensemble des groupes</p>
          <p style={{ fontSize: "0.78rem", color: "var(--adm-text-3)", marginBottom: "1.5rem" }}>
            {active.length} inscription{active.length !== 1 ? "s" : ""} active{active.length !== 1 ? "s" : ""} pour {season.label}.
          </p>

          {/* Stats */}
          <div className="admin-stats" style={{ marginBottom: "2rem" }}>
            <div className="admin-stat-card">
              <p className="admin-stat-value">{active.length}</p>
              <p className="admin-stat-label">Total actives</p>
            </div>
            <div className="admin-stat-card admin-stat-card-accent">
              <p className="admin-stat-value">{paid.length}</p>
              <p className="admin-stat-label">Payées</p>
            </div>
            <div className="admin-stat-card">
              <p className="admin-stat-value">{pending.length}</p>
              <p className="admin-stat-label">En attente</p>
            </div>
            <div className="admin-stat-card admin-stat-card-warn">
              <p className="admin-stat-value">{waitlist.length}</p>
              <p className="admin-stat-label">Liste d&apos;attente</p>
            </div>
            <div className="admin-stat-card">
              <p className="admin-stat-value">{trials.length}</p>
              <p className="admin-stat-label">À l&apos;essai</p>
            </div>
            <div className="admin-stat-card">
              <p className="admin-stat-value">{halfSeason.length}</p>
              <p className="admin-stat-label">Demi-saison</p>
            </div>
            {newRegs.length > 0 && (
              <div className="admin-stat-card admin-stat-card-accent">
                <p className="admin-stat-value">{newRegs.length}</p>
                <p className="admin-stat-label">Nouvelles</p>
              </div>
            )}
          </div>

          {/* Half-season expiring alert */}
          {expiringSoon.length > 0 && (
            <div style={{ background: "rgba(248,113,113,0.08)", border: "1px solid rgba(248,113,113,0.35)", borderRadius: "10px", padding: "1rem 1.2rem", marginBottom: "1.5rem" }}>
              <p style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--adm-bad)", marginBottom: "0.5rem" }}>
                ⚠ {expiringSoon.length} demi-saison{expiringSoon.length > 1 ? "s" : ""} se termine{expiringSoon.length > 1 ? "nt" : ""} dans 2 jours ou moins
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                {expiringSoon.map((r) => (
                  <p key={r.id} style={{ fontSize: "0.78rem", color: "var(--adm-bad)", margin: 0 }}>
                    {playerName(r)} — {r.parent_name} ({r.parent_phone}) — fin le {r.half_season_ends_on}
                  </p>
                ))}
              </div>
            </div>
          )}

          {/* Années de naissance */}
          {paid.length > 0 && (
            <div style={{ marginBottom: "2rem" }}>
              <p className="admin-section-title" style={{ fontSize: "0.85rem", marginBottom: "0.3rem" }}>Par année de naissance</p>
              <p style={{ fontSize: "0.78rem", color: "var(--adm-text-3)", marginBottom: "1rem" }}>
                Filles inscrites et payées, d&apos;après leur date de naissance (pas la catégorie choisie à l&apos;inscription).
              </p>
              <div className="admin-stats" style={{ marginBottom: "0.8rem" }}>
                {births.years.map((y) => (
                  <div key={y.year} className="admin-stat-card" title={namesOf(y.ids)}>
                    <p className="admin-stat-value">{y.ids.length}</p>
                    <p className="admin-stat-label">Nées en {y.year}</p>
                  </div>
                ))}
                {births.missing.length + births.invalid.length > 0 && (
                  <div className="admin-stat-card admin-stat-card-warn">
                    <p className="admin-stat-value">{births.missing.length + births.invalid.length}</p>
                    <p className="admin-stat-label">Date à vérifier</p>
                  </div>
                )}
              </div>
              <details>
                <summary style={{ cursor: "pointer", fontSize: "0.8rem", fontWeight: 600, color: "var(--adm-text-2)", minHeight: 32 }}>Voir qui est née quelle année</summary>
                <div style={{ display: "grid", gap: "0.5rem", marginTop: "0.6rem" }}>
                  {births.years.map((y) => (
                    <p key={y.year} style={{ margin: 0, fontSize: "0.8rem", color: "var(--adm-text)" }}>
                      <strong>{y.year}</strong> ({y.ids.length}) : {namesOf(y.ids)}
                    </p>
                  ))}
                  {births.outside.length > 0 && (
                    <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--adm-text-2)" }}>
                      <strong>Dans une catégorie d&apos;une autre année</strong> :{" "}
                      {births.outside.map((o) => `${regById.get(o.id) ? playerName(regById.get(o.id)!) : "?"} (née en ${o.year}, catégorie ${o.category})`).join(", ")}
                    </p>
                  )}
                  {births.missing.length > 0 && (
                    <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--adm-warn)" }}>
                      <strong>Sans date de naissance</strong> : {namesOf(births.missing)}
                    </p>
                  )}
                  {births.invalid.length > 0 && (
                    <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--adm-warn)" }}>
                      <strong>Date impossible, à corriger</strong> : {births.invalid.map((id) => { const r = regById.get(id); return r ? `${playerName(r)} (${String(r.player_dob).slice(0, 10)})` : "?"; }).join(", ")}
                    </p>
                  )}
                </div>
              </details>
            </div>
          )}

          {/* Slots grid */}
          <p className="admin-section-title" style={{ fontSize: "0.85rem", marginBottom: "1rem" }}>Par plage horaire</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: "1rem", marginBottom: "2rem" }}>
            {slots.map((slot) => {
              // Une inscription n'apparaît dans la plage horaire (et n'y occupe une place) qu'une fois payée.
              const slotRegs = paid.filter((r) => r.time_slot_template_id === slot.id);
              const isFull = slotRegs.length >= slot.max_places;
              const remaining = Math.max(0, slot.max_places - slotRegs.length);
              return (
                <div
                  key={slot.id}
                  style={{
                    background: "var(--adm-surface)",
                    border: isFull ? "1px solid var(--adm-bad-soft)" : "1px solid var(--adm-line)",
                    borderRadius: "12px",
                    padding: "1rem 1.2rem"
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "0.75rem" }}>
                    <div>
                      <p style={{ fontWeight: 700, fontSize: "0.95rem", color: "var(--adm-text)", margin: 0 }}>
                        {slot.day} {slot.recommended_for_advanced && <span style={{ color: "var(--adm-warn)" }}>⭐</span>}
                      </p>
                      <p style={{ fontSize: "0.8rem", color: "var(--adm-accent)", margin: "2px 0 0 0" }}>
                        {slot.start_time} – {slot.end_time} · {slot.location}
                      </p>
                      <p style={{ fontSize: "0.68rem", color: "var(--adm-text-3)", margin: "2px 0 0 0" }}>
                        {slot.category_ids.join(", ")}
                        {slot.advanced_only && <span style={{ color: "var(--adm-warn)" }}> · Avancé uniquement</span>}
                      </p>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <p style={{ fontSize: "1.3rem", fontWeight: 800, color: isFull ? "var(--adm-bad)" : "var(--adm-good)", margin: 0 }}>
                        {slotRegs.length}/{slot.max_places}
                      </p>
                      <p style={{ fontSize: "0.68rem", color: "var(--adm-text-3)", margin: 0 }}>
                        {isFull ? "Complet" : `${remaining} place${remaining > 1 ? "s" : ""}`}
                      </p>
                    </div>
                  </div>
                  <div style={{ minHeight: "1.5rem" }}>
                    {slotRegs.length === 0 ? (
                      <p style={{ fontSize: "0.75rem", color: "var(--adm-text-3)", fontStyle: "italic" }}>Aucune joueuse assignée</p>
                    ) : (
                      slotRegs.map((r) => {
                        const isNew = new Date(r.created_at).getTime() > seenSince;
                        return (
                          <div key={r.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0.35rem 0", borderBottom: "1px solid var(--adm-surface-2)" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
                              <span style={{ fontSize: "0.8rem", fontWeight: 600, color: "var(--adm-text)" }}>{playerName(r)}</span>
                              {birthYearOf(r.player_dob, seasonYear) ? <span style={{ fontSize: "0.65rem", color: "var(--adm-text-3)", fontVariantNumeric: "tabular-nums" }}>{birthYearOf(r.player_dob, seasonYear)}</span> : null}
                              {isNew && <span className="admin-badge-new">Nouveau</span>}
                              {r.is_half_season && <span style={{ fontSize: "0.6rem", color: "var(--adm-warn)", background: "var(--adm-warn-soft)", padding: "0.1rem 0.4rem", borderRadius: "4px" }}>Demi-saison</span>}
                              {r.is_trial && <span style={{ fontSize: "0.6rem", color: "var(--adm-info)", background: "var(--adm-info-soft)", padding: "0.1rem 0.4rem", borderRadius: "4px" }}>Essai</span>}
                            </div>
                            <span style={{ fontSize: "0.65rem", color: "var(--adm-text-3)" }}>
                              {r.program_id ?? "—"}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Unassigned */}
          {unassigned.length > 0 && (
            <div style={{ padding: "1rem 1.2rem", background: "var(--adm-surface)", border: "1px solid #30261e", borderRadius: "10px" }}>
              <p style={{ fontSize: "0.85rem", color: "var(--adm-warn)", marginBottom: "0.6rem", fontWeight: 700 }}>
                ⚠ Inscriptions non assignées à une plage ({unassigned.length})
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                {unassigned.map((r) => (
                  <p key={r.id} style={{ fontSize: "0.8rem", color: "var(--adm-text)", margin: 0 }}>
                    {playerName(r)} — {categoryById.get(r.category_id ?? "")?.label ?? r.category_id ?? "?"} · {programById.get(r.program_id ?? "")?.name ?? r.program_id ?? "?"}
                  </p>
                ))}
              </div>
            </div>
          )}

          {active.length === 0 && (
            <p className="admin-empty-text">Aucune inscription pour l&apos;instant dans cette saison.</p>
          )}
        </div>
      </div>
    </>
  );
}
