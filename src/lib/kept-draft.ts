import { useEffect, useRef, useState } from "react";

/** Ce qu'on tape dans un formulaire reste sur l'appareil tant que ce n'est pas enregistré (JP, 26 déc. 2026 : Christine
 *  remplit le carnet et la carte pendant que le site se met à jour). Page rechargée ou connexion finie : on rouvre le
 *  formulaire et le texte est là. `base` = ce que le site savait au départ : si ça a changé depuis, le vieux texte tombe. */

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const PREFIX = "nv-brouillon:";
const MAX_AGE_MS = 7 * 86_400_000;

export function readKept<T>(store: Store | null, key: string, initial: T, now = Date.now()): T {
  try {
    const raw = JSON.parse(store?.getItem(PREFIX + key) ?? "null");
    return raw && raw.base === JSON.stringify(initial) && now - raw.at < MAX_AGE_MS ? (raw.value as T) : initial;
  } catch {
    return initial;
  }
}
export function writeKept<T>(store: Store | null, key: string, initial: T, value: T, now = Date.now()): void {
  try {
    const base = JSON.stringify(initial);
    if (JSON.stringify(value) === base) store?.removeItem(PREFIX + key);
    else store?.setItem(PREFIX + key, JSON.stringify({ base, value, at: now }));
  } catch {
    /* navigation privée ou mémoire pleine : le formulaire marche quand même */
  }
}
const local = (): Store | null => {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
};

export const forgetKept = (key: string) => {
  try {
    local()?.removeItem(PREFIX + key);
  } catch {
    /* rien à oublier */
  }
};

/** Comme `useState`, mais gardé sur l'appareil. `forget()` après un enregistrement réussi ou « Annuler ». */
/** `base` : pour un ajout préremplit (nom cherché), le formulaire vide ; `accept` refuse un vieux texte sur un autre sujet. */
export function useKept<T>(key: string, initial: T, opts: { base?: T; accept?: (v: T) => boolean } = {}): [T, React.Dispatch<React.SetStateAction<T>>, () => void] {
  const [start] = useState(opts.base ?? initial);
  const [value, setValue] = useState<T>(() => {
    const kept = readKept(local(), key, start);
    return kept !== start && (!opts.accept || opts.accept(kept)) ? kept : initial;
  });
  const over = useRef(false);
  useEffect(() => {
    if (!over.current) writeKept(local(), key, start, value);
  }, [key, start, value]);
  const forget = () => {
    over.current = true;
    writeKept(local(), key, start, start);
  };
  return [value, setValue, forget];
}
