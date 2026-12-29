const V = 'pase-hd-v11-123';
const FILES = [
  './', './index.html', './manifest.webmanifest', './firebase-config.js',
  './vendor/firebase-app-compat.js', './vendor/firebase-auth-compat.js', './vendor/firebase-firestore-compat.js',
  './icon-180.png', './icon-192.png', './icon-512.png'
];

// Opcionales: si faltan en el servidor no se rompe la instalación de la app.
const OPCIONALES = ['./vendor/pdf-lib.min.js', './documentos_hd.html', './historia_clinica_hd.html'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V)
    .then(c => c.addAll(FILES).then(() => Promise.allSettled(OPCIONALES.map(u => c.add(u)))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Solo archivos propios de la app (cache primero: rápido y offline; se actualiza en segundo plano).
// Todo lo que sea de otro dominio (Firebase/Google) pasa directo, sin tocarlo.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.match(e.request).then(hit => {
      const net = fetch(e.request).then(r => {
        if (r && r.ok) { const cp = r.clone(); caches.open(V).then(c => c.put(e.request, cp)); }
        return r;
      }).catch(() => hit || caches.match('./index.html'));
      return hit || net;
    })
  );
});
