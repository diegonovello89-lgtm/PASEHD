// Recepción de medicamentos: funciona sin internet después de abrirla una vez. Con internet siempre toma la versión nueva.
const V='recep-med-2';
const FILES=['./','./index.html','./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png','./vendor/zxing.min.js','./vendor/pdf-lib.min.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('recep-med-')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;
  const guarda=r=>{if(r&&r.ok){const c=r.clone();caches.open(V).then(x=>x.put(e.request,c))}return r};
  if(e.request.url.includes('/vendor/'))e.respondWith(caches.match(e.request).then(h=>h||fetch(e.request).then(guarda)));
  else e.respondWith(fetch(e.request).then(guarda).catch(()=>caches.match(e.request).then(h=>h||caches.match('./index.html'))));
});