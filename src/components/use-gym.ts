"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { cleanDay, cleanSettings, mergeDays, type DayLog, type GymSettings } from "@/lib/gym";

/** La mémoire de la gym : chaque touche est écrite tout de suite sur le téléphone, puis envoyée. Sans réseau, tout reste dans la file et
 *  repart seul. Rien n'est effacé de la file avant que le site confirme avoir gardé la même version. */

const DAYS = "nv-gym-seances";
const WAIT = "nv-gym-attente";
const SETTINGS = "nv-gym-reglages";
const read = (k: string): any => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? "null");
  } catch {
    return null;
  }
};
const write = (k: string, v: unknown): boolean => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
};
export const torontoDay = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

async function send(body: unknown): Promise<{ status: number; json: any }> {
  const stop = new AbortController();
  const t = setTimeout(() => stop.abort(), 12_000);
  try {
    const res = await fetch("/api/gym", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: stop.signal });
    return { status: res.status, json: await res.json().catch(() => null) };
  } catch {
    return { status: 0, json: null };
  } finally {
    clearTimeout(t);
  }
}

export type SaveState = "garde" | "envoi" | "hors-reseau" | "code" | "refuse";

export function useGym(server: DayLog[], serverSettings: GymSettings) {
  const [first] = useState(() => {
    const local = ((read(DAYS) ?? []) as unknown[]).flatMap((d) => cleanDay(d) ?? []);
    const known = new Map(server.map((d) => [d.day, d.rev]));
    // Plus récent ici qu'en ligne : à envoyer, même si la file a été perdue.
    const late = local.filter((d) => d.rev > (known.get(d.day) ?? 0)).map((d) => d.day);
    const kept = read(SETTINGS);
    return { days: mergeDays(server, local), wait: [...new Set([...(Array.isArray(read(WAIT)) ? read(WAIT) : []), ...late])] as string[], settings: kept?.unsent ? cleanSettings(kept.value) : serverSettings, unsent: Boolean(kept?.unsent) };
  });
  const [days, setDays] = useState<DayLog[]>(first.days);
  const [settings, setSettingsState] = useState<GymSettings>(first.settings);
  const [state, setState] = useState<SaveState>(first.wait.length || first.unsent ? "envoi" : "garde");
  const live = useRef(first.days);
  const wait = useRef(new Set<string>(first.wait));
  const mine = useRef({ value: first.settings, unsent: first.unsent });
  const busy = useRef(false);
  const again = useRef(false);

  const flush = useCallback(async () => {
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    let result: SaveState = "garde";
    const fail = (status: number): SaveState => (status === 401 ? "code" : status === 422 || status === 400 ? "refuse" : "hors-reseau");
    if (mine.current.unsent) {
      const value = mine.current.value;
      const r = await send({ action: "settings", settings: value });
      if (r.status === 200) {
        if (mine.current.value === value) mine.current.unsent = false;
        write(SETTINGS, mine.current);
      } else result = fail(r.status);
    }
    for (const day of [...wait.current]) {
      const d = live.current.find((x) => x.day === day);
      if (!d) {
        wait.current.delete(day);
        continue;
      }
      const r = await send({ action: "day", day: d });
      if (r.status !== 200) {
        result = fail(r.status);
        if (result !== "refuse") break;
        continue;
      }
      const kept = cleanDay(r.json?.day);
      const current = live.current.find((x) => x.day === day);
      if (kept && current && kept.rev > current.rev) {
        // Un autre appareil avait une version plus récente.
        live.current = mergeDays(live.current, [kept]);
        write(DAYS, live.current);
        setDays(live.current);
      }
      if (!current || current.rev <= (kept?.rev ?? d.rev)) wait.current.delete(day);
    }
    write(WAIT, [...wait.current]);
    busy.current = false;
    setState(result === "garde" && wait.current.size ? "envoi" : result);
    if (again.current) {
      again.current = false;
      void flushRef.current();
    }
  }, []);
  const flushRef = useRef(flush);

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const soon = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 600);
  }, [flush]);

  const save = useCallback((next: DayLog) => {
    const before = live.current.find((d) => d.day === next.day)?.rev ?? 0;
    const d = { ...next, rev: Math.max(Date.now(), before + 1) };
    live.current = [...live.current.filter((x) => x.day !== d.day), d].sort((a, b) => a.day.localeCompare(b.day));
    wait.current.add(d.day);
    write(DAYS, live.current);
    write(WAIT, [...wait.current]);
    setDays(live.current);
    setState("envoi");
    soon();
  }, [soon]);
  const saveSettings = useCallback((value: GymSettings) => {
    mine.current = { value, unsent: true };
    write(SETTINGS, mine.current);
    setSettingsState(value);
    setState("envoi");
    soon();
  }, [soon]);

  useEffect(() => {
    write(DAYS, live.current);
    const go = () => {
      if (wait.current.size || mine.current.unsent) void flush();
    };
    const start = setTimeout(go, 300);
    const every = setInterval(go, 15_000);
    const seen = () => document.visibilityState === "visible" && go();
    window.addEventListener("online", go);
    document.addEventListener("visibilitychange", seen);
    return () => {
      clearTimeout(start);
      clearInterval(every);
      window.removeEventListener("online", go);
      document.removeEventListener("visibilitychange", seen);
    };
  }, [flush]);

  return { days, settings, state, save, saveSettings };
}

/** Ferme cet appareil : rien de lui n'y reste. Refusé tant qu'une séance n'est pas envoyée. */
export async function closeDevice(): Promise<string | null> {
  if ((read(WAIT) ?? []).length || read(SETTINGS)?.unsent) return "Une séance attend encore le réseau. Reviens quand tout est enregistré.";
  if ((await send({ action: "close" })).status !== 200) return "Pas de réseau. Réessaie dans un instant.";
  for (const k of [DAYS, WAIT, SETTINGS]) localStorage.removeItem(k);
  if ("caches" in window) for (const k of await caches.keys()) if (k.startsWith("nv-gym-")) await caches.delete(k);
  return null;
}
