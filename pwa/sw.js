/* Viriato offline cache. The build fills in VERSION and FILES (see pwa/precache.ts).
 * Only the game's own files are cached; the player's save lives in localStorage and is never touched here. */
const VERSION = '__VERSION__';
const FILES = __FILES__;
const CACHE = `viriato-${VERSION}`;
const scope = self.registration.scope;
const at = (f) => new URL(f, scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // cache: 'reload' so a stale HTTP cache cannot be stored as the new release
      await Promise.all(FILES.map(async (f) => {
        const res = await fetch(at(f), { cache: 'reload' });
        if (!res.ok) throw new Error(`${res.status} ${f}`);
        await cache.put(at(f), res);
      }));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith('viriato-') && k !== CACHE) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || !req.url.startsWith(scope)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      // query strings (?sandbox, ?anything) and Vary headers are ignored when looking up: the same files serve them all
      const hit = await cache.match(req, { ignoreSearch: true, ignoreVary: true });
      if (hit) return hit;
      try {
        return await fetch(req);
      } catch (e) {
        if (req.mode === 'navigate') {
          const page = await cache.match(at('index.html'));
          if (page) return page;
        }
        throw e;
      }
    })(),
  );
});
