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

export const CHECK_FIRST = "Le site n'a pas répondu. Ton texte est gardé. Recharge la page pour voir si c'est enregistré avant de recommencer.";

/** `fetch` qui ne laisse jamais un bouton figé (JP, 24 déc. 2026 : « l'interface de Christine doit être propre »). Sans
 *  réponse après 30 s (90 s pour un fichier), ou sans réseau, il rend une vraie réponse en erreur avec un message clair :
 *  il ne lance jamais. Un seul essai : une invitation ou un paiement ne part jamais deux fois. */
export async function safeFetch(url: string, init: RequestInit = {}, opts: { timeoutMs?: number; fetcher?: typeof fetch } = {}): Promise<Response> {
  const { timeoutMs = init.body instanceof FormData ? 90_000 : 30_000, fetcher = fetch } = opts;
  const fail = (error: string, status: number) => new Response(JSON.stringify({ error }), { status, headers: { "Content-Type": "application/json" } });
  const stop = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<Response>((resolve) => {
    timer = setTimeout(() => {
      resolve(fail(CHECK_FIRST, 504));
      stop.abort();
    }, timeoutMs);
  });
  // Le corps est lu ici : une réponse qui s'arrête au milieu compte aussi comme « pas de réponse ».
  const ask = (async () => {
    const res = await fetcher(url, { ...init, signal: stop.signal });
    const text = await res.text();
    // Un refus précis du site (« Seul JP… ») passe tel quel ; le refus général veut dire que la connexion est finie.
    if (res.status === 401 && (!/"error"/.test(text) || text.includes("Non autorisé"))) return fail(SIGNED_OUT, 401);
    if (!res.ok && !/^\s*\{/.test(text)) return fail(`Le site a refusé (erreur ${res.status}). Ton texte est gardé : réessaie dans un instant.`, res.status);
    return new Response(res.status === 204 ? null : text, { status: res.status, headers: { "Content-Type": res.headers.get("Content-Type") ?? "application/json" } });
  })().catch(() => fail(CHECK_FIRST, 503));
  try {
    return await Promise.race([ask, late]);
  } finally {
    clearTimeout(timer);
  }
}
