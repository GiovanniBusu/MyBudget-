const CACHE_NAME = "mon-budget-v4";
const CORE_ASSETS = ["./", "./index.html", "./manifest.json"];
// Si le réseau met plus longtemps que ce délai à répondre, on affiche tout de suite la version en cache
// (au lieu de laisser la fenêtre de l'appli vide/transparente), et le cache est mis à jour en arrière-plan.
const NETWORK_TIMEOUT_MS = 2500;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Network-first avec délai maximum : on essaie d'abord la version en ligne (pour que les mises à jour
// s'appliquent dès la prochaine ouverture avec réseau), mais si elle tarde trop ou échoue, on sert le cache.
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const network = fetch(req, { cache: "no-store" }).then((res) => {
    if (res && res.ok) {
      const resClone = res.clone();
      caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
    }
    return res;
  });
  // Évite une « unhandled rejection » si le réseau échoue après que le cache a déjà répondu.
  network.catch(() => {});

  const cachedFallback = new Promise((resolve) => {
    setTimeout(() => {
      caches.match(req).then((hit) => { if (hit) resolve(hit); });
    }, NETWORK_TIMEOUT_MS);
  });
  const offlineFallback = network.catch(() =>
    caches.match(req).then((hit) => hit || Promise.reject(new Error("offline")))
  );

  event.respondWith(Promise.race([offlineFallback, cachedFallback]));
  // Laisse le réseau terminer (et mettre à jour le cache) même si le cache a répondu en premier.
  event.waitUntil(network.catch(() => {}));
});
