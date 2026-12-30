// Garde une copie de l'application pour qu'elle s'ouvre avec un réseau faible.
// Le réseau passe toujours en premier. Les données Firebase ne sont pas en cache.
const CACHE = "caisse-familiale-v19";
const FICHIERS = ["./", "index.html", "css/style.css", "manifest.webmanifest", "icons/icon-192.png", "icons/portrait.png", "icons/portrait.webp", "fonts/figtree.woff2", "fonts/familjen-grotesk.woff2", ...["app", "auth", "base", "comptes", "recu", "son", "vendor/jspdf.umd.min", "firebase-config"].map((f) => `js/${f}.js`)];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith("caisse-familiale-") && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url), sdk = u.hostname === "www.gstatic.com" && u.pathname.startsWith("/firebasejs/");
  if (e.request.method !== "GET" || (u.origin !== location.origin && !sdk)) return;
  e.respondWith(fetch(e.request, u.origin === location.origin ? { cache: "no-cache" } : undefined).then((r) => {
    if (r.ok) { const copie = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copie))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
