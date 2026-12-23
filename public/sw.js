/* Page de maintenance (JP, 22 déc. 2026) : quand l'hébergeur est en panne, il ne peut plus rien afficher. L'appareil d'une
   famille déjà venue garde donc /maintenance.html et la montre à la place de l'erreur. Rien d'autre n'est gardé ni
   changé : les pages viennent toujours du réseau. La borne (/borne/) a son propre fichier. */

const CACHE = "nv-maintenance-v1";
const PAGE = "/maintenance.html";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.add(new Request(PAGE, { cache: "reload" }))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith("nv-maintenance-") && k !== CACHE) await caches.delete(k);
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })()
  );
});

/** L'hébergeur est bloqué ou débordé (402, 502, 503, 504, projet en pause). Une erreur 500 d'une seule page n'est pas une panne. */
function down(res) {
  return [402, 502, 503, 504].includes(res.status) || /DEPLOYMENT_(DISABLED|PAUSED|NOT_FOUND)/.test(res.headers.get("x-vercel-error") || "");
}

async function page(event) {
  let res = null;
  try {
    res = (await event.preloadResponse) || (await fetch(event.request));
    if (!down(res)) return res;
  } catch {
    /* pas de réseau, ou site injoignable */
  }
  const kept = await (await caches.open(CACHE)).match(PAGE);
  if (kept) return new Response(kept.body, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  return res || Response.error();
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.mode !== "navigate" || request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/") || url.pathname.startsWith("/borne/")) return;
  event.respondWith(page(event));
});
