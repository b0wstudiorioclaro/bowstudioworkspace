// Service worker do aplicativo instalado: não guarda nada em cache (o site sempre vem atualizado).
// Só existe para o navegador oferecer "Instalar" e para mostrar um aviso quando não há internet.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(fetch(event.request).catch(() => new Response(
    '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BØW Studio</title>' +
    '<body style="margin:0;display:grid;place-content:center;min-height:100vh;background:#060607;color:#f5f5f5;font:16px system-ui;text-align:center;padding:24px">' +
    '<p><strong>Sem conexão com a internet.</strong></p><p style="color:#b9b6b8">Confira a conexão e abra o workspace de novo.</p></body></html>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
