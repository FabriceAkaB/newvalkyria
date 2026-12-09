/** Coffre des mots de passe de JP (JP, 9 déc. 2026) : admin seulement, jamais la gérante ni les éducateurs.
 *  Tout le coffre est chiffré (AES-256-GCM, `encryptSecret`) ; l'écran ne reçoit un mot de passe qu'au clic
 *  « Afficher » ou « Copier », et chaque lecture est notée dans le journal d'audit (sans le mot de passe).
 *  Claude ne lit jamais ce coffre et n'entre jamais un mot de passe à la place de JP. Module pur. */

export interface VaultEntry {
  id: string;
  service: string;
  url: string;
  login: string;
  password: string;
  note: string;
  updatedAt: string;
}

/** Ce que la liste montre : tout sauf le mot de passe. */
export type VaultRow = Omit<VaultEntry, "password"> & { hasPassword: boolean };

const clip = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

export function normalizeEntry(raw: Partial<VaultEntry>, now: string, makeId: () => string): VaultEntry {
  const url = clip(raw.url, 300);
  return {
    id: clip(raw.id, 40) || makeId(),
    service: clip(raw.service, 80) || "Sans nom",
    url: url && !/^https?:\/\//i.test(url) ? `https://${url}` : url,
    login: clip(raw.login, 160),
    password: String(raw.password ?? "").slice(0, 500),
    note: clip(raw.note, 1000),
    updatedAt: now
  };
}

/** Enregistre une fiche : un mot de passe laissé vide garde l'ancien. */
export function upsertEntry(list: VaultEntry[], input: Partial<VaultEntry>, now: string, makeId: () => string): VaultEntry[] {
  const prev = input.id ? list.find((e) => e.id === input.id) : undefined;
  const next = normalizeEntry({ ...input, password: input.password ? input.password : prev?.password ?? "" }, now, makeId);
  const rest = list.filter((e) => e.id !== next.id);
  return [...rest, next].sort((a, b) => a.service.localeCompare(b.service, "fr"));
}

export function toRows(list: VaultEntry[]): VaultRow[] {
  return list.map(({ password, ...rest }) => ({ ...rest, hasPassword: password.length > 0 }));
}
