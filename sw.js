/* FN Hub · service worker: app instalable, arranque instantáneo y modo sin conexión */
const V = 'fnhub-v1';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/icon.svg',
  'fonts/barlow-condensed-latin-900-italic.woff2', 'fonts/barlow-condensed-latin-800-italic.woff2', 'fonts/barlow-condensed-latin-700-normal.woff2',
  'fonts/barlow-latin-500-normal.woff2', 'fonts/barlow-latin-600-normal.woff2', 'fonts/barlow-latin-700-normal.woff2'];
const IMG = 'fnhub-img-v1';
const MAX_IMG = 900;

self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== IMG).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

async function trim() {
  const c = await caches.open(IMG); const ks = await c.keys();
  if (ks.length > MAX_IMG) for (const k of ks.slice(0, ks.length - MAX_IMG)) await c.delete(k);
}

self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  // imágenes de cosméticos: primero caché
  if (r.destination === 'image' && u.origin !== location.origin) {
    e.respondWith(caches.open(IMG).then(async c => {
      const hit = await c.match(r); if (hit) return hit;
      try { const res = await fetch(r); if (res.ok || res.type === 'opaque') { c.put(r, res.clone()); trim(); } return res; }
      catch { return new Response('', { status: 504 }); }
    }));
    return;
  }
  // datos (API y copias del repositorio): la app gestiona su propia caché
  if (u.origin !== location.origin || u.pathname.includes('/data/')) return;
  // interfaz: se sirve al instante y se actualiza en segundo plano
  e.respondWith(caches.open(V).then(async c => {
    const hit = await c.match(r, { ignoreSearch: true });
    const net = fetch(r).then(res => { if (res.ok) c.put(r, res.clone()); return res; }).catch(() => null);
    return hit || (await net) || (r.mode === 'navigate' ? c.match('index.html') : new Response('', { status: 504 }));
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(ws => ws.length ? ws[0].focus() : self.clients.openWindow('./#tienda')));
});
