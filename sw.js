// Laat de app snel openen. Verhoog VERSIE na een wijziging, samen met APP_VERSIE in app.js.
const VOOR = "klaverjas-online-", VERSIE = VOOR + "16";
const BASIS = ["./", "./index.html", "./stijl.css", "./skins/skins.css", "./skins/laken-rug.svg", "./skins/strand-rug.svg", "./skins/strand-zee.svg", "./skins/strand-branding.svg", "./skins/strand-windsurf.svg", "./skins/strand-wing.svg", "./app.js", "./kaarten.js", "./telling.js", "./spel.js", "./net-firebase.js", "./net-oefen.js", "./robot.js", "./trainer.js", "./config.js", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(VERSIE).then(c => c.addAll(BASIS)).then(() => self.skipWaiting())));
// Alleen eigen oude versies opruimen: de scoreapp staat op hetzelfde adres
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(VOOR) && k !== VERSIE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (u.origin === location.origin) {
    e.respondWith(fetch(e.request).then(r => { if (r.ok && !u.search) { const k = r.clone(); caches.open(VERSIE).then(c => c.put(e.request, k)); } return r; })
      .catch(() => caches.open(VERSIE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || Response.error())));
  } else if (u.hostname === "fonts.googleapis.com" || u.hostname === "fonts.gstatic.com" || (u.hostname === "www.gstatic.com" && u.pathname.startsWith("/firebasejs/")) || (u.hostname === "cdn.jsdelivr.net" && u.pathname.startsWith("/npm/qrcode-generator@"))) {
    e.respondWith(caches.open(VERSIE).then(c => c.match(e.request).then(r => r || fetch(e.request).then(n => { c.put(e.request, n.clone()); return n; }))));
  }
});
