// Simpan app agar bisa dibuka offline. Data cuaca, nama tempat, dan gambar peta selalu dari internet.
const CACHE = 'trip-shell-v21';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'export.js', 'kalender.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'vendor/leaflet.css', 'vendor/leaflet.js', 'vendor/caveat.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // Jaringan dulu supaya update langsung terpakai. Kalau 2,5 detik belum ada jawaban (jaringan lambat atau diblokir), pakai simpanan.
  const net = fetch(e.request.url, { cache: 'no-cache' }).then(async r => { if (r.ok) { const c = await caches.open(CACHE); await c.put(e.request, r.clone()); } return r; });
  const saved = () => caches.match(e.request, { ignoreSearch: true });
  e.waitUntil(net.catch(() => {}));
  e.respondWith(Promise.race([net.catch(() => null), new Promise(ok => setTimeout(ok, 2500))]).then(async r => (r && r.ok ? r : (await saved()) || r || net)));
});
