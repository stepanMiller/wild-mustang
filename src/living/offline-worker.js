// The production build prepends PACK, containing only this release's public files.
// No skipWaiting. Open games keep their own code, art and saves until the last tab closes.
const scope = self.registration.scope;
const prefix = 'wild-mustang:' + scope + ':';
const cacheName = prefix + PACK.revision;
const urls = new Map(Object.entries(PACK.files).map(([name, integrity]) => [new URL(name, scope).href, integrity]));
const asset = url => new Request(url, {
  integrity: urls.get(url), cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error'
});

async function installPack() {
  const cache = await caches.open(cacheName);
  try {
    // A single atomic write. Mixed files during a Pages rollout must not replace a working copy.
    await cache.addAll(Array.from(urls.keys(), asset));
  } catch (error) {
    await caches.delete(cacheName);
    throw error;
  }
}
self.addEventListener('install', event => event.waitUntil(installPack()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  const names = await caches.keys();
  await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName).map(name => caches.delete(name)));
  await self.clients.claim();
})()));

// The browser may reclaim storage while retaining the worker registration.
self.addEventListener('message', event => {
  if (event.data !== 'check-pack' || !event.ports[0]) return;
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const stored = new Set((await cache.keys()).map(request => request.url));
    const missing = [...urls.keys()].filter(url => !stored.has(url));
    if (missing.length) await cache.addAll(missing.map(asset));
  })().then(() => event.ports[0].postMessage(true), () => event.ports[0].postMessage(false)));
});

// Safari requests a small initial byte range and seeks within MP3 files.
async function byteRange(response, header) {
  const range = /^bytes=(\d*)-(\d*)$/i.exec(header);
  if (!range || (!range[1] && !range[2])) return response;
  const blob = await response.blob();
  const start = range[1] ? Number(range[1]) : Math.max(0, blob.size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), blob.size - 1) : blob.size - 1;
  if (start > end) return new Response(null, {
    status: 416, headers: { 'Content-Range': 'bytes */' + blob.size }
  });
  return new Response(blob.slice(start, end + 1), {
    status: 206, headers: {
      'Content-Type': blob.type || 'application/octet-stream',
      'Content-Length': String(end - start + 1),
      'Content-Range': 'bytes ' + start + '-' + end + '/' + blob.size,
      'Accept-Ranges': 'bytes'
    }
  });
}

async function serve(url, request) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(url);
  if (!cached) return fetch(request);
  const range = request.headers.get('range');
  return range ? byteRange(cached, range) : cached;
}
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  const url = new URL(request.url);
  url.search = '';
  const key = url.href === scope ? new URL('index.html', scope).href : url.href;
  // Only serve known static files. Never cache a server response or a request URL.
  if (urls.has(key)) event.respondWith(serve(key, request));
});
