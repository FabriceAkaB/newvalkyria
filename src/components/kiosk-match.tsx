"use client";

import { ClubBubble, MatchBubbles } from "@/components/match-bubbles";
import { ArrowLeftRight, Check, ClipboardList, Minus, Pause, Play, Plus, Settings2, SkipForward, Timer, UserRound, X } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";

import "@/app/(coach)/coach.css";
import "./kiosk-match.css";
import { MatchEvaluationSheet, type SheetPlayer } from "@/components/match-evaluation-sheet";
import { InternalBoard, InternalTeamsPick, mcsTeamCount, teamsFor } from "@/components/kiosk-internal-match";
import type { KioskMatchContext, KioskMatchPlayer } from "@/lib/match-game-repo";
import {
  EVAL_CODE,
  FORMATIONS,
  GAME_FORMATS,
  POSTE_NAMES,
  benchOf,
  benchPlayer,
  cancelPending,
  changeFormation,
  changeTiming,
  clockAt,
  confirmSubs,
  defaultFormation,
  endGame,
  fairShare,
  formationSlots,
  gameStorageKey,
  goal,
  mmss,
  newGame,
  newInternalGame,
  newerGame,
  nextPeriod,
  parseGameState,
  pauseClock,
  periodClockAt,
  playerTimes,
  prepareSub,
  reopenGame,
  setInRoster,
  startClock,
  summarizeGame,
  swapSlots,
  type GameState,
  type GameSummary,
  type InternalTeams
} from "@/lib/match-game";

/** La borne un jour de match (JP, 29 nov. 2026) : « Gestion du match » (temps de jeu) et « Évaluation du match »
 *  (fiche en 10 points par éducateur). Une fois ouverte avec du réseau, tout marche hors réseau : la partie est
 *  gardée sur l'appareil et envoyée dès que le réseau revient. */

function useOnline() {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("online", cb);
      window.addEventListener("offline", cb);
      return () => {
        window.removeEventListener("online", cb);
        window.removeEventListener("offline", cb);
      };
    },
    () => navigator.onLine,
    () => true
  );
}

export function KioskMatch({ context: initialContext, cle, initial }: { context: KioskMatchContext; cle: string; initial: "gestion" | "evaluation" }) {
  const [tab, setTab] = useState(initial);
  // Photos ajoutées dans le site pendant le match (JP, 29 nov. 2026) : toutes les 20 s, la borne demande seulement
  // celles qui ont changé et remplace le visage de la joueuse partout (terrain, banc, évaluation), puis le garde hors réseau.
  const [players, setPlayers] = useState(initialContext.players);
  const playersRef = useRef(players);
  useEffect(() => {
    playersRef.current = players;
  }, [players]);
  const context = useMemo(() => ({ ...initialContext, players }), [initialContext, players]);
  useEffect(() => {
    const check = async () => {
      if (document.hidden || !navigator.onLine) return;
      const known = Object.fromEntries(playersRef.current.map((p) => [p.id, p.photoKey]));
      const res = await fetch(`/api/borne/${initialContext.activityId}/match?cle=${encodeURIComponent(cle)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photos: known })
      }).catch(() => null);
      const data = res?.ok ? await res.json().catch(() => null) : null;
      const changed = (data?.photos ?? {}) as Record<string, { photo: string | null; photoKey: string | null }>;
      const ids = Object.keys(changed);
      if (!ids.length) return;
      setPlayers((list) => list.map((p) => (changed[p.id] ? { ...p, photo: changed[p.id].photo, photoKey: changed[p.id].photoKey } : p)));
      const urls = ids.map((id) => changed[id].photo).filter((x): x is string => !!x);
      navigator.serviceWorker?.controller?.postMessage({ type: "garder", urls });
    };
    const t = window.setInterval(() => void check(), 20000);
    return () => window.clearInterval(t);
  }, [initialContext.activityId, cle]);
  const online = useOnline();
  const [liveGame, setLiveGame] = useState<GameState | null>(context.game);
  const [gameStatus, setGameStatus] = useState({ pending: false, down: false });
  const [evalDown, setEvalDown] = useState(false);
  const [evalPending, setEvalPending] = useState(0);

  // Les évaluations en attente de tous les éducateurs de cet appareil (une file par éducateur).
  useEffect(() => {
    const prefix = `nv-match-eval-${context.activityId}-`;
    const scan = () => {
      let n = 0;
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k || !k.startsWith(prefix) || k.includes("-envoyees") || k.includes("-brouillon-")) continue;
          const v = JSON.parse(localStorage.getItem(k) ?? "[]");
          if (Array.isArray(v)) n += v.length;
        }
      } catch {
        /* rien */
      }
      setEvalPending(n);
    };
    scan();
    const t = window.setInterval(scan, 1500);
    return () => window.clearInterval(t);
  }, [context.activityId]);

  // La page, ses scripts et les photos restent sur la tablette : rechargée sans réseau, elle se rouvre quand même.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/borne/sw.js", { scope: "/borne/" })
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        const own = performance.getEntriesByType("resource").map((e) => e.name).filter((u) => u.startsWith(`${location.origin}/_next/`));
        const photos = context.players.map((p) => p.photo).filter((x): x is string => !!x);
        reg.active?.postMessage({ type: "garder", urls: [...own, ...photos] });
        if (navigator.onLine) reg.active?.postMessage({ type: "garder", urls: [location.href], refresh: true });
      })
      .catch(() => null);
  }, [context.players]);

  const pending = (gameStatus.pending ? 1 : 0) + evalPending;
  const offline = !online || gameStatus.down || evalDown;
  return (
    <div className="km admin-shell" data-theme="light">
      <div className="km-tabs" role="tablist">
        <button type="button" className="km-tab" aria-pressed={tab === "gestion"} onClick={() => setTab("gestion")}>
          <Timer size={18} aria-hidden /> Gestion du match
        </button>
        <button type="button" className="km-tab" aria-pressed={tab === "evaluation"} onClick={() => setTab("evaluation")}>
          <ClipboardList size={18} aria-hidden /> Évaluation du match
        </button>
      </div>
      <p className="km-sync" role="status" data-state={offline ? "hors" : pending ? "envoi" : "ok"}>
        {offline
          ? `Hors réseau : tout est enregistré sur la tablette${pending ? ` (${pending} élément${pending > 1 ? "s" : ""} en attente : ${[gameStatus.pending ? "la partie" : "", evalPending ? `${evalPending} évaluation${evalPending > 1 ? "s" : ""}` : ""].filter(Boolean).join(" et ")})` : ""}, envoyé tout seul au retour du réseau.`
          : pending
            ? `Envoi en cours : ${pending} élément${pending > 1 ? "s" : ""} en attente.`
            : "Tout est envoyé."}
      </p>
      {/* Les deux restent montés : changer d'onglet ne perd rien, même sans réseau. */}
      <div style={{ display: tab === "gestion" ? "block" : "none" }}>
        <MatchGame context={context} cle={cle} onGame={setLiveGame} onStatus={setGameStatus} />
      </div>
      <div style={{ display: tab === "evaluation" ? "block" : "none" }}>
        <KioskMatchEvaluation context={context} cle={cle} game={liveGame} onNet={(ok) => setEvalDown(!ok)} />
      </div>
    </div>
  );
}

/* ── Jeton d'une joueuse : sa photo, son prénom, ses temps ── */

function Face({ player, size }: { player: KioskMatchPlayer | null; size?: number }) {
  if (!player) return null;
  const initials = `${player.firstName.charAt(0)}${player.lastName.charAt(0)}`.toUpperCase();
  return player.photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={player.photo} alt="" draggable={false} style={size ? { width: size, height: size } : undefined} />
  ) : (
    <span aria-hidden>{initials}</span>
  );
}

/** Ce que le serveur a déjà reçu pour la partie de cet appareil (identifiant et version). */
const readAck = (key: string): { id: string | null; rev: number } | null => {
  try {
    const v = JSON.parse(localStorage.getItem(`${key}-recue`) ?? "null");
    return v && typeof v.rev === "number" ? { id: typeof v.id === "string" ? v.id : null, rev: v.rev } : null;
  } catch {
    return null;
  }
};
const writeAck = (key: string, g: GameState) => {
  try {
    localStorage.setItem(`${key}-recue`, JSON.stringify({ id: g.id ?? null, rev: g.rev }));
  } catch {
    /* rien */
  }
};

type DragSource = { kind: "slot"; slotId: string } | { kind: "bench"; id: string };

function MatchGame({ context, cle, onGame, onStatus }: { context: KioskMatchContext; cle: string; onGame: (g: GameState | null) => void; onStatus: (s: { pending: boolean; down: boolean }) => void }) {
  const key = gameStorageKey(context.activityId);
  const known = useMemo(() => new Set(context.players.map((p) => p.id)), [context.players]);
  const byId = useMemo(() => new Map(context.players.map((p) => [p.id, p])), [context.players]);
  const [game, setGameState] = useState<GameState | null>(context.game);
  const [now, setNow] = useState(() => Date.now());
  const [syncedRev, setSyncedRev] = useState<number>(context.game?.rev ?? 0);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [selected, setSelected] = useState<DragSource | null>(null);
  const [panel, setPanel] = useState<null | "reglages" | "fin">(null);
  const [summary, setSummary] = useState<GameSummary | null>(context.summary);
  const gameRef = useRef(game);
  const sending = useRef(false);
  const online = useOnline();
  const [netDown, setNetDown] = useState(false);

  // L'appareil d'abord : la partie gardée hors réseau est plus récente que celle de la page.
  useEffect(() => {
    let local: GameState | null = null;
    try {
      local = parseGameState(localStorage.getItem(key), known);
    } catch {
      local = null;
    }
    const best = newerGame(context.game, local);
    if (best && best !== context.game) {
      gameRef.current = best;
      setGameState(best);
      // Déjà reçue par le serveur (même partie, rien de plus récent) : rien à renvoyer.
      const ack = readAck(key);
      if (ack && ack.id === best.id && ack.rev >= best.rev) setSyncedRev(best.rev);
    }
  }, [key, known, context.game]);

  useEffect(() => onGame(game), [game, onGame]);

  const running = game?.runningSince != null;
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [running]);

  const sync = useCallback(async () => {
    const g = gameRef.current;
    if (!g || sending.current) return;
    sending.current = true;
    try {
      const res = await fetch(`/api/borne/${context.activityId}/match?cle=${encodeURIComponent(cle)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ game: g })
      }).catch(() => null);
      setNetDown(!res);
      if (!res) return;
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setSyncError(data?.error ?? "Enregistrement refusé");
        return;
      }
      setSyncError(null);
      setSyncedRev(g.rev);
      writeAck(key, g);
      if (data?.summary) setSummary(data.summary);
      if (data?.kept && data.game && data.game.rev > (gameRef.current?.rev ?? 0)) {
        const back = parseGameState(data.game, known);
        if (back) {
          gameRef.current = back;
          setGameState(back);
          setSyncedRev(back.rev);
        }
      }
    } finally {
      sending.current = false;
    }
  }, [context.activityId, cle, known]);

  const update = useCallback(
    (fn: (g: GameState, t: number) => GameState) => {
      const cur = gameRef.current;
      if (!cur) return;
      const next = fn(cur, Date.now());
      if (next === cur) return;
      gameRef.current = next;
      setGameState(next);
      setNow(Date.now());
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* stockage plein ou bloqué : la partie reste en mémoire tant que la page est ouverte */
      }
    },
    [key]
  );

  // Envoi peu après chaque changement, puis toutes les 20 s et au retour du réseau.
  const dirty = !!game && game.rev !== syncedRev;
  useEffect(() => onStatus({ pending: dirty, down: netDown }), [dirty, netDown, onStatus]);
  useEffect(() => {
    if (!dirty) return;
    const t = window.setTimeout(() => void sync(), 1200);
    return () => window.clearTimeout(t);
  }, [dirty, game?.rev, sync]);
  useEffect(() => {
    const up = () => void sync();
    window.addEventListener("online", up);
    const t = window.setInterval(() => gameRef.current && gameRef.current.rev !== syncedRevRef.current && void sync(), 8000);
    return () => {
      window.removeEventListener("online", up);
      window.clearInterval(t);
    };
  }, [sync]);
  const syncedRevRef = useRef(syncedRev);
  syncedRevRef.current = syncedRev;

  // Les autres appareils (évaluateurs, JP, 29 nov. 2026) suivent la disposition faite par la personne qui gère les
  // changements : toutes les 10 s, la partie du serveur remplace celle de l'appareil si elle est plus récente et que
  // l'appareil n'a rien à envoyer.
  useEffect(() => {
    const t = window.setInterval(async () => {
      if (sending.current || document.hidden) return;
      const cur = gameRef.current;
      if (cur && cur.rev !== syncedRevRef.current) return;
      const res = await fetch(`/api/borne/${context.activityId}/match?cle=${encodeURIComponent(cle)}&seul=partie`, { cache: "no-store" }).catch(() => null);
      const data = res?.ok ? await res.json().catch(() => null) : null;
      // Partie effacée sur le serveur (« Nouvelle partie » ailleurs) alors que cet appareil l'avait déjà envoyée :
      // il la laisse tomber au lieu de la renvoyer (jamais une partie ressuscitée par un appareil oublié).
      const cur2 = gameRef.current;
      const ack = readAck(key);
      if (res?.ok && data && data.game === null && cur2 && ack && ack.id === cur2.id && ack.rev >= cur2.rev) {
        gameRef.current = null;
        setGameState(null);
        try {
          // Jamais perdue : la partie laissée tomber reste archivée sur l'appareil (une vraie composition a été perdue
          // le 29 nov. 2026 pendant des essais).
          localStorage.setItem(`${key}-archive`, JSON.stringify(cur2));
          localStorage.removeItem(key);
        } catch {
          /* rien */
        }
        return;
      }
      const back = data?.game ? parseGameState(data.game, known) : null;
      let erased: string[] = [];
      try {
        erased = JSON.parse(localStorage.getItem(`${key}-effacees`) ?? "[]");
      } catch {
        erased = [];
      }
      if (back?.id && erased.includes(back.id)) return;
      if (!back || (gameRef.current && back.rev <= gameRef.current.rev) || (gameRef.current && gameRef.current.rev !== syncedRevRef.current)) return;
      gameRef.current = back;
      setGameState(back);
      setSyncedRev(back.rev);
      setNow(Date.now());
      try {
        localStorage.setItem(key, JSON.stringify(back));
      } catch {
        /* rien */
      }
    }, 10000);
    return () => window.clearInterval(t);
  }, [context.activityId, cle, known, key]);

  if (!game) {
    return (
      <GameSetup
        context={context}
        onStart={(settings, roster, internal) => {
          const g = internal ? newInternalGame(settings, roster, internal, Date.now()) : newGame(settings, roster, Date.now());
          gameRef.current = g;
          setGameState(g);
          try {
            localStorage.setItem(key, JSON.stringify(g));
          } catch {
            /* idem */
          }
        }}
      />
    );
  }

  if (game.finished) {
    const names = Object.fromEntries(context.players.map((p) => [p.id, p.name]));
    const local = summarizeGame(game, names, now);
    return (
      <GameSummaryView
        summary={summary && summary.durationMs === local.durationMs ? { ...local, players: local.players } : local}
        team={context.team}
        opponent={context.opponent}
        logo={context.opponentLogo ?? null}
        saved={!dirty}
        syncError={syncError}
        onReopen={() => update((g, t) => reopenGame(g, t))}
        onNew={() => {
          if (!window.confirm("Effacer cette partie et en commencer une nouvelle ? Le sommaire déjà enregistré reste dans l'admin.")) return;
          try {
            localStorage.removeItem(key);
            const old = gameRef.current?.id;
            if (old) localStorage.setItem(`${key}-effacees`, JSON.stringify([...JSON.parse(localStorage.getItem(`${key}-effacees`) ?? "[]"), old].slice(-20)));
          } catch {
            /* rien */
          }
          gameRef.current = null;
          setGameState(null);
          void fetch(`/api/borne/${context.activityId}/match?cle=${encodeURIComponent(cle)}`, { method: "DELETE" }).catch(() => null);
        }}
      />
    );
  }

  const saveState = !online || netDown ? "Hors réseau : partie enregistrée sur la tablette, envoyée au retour du réseau" : syncError ? syncError : dirty ? "Enregistrement…" : "Enregistré";

  // Match à l'interne (JP, 6 déc. 2026) : deux équipes de nos filles, notes en cours de match.
  if (game.internal) {
    return (
      <InternalBoard
        context={context}
        game={game}
        now={now}
        update={update}
        saveState={saveState}
        onEnd={() => {
          if (window.confirm(`Terminer le match ? Le chrono s'arrête et le sommaire (équipes, pointage ${game.score.us} à ${game.score.them}, notes) est enregistré.`)) update((g, t) => endGame(g, t));
        }}
      />
    );
  }

  const slots = formationSlots(game.settings.formation);
  const times = new Map(playerTimes(game, now).map((t) => [t.playerId, t]));
  const share = fairShare(game, now);
  const bench = benchOf(game).sort((a, b) => (times.get(a)?.played ?? 0) - (times.get(b)?.played ?? 0) || (byId.get(a)?.name ?? "").localeCompare(byId.get(b)?.name ?? "", "fr"));
  const periodMs = periodClockAt(game, now);
  const halfLabel = game.settings.periods === 2 ? "Mi-temps" : `Fin de la période ${game.period}`;
  const atBreak = game.started && game.runningSince == null && game.period > 1 && periodMs === 0;
  const over = periodMs >= game.settings.periodMinutes * 60000;
  const pendingBySlot = new Map(game.pending.map((p) => [p.slotId, p.inId]));

  const drop = (src: DragSource, target: { kind: "slot"; slotId: string } | { kind: "bench" }) => {
    setSelected(null);
    if (src.kind === "bench" && target.kind === "slot") update((g, t) => prepareSub(g, target.slotId, src.id, t));
    else if (src.kind === "slot" && target.kind === "slot") update((g, t) => swapSlots(g, src.slotId, target.slotId, t));
    else if (src.kind === "slot" && target.kind === "bench") {
      const id = game.slots[src.slotId];
      if (!id) return;
      if (game.started && !window.confirm(`Sortir ${byId.get(id)?.name ?? "cette joueuse"} sans la remplacer ?`)) return;
      update((g, t) => benchPlayer(g, src.slotId, t));
    }
  };

  const tap = (target: DragSource) => {
    if (!selected) {
      if (target.kind === "slot" && !game.slots[target.slotId]) return;
      setSelected(target);
      return;
    }
    if (selected.kind === target.kind && (selected.kind === "slot" ? selected.slotId === (target as { slotId: string }).slotId : selected.id === (target as { id: string }).id)) {
      setSelected(null);
      return;
    }
    if (target.kind === "slot") drop(selected, target);
    else if (selected.kind === "slot") drop(selected, { kind: "bench" });
    else setSelected(target);
  };

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div className="km-bar">
        <div className="km-bar__left">
          <div className="km-bar__score" aria-label="Pointage">
            <ScoreSide label="Nous" bubble={<ClubBubble name="New Valkyria" ours size={30} />} value={game.score.us} onPlus={() => update((g, t) => goal(g, "us", 1, t))} onMinus={() => update((g, t) => goal(g, "us", -1, t))} />
            <span style={{ fontSize: "1.4rem", opacity: 0.6 }}>:</span>
            <ScoreSide label="Eux" bubble={<ClubBubble name={context.opponent} logo={context.opponentLogo} size={30} />} value={game.score.them} onPlus={() => update((g, t) => goal(g, "them", 1, t))} onMinus={() => update((g, t) => goal(g, "them", -1, t))} />
          </div>
        </div>
        <div className="km-bar__clock">
          <div className="km-bar__time" data-over={over}>{mmss(periodMs)}</div>
          <div className="km-bar__sub">
            {atBreak
              ? `${game.settings.periods === 2 ? "Mi-temps" : "Pause"} · touche lecture pour commencer la période ${game.period}`
              : `Période ${game.period} sur ${game.settings.periods} · ${game.settings.periodMinutes} min · match ${mmss(clockAt(game, now))}`}
          </div>
        </div>
        <div className="km-bar__right">
          <button type="button" className="km-iconbtn km-iconbtn--big" aria-label={running ? "Pause" : game.started ? "Reprendre" : "Coup d'envoi"} onClick={() => update((g, t) => (g.runningSince != null ? pauseClock(g, t) : startClock(g, t)))}>
            {running ? <Pause size={26} /> : <Play size={26} />}
          </button>
          {/* Mi-temps et fin du match en clair (JP, 29 nov. 2026). */}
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
          <button type="button" className="km-barbtn km-barbtn--end" disabled={!game.started} onClick={() => setPanel("fin")}>
            Fin du match
          </button>
          <button type="button" className="km-iconbtn" aria-label="Réglages du match" onClick={() => setPanel("reglages")}>
            <Settings2 size={20} />
          </button>
        </div>
      </div>

      {!game.started && (
        <p className="km-note" style={{ background: "var(--adm-accent-soft)", color: "var(--adm-text)" }}>
          Place tes partantes : glisse une joueuse du banc sur un poste (ou touche-la, puis touche le poste). Touche le bouton lecture au coup d&apos;envoi.
        </p>
      )}
      {game.pending.length > 0 && (
        <div className="km-pending">
          <span style={{ fontWeight: 600, color: "var(--adm-text)" }}>
            {game.pending.length} changement{game.pending.length > 1 ? "s" : ""} prêt{game.pending.length > 1 ? "s" : ""} :{" "}
            {game.pending.map((p) => `${byId.get(p.inId)?.name ?? "?"} pour ${byId.get(game.slots[p.slotId] ?? "")?.name ?? "poste vide"}`).join(", ")}
          </span>
          <span style={{ display: "flex", gap: 8 }}>
            <button type="button" className="km-btn" onClick={() => update((g, t) => cancelPending(g, t))}>
              <X size={18} /> Annuler
            </button>
            <button type="button" className="km-btn km-btn--primary" onClick={() => update((g, t) => confirmSubs(g, t))}>
              <Check size={18} /> Confirmer
            </button>
          </span>
        </div>
      )}

      <DragLayer byId={byId} game={game} onDrop={drop} onTap={tap}>
        <div className="km-play">
          <div className="km-field" data-drop="field">
            <FieldLines format={game.settings.format} />
            <span className="km-formation">
              {game.settings.format} joueuses · {game.settings.formation}
            </span>
            {slots.map((s) => {
              const id = game.slots[s.id];
              const p = id ? byId.get(id) ?? null : null;
              const t = id ? times.get(id) : null;
              const incoming = pendingBySlot.get(s.id);
              const isSel = selected?.kind === "slot" && selected.slotId === s.id;
              return (
                // Clé = la joueuse : quand elle change de poste, la même pastille glisse à sa nouvelle place.
                <div key={id ? `p-${id}` : `s-${s.id}`} className="km-slot" style={{ left: `${s.x}%`, top: `${s.y}%` }} data-drop-slot={s.id}>
                  <span className="km-slot__code" title={POSTE_NAMES[s.code]}>{s.code}</span>
                  <div
                    className="km-tok"
                    data-drag={id ? `slot:${s.id}` : undefined}
                    data-tap={`slot:${s.id}`}
                    data-selected={isSel}
                    data-empty={!p}
                    data-low={!!t && game.started && t.played < share * 0.8}
                    role="button"
                    aria-label={p ? `${p.name}, ${POSTE_NAMES[s.code] ?? s.code}` : `Poste ${s.code} libre`}
                  >
                    {p ? <Face player={p} /> : <Plus size={22} />}
                  </div>
                  {incoming && (
                    <span className="km-in" aria-label={`Entre : ${byId.get(incoming)?.name ?? ""}`}>
                      <Face player={byId.get(incoming) ?? null} />
                    </span>
                  )}
                  {p && <span className="km-name">{p.name}</span>}
                  {p && t && (
                    <span className="km-time">
                      {mmss(t.played)}
                      {game.started && t.sinceMs != null && t.sinceMs !== t.played ? <span className="km-here">{`ici ${mmss(t.sinceMs)}`}</span> : ""}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="km-bench" data-drop-bench="1">
            <div className="km-bench__head">
              <span style={{ fontWeight: 600 }}>Banc · {bench.length}</span>
              <span style={{ opacity: 0.85 }}>{game.started ? `Temps égal visé ${mmss(share)}` : `${game.roster.length} joueuses au match`}</span>
            </div>
            {bench.length === 0 && <p style={{ color: "#fff", opacity: 0.8, margin: 0, fontSize: "0.9rem" }}>Personne sur le banc.</p>}
            <div className="km-bench__grid">
              {bench.map((id) => {
                const p = byId.get(id);
                const t = times.get(id);
                const isSel = selected?.kind === "bench" && selected.id === id;
                const goingIn = game.pending.some((x) => x.inId === id);
                return (
                  <div key={id} className="km-benchp">
                    <div className="km-tok" data-drag={`bench:${id}`} data-tap={`bench:${id}`} data-selected={isSel || goingIn} data-low={!!t && game.started && t.played < share * 0.8} role="button" aria-label={p?.name}>
                      <Face player={p ?? null} />
                    </div>
                    <span className="km-name">{p?.name}</span>
                    {t && <span className="km-time">{mmss(t.played)}{game.started ? ` · banc ${mmss(t.bench)}` : ""}</span>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </DragLayer>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span className="km-muted" style={{ margin: 0 }}>{saveState}</span>
        <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="km-btn" onClick={() => setPanel("reglages")}>
            <ArrowLeftRight size={18} /> Formation et joueuses
          </button>
          <button type="button" className="km-btn km-btn--primary" disabled={!game.started} onClick={() => setPanel("fin")}>
            Fin du match
          </button>
        </span>
      </div>

      <PlayerTimesList game={game} times={times} byId={byId} />

      {panel === "reglages" && <SettingsPanel context={context} game={game} onClose={() => setPanel(null)} update={update} />}
      {panel === "fin" && (
        <div className="km-sheet" onClick={() => setPanel(null)}>
          <div className="km-sheet__panel" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: 0, fontSize: "1.2rem", color: "var(--adm-text)" }}>Fin du match ?</h2>
            <p className="km-muted">
              Le chrono s&apos;arrête et le sommaire est enregistré : qui a joué combien, à quels postes et les changements dans l&apos;ordre. Pointage : {game.score.us} à {game.score.them}.
            </p>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
              <button type="button" className="km-btn" onClick={() => setPanel(null)}>
                Pas encore
              </button>
              <button
                type="button"
                className="km-btn km-btn--primary"
                onClick={() => {
                  setPanel(null);
                  update((g, t) => endGame(g, t));
                }}
              >
                Terminer le match
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


function ScoreSide({ label, bubble, value, onPlus, onMinus }: { label: string; bubble: React.ReactNode; value: number; onPlus: () => void; onMinus: () => void }) {
  return (
    <span style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
      <span className="km-bar__team" title={label} aria-label={label} style={{ overflow: "visible", opacity: 1 }}>{bubble}</span>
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

/** Les lignes d'un vrai terrain, à l'échelle du format (5 c. 5 à 12 c. 12) : contour, ligne et rond du milieu,
 *  surfaces de réparation et petites surfaces, points de penalty, arcs, buts et arcs de coin. Unités : le terrain fait
 *  68 de large et 100 de long (proportions d'un terrain à 11). */
function pitchOf(format: number) {
  if (format >= 11) return { boxW: 40.3, boxD: 15.7, areaW: 18.3, areaD: 5.2, r: 9.15, spot: 10.5, goalW: 7.3 };
  if (format >= 8) return { boxW: 34, boxD: 13.5, areaW: 15, areaD: 4.6, r: 7.5, spot: 9, goalW: 6.4 };
  return { boxW: 28, boxD: 11, areaW: 12.5, areaD: 4, r: 6.2, spot: 7.5, goalW: 5.4 };
}

function FieldLines({ format = 11 }: { format?: number }) {
  const k = pitchOf(format);
  // Un identifiant par terrain : la gestion et l'évaluation dessinent chacune le leur dans la même page.
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const L = 2;
  const R = 66;
  const T = 2;
  const B = 98;
  const cx = 34;
  const half = (B - T) / 2 + T;
  const end = (top: boolean) => {
    const y0 = top ? T : B;
    const dir = top ? 1 : -1;
    const spotY = y0 + dir * k.spot;
    const boxEdge = y0 + dir * k.boxD;
    const id = `${uid}-${top ? "haut" : "bas"}`;
    return (
      <g key={id}>
        <rect x={cx - k.boxW / 2} y={top ? T : B - k.boxD} width={k.boxW} height={k.boxD} />
        <rect x={cx - k.areaW / 2} y={top ? T : B - k.areaD} width={k.areaW} height={k.areaD} />
        <clipPath id={id}>
          <rect x={0} y={top ? boxEdge : 0} width={68} height={top ? 100 - boxEdge : boxEdge} />
        </clipPath>
        <circle cx={cx} cy={spotY} r={k.r} clipPath={`url(#${id})`} />
        <circle cx={cx} cy={spotY} r={0.45} fill="var(--km-line)" stroke="none" />
        <rect x={cx - k.goalW / 2} y={top ? T - 1.6 : B} width={k.goalW} height={1.6} fill="var(--km-goal)" strokeWidth={0.5} />
      </g>
    );
  };
  return (
    <svg className="km-lines" viewBox="0 0 68 100" preserveAspectRatio="none" aria-hidden>
      <g fill="none" stroke="var(--km-line)" strokeWidth="0.42" strokeLinejoin="round">
        <rect x={L} y={T} width={R - L} height={B - T} />
        <line x1={L} y1={half} x2={R} y2={half} />
        <circle cx={cx} cy={half} r={k.r} />
        <circle cx={cx} cy={half} r={0.55} fill="var(--km-line)" stroke="none" />
        {end(true)}
        {end(false)}
        <path d={`M ${L} ${T + 1.4} A 1.4 1.4 0 0 0 ${L + 1.4} ${T}`} />
        <path d={`M ${R - 1.4} ${T} A 1.4 1.4 0 0 0 ${R} ${T + 1.4}`} />
        <path d={`M ${L + 1.4} ${B} A 1.4 1.4 0 0 0 ${L} ${B - 1.4}`} />
        <path d={`M ${R} ${B - 1.4} A 1.4 1.4 0 0 0 ${R - 1.4} ${B}`} />
      </g>
    </svg>
  );
}

/** Glisser-déposer au doigt (iPad, téléphone) et à la souris, avec une copie du jeton qui suit le doigt. Un simple
 *  toucher sans glisser sélectionne (puis toucher la cible). */
function DragLayer({ children, byId, game, onDrop, onTap }: { children: React.ReactNode; byId: Map<string, KioskMatchPlayer>; game: GameState; onDrop: (src: DragSource, target: { kind: "slot"; slotId: string } | { kind: "bench" }) => void; onTap: (t: DragSource) => void }) {
  const [ghost, setGhost] = useState<{ x: number; y: number; id: string } | null>(null);
  const drag = useRef<{ src: DragSource; x0: number; y0: number; moved: boolean; pointerId: number; el: Element } | null>(null);
  const hoverEl = useRef<Element | null>(null);

  const parse = (v: string | null | undefined): DragSource | null => {
    if (!v) return null;
    const [kind, rest] = [v.slice(0, v.indexOf(":")), v.slice(v.indexOf(":") + 1)];
    return kind === "slot" ? { kind: "slot", slotId: rest } : kind === "bench" ? { kind: "bench", id: rest } : null;
  };
  const targetAt = (x: number, y: number): { el: Element | null; target: { kind: "slot"; slotId: string } | { kind: "bench" } | null } => {
    const el = document.elementFromPoint(x, y);
    const slot = el?.closest("[data-drop-slot]");
    if (slot) return { el: slot.querySelector(".km-tok"), target: { kind: "slot", slotId: slot.getAttribute("data-drop-slot")! } };
    const bench = el?.closest("[data-drop-bench]");
    if (bench) return { el: null, target: { kind: "bench" } };
    return { el: null, target: null };
  };
  const setHover = (el: Element | null) => {
    if (hoverEl.current === el) return;
    hoverEl.current?.classList.remove("km-drop-hover");
    el?.classList.add("km-drop-hover");
    hoverEl.current = el;
  };

  return (
    <div
      onPointerDown={(e) => {
        const el = (e.target as Element).closest("[data-tap]");
        if (!el) return;
        const src = parse(el.getAttribute("data-drag")) ?? parse(el.getAttribute("data-tap"));
        if (!src) return;
        drag.current = { src, x0: e.clientX, y0: e.clientY, moved: false, pointerId: e.pointerId, el };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.pointerId !== e.pointerId) return;
        const canDrag = !!d.el.getAttribute("data-drag");
        if (!d.moved && canDrag && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 8) {
          d.moved = true;
          try {
            (e.currentTarget as Element).setPointerCapture(e.pointerId);
          } catch {
            /* rien */
          }
        }
        if (!d.moved) return;
        e.preventDefault();
        const id = d.src.kind === "bench" ? d.src.id : game.slots[d.src.slotId] ?? "";
        setGhost({ x: e.clientX, y: e.clientY, id });
        setHover(targetAt(e.clientX, e.clientY).el);
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        setGhost(null);
        setHover(null);
        if (!d || d.pointerId !== e.pointerId) return;
        if (!d.moved) {
          const tapEl = (e.target as Element).closest("[data-tap]");
          const t = parse(tapEl?.getAttribute("data-tap"));
          if (t) onTap(t);
          return;
        }
        const { target } = targetAt(e.clientX, e.clientY);
        if (target) onDrop(d.src, target);
      }}
      onPointerCancel={() => {
        drag.current = null;
        setGhost(null);
        setHover(null);
      }}
    >
      {children}
      {ghost && byId.get(ghost.id) && (
        <div className="km-ghost" style={{ left: ghost.x, top: ghost.y }}>
          <div className="km-tok">
            <Face player={byId.get(ghost.id)!} />
          </div>
        </div>
      )}
    </div>
  );
}

function PlayerTimesList({ game, times, byId }: { game: GameState; times: Map<string, ReturnType<typeof playerTimes>[number]>; byId: Map<string, KioskMatchPlayer> }) {
  if (!game.started) return null;
  const rows = [...times.values()].sort((a, b) => b.played - a.played);
  return (
    <details className="km-card">
      <summary style={{ cursor: "pointer", fontWeight: 600, color: "var(--adm-text)", minHeight: 32 }}>Temps de chacune (poste par poste)</summary>
      <table className="km-table" style={{ marginTop: 8 }}>
        <thead>
          <tr>
            <th>Joueuse</th>
            <th>Joué</th>
            <th>Banc</th>
            <th>Postes</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.playerId}>
              <td>{byId.get(t.playerId)?.name ?? "?"}{t.currentCode ? ` · ${t.currentCode} depuis ${mmss(t.sinceMs ?? 0)}` : ""}</td>
              <td>{mmss(t.played)}</td>
              <td>{mmss(t.bench)}</td>
              <td>{t.byPosition.map((x) => `${x.code} ${mmss(x.ms)}`).join(" · ") || "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/* ── Réglages avant et pendant le match ── */

const PERIOD_CHOICES = [1, 2, 3, 4];
const MINUTE_CHOICES = [10, 12, 15, 20, 25, 30, 35, 40, 45];

function GameSetup({ context, onStart }: { context: KioskMatchContext; onStart: (s: { format: number; formation: string; periods: number; periodMinutes: number }, roster: string[], internal: InternalTeams | null) => void }) {
  const [format, setFormat] = useState(7);
  // Match à l'interne proposé quand l'adversaire est une de nos équipes ou pas encore connu (JP, 6 déc. 2026).
  const [internal, setInternal] = useState(context.internalSuggested);
  const [keepMcs, setKeepMcs] = useState(false);
  const [formation, setFormation] = useState(defaultFormation(7));
  const [periods, setPeriods] = useState(2);
  const [minutes, setMinutes] = useState(25);
  // MonClubSportif fait foi (JP, 29 nov. 2026) : cochées d'office les filles assignées au match dans MCS qui n'y ont
  // pas répondu « absente » ; sans lecture de MCS, toute l'équipe sauf les absentes connues.
  const [present, setPresent] = useState<Set<string>>(
    () => new Set(context.players.filter((p) => (context.mcsRead ? p.inMcs : true) && p.convocation !== "absent" && p.convocation !== "declined").map((p) => p.id))
  );
  const roster = context.players.filter((p) => present.has(p.id)).map((p) => p.id);
  const toggle = (id: string) => setPresent((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const absents = context.players.filter((p) => !present.has(p.id));
  const twoMcsTeams = mcsTeamCount(context, roster) >= 2;
  const note = (p: KioskMatchPlayer) =>
    p.convocation === "absent" || p.convocation === "declined" ? <small style={{ display: "block", color: "var(--adm-bad)", fontSize: "0.72rem" }}>Absente dans MCS</small> : context.mcsRead && !p.inMcs ? <small style={{ display: "block", color: "var(--adm-text-3)", fontSize: "0.72rem" }}>Pas au match dans MCS</small> : p.convocation === "confirmed" ? <small style={{ display: "block", color: "var(--adm-good)", fontSize: "0.72rem" }}>Présente dans MCS</small> : null;
  const pick = (p: KioskMatchPlayer) => (
    <button key={p.id} type="button" className="km-pick" aria-pressed={present.has(p.id)} onClick={() => toggle(p.id)}>
      <span className="km-tok" style={{ ["--km-tok" as string]: "40px", borderWidth: 2, cursor: "pointer" }}>
        <Face player={p} />
      </span>
      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>
        {p.name}
        {context.mcsTeamOf?.[p.id] && twoMcsTeams ? <small style={{ display: "block", color: "var(--adm-text-3)", fontSize: "0.72rem" }}>{context.mcsTeamOf[p.id]}</small> : null}
        {note(p)}
      </span>
    </button>
  );
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div className="km-card">
        <p className="km-muted" style={{ margin: 0 }}>{context.when.charAt(0).toUpperCase() + context.when.slice(1)}</p>
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 6 }}>
          <MatchBubbles opponent={context.opponent} logo={context.opponentLogo} size={56} />
          <h2 style={{ margin: 0 }}>{context.title}</h2>
        </div>
        {context.location && <p className="km-muted">{context.location}</p>}
      </div>
      <div className="km-card" style={{ display: "grid", gap: 8 }}>
        <p className="km-label" style={{ margin: 0 }}>Type de match</p>
        <div className="km-chips">
          <button type="button" className="km-chip" aria-pressed={internal} onClick={() => setInternal(true)}>
            À l&apos;interne : nos filles en 2 équipes
          </button>
          <button type="button" className="km-chip" aria-pressed={!internal} onClick={() => setInternal(false)}>
            Contre un adversaire
          </button>
        </div>
        {internal && (
          <>
            <p className="km-muted" style={{ margin: 0 }}>
              « Créer la partie » forme deux équipes équilibrées d&apos;après les évaluations des filles présentes. Tu pourras glisser une joueuse d&apos;une équipe à l&apos;autre et prendre des notes pendant le match.
            </p>
            {twoMcsTeams && (
              <label className="km-switch">
                <input type="checkbox" checked={keepMcs} onChange={(e) => setKeepMcs(e.target.checked)} />
                Garder les équipes de MonClubSportif telles quelles ({[...new Set(roster.map((id) => context.mcsTeamOf[id]).filter(Boolean))].join(" contre ")})
              </label>
            )}
          </>
        )}
      </div>
      <div className="km-card" style={{ display: internal ? "none" : "grid", gap: 14 }}>
        <div>
          <p className="km-label">Format de jeu (joueuses sur le terrain, gardienne comprise)</p>
          <div className="km-chips">
            {GAME_FORMATS.map((f) => (
              <button key={f} type="button" className="km-chip" aria-pressed={format === f} onClick={() => { setFormat(f); setFormation(defaultFormation(f)); }}>
                {f} c. {f}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="km-label">Formation (de la défense à l&apos;attaque, sans la gardienne)</p>
          <div className="km-chips">
            {FORMATIONS[format].map((f) => (
              <button key={f} type="button" className="km-chip" aria-pressed={formation === f} onClick={() => setFormation(f)}>
                {f}
              </button>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
          <div>
            <p className="km-label">Périodes</p>
            <div className="km-chips">
              {PERIOD_CHOICES.map((n) => (
                <button key={n} type="button" className="km-chip" aria-pressed={periods === n} onClick={() => setPeriods(n)}>
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="km-label">Minutes par période</p>
            <div className="km-chips">
              {MINUTE_CHOICES.map((n) => (
                <button key={n} type="button" className="km-chip" aria-pressed={minutes === n} onClick={() => setMinutes(n)}>
                  {n}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      {internal && (
        <div className="km-card" style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
          <div>
            <p className="km-label">Périodes</p>
            <div className="km-chips">
              {PERIOD_CHOICES.map((n) => (
                <button key={n} type="button" className="km-chip" aria-pressed={periods === n} onClick={() => setPeriods(n)}>
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="km-label">Minutes par période</p>
            <div className="km-chips">
              {MINUTE_CHOICES.map((n) => (
                <button key={n} type="button" className="km-chip" aria-pressed={minutes === n} onClick={() => setMinutes(n)}>
                  {n}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      <div className="km-card">
        <p className="km-label">
          Joueuses au match · {roster.length}{" "}
          {context.mcsRead ? "(d'après les présences de MonClubSportif ; touche une joueuse pour corriger)" : "(MonClubSportif pas encore lu pour ce match : touche pour retirer une absente)"}
        </p>
        {context.players.length === 0 && <p className="km-muted">Aucune joueuse trouvée pour cette équipe.</p>}
        <div className="km-roster">{context.players.filter((p) => present.has(p.id)).map(pick)}</div>
      </div>
      {/* Les absentes restent visibles (JP, 6 déc. 2026) : un toucher les remet au match. */}
      <div className="km-card">
        <p className="km-label">Absentes et pas au match · {absents.length} (touche une joueuse pour l&apos;ajouter au match)</p>
        {absents.length === 0 ? <p className="km-muted">Personne.</p> : <div className="km-roster">{absents.map(pick)}</div>}
      </div>
      <button
        type="button"
        className="km-btn km-btn--primary"
        disabled={roster.length < 2}
        onClick={() => onStart({ format, formation, periods, periodMinutes: minutes }, roster, internal ? teamsFor(context, roster, keepMcs && twoMcsTeams) : null)}
        style={{ minHeight: 56, fontSize: "1.1rem" }}
      >
        {internal ? "Former les équipes et créer la partie" : "Créer la partie"}
      </button>
    </div>
  );
}

function SettingsPanel({ context, game, onClose, update }: { context: KioskMatchContext; game: GameState; onClose: () => void; update: (fn: (g: GameState, t: number) => GameState) => void }) {
  const [format, setFormat] = useState(game.settings.format);
  const played = new Set(game.stints.map((x) => x.playerId));
  return (
    <div className="km-sheet" onClick={onClose}>
      <div className="km-sheet__panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ margin: 0, fontSize: "1.2rem", color: "var(--adm-text)" }}>Formation et joueuses</h2>
          <button type="button" className="km-btn" onClick={onClose} aria-label="Fermer">
            <X size={18} />
          </button>
        </div>
        <div>
          <p className="km-label">Format</p>
          <div className="km-chips">
            {GAME_FORMATS.map((f) => (
              <button key={f} type="button" className="km-chip" aria-pressed={format === f} onClick={() => setFormat(f)}>
                {f}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="km-label">Formation {format !== game.settings.format ? "(choisis-en une pour changer de format)" : ""}</p>
          <div className="km-chips">
            {FORMATIONS[format].map((f) => (
              <button
                key={f}
                type="button"
                className="km-chip"
                aria-pressed={game.settings.format === format && game.settings.formation === f}
                onClick={() => update((g, t) => changeFormation(g, format, f, t))}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
          <div>
            <p className="km-label">Périodes</p>
            <div className="km-chips">
              {PERIOD_CHOICES.map((n) => (
                <button key={n} type="button" className="km-chip" aria-pressed={game.settings.periods === n} onClick={() => update((g, t) => changeTiming(g, n, g.settings.periodMinutes, t))}>
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="km-label">Minutes par période</p>
            <div className="km-chips">
              {MINUTE_CHOICES.map((n) => (
                <button key={n} type="button" className="km-chip" aria-pressed={game.settings.periodMinutes === n} onClick={() => update((g, t) => changeTiming(g, g.settings.periods, n, t))}>
                  {n}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div>
          <p className="km-label">Joueuses au match (une arrivée en retard s&apos;ajoute ici ; les absentes sont à la fin)</p>
          <div className="km-roster">
            {[...context.players].sort((x, y) => Number(game.roster.includes(y.id)) - Number(game.roster.includes(x.id))).map((p) => {
              const inGame = game.roster.includes(p.id);
              const locked = inGame && (played.has(p.id) || Object.values(game.slots).includes(p.id));
              return (
                <button key={p.id} type="button" className="km-pick" aria-pressed={inGame} disabled={locked} onClick={() => update((g, t) => setInRoster(g, p.id, !inGame, t))}>
                  <span className="km-tok" style={{ ["--km-tok" as string]: "40px", borderWidth: 2 }}>
                    <Face player={p} />
                  </span>
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{p.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Sommaire ── */

function GameSummaryView({ summary, team, opponent, logo, saved, syncError, onReopen, onNew }: { summary: GameSummary; team: string; opponent: string | null; logo: string | null; saved: boolean; syncError: string | null; onReopen: () => void; onNew: () => void }) {
  const online = useOnline();
  return <GameSummaryTable summary={summary} team={team} opponent={opponent} logo={logo} footer={
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
      <span className="km-muted" style={{ margin: 0, color: syncError ? "var(--adm-bad)" : undefined }}>
        {syncError ?? (saved ? "Sommaire enregistré : il est dans l'admin (Matchs › Résultats) et la fiche du match." : online ? "Enregistrement du sommaire…" : "Hors réseau : le sommaire part dès que le réseau revient.")}
      </span>
      <span style={{ display: "flex", gap: 8 }}>
        <button type="button" className="km-btn" onClick={onReopen}>Rouvrir le match</button>
        <button type="button" className="km-btn km-btn--danger" onClick={onNew}>Nouvelle partie</button>
      </span>
    </div>
  } />;
}

const KIND_LABEL: Record<string, string> = { changement: "Changement", echange: "Échange de postes", formation: "Formation", sortie: "Sortie", "but-nous": "But pour nous", "but-eux": "But contre", periode: "Mi-temps (nouvelle période)" };

/** Le sommaire du temps de jeu (borne et admin). */
export function GameSummaryTable({ summary, team, opponent, logo = null, ourName, footer }: { summary: GameSummary; team: string; opponent: string | null; logo?: string | null; ourName?: string | null; footer?: React.ReactNode }) {
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div className="km-card">
        <p className="km-label">Sommaire du match</p>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <MatchBubbles opponent={opponent} logo={logo} ourName={ourName} size={44} />
          <h2 style={{ margin: 0 }}>
            {summary.internal ? `${summary.internal.labels[0]} ${summary.score.us} · ${summary.score.them} ${summary.internal.labels[1]}` : `${team} ${summary.score.us} · ${summary.score.them} ${opponent ?? "Adversaire"}`}
          </h2>
        </div>
        <p className="km-muted">
          {summary.internal ? "Match à l'interne" : `${summary.format} joueuses · ${summary.formation}`} · {summary.periods} période{summary.periods > 1 ? "s" : ""} · {mmss(summary.durationMs)} de jeu
        </p>
      </div>
      {summary.internal ? (
        <div className="km-card">
          <p className="km-label">Match à l&apos;interne : les deux équipes</p>
          <div className="km-teams" style={{ touchAction: "auto" }}>
            {([0, 1] as const).map((i) => {
              const list = i === 0 ? summary.internal!.a : summary.internal!.b;
              return (
                <div key={i}>
                  <strong style={{ color: "var(--adm-text)" }}>
                    {summary.internal!.labels[i]} · {i === 0 ? summary.score.us : summary.score.them}
                  </strong>
                  <p className="km-muted" style={{ margin: "4px 0 0" }}>{list.map((p) => p.name).join(", ") || "Personne"}</p>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
      {summary.notes?.length ? (
        <div className="km-card">
          <p className="km-label">Notes du match · {summary.notes.length}</p>
          <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 4, color: "var(--adm-text)" }}>
            {summary.notes.map((n, i) => (
              <li key={i}>
                <span style={{ fontVariantNumeric: "tabular-nums", color: "var(--adm-text-3)" }}>P{n.period} · {mmss(n.t)}</span> <strong>{n.name ?? "Général"}</strong> : {n.text}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="km-card" style={{ overflowX: "auto", display: summary.internal ? "none" : undefined }}>
        <table className="km-table">
          <thead>
            <tr>
              <th>Joueuse</th>
              <th>Temps joué</th>
              <th>Banc</th>
              <th>Entrées</th>
              <th>Postes (temps à chacun)</th>
            </tr>
          </thead>
          <tbody>
            {summary.players.map((p) => (
              <tr key={p.playerId}>
                <td style={{ fontWeight: 600 }}>
                  {p.name}
                </td>
                <td>{mmss(p.played)}</td>
                <td>{mmss(p.bench)}</td>
                <td>{p.entries}</td>
                <td>{p.byPosition.map((x) => `${POSTE_NAMES[x.code] ?? x.code} ${mmss(x.ms)}`).join(" · ") || "N'a pas joué"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="km-card">
        <p className="km-label">Les changements dans l&apos;ordre</p>
        {summary.changes.length === 0 ? (
          <p className="km-muted">Aucun changement.</p>
        ) : (
          <ol style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 4, color: "var(--adm-text)" }}>
            {summary.changes.map((c, i) => (
              <li key={i} style={{ fontVariantNumeric: "tabular-nums" }}>
                P{c.period} · {mmss(c.t)} · {KIND_LABEL[c.kind] ?? c.kind}
                {c.kind === "changement" ? ` : ${c.inName ?? "?"} entre${c.outName ? `, ${c.outName} sort` : ""}${c.code ? ` (${c.code})` : ""}` : ""}
                {c.kind === "echange" ? ` : ${c.inName ?? "?"} et ${c.outName ?? "poste vide"} (${c.code ?? ""})` : ""}
                {c.kind === "sortie" ? ` : ${c.outName ?? "?"} (${c.code ?? ""})` : ""}
                {c.kind === "formation" && c.note ? ` : ${c.note}` : ""}
              </li>
            ))}
          </ol>
        )}
      </div>
      {footer}
    </div>
  );
}

/* ── Évaluation du match sur la borne ── */

function KioskMatchEvaluation({ context, cle, game, onNet }: { context: KioskMatchContext; cle: string; game: GameState | null; onNet: (ok: boolean) => void }) {
  const coachKey = `nv-borne-coach-${context.activityId}`;
  const [coachId, setCoachId] = useState<string | null>(null);
  useEffect(() => {
    try {
      const v = localStorage.getItem(coachKey);
      // Lu après l'affichage (la page est rendue par le serveur, qui ne connaît pas l'appareil).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (v && context.coaches.some((c) => c.id === v)) setCoachId(v);
    } catch {
      /* rien */
    }
  }, [coachKey, context.coaches]);
  const choose = (id: string | null) => {
    setCoachId(id);
    try {
      if (id) localStorage.setItem(coachKey, id);
      else localStorage.removeItem(coachKey);
    } catch {
      /* rien */
    }
  };
  const extraBody = useMemo(() => ({ coachId, cle }), [coachId, cle]);
  const coach = context.coaches.find((c) => c.id === coachId) ?? null;
  const [openReq, setOpenReq] = useState<{ id: string; n: number } | null>(null);

  // Le poste de la fiche : celui où elle joue en ce moment, sinon celui où elle a le plus joué.
  const positions = useMemo(() => {
    const out = new Map<string, string>();
    if (!game) return out;
    const slots = formationSlots(game.settings.formation);
    for (const t of playerTimes(game, game.rev)) {
      const code = t.currentCode ?? t.byPosition[0]?.code ?? null;
      if (code) out.set(t.playerId, EVAL_CODE[code] ?? code);
    }
    for (const s of slots) {
      const id = game.slots[s.id];
      if (id && !out.has(id)) out.set(id, EVAL_CODE[s.code] ?? s.code);
    }
    return out;
  }, [game]);

  if (!coach) {
    return (
      <div className="km-card" style={{ display: "grid", gap: 12 }}>
        <div>
          <h2>Qui évalue ?</h2>
          <p className="km-muted">Touche ton nom. Tes fiches restent à ton nom sur cet appareil : tu peux revenir les finir plus tard.</p>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 8 }}>
          {context.coaches.map((c) => (
            <button key={c.id} type="button" className="km-pick" style={{ minHeight: 60 }} onClick={() => choose(c.id)}>
              <UserRound size={22} aria-hidden style={{ color: "var(--adm-text-3)" }} />
              <span>
                <strong style={{ display: "block" }}>{c.name}</strong>
                {c.role && <span style={{ fontSize: "0.8rem", color: "var(--adm-text-2)" }}>{c.role}</span>}
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const mine = context.evaluations[coach.id] ?? {};
  const byId = new Map(context.players.map((p) => [p.id, p]));
  const players: SheetPlayer[] = context.players.map((p) => ({
    registrationId: p.id,
    firstName: p.firstName,
    lastName: p.lastName,
    photoUrl: p.photo,
    convocation: game ? (game.roster.includes(p.id) ? "confirmed" : "absent") : p.convocation,
    lineupPosition: positions.get(p.id) ?? null,
    inLineup: !!game && game.roster.includes(p.id),
    saved: mine[p.id] ?? null
  }));

  return (
    <MatchEvaluationSheet
      key={coach.id}
      activityId={context.activityId}
      title={context.title}
      subtitle={context.when}
      players={players}
      endpoint={`/api/borne/${context.activityId}/evaluation?cle=${encodeURIComponent(cle)}`}
      extraBody={extraBody}
      storageKey={`nv-match-eval-${context.activityId}-${coach.id}`}
      backHref={null}
      openRequest={openReq}
      onNet={onNet}
      header={
        <>
        <div className="km-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
          <span style={{ color: "var(--adm-text)" }}>
            Évaluation de <strong>{coach.name}</strong>
          </span>
          <button type="button" className="km-btn" onClick={() => choose(null)}>
            Changer d&apos;éducateur
          </button>
        </div>
        {game && (game.internal ? <InternalTeamsPick game={game} byId={byId} onPick={(id) => setOpenReq({ id, n: Date.now() })} /> : <LiveField game={game} byId={byId} onPick={(id) => setOpenReq({ id, n: Date.now() })} />)}
        </>
      }
    />
  );
}

/** Le terrain tel que la personne aux changements l'a placé (lecture seule) : toucher une joueuse ouvre sa fiche. */
function LiveField({ game, byId, onPick }: { game: GameState; byId: Map<string, KioskMatchPlayer>; onPick: (id: string) => void }) {
  const slots = formationSlots(game.settings.formation);
  const bench = benchOf(game);
  return (
    <div className="km-card" style={{ marginBottom: 12, display: "grid", gap: 8 }}>
      <p className="km-label" style={{ margin: 0 }}>
        Sur le terrain en ce moment · {game.settings.format} joueuses · {game.settings.formation} (suit la gestion du match ; touche une joueuse pour l&apos;évaluer)
      </p>
      <div className="km-field" style={{ ["--km-tok" as string]: "clamp(40px, 8vw, 56px)", maxWidth: 380, margin: "0 auto", height: "auto", minHeight: 0 }}>
        <FieldLines format={game.settings.format} />
        {slots.map((s) => {
          const id = game.slots[s.id];
          const p = id ? byId.get(id) ?? null : null;
          if (!p) return null;
          return (
            <button key={s.id} type="button" className="km-slot" style={{ left: `${s.x}%`, top: `${s.y}%`, background: "none", border: "none", padding: 0, cursor: "pointer" }} onClick={() => onPick(p.id)}>
              <span className="km-slot__code">{s.code}</span>
              <span className="km-tok">
                <Face player={p} />
              </span>
              <span className="km-name">{p.name}</span>
            </button>
          );
        })}
      </div>
      {bench.length > 0 && (
        <p className="km-muted" style={{ margin: 0 }}>
          Au banc : {bench.map((id) => byId.get(id)?.name ?? "?").join(", ")}
        </p>
      )}
    </div>
  );
}
