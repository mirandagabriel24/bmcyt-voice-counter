// Service worker: permite abrir y usar la app sin conexión.
// Al cambiar algo en lib/ o icons/, sube el número de CACHE.
const CACHE = 'bmcyt-app-1';
const FONTS = 'bmcyt-fonts';
const CORE = [
  './', 'index.html', 'manifest.webmanifest',
  'lib/xlsx.full.min.js', 'lib/jspdf.umd.min.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];
const NET_TIMEOUT = 3000;  // con red lenta se abre la copia guardada

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // Solo borra cachés propias: github.io comparte origen con otros proyectos.
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('bmcyt-app-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Página: primero la red, para recibir versiones nuevas; si falla o tarda, la copia.
async function page(e) {
  const cache = await caches.open(CACHE);
  const net = fetch(e.request).then(async r => {
    if (r.ok && !r.redirected) await cache.put(e.request, r.clone());
    return r;
  });
  e.waitUntil(net.catch(() => {}));
  const saved = await cache.match(e.request, { ignoreSearch: true }) || await cache.match('./');
  if (!saved) return net;
  const slow = new Promise(res => setTimeout(() => res(saved), NET_TIMEOUT));
  return Promise.race([net.catch(() => saved), slow]);
}

async function cacheFirst(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') await cache.put(req, r.clone());
  return r;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate') { e.respondWith(page(e)); return; }
  if (url.origin === location.origin) { e.respondWith(cacheFirst(req, CACHE)); return; }
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) e.respondWith(cacheFirst(req, FONTS));
});
