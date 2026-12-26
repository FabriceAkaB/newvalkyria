/* La gym de JP hors réseau (JP, 26 déc. 2026) : ouverte une fois avec du réseau, la page, ses scripts et les images des exercices
   restent sur le téléphone. Les séances passent par la file d'envoi de la page, jamais par ici. */

const CACHE = "nv-gym-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith("nv-gym-") && k !== CACHE) await caches.delete(k);
      await self.clients.claim();
    })()
  );
});

/** Le réseau d'abord, 4 secondes au plus (le réseau d'une salle traîne souvent), sinon la copie gardée. */
async function page(request) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match("/gym/seance", { ignoreVary: true });
  const net = fetch(request).then(async (res) => {
    // Une page de connexion ou une erreur ne remplace jamais la bonne copie.
    if (res.ok && !res.redirected) await cache.put("/gym/seance", res.clone());
    return res;
  });
  if (!kept) return net;
  net.catch(() => null);
  const late = new Promise((r) => setTimeout(() => r(null), 4000));
  const res = await Promise.race([net.catch(() => null), late]);
  return res && res.status < 500 ? res : kept;
}
async function asset(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) await cache.put(request, res.clone()).catch(() => null);
  return res;
}
const keep = (url) => url.origin === self.location.origin && (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/api/gym/image/") || url.pathname.startsWith("/brand/jp-coach/"));

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (req.mode === "navigate") {
    if (url.pathname === "/gym/seance") event.respondWith(page(req));
    return;
  }
  if (keep(url)) event.respondWith(asset(req));
});
/* La page donne la liste de ce qu'il faut pour toute la semaine : gardé d'un coup, avant la salle. */
self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type !== "garder" || !Array.isArray(data.urls)) return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      for (const u of data.urls.slice(0, 200)) {
        try {
          const url = new URL(u, self.location.origin);
          const wanted = url.pathname === "/gym/seance" ? "/gym/seance" : keep(url) ? url.href : null;
          if (!wanted || (wanted !== "/gym/seance" && (await cache.match(wanted)))) continue;
          const res = await fetch(wanted);
          if (res.ok && !res.redirected) await cache.put(wanted, res);
        } catch {
          /* une image manquée n'empêche pas les autres */
        }
      }
      if (event.source) event.source.postMessage({ type: "pret" });
    })()
  );
});
