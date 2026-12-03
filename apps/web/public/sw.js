// Cache-First Service Worker scoped strictly to immutable public photo variants
const CACHE_NAME = "ja-photo-media-v1";
const MAX_ENTRIES = 220;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("ja-photo-media-") && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function trimCache(cache) {
  const keys = await cache.keys();
  if (keys.length > MAX_ENTRIES) {
    const excess = keys.slice(0, keys.length - MAX_ENTRIES);
    await Promise.all(excess.map((req) => cache.delete(req)));
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  // Only cache immutable public photo variants (AVIF/WebP served from media.oortcloud.com.br)
  const isPublicMedia =
    url.hostname === "media.oortcloud.com.br" &&
    url.pathname.startsWith("/public/photos/");

  if (!isPublicMedia) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req);
      if (cached) return cached;

      const networkRes = await fetch(req);
      if (networkRes && networkRes.ok) {
        cache.put(req, networkRes.clone()).then(() => trimCache(cache));
      }
      return networkRes;
    })
  );
});
