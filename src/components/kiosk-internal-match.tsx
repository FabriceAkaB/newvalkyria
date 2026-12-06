"use client";

import { Mic, MicOff, NotebookPen, Pause, Play, Plus, Minus, Settings2, Shuffle, SkipForward, Trash2, UserMinus, UserPlus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { KioskMatchContext, KioskMatchPlayer } from "@/lib/match-game-repo";
import {
  addNote,
  clockAt,
  formInternalTeams,
  goal,
  mmss,
  moveToTeam,
  nextPeriod,
  pauseClock,
  periodClockAt,
  removeNote,
  setInternalTeams,
  setPresentInternal,
  startClock,
  type GameState,
  type InternalTeams
} from "@/lib/match-game";
import { makeGroups } from "@/lib/practice-teams-core";

/** Match à l'interne sur la borne (JP, 6 déc. 2026) : nos filles en deux équipes, A contre B. « Former les équipes »
 *  équilibre les forces (moyenne des 10 dernières évaluations, comme le tournoi de fin de pratique) ; on glisse une
 *  joueuse d'un côté à l'autre ; les absentes restent visibles et reviennent d'un toucher ; une note (écrite ou dictée)
 *  se prend sur une joueuse ou en général avec le temps de match. Tout est gardé sur la tablette hors réseau. */

type Update = (fn: (g: GameState, t: number) => GameState) => void;

export function InternalFace({ player, size = 52 }: { player: KioskMatchPlayer | null | undefined; size?: number }) {
  if (!player) return null;
  const initials = `${player.firstName.charAt(0)}${player.lastName.charAt(0)}`.toUpperCase();
  return (
    <span className="km-tok" style={{ ["--km-tok" as string]: `${size}px`, borderWidth: 2 }}>
      {player.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={player.photo} alt="" draggable={false} />
      ) : (
        <span aria-hidden>{initials}</span>
      )}
    </span>
  );
}

/** Deux équipes équilibrées (ou celles de MonClubSportif si demandé). */
export function teamsFor(context: KioskMatchContext, roster: string[], keepMcs: boolean): InternalTeams {
  const ratings = new Map(Object.entries(context.ratings ?? {}));
  return formInternalTeams(roster, {
    keepMcs,
    teamOf: context.mcsTeamOf,
    split: (ids) => makeGroups(ids, 2, [], Date.now(), { ratings, balanceWeight: 1 })
  });
}

/** Combien d'équipes MonClubSportif parmi ces joueuses (deux = match entre deux de nos équipes). */
export const mcsTeamCount = (context: KioskMatchContext, ids: string[]) => new Set(ids.map((id) => context.mcsTeamOf?.[id]).filter(Boolean)).size;

const avg = (ids: string[], ratings: Record<string, number>) => {
  const v = ids.map((id) => ratings[id]).filter((x): x is number => typeof x === "number");
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
};

const noteId = () => `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export function InternalBoard({
  context,
  game,
  now,
  update,
  saveState,
  onEnd
}: {
  context: KioskMatchContext;
  game: GameState;
  now: number;
  update: Update;
  saveState: string;
  onEnd: () => void;
}) {
  const teams = game.internal!;
  const byId = new Map(context.players.map((p) => [p.id, p]));
  const [noteFor, setNoteFor] = useState<null | { playerId: string | null; t: number; period: number }>(null);
  const [panel, setPanel] = useState(false);
  const running = game.runningSince != null;
  const periodMs = periodClockAt(game, now);
  const over = periodMs >= game.settings.periodMinutes * 60000;
  const halfLabel = game.settings.periods === 2 ? "Mi-temps" : `Fin de la période ${game.period}`;
  const absents = context.players.filter((p) => !game.roster.includes(p.id));
  const notes = [...(game.notes ?? [])].sort((a, b) => b.at - a.at);
  const openNote = (playerId: string | null) => setNoteFor({ playerId, t: clockAt(game, Date.now()), period: game.period });

  // Glisser une joueuse d'une équipe à l'autre (doigt ou souris) ; un simple toucher ouvre sa note.
  const drag = useRef<{ id: string; x0: number; y0: number; moved: boolean; pointerId: number } | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number; id: string } | null>(null);
  const sideAt = (x: number, y: number): "a" | "b" | null => {
    const el = document.elementFromPoint(x, y)?.closest("[data-team-drop]");
    const v = el?.getAttribute("data-team-drop");
    return v === "a" || v === "b" ? v : null;
  };

  const column = (side: "a" | "b") => {
    const ids = teams[side];
    const label = teams.labels[side === "a" ? 0 : 1];
    const strength = avg(ids, context.ratings ?? {});
    return (
      <div className="km-card km-team" data-team-drop={side} data-side={side}>
        <div className="km-team__head">
          <strong>{label}</strong>
          <span className="km-muted" style={{ margin: 0 }}>
            {ids.length} joueuse{ids.length > 1 ? "s" : ""}
            {strength != null ? ` · force ${strength}` : ""}
          </span>
        </div>
        <div className="km-team__grid">
          {ids.map((id) => {
            const p = byId.get(id);
            const n = (game.notes ?? []).filter((x) => x.playerId === id).length;
            return (
              <div key={id} className="km-team__p" data-player={id} role="button" aria-label={`${p?.name ?? "Joueuse"} : note ou changer d'équipe`}>
                <InternalFace player={p} />
                <span className="km-team__name">{p?.name ?? "?"}</span>
                {n > 0 && <span className="km-team__badge">{n} note{n > 1 ? "s" : ""}</span>}
              </div>
            );
          })}
          {ids.length === 0 && <p className="km-muted">Glisse une joueuse ici.</p>}
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div className="km-bar">
        <div className="km-bar__left">
          <div className="km-bar__score" aria-label="Pointage">
            <Side label={teams.labels[0]} value={game.score.us} onPlus={() => update((g, t) => goal(g, "us", 1, t))} onMinus={() => update((g, t) => goal(g, "us", -1, t))} />
            <span style={{ fontSize: "1.4rem", opacity: 0.6 }}>:</span>
            <Side label={teams.labels[1]} value={game.score.them} onPlus={() => update((g, t) => goal(g, "them", 1, t))} onMinus={() => update((g, t) => goal(g, "them", -1, t))} />
          </div>
        </div>
        <div className="km-bar__clock">
          <div className="km-bar__time" data-over={over}>{mmss(periodMs)}</div>
          <div className="km-bar__sub">
            Match à l&apos;interne · période {game.period} sur {game.settings.periods} · {game.settings.periodMinutes} min · match {mmss(clockAt(game, now))}
          </div>
        </div>
        <div className="km-bar__right">
          <button type="button" className="km-iconbtn km-iconbtn--big" aria-label={running ? "Pause" : game.started ? "Reprendre" : "Coup d'envoi"} onClick={() => update((g, t) => (g.runningSince != null ? pauseClock(g, t) : startClock(g, t)))}>
            {running ? <Pause size={26} /> : <Play size={26} />}
          </button>
          {game.period < game.settings.periods ? (
            <button
              type="button"
              className="km-barbtn"
              disabled={!game.started}
              onClick={() => {
                if (window.confirm(`${halfLabel} : le chrono s'arrête. Touche lecture au début de la période ${game.period + 1}.`)) update((g, t) => nextPeriod(g, t));
              }}
            >
              <SkipForward size={18} aria-hidden /> {halfLabel}
            </button>
          ) : null}
          <button type="button" className="km-barbtn km-barbtn--end" disabled={!game.started} onClick={onEnd}>
            Fin du match
          </button>
          <button type="button" className="km-iconbtn" aria-label="Réglages du match" onClick={() => setPanel(true)}>
            <Settings2 size={20} />
          </button>
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button
          type="button"
          className="km-btn"
          onClick={() => {
            if (game.started && !window.confirm("Refaire les deux équipes ? Les notes restent.")) return;
            update((g, t) => setInternalTeams(g, teamsFor(context, g.roster, false), t));
          }}
        >
          <Shuffle size={18} /> Former les équipes
        </button>
        {mcsTeamCount(context, game.roster) >= 2 && (
          <button type="button" className="km-btn" aria-pressed={teams.keepMcs} onClick={() => update((g, t) => setInternalTeams(g, teamsFor(context, g.roster, true), t))}>
            Équipes de MonClubSportif
          </button>
        )}
        <button type="button" className="km-btn km-btn--primary" onClick={() => openNote(null)}>
          <NotebookPen size={18} /> Note générale
        </button>
        <span className="km-muted" style={{ margin: 0 }}>Glisse une joueuse vers l&apos;autre équipe ; touche-la pour une note.</span>
      </div>

      <div
        className="km-teams"
        onPointerDown={(e) => {
          const el = (e.target as Element).closest("[data-player]");
          const id = el?.getAttribute("data-player");
          if (!id) return;
          drag.current = { id, x0: e.clientX, y0: e.clientY, moved: false, pointerId: e.pointerId };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.pointerId !== e.pointerId) return;
          if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 8) {
            d.moved = true;
            try {
              (e.currentTarget as Element).setPointerCapture(e.pointerId);
            } catch {
              /* rien */
            }
          }
          if (!d.moved) return;
          e.preventDefault();
          setGhost({ x: e.clientX, y: e.clientY, id: d.id });
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          setGhost(null);
          if (!d || d.pointerId !== e.pointerId) return;
          if (!d.moved) {
            openNote(d.id);
            return;
          }
          const side = sideAt(e.clientX, e.clientY);
          if (side) update((g, t) => moveToTeam(g, d.id, side, t));
        }}
        onPointerCancel={() => {
          drag.current = null;
          setGhost(null);
        }}
      >
        {column("a")}
        {column("b")}
        {ghost && byId.get(ghost.id) && (
          <div className="km-ghost" style={{ left: ghost.x, top: ghost.y }}>
            <InternalFace player={byId.get(ghost.id)} size={64} />
          </div>
        )}
      </div>

      <div className="km-card">
        <p className="km-label">Absentes et pas au match · {absents.length} (touche une joueuse pour l&apos;ajouter au match)</p>
        {absents.length === 0 ? (
          <p className="km-muted">Toutes les joueuses sont au match.</p>
        ) : (
          <div className="km-roster">
            {absents.map((p) => (
              <button key={p.id} type="button" className="km-pick" aria-pressed={false} style={{ opacity: 0.7 }} onClick={() => update((g, t) => setPresentInternal(g, p.id, true, t))}>
                <InternalFace player={p} size={40} />
                <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>
                  {p.name}
                  <small style={{ display: "block", fontSize: "0.72rem", color: p.convocation === "absent" || p.convocation === "declined" ? "var(--adm-bad)" : "var(--adm-text-3)" }}>
                    {p.convocation === "absent" || p.convocation === "declined" ? "Absente dans MCS" : !p.inMcs ? "Pas au match dans MCS" : "Retirée"}
                  </small>
                </span>
                <UserPlus size={18} aria-hidden style={{ marginLeft: "auto", color: "var(--adm-accent)" }} />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="km-card">
        <p className="km-label">Notes du match · {notes.length}</p>
        {notes.length === 0 ? (
          <p className="km-muted">Aucune note. Touche une joueuse ou « Note générale ».</p>
        ) : (
          <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 6 }}>
            {notes.map((n) => (
              <li key={n.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", color: "var(--adm-text)" }}>
                <span style={{ fontVariantNumeric: "tabular-nums", color: "var(--adm-text-3)", minWidth: 64 }}>P{n.period} · {mmss(n.t)}</span>
                <span style={{ flex: 1 }}>
                  <strong>{n.playerId ? byId.get(n.playerId)?.name ?? "Joueuse" : "Général"}</strong> : {n.text}
                </span>
                <button type="button" className="km-iconbtn" style={{ width: 36, height: 36 }} aria-label="Effacer la note" onClick={() => window.confirm("Effacer cette note ?") && update((g, t) => removeNote(g, n.id, t))}>
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <span className="km-muted" style={{ margin: 0 }}>{saveState}</span>

      {noteFor && (
        <NoteSheet
          player={noteFor.playerId ? byId.get(noteFor.playerId) ?? null : null}
          when={`P${noteFor.period} · ${mmss(noteFor.t)}`}
          side={noteFor.playerId ? (teams.a.includes(noteFor.playerId) ? "a" : "b") : null}
          labels={teams.labels}
          onClose={() => setNoteFor(null)}
          onSave={(text) => {
            const at = noteFor;
            update((g, t) => addNote(g, { id: noteId(), playerId: at.playerId, text, t: at.t, period: at.period }, t));
            setNoteFor(null);
          }}
          onMove={(side) => {
            const id = noteFor.playerId;
            if (id) update((g, t) => moveToTeam(g, id, side, t));
            setNoteFor(null);
          }}
          onAbsent={() => {
            const id = noteFor.playerId;
            if (id) update((g, t) => setPresentInternal(g, id, false, t));
            setNoteFor(null);
          }}
        />
      )}

      {panel && (
        <div className="km-sheet" onClick={() => setPanel(false)}>
          <div className="km-sheet__panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, fontSize: "1.2rem", color: "var(--adm-text)" }}>Réglages du match</h2>
              <button type="button" className="km-btn" onClick={() => setPanel(false)} aria-label="Fermer">
                <X size={18} />
              </button>
            </div>
            <p className="km-muted">
              Match à l&apos;interne : nos filles en deux équipes. Pour un match contre un autre club (une seule équipe, le terrain et le temps de jeu par poste), passe en match contre un adversaire.
            </p>
            <button
              type="button"
              className="km-btn"
              onClick={() => {
                if (!window.confirm("Passer en match contre un adversaire ? Les deux équipes sont oubliées, les notes restent.")) return;
                update((g, t) => setInternalTeams(g, null, t));
                setPanel(false);
              }}
            >
              Match contre un adversaire
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Side({ label, value, onPlus, onMinus }: { label: string; value: number; onPlus: () => void; onMinus: () => void }) {
  return (
    <span style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
      <span className="km-bar__team" style={{ maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 600 }}>{label}</span>
      <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <button type="button" className="km-iconbtn" style={{ width: 32, height: 44 }} aria-label={`Enlever un but : ${label}`} onClick={onMinus}>
          <Minus size={14} />
        </button>
        <span className="km-bar__goals">{value}</span>
        <button type="button" className="km-iconbtn" style={{ width: 32, height: 44 }} aria-label={`But : ${label}`} onClick={onPlus}>
          <Plus size={14} />
        </button>
      </span>
    </span>
  );
}

type Recognition = { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: ((e: any) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

/** Écrire ou dicter une note (la dictée du clavier de l'iPad marche aussi). */
function NoteSheet({
  player,
  when,
  side,
  labels,
  onClose,
  onSave,
  onMove,
  onAbsent
}: {
  player: KioskMatchPlayer | null;
  when: string;
  side: "a" | "b" | null;
  labels: [string, string];
  onClose: () => void;
  onSave: (text: string) => void;
  onMove: (side: "a" | "b") => void;
  onAbsent: () => void;
}) {
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const rec = useRef<Recognition | null>(null);
  const base = useRef("");
  const canDictate = typeof window !== "undefined" && !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  useEffect(() => () => rec.current?.stop(), []);
  const toggle = () => {
    if (listening) {
      rec.current?.stop();
      return;
    }
    const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Ctor) return;
    const r: Recognition = new Ctor();
    r.lang = "fr-CA";
    r.continuous = true;
    r.interimResults = true;
    base.current = text ? `${text.trim()} ` : "";
    r.onresult = (e: any) => {
      let said = "";
      for (let i = 0; i < e.results.length; i++) said += e.results[i][0].transcript;
      setText(`${base.current}${said}`);
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  };
  return (
    <div className="km-sheet" onClick={onClose}>
      <div className="km-sheet__panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {player && <InternalFace player={player} size={44} />}
            <h2 style={{ margin: 0, fontSize: "1.15rem", color: "var(--adm-text)" }}>
              {player ? player.name : "Note générale"} <span className="km-muted" style={{ fontWeight: 400 }}>· {when}</span>
            </h2>
          </span>
          <button type="button" className="km-btn" onClick={onClose} aria-label="Fermer">
            <X size={18} />
          </button>
        </div>
        <textarea
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          maxLength={1000}
          placeholder={player ? "Ce que tu as vu (ex. bon appel de balle, oublie de se replier)" : "Ce que tu as vu sur le match"}
          style={{ width: "100%", fontSize: "1rem", padding: 10, borderRadius: 10, border: "1px solid var(--adm-line)", background: "var(--adm-surface)", color: "var(--adm-text)", fontFamily: "inherit" }}
        />
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "space-between" }}>
          <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {canDictate && (
              <button type="button" className="km-btn" aria-pressed={listening} onClick={toggle}>
                {listening ? <MicOff size={18} /> : <Mic size={18} />} {listening ? "Arrêter" : "Dicter"}
              </button>
            )}
            {player && side && (
              <button type="button" className="km-btn" onClick={() => onMove(side === "a" ? "b" : "a")}>
                Passer dans {labels[side === "a" ? 1 : 0]}
              </button>
            )}
            {player && (
              <button type="button" className="km-btn" onClick={onAbsent}>
                <UserMinus size={18} /> Absente
              </button>
            )}
          </span>
          <button type="button" className="km-btn km-btn--primary" disabled={!text.trim()} onClick={() => onSave(text)}>
            Enregistrer la note
          </button>
        </div>
      </div>
    </div>
  );
}

/** Les deux équipes en lecture (onglet Évaluation) : toucher une joueuse ouvre sa fiche. */
export function InternalTeamsPick({ game, byId, onPick }: { game: GameState; byId: Map<string, KioskMatchPlayer>; onPick: (id: string) => void }) {
  const t = game.internal!;
  return (
    <div className="km-card" style={{ marginBottom: 12, display: "grid", gap: 10 }}>
      <p className="km-label" style={{ margin: 0 }}>Match à l&apos;interne (suit la gestion du match ; touche une joueuse pour l&apos;évaluer)</p>
      <div className="km-teams">
        {(["a", "b"] as const).map((side, i) => (
          <div key={side} className="km-team" data-side={side} style={{ padding: 10, borderRadius: 12, border: "1px solid var(--adm-line)" }}>
            <div className="km-team__head">
              <strong>{t.labels[i]}</strong>
              <span className="km-muted" style={{ margin: 0 }}>{t[side].length}</span>
            </div>
            <div className="km-team__grid">
              {t[side].map((id) => (
                <button key={id} type="button" className="km-team__p" style={{ background: "none", border: "none", cursor: "pointer" }} onClick={() => onPick(id)}>
                  <InternalFace player={byId.get(id)} size={44} />
                  <span className="km-team__name">{byId.get(id)?.name ?? "?"}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
