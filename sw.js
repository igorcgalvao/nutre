/* Nutre. Na medida certa! — service worker (app shell offline) */
const CACHE = 'nutre-shell-v7';
const ASSETS = [
  './',
  'index.html',
  'styles.css',
  'foods.js',
  'engine-core.js',
  'body.js',
  'app.js',
  'ops.js',
  'assistant.js',
  'intents.js',
  'sheets.js',
  'online.js',
  'actions.js',
  'manifest.webmanifest',
  'assets/art.svg',
  'assets/icons/icon-64.png',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/icon-maskable-512.png',
  'apple-touch-icon.png',
  'favicon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

// Resposta válida da própria origem (alguns proxies devolvem 502 offline em vez de falhar).
const isGood = res => !!(res && res.ok && res.type === 'basic');

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // IA na nuvem e outros domínios passam direto
  if (url.pathname.endsWith('/sw.js')) return;

  // Navegação: rede primeiro (para pegar atualizações), cache como reserva offline
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (isGood(res)) {
          const copy = res.clone();
          caches.open(CACHE).then(cache => cache.put('index.html', copy)).catch(() => {});
          return res;
        }
        const cached = await caches.match('index.html') || await caches.match('./');
        return cached || res;
      } catch (err) {
        const cached = await caches.match('index.html') || await caches.match('./');
        return cached || Response.error();
      }
    })());
    return;
  }

  // Arquivos do app: rede primeiro (mantém sempre atualizado) e cache como reserva offline
  event.respondWith((async () => {
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (isGood(res)) {
        const copy = res.clone();
        caches.open(CACHE).then(cache => cache.put(req, copy)).catch(() => {});
        return res;
      }
      return (await caches.match(req)) || res;
    } catch (err) {
      return (await caches.match(req)) || Response.error();
    }
  })());
});
