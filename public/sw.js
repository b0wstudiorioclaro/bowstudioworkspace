// A versão anterior do app instalava um service worker neste endereço e servia arquivos antigos do cache.
// Este arquivo o substitui: apaga os caches, remove o registro e recarrega as abas abertas com a versão atual.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) await caches.delete(key);
    await self.registration.unregister();
    for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url);
  })());
});
