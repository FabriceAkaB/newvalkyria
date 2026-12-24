/** Une lecture de la base ne reste jamais coincée (JP, 24 déc. 2026 : des pages de l'admin ont attendu 30 secondes et plus,
 *  juste après une mise en ligne). La base coupe elle-même une requête trop longue bien avant 10 s : au-delà, c'est la
 *  connexion qui est morte. On la coupe et on relit une fois. Une écriture, un fichier ou une fonction ne sont jamais
 *  refaits : ils passent tels quels. */

export const READ_TIMEOUT_MS = 10_000;

export function readOnceMore(base: typeof fetch = fetch, timeoutMs = READ_TIMEOUT_MS): typeof fetch {
  return async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    if (!["GET", "HEAD"].includes(method) || !url.includes("/rest/v1/")) return base(input, init);

    const attempt = async () => {
      const stop = new AbortController();
      const outer = init?.signal;
      const forward = () => stop.abort(outer?.reason);
      if (outer?.aborted) forward();
      outer?.addEventListener("abort", forward, { once: true });
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const late = new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            reject(new Error(`Lecture de la base sans réponse après ${timeoutMs / 1000} s`));
            stop.abort();
          }, timeoutMs);
        });
        // Le corps compte aussi : une réponse peut s'arrêter au milieu.
        const ask = (async () => {
          const res = await base(input, { ...init, signal: stop.signal });
          const body = await res.arrayBuffer();
          return new Response(method === "HEAD" || [204, 205, 304].includes(res.status) ? null : body, { status: res.status, statusText: res.statusText, headers: res.headers });
        })();
        ask.catch(() => null);
        return await Promise.race([ask, late]);
      } finally {
        clearTimeout(timer);
        outer?.removeEventListener("abort", forward);
      }
    };
    try {
      return await attempt();
    } catch (e) {
      if (init?.signal?.aborted) throw e;
      console.warn("base relue", url.split("/rest/v1/")[1]?.split("?")[0], e instanceof Error ? e.message : e);
      return attempt();
    }
  };
}
