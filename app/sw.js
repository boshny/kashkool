// كل ملفات التطبيق بتتخزن أول مرة وبعدها يشتغل من غير نت.
// مهم: مع أي تعديل في الملفات غيّر رقم الإصدار هنا وفي js/app.js
const CACHE = 'kashkool-1.0.1';
const FILES = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/core.js', './js/db.js', './js/ui.js', './js/backup.js',
  './js/screens/index.js', './js/screens/setup.js', './js/screens/home.js', './js/screens/items.js',
  './js/screens/sell.js', './js/screens/buy.js', './js/screens/reports.js', './js/screens/log.js', './js/screens/settings.js',
  './fonts/lalezar-arabic-400-normal.woff2', './fonts/lalezar-latin-400-normal.woff2',
  './fonts/readex-pro-arabic-400-normal.woff2', './fonts/readex-pro-latin-400-normal.woff2',
  './fonts/readex-pro-arabic-600-normal.woff2', './fonts/readex-pro-latin-600-normal.woff2',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('kashkool-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async cache =>
    (await cache.match(request.mode === 'navigate' ? './index.html' : request, { ignoreSearch: true })) ?? fetch(request)));
});
