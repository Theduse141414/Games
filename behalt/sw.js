/* Offline: Netz zuerst (damit Updates ankommen), sonst die zuletzt geladene Fassung */
const CACHE = "behalt-2";
const FILES = ["./", "index.html", "style.css", "icon.svg", "icon-180.png", "icon-512.png", "manifest.webmanifest",
  ...["figtree-latin-wght-normal", "figtree-latin-wght-italic", "figtree-latin-ext-wght-normal", "gabarito-latin-wght-normal", "gabarito-latin-ext-wght-normal"].map((f) => `fonts/${f}.woff2`),
  ...["native", "fsrs", "cards", "library", "store", "ai", "model", "ui", "views", "study", "editor", "app"].map((f) => `js/${f}.js`)];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys()
  .then((k) => Promise.all(k.filter((n) => n.startsWith("behalt-") && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !e.request.url.startsWith("http")) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || Response.error())));
});
