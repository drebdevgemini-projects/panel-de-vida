// Service Worker del Panel de vida familiar.
// Cachea activos estáticos propios y las vistas ya abiertas de Hoy, Horario
// semanal, Estudio bíblico y Finanzas para consultarlas sin conexión.
// Separa documentos HTML de cargas RSC de Next.js y nunca cachea API, POST ni Supabase.
const STATIC_CACHE = "panel-familiar-static-v1";
const TODAY_CACHE = "panel-familiar-today-v1";
const STUDY_CACHE = "panel-familiar-study-v1";
const SCHEDULE_CACHE = "panel-familiar-schedule-v1";
const FINANCE_CACHE = "panel-familiar-finance-v1";
const STATIC_PREFIXES = ["/_next/static/", "/icons/"];
const STATIC_EXACT_PATHS = ["/manifest.webmanifest"];
const PRECACHE_URLS = [
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];

function isTodayPath(pathname) {
  return pathname === "/hoy" || pathname.startsWith("/hoy/");
}

function isStudyPath(pathname) {
  return pathname === "/estudio" || pathname.startsWith("/estudio/");
}

function isSchedulePath(pathname) {
  return pathname === "/horario" || pathname.startsWith("/horario/");
}

function isFinancePath(pathname) {
  return pathname === "/finanzas" || pathname.startsWith("/finanzas/");
}

function isStaticAssetPath(pathname) {
  return (
    STATIC_EXACT_PATHS.includes(pathname) ||
    STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  );
}

function getModuleCacheConfig(pathname) {
  if (isTodayPath(pathname)) {
    return {
      cacheName: TODAY_CACHE,
      matchesPath: isTodayPath,
      offlineHint:
        "Abre el panel una vez con internet para consultar el resumen de Hoy sin conexión.",
    };
  }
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

// Cache Storage ignora la cabecera Vary/RSC: separamos la clave de cargas
// Flight RSC respecto al documento HTML para que no se sobrescriban entre sí.
function getModuleCacheKey(request, url) {
  const isRsc =
    request.headers.get("RSC") === "1" || url.searchParams.has("_rsc");
  if (!isRsc) {
    return request;
  }
  const rscUrl = new URL(url.href);
  rscUrl.searchParams.set("__sw_rsc", "1");
  return rscUrl.toString();
}

function isDocumentNavigation(request) {
  if (request.mode === "navigate") {
    return true;
  }
  const accept = request.headers.get("Accept") || "";
  return accept.includes("text/html") && request.headers.get("RSC") !== "1";
}

function buildOfflineHtmlResponse(offlineHint) {
  return new Response(
    `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#ffffff"><title>Sin conexión · Panel de vida familiar</title><style>body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;background:#fafafb;color:#17191c;font-family:system-ui,-apple-system,sans-serif;padding:20px;box-sizing:border-box}main{width:100%;max-width:360px;background:#ffffff;border:1px solid #e5e5e7;border-radius:24px;padding:24px;display:flex;flex-direction:column;gap:12px}h1{margin:0;font-size:1.375rem;font-weight:400;letter-spacing:-0.015em}p{margin:0;font-size:.9375rem;line-height:1.5;color:#5a5e68}.actions{display:flex;flex-wrap:wrap;gap:8px;padding-top:4px}a,button{min-height:44px;display:inline-flex;align-items:center;justify-content:center;border-radius:9999px;padding:0 18px;font-size:.875rem;font-weight:500;text-decoration:none;cursor:pointer;box-sizing:border-box}button{border:1px solid #17191c;background:#17191c;color:#ffffff}a{border:1px solid #17191c;background:#ffffff;color:#17191c}</style></head><body><main><h1>Sin conexión</h1><p>${offlineHint}</p><div class="actions"><button type="button" onclick="location.reload()">Reintentar</button><a href="/hoy">Ir a Hoy</a></div></main></body></html>`,
    {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    },
  );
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
    TODAY_CACHE,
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
  if (event.data === "CLEAR_TODAY_CACHE") {
    event.waitUntil(caches.delete(TODAY_CACHE));
  } else if (event.data === "CLEAR_STUDY_CACHE") {
    event.waitUntil(caches.delete(STUDY_CACHE));
  } else if (event.data === "CLEAR_SCHEDULE_CACHE") {
    event.waitUntil(caches.delete(SCHEDULE_CACHE));
  } else if (event.data === "CLEAR_FINANCE_CACHE") {
    event.waitUntil(caches.delete(FINANCE_CACHE));
  } else if (event.data === "CLEAR_MODULE_CACHES") {
    event.waitUntil(
      Promise.all([
        caches.delete(TODAY_CACHE),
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

  if (isStaticAssetPath(url.pathname)) {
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

  const cacheKey = getModuleCacheKey(request, url);

  // Red primero para mostrar siempre datos al día; si no hay red, la última
  // copia guardada de esa vista (documento HTML o carga RSC por separado) sigue disponible.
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
            .then((cache) => cache.put(cacheKey, copy));
        }
        return response;
      })
      .catch(() =>
        caches
          .open(moduleConfig.cacheName)
          .then((cache) => cache.match(cacheKey))
          .then((cached) => {
            if (cached) return cached;
            if (isDocumentNavigation(request)) {
              return buildOfflineHtmlResponse(moduleConfig.offlineHint);
            }
            return Response.error();
          }),
      ),
  );
});
