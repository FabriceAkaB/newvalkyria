/** Envoi d'un formulaire de l'admin qui ne reste jamais bloqué (Christine, 23 déc. 2026 : « Ajouter la note » restait
 *  gris sans rien dire). Sans réponse après `timeoutMs`, on coupe et on réessaie une fois ; ensuite un message clair,
 *  jamais un bouton figé. Le deuxième essai exige que la route reconnaisse un envoi déjà reçu (ex. `noteId`). */

export const NO_ANSWER = "Le site n'a pas répondu. Votre texte est gardé : réessayez dans un instant.";
export const SIGNED_OUT = "Votre connexion est expirée. Votre texte est gardé : reconnectez-vous, puis revenez ici.";

export async function postJson(url: string, body: Record<string, unknown>, opts: { timeoutMs?: number; tries?: number; fetcher?: typeof fetch } = {}): Promise<any> {
  const { timeoutMs = 15000, tries = 2, fetcher = fetch } = opts;
  for (let i = 1; ; i++) {
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // La course compte même si le navigateur ignore l'annulation.
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error("late"));
        stop.abort();
      }, timeoutMs);
    });
    let answer: { ok: boolean; status: number; json: any };
    try {
      const ask = (async () => {
        const res = await fetcher(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: stop.signal });
        const text = await res.text();
        let json: any = null;
        try {
          json = JSON.parse(text);
        } catch {
          /* page d'erreur de l'hébergeur */
        }
        return { ok: res.ok, status: res.status, json };
      })();
      ask.catch(() => null);
      answer = await Promise.race([ask, late]);
    } catch {
      if (i < tries) continue;
      throw new Error(NO_ANSWER);
    } finally {
      clearTimeout(timer);
    }
    if (answer.ok) return answer.json;
    if (answer.status === 401) throw new Error(SIGNED_OUT);
    throw new Error(answer.json?.error ?? `Le site a refusé l'enregistrement (erreur ${answer.status}). Votre texte est gardé : réessayez.`);
  }
}
