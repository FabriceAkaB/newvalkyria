import { getMailConfig } from "@/lib/mail-config";

/** Message-ID sans chevrons ni espaces (« <abc@x> » → « abc@x »), pour la recherche Gmail rfc822msgid:. */
export function bareMessageId(messageId: string | null | undefined): string {
  return String(messageId ?? "").trim().replace(/^<+|>+$/g, "").trim();
}

export type MarkReadResult = { marked: number; missing: string[]; error?: string };

/**
 * Marque comme lus dans Gmail (drapeau IMAP \Seen) les courriels reçus auxquels on vient de répondre, dans INBOX et dans
 * « Tous les messages », pour que JP ne prenne plus un courriel déjà répondu pour un nouveau.
 * À appeler seulement après un envoi réussi (jamais pour un brouillon). Ne lance jamais d'erreur : un échec est rendu
 * dans `error`, l'envoi reste fait. Sert à l'agent des courriels et aux réponses envoyées à la main (tests `tmp-*`).
 */
export async function markRepliedAsRead(messageIds: string | string[]): Promise<MarkReadResult> {
  const ids = [...new Set((Array.isArray(messageIds) ? messageIds : [messageIds]).map(bareMessageId).filter(Boolean))];
  if (!ids.length) return { marked: 0, missing: [] };
  const cfg = await getMailConfig().catch(() => null);
  if (!cfg?.user || !cfg?.password) return { marked: 0, missing: ids, error: "Boîte info@ non configurée." };
  const { ImapFlow } = await import("imapflow");
  const client = new ImapFlow({ host: "imap.gmail.com", port: 993, secure: true, auth: { user: cfg.user, pass: cfg.password }, logger: false });
  const found = new Set<string>();
  let marked = 0;
  try {
    await client.connect();
    const all = (await client.list()).find((b: any) => b.specialUse === "\\All")?.path;
    for (const box of [...new Set(["INBOX", all].filter(Boolean) as string[])]) {
      const lock = await client.getMailboxLock(box);
      try {
        for (const id of ids) {
          let uids = ((await client.search({ gmraw: `rfc822msgid:${id}` } as never, { uid: true }).catch(() => [])) || []) as number[];
          if (!uids.length) uids = ((await client.search({ header: { "message-id": id } }, { uid: true }).catch(() => [])) || []) as number[];
          if (!uids.length) continue;
          found.add(id);
          if (await client.messageFlagsAdd(uids, ["\\Seen"], { uid: true })) marked += uids.length;
        }
      } finally {
        lock.release();
      }
    }
    return { marked, missing: ids.filter((id) => !found.has(id)) };
  } catch (e) {
    return { marked, missing: ids.filter((id) => !found.has(id)), error: e instanceof Error ? e.message : String(e) };
  } finally {
    await client.logout().catch(() => null);
  }
}
