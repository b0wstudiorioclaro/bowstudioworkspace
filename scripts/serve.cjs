'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'..', process.argv.includes('--dist') ? 'dist' : '.');
const port = Number(process.argv.find(value => /^\d+$/.test(value))) || 4173;
const types = { '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.otf':'font/otf','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8' };
const localEnv = path.resolve(__dirname, '..', '.env.local');
if (fs.existsSync(localEnv)) process.loadEnvFile(localEnv);
const localAdminPassword = process.env.BOW_LOCAL_ADMIN_PASSWORD;

async function localLogin(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  if (!localAdminPassword) return response.writeHead(503).end();
  if (request.headers['content-type'] !== 'application/json') return response.writeHead(415).end();

  let body = '';
  for await (const chunk of request) {
    body += chunk.toString('utf8');
    if (body.length > 4096) return response.writeHead(413).end();
  }
  const credentials = JSON.parse(body);
  const accepted = credentials?.username === 'admin' && credentials.password === localAdminPassword;
  response.writeHead(accepted ? 204 : 401).end();
}

http.createServer(async (request,response)=>{
  try {
    const name = decodeURIComponent(new URL(request.url,'http://127.0.0.1').pathname).replace(/^\/+/,'') || 'index.html';
    if (name === 'local-login' && request.method === 'POST') {
      await localLogin(request, response);
      return;
    }
    const file = path.resolve(root,name);
    const allowed = /^((?:index|termos|privacidade|cookies|briefing)\.html|pwa\.js|sw\.js|manifest\.json|firebase-config\.json|[^/]+\.png|(?:app|fonts|vendor)\/[^/]+|logos\/[^/]+\.svg)$/.test(name);
    if (!allowed || !file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      response.writeHead(404).end('Arquivo indisponível.');
      return;
    }
    response.writeHead(200, { 'Content-Type':types[path.extname(file)] || 'application/octet-stream', 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff' });
    fs.createReadStream(file).pipe(response);
  } catch (_) { response.writeHead(400).end('Requisição inválida.'); }
}).listen(port,'127.0.0.1',()=> process.stdout.write('Login B0W Studio em http://127.0.0.1:' + port + '/\n'));
