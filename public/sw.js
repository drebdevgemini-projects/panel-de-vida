// Service Worker del Panel de vida familiar.
// Cachea activos estáticos propios y las vistas ya abiertas de Horario semanal,
// Estudio bíblico y Finanzas para consultarlas sin conexión. Nunca cachea API,
// POST ni Supabase.
const STATIC_CACHE = "panel-familiar-static-v1";
const STUDY_CACHE = "panel-familiar-study-v1";
const SCHEDULE_CACHE = "panel-familiar-schedule-v1";
const FINANCE_CACHE = "panel-familiar-finance-v1";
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

function isSchedulePath(pathname) {
  return pathname === "/horario" || pathname.startsWith("/horario/");
}

function isFinancePath(pathname) {
  return pathname === "/finanzas" || pathname.startsWith("/finanzas/");
}

function getModuleCacheConfig(pathname) {
  if (isStudyPath(pathname)) {
    return {
      cacheName: STUDY_CACHE,
      matchesPath: isStudyPath,
      offlineHint:
        "Abre esta vista del Estudio bíblico una vez con internet para leerla sin conexión.",
    };
  }
  if (isSchedulePath(pathname)) {
    return {
      cacheName: SCHEDULE_CACHE,
      matchesPath: isSchedulePath,
      offlineHint:
        "Abre esta vista del Horario semanal una vez con internet para consultarla sin conexión.",
    };
  }
  if (isFinancePath(pathname)) {
    return {
      cacheName: FINANCE_CACHE,
      matchesPath: isFinancePath,
      offlineHint:
        "Abre esta vista de Finanzas una vez con internet para consultarla sin conexión.",
    };
  }
  return null;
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
  const allowedCaches = new Set([
    STATIC_CACHE,
    STUDY_CACHE,
    SCHEDULE_CACHE,
    FINANCE_CACHE,
  ]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !allowedCaches.has(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "CLEAR_STUDY_CACHE") {
    event.waitUntil(caches.delete(STUDY_CACHE));
  } else if (event.data === "CLEAR_SCHEDULE_CACHE") {
    event.waitUntil(caches.delete(SCHEDULE_CACHE));
  } else if (event.data === "CLEAR_FINANCE_CACHE") {
    event.waitUntil(caches.delete(FINANCE_CACHE));
  } else if (event.data === "CLEAR_MODULE_CACHES") {
    event.waitUntil(
      Promise.all([
        caches.delete(STUDY_CACHE),
        caches.delete(SCHEDULE_CACHE),
        caches.delete(FINANCE_CACHE),
      ]),
    );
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

  const moduleConfig = getModuleCacheConfig(url.pathname);
  if (!moduleConfig) return;

  // Red primero para mostrar siempre datos al día; si no hay red, la última
  // copia guardada de esa vista (documento o carga RSC por URL+query) sigue disponible.
  event.respondWith(
    fetch(request)
      .then((response) => {
        const finalUrl = new URL(response.url);
        if (
          response.ok &&
          response.type === "basic" &&
          finalUrl.origin === self.location.origin &&
          moduleConfig.matchesPath(finalUrl.pathname)
        ) {
          const copy = response.clone();
          caches
            .open(moduleConfig.cacheName)
            .then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => {
          if (cached) return cached;
          return new Response(
            `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#ffffff"><title>Sin conexión · Panel de vida familiar</title><style>body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;background:#fafafa;color:#1c1917;font-family:system-ui,-apple-system,sans-serif;padding:24px}main{width:100%;max-width:360px;background:#fff;border:1px solid #e7e5e4;border-radius:16px;padding:24px;display:flex;flex-direction:column;gap:12px}h1{margin:0;font-size:1.25rem;font-weight:500}p{margin:0;font-size:.9375rem;line-height:1.5;color:#57534e}a,button{min-height:44px;display:inline-flex;align-items:center;justify-content:center;border-radius:9999px;padding:0 16px;font-size:.875rem;font-weight:500;text-decoration:none;border:1px solid #1c1917;background:#1c1917;color:#fff;cursor:pointer;width:fit-content}</style></head><body><main><h1>Sin conexión</h1><p>${moduleConfig.offlineHint}</p><button type="button" onclick="location.reload()">Reintentar</button></main></body></html>`,
            {
              status: 503,
              headers: { "Content-Type": "text/html; charset=utf-8" },
            },
          );
        }),
      ),
  );
});
