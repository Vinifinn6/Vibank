// Aureo — Service Worker leve e seguro (PWA + Web Push)
// Projetado para permitir instalacao nativa em Android/iOS e nunca travar deploys futuros na Vercel.

const SW_VERSION = "aureo-sw-v1";
const STATIC_CACHE = `${SW_VERSION}-static`;
const PRECACHE_ASSETS = [
  "/icon.svg",
  "/apple-touch-icon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/badge-72.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

// Estrategia segura para Next.js na Vercel:
// - Nunca intercepta /api, /auth ou requisicoes nao-GET.
// - Paginas e chunks do Next.js sempre vao direto para a rede (evita tela quebrada apos deploy).
// - Apenas icones estaticos do manifesto usam cache-first com atualizacao leve.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/auth/") ||
    url.pathname.startsWith("/_next/")
  ) {
    return;
  }

  // Navegacao de paginas: sempre rede; se totalmente offline, mostra aviso editorial simples
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(
            `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
  <title>Aureo — Sem conexão</title>
  <style>
    body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:24px; background:#F7F5F0; color:#1E1C1A; font-family:system-ui,-apple-system,sans-serif; }
    .card { max-width:360px; width:100%; background:#FFFFFF; border:1px solid #E8E3DA; border-radius:20px; padding:28px; text-align:center; }
    h1 { margin:0 0 8px; font-family:Georgia,serif; font-weight:400; font-size:26px; }
    p { margin:0 0 20px; color:#635E56; font-size:14px; line-height:1.5; }
    button { border:none; border-radius:999px; background:#4E6E58; color:#FFFFFF; padding:10px 20px; font-size:14px; font-weight:600; cursor:pointer; }
    @media (prefers-color-scheme: dark) {
      body { background:#151412; color:#F7F5F0; }
      .card { background:#1F1D1A; border-color:#343029; }
      p { color:#B1AAA1; }
      button { background:#91B39A; color:#183624; }
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>Você está sem conexão</h1>
    <p>O Aureo precisa da internet para manter seus lançamentos e faturas sincronizados com segurança.</p>
    <button onclick="window.location.reload()">Tentar novamente</button>
  </div>
</body>
</html>`,
            {
              status: 503,
              headers: { "Content-Type": "text/html; charset=utf-8" },
            }
          )
      )
    );
    return;
  }

  // Icones e ativos estaticos do PWA
  if (
    url.pathname === "/icon.svg" ||
    url.pathname === "/apple-touch-icon.png" ||
    url.pathname.startsWith("/icons/")
  ) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
      )
    );
  }
});

// ============================================================================
// WEB PUSH: Exibe notificacoes enviadas mesmo com o aplicativo fechado
// ============================================================================
self.addEventListener("push", (event) => {
  let payload = {
    title: "Aureo",
    body: "Você tem um novo lembrete financeiro.",
    url: "/",
    tag: "aureo-reminder",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        title: parsed.title || payload.title,
        body: parsed.body || payload.body,
        url: parsed.url || payload.url,
        tag: parsed.tag || payload.tag,
      };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-72.png",
      tag: payload.tag,
      renotify: false,
      data: { url: payload.url },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification &&
      event.notification.data &&
      event.notification.data.url) ||
    "/";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (
            client.url &&
            new URL(client.url).origin === self.location.origin &&
            "focus" in client
          ) {
            if ("navigate" in client && targetUrl) {
              client.navigate(targetUrl).catch(() => undefined);
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
