/* Borne du terrain hors réseau (JP, 29 nov. 2026) : une fois ouverte avec du réseau le jour même, la page de la
   borne (/borne/...), ses scripts et les photos des joueuses restent sur la tablette ; recharger la page sans réseau
   rouvre la dernière version gardée. Les envois (évaluations, partie) passent toujours par le réseau : les files
   d'envoi de la page les gardent dans la tablette tant que le réseau manque. */

const CACHE = "nv-borne-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith("nv-borne-") && k !== CACHE) await caches.delete(k);
      await self.clients.claim();
    })()
  );
});

async function put(request, response) {
  if (!response || (response.status !== 200 && response.type !== "opaque")) return;
  const cache = await caches.open(CACHE);
  await cache.put(request, response);
}

/** La page : le réseau d'abord (toujours la plus fraîche), la copie gardée sans réseau. */
async function page(request) {
  try {
    const res = await fetch(request);
    if (res.ok) await put(request, res.clone());
    return res;
  } catch (e) {
    const cache = await caches.open(CACHE);
    const hit = (await cache.match(request, { ignoreVary: true })) || (await cache.match(request, { ignoreSearch: true, ignoreVary: true }));
    if (hit) return hit;
    throw e;
  }
}

/** Scripts, styles, polices et photos : la copie gardée d'abord (les noms changent à chaque version du site). */
async function asset(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(request);
  await put(request, res.clone()).catch(() => null);
  return res;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin && url.pathname.startsWith("/api/")) return;
  if (req.mode === "navigate") {
    if (url.pathname.startsWith("/borne/")) event.respondWith(page(req));
    return;
  }
  if (url.origin === self.location.origin && url.pathname.startsWith("/_next/static/")) {
    event.respondWith(asset(req));
    return;
  }
  if (req.destination === "image" || req.destination === "font" || url.pathname.startsWith("/_next/image")) {
    event.respondWith(asset(req).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || Response.error())));
  }
});

/** La page envoie ce qu'elle a déjà chargé (avant que le service worker la contrôle) : tout est gardé d'un coup. */
self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type !== "garder" || !Array.isArray(data.urls)) return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(
        data.urls.slice(0, 400).map(async (u) => {
          try {
            const url = new URL(u, self.location.origin);
            const same = url.origin === self.location.origin;
            const req = new Request(url.href, same ? {} : { mode: "no-cors" });
            if (!data.refresh && (await cache.match(req))) return;
            const res = await fetch(req);
            if (res.ok || res.type === "opaque") await cache.put(req, res);
          } catch {
            /* une ressource manquée n'empêche pas les autres */
          }
        })
      );
    })()
  );
});
