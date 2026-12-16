// Service worker of the app. It lets the app open without a network.
// - Pages: network first. The last copy of each visited page is the offline fallback.
// - Static files of the build (/_next/static/): cache first. Their names change with each build.
// It never stores POST requests, API responses or the login page.
const PAGES = "pages-v1";
const STATIC = "static-v1";
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGES)
      .then((cache) => cache.add(OFFLINE_URL))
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
            .filter((key) => key !== PAGES && key !== STATIC)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function cachablePage(request, response) {
  const url = new URL(response.url || request.url);
  return (
    response.ok &&
    response.type === "basic" &&
    url.origin === self.location.origin &&
    url.pathname !== "/login" &&
    !url.pathname.startsWith("/api/")
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.open(STATIC).then(async (cache) => {
        const hit = await cache.match(request);
        if (hit) return hit;
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
      }),
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(PAGES);
        try {
          const response = await fetch(request);
          if (cachablePage(request, response)) {
            cache.put(url.pathname + url.search, response.clone());
          }
          return response;
        } catch {
          return (
            (await cache.match(url.pathname + url.search)) ??
            (await cache.match(url.pathname)) ??
            (await cache.match(OFFLINE_URL))
          );
        }
      })(),
    );
  }
});

self.addEventListener("message", (event) => {
  // The login page sends it: pages of the last user must not stay in the cache.
  if (event.data === "clear-pages") {
    event.waitUntil(caches.delete(PAGES));
  }
});

// Web push: a reading reminder from the server.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data?.text() };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Energie", {
      body: data.body || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: "reading-reminder",
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(
    event.notification.data?.url || "/",
    self.location.origin,
  );
  if (url.origin !== self.location.origin) return;
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((list) => {
        const open = list.find((c) => new URL(c.url).origin === url.origin);
        if (open) return open.focus().then((c) => c.navigate(url.href));
        return self.clients.openWindow(url.href);
      }),
  );
});
