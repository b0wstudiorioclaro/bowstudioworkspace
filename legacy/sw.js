const CACHE_NAME = 'bow-studio-pwa-workspace-v9-01';
const APP_FILES = [
  './index.html', './termos.html', './privacidade.html', './cookies.html', './pwa.js', './manifest.json', './icon-five.png',
  './icone-app-192.png', './icone-app-512.png',
  './logos/logotipo%20b0w%20branca.svg', './logos/simbolo%20b0w%20branca.svg', './logos/simbolo-hero-bow.svg',
  './app/login-symbol.png', './app/grainient.mjs', './app/theme.css', './app/login.css', './app/documents.css', './app/domain.js', './app/store.js', './app/components.js',
  './app/schedule-parser.js', './app/documents.js', './app/workspace.js', './app/dashboard.js', './app/clients.js', './app/briefing-forms.js', './app/briefings.js',
  './app/projects.js', './app/demands.js', './app/finance.js', './app/calendar.js', './app/operations.js', './app/settings.js', './app/cookies.js', './app/agents.js', './app/styleguide.js', './app/init.js',
  './fonts/Satoshi-Regular.woff2', './fonts/Satoshi-Medium.woff2', './fonts/Satoshi-Bold.woff2',
  './fonts/ClashDisplay-Medium.woff2', './fonts/ClashDisplay-Semibold.woff2', './fonts/ClashDisplay-Bold.woff2'
];
const APP_URLS = new Set(APP_FILES.map(path => new URL(path, self.registration.scope).href));
const INDEX_URL = new URL('./index.html', self.registration.scope).href;
const PDF_URL = new URL('./vendor/html2pdf.bundle.min.js', self.registration.scope).href;
const LOGIN_SYMBOL_URL = new URL('./app/login-symbol.png', self.registration.scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_FILES);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('bow-studio-pwa-') && name !== CACHE_NAME).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  url.search = '';
  url.hash = '';
  const key = url.href === self.registration.scope ? INDEX_URL : url.href;
  // Cache only the application shell; leave cloud synchronization unchanged.
  if (!APP_URLS.has(key) && key !== PDF_URL) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (key.includes('/fonts/') || key === PDF_URL || key === LOGIN_SYMBOL_URL) {
      const saved = await cache.match(key);
      if (saved) return saved;
    }
    try {
      const response = await fetch(event.request);
      if (response.ok && response.type === 'basic') {
        try { await cache.put(key, response.clone()); } catch (_) { /* Storage may be full. */ }
      }
      return response;
    } catch (_) {
      return await cache.match(key) || new Response('BOW Studio indisponível. Conecte-se à internet e tente novamente.', {
        status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});




