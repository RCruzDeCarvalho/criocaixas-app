// Criocaixas offline: guarda a app no telemóvel para abrir sem rede.
// Os dados não passam por aqui (vivem na IndexedDB e vão para a folha pelo local.js).
const CACHE = 'criocaixas-offline-v2';
const BASE = ['./', 'index.html', 'local.js', 'manifest.json', '../config.js',
  '../vendor/three.min.js', '../vendor/OrbitControls.js', '../vendor/qrcode.js', '../vendor/jsQR.js', '../vendor/jspdf.umd.min.js',
  '../icons/icon-192.png', '../icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('criocaixas-offline') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;
  // bibliotecas: da cache primeiro (não mudam); o resto: da rede primeiro, para receber versões novas
  const fixo = u.pathname.includes('/vendor/') || u.pathname.includes('/icons/');
  if (fixo) {
    e.respondWith(caches.match(r).then(c => c || fetch(r).then(res => { const cp = res.clone(); caches.open(CACHE).then(ca => ca.put(r, cp)); return res; })));
    return;
  }
  e.respondWith(fetch(r).then(res => {
    if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(ca => ca.put(r, cp)); }
    return res;
  }).catch(() => caches.match(r, { ignoreSearch: true }).then(c => c || caches.match('index.html'))));
});
