// Service Worker del Panel de vida familiar.
// Cachea activos estáticos propios y las vistas de Estudio bíblico ya abiertas
// para consultar el programa sin conexión. Nunca cachea API, POST ni Supabase.
const STATIC_CACHE = "panel-familiar-static-v1";
const STUDY_CACHE = "panel-familiar-study-v1";
const STATIC_PREFIXES = ["/_next/static/", "/icons/"];
const PRECACHE_URLS = [
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];

function isStudyPath(pathname) {
  return pathname === "/estudio" || pathname.startsWith("/estudio/");
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE && key !== STUDY_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "CLEAR_STUDY_CACHE") {
    event.waitUntil(caches.delete(STUDY_CACHE));
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
    return;
  }

  if (!isStudyPath(url.pathname)) return;

  // Red primero para tener el programa al día; si no hay red, la última
  // copia guardada de esa vista (documento o carga RSC) sigue disponible.
  event.respondWith(
    fetch(request)
      .then((response) => {
        const finalUrl = new URL(response.url);
        if (
          response.ok &&
          response.type === "basic" &&
          finalUrl.origin === self.location.origin &&
          isStudyPath(finalUrl.pathname)
        ) {
          const copy = response.clone();
          caches.open(STUDY_CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => {
          if (cached) return cached;
          return new Response(
            "<!doctype html><html lang=\"es\"><meta charset=\"utf-8\"><title>Sin conexión</title><body><main><h1>Sin conexión</h1><p>Abre esta vista del Estudio bíblico una vez con internet para leerla sin conexión.</p></main></body></html>",
            {
              status: 503,
              headers: { "Content-Type": "text/html; charset=utf-8" },
            },
          );
        }),
      ),
  );
});
