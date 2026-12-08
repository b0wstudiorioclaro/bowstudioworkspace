'use strict';
const { mkdirSync, cpSync, readFileSync, readdirSync, existsSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const pathTo = (...parts) => path.resolve(__dirname,'..',...parts);
const html = readFileSync(pathTo('index.html'),'utf8') + readFileSync(pathTo('briefing.html'),'utf8');
const worker = readFileSync(pathTo('sw.js'),'utf8');
const scripts = ['pwa.js','sw.js','functions/index.cjs','functions/agent-service.cjs','scripts/stage-functions.cjs','scripts/restore-admin.cjs',...readdirSync(pathTo('app')).filter(file=>/\.m?js$/.test(file)).map(file=>'app/' + file)];
for (const script of scripts) execFileSync(process.execPath,['--check',pathTo(script)],{stdio:'inherit'});
for (const match of (html + worker).matchAll(/(?:src="|href="|['"])\.\/([^"'?]+?\.(?:m?js|css|png|svg|otf|woff2|html|json))['"]/g)) {
  const asset = decodeURIComponent(match[1]);
  if (!existsSync(pathTo(asset))) throw new Error('Arquivo referenciado ausente: ' + asset);
}
for (const file of ['manifest.json','database.rules.json','firebase-config.json']) JSON.parse(readFileSync(pathTo(file),'utf8'));
const assets = ['index.html','briefing.html','termos.html','privacidade.html','cookies.html','app','fonts','logos','vendor','icon-five.png','icone-app-192.png','icone-app-512.png','icone-app.png','manifest.json','pwa.js','sw.js','firebase-config.json'];
mkdirSync(pathTo('dist'),{recursive:true});
for (const asset of assets) cpSync(pathTo(asset),pathTo('dist',asset),{recursive:true});
console.log('Build estático validado em dist/');
