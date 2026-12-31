/* Service Worker de MapOlt — PWA con caché para modo offline.
 *
 * Estrategia:
 * - Navegación y estáticos: network-first, con caché como respaldo.
 * - API GET: network-first, con caché de la última respuesta.
 * - API de escritura: solo red (la UI encola los cambios de campo).
 * - CDN externos: stale-while-revalidate.
 */
const VERSION = "mapolt-v1";
const STATIC_CACHE = `${VERSION}-static`;
const API_CACHE = `${VERSION}-api`;
const PRECACHE = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/assets/icons/app.svg",
  "/assets/icons/app-maskable.svg",
  "/ui-islands/islands.js",
  "/ui-islands/islands.css",
  "/css/style.css",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => !key.startsWith(VERSION))
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // CDN externos (MapLibre, fuentes, iconos): caché primero y actualización.
  if (url.origin !== self.location.origin) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(request);
        const network = fetch(request)
          .then((response) => {
            if (response && (response.ok || response.type === "opaque")) {
              cache.put(request, response.clone()).catch(() => {});
            }
            return response;
          })
          .catch(() => null);
        return hit || (await network) || Response.error();
      })
    );
    return;
  }

  // API: red primero; si falla, última respuesta cacheada.
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(API_CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const hit = await caches.match(request);
          if (hit) return hit;
          return new Response(
            JSON.stringify({ detail: "Sin conexión y sin datos en caché." }),
            { status: 503, headers: { "Content-Type": "application/json" } }
          );
        })
    );
    return;
  }

  // Navegación: red primero, luego el shell cacheado.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(STATIC_CACHE).then((cache) => cache.put("/index.html", copy)).catch(() => {});
          return response;
        })
        .catch(async () => {
          return (
            (await caches.match("/index.html")) ||
            (await caches.match("/")) ||
            Response.error()
          );
        })
    );
    return;
  }

  // Estáticos: red primero (para no servir builds viejos), caché como respaldo.
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(async () => {
        const cache = await caches.open(STATIC_CACHE);
        return (
          (await cache.match(request, { ignoreSearch: true })) ||
          (await cache.match(request)) ||
          Response.error()
        );
      })
  );
});
