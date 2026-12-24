const CACHE = 'ppt-class-099c4c5a70';
const FILES = ["./","./app.css","./app.js","./fonts/arimo-latin-400-italic.woff2","./fonts/arimo-latin-400-normal.woff2","./fonts/arimo-latin-700-italic.woff2","./fonts/arimo-latin-700-normal.woff2","./fonts/caladea-latin-400-italic.woff2","./fonts/caladea-latin-400-normal.woff2","./fonts/caladea-latin-700-italic.woff2","./fonts/caladea-latin-700-normal.woff2","./fonts/carlito-latin-400-italic.woff2","./fonts/carlito-latin-400-normal.woff2","./fonts/carlito-latin-700-italic.woff2","./fonts/carlito-latin-700-normal.woff2","./fonts/manjari-latin-400-normal.woff2","./fonts/manjari-latin-700-normal.woff2","./fonts/manjari-malayalam-400-normal.woff2","./fonts/manjari-malayalam-700-normal.woff2","./fonts/tinos-latin-400-italic.woff2","./fonts/tinos-latin-400-normal.woff2","./fonts/tinos-latin-700-italic.woff2","./fonts/tinos-latin-700-normal.woff2","./icons/icon-192.png","./icons/icon-512.png","./icons/maskable-512.png","./manifest.webmanifest","./student-list-sample.xlsx"];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

// "Share" a PPT from WhatsApp, Files or Drive straight into the app.
function keep(file) {
  return new Promise((res, rej) => {
    const r = indexedDB.open('ppt-class', 1);
    r.onupgradeneeded = () => { for (const s of ['files', 'meta', 'ink', 'fonts']) r.result.createObjectStore(s); };
    r.onerror = () => rej(r.error);
    r.onsuccess = () => { const tx = r.result.transaction('files', 'readwrite'); tx.objectStore('files').put(file, '__shared'); tx.oncomplete = () => { r.result.close(); res(); }; tx.onerror = () => rej(tx.error); };
  });
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;
  if (e.request.method === 'POST' && u.pathname.endsWith('/share')) {
    e.respondWith((async () => {
      const f = (await e.request.formData()).get('ppt');
      if (f && f.size) await keep(f);
      return Response.redirect('./?shared=1', 303);
    })());
    return;
  }
  if (e.request.method !== 'GET') return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    return (await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })) || fetch(e.request);
  })());
});
