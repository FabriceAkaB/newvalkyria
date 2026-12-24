/** Coupe-circuit des pages qui se rechargent en boucle (22 déc. 2026). Du 16 au 19 décembre, l'onglet d'une seule famille a
 *  demandé la page Progression environ 28 000 fois : c'est la cause la plus probable de la panne du 22 (limite de
 *  processeur dépassée). Compté en mémoire, par famille et par page : rien n'est écrit, rien n'est lu en base. */

export const RELOAD_WINDOW_MS = 10 * 60_000;
/** Personne n'ouvre la même page 40 fois en 10 minutes ; la boucle, elle, l'ouvrait environ 65 fois. */
export const RELOAD_MAX = 40;
const KEYS_MAX = 5000;

export function createReloadGuard(max = RELOAD_MAX, windowMs = RELOAD_WINDOW_MS) {
  const seen = new Map<string, { start: number; count: number }>();
  return (key: string, now = Date.now()): boolean => {
    const cur = seen.get(key);
    if (!cur || now - cur.start >= windowMs) {
      if (seen.size >= KEYS_MAX) seen.clear();
      seen.set(key, { start: now, count: 1 });
      return false;
    }
    cur.count++;
    return cur.count > max;
  };
}

export const TOO_MANY_HTML = `<!doctype html><html lang="fr-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Espace famille | New Valkyria</title></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#fafaf9;color:#1d1730;font-family:system-ui,sans-serif;line-height:1.5"><main style="max-width:440px;text-align:center"><h1 style="font-size:1.5rem">Cette page s'est rechargée trop souvent</h1><p>Nous l'avons mise en pause sur cet appareil. Vos informations sont intactes.</p><p><a href="/compte/espace" style="display:inline-block;padding:14px 20px;border-radius:10px;background:#5b2a86;color:#fff;text-decoration:none;font-weight:600">Retour à l'accueil</a></p><p style="font-size:.9rem">Toujours bloqué ? <a href="mailto:info@newvalkyria.com" style="color:#5b2a86">info@newvalkyria.com</a></p></main></body></html>`;
