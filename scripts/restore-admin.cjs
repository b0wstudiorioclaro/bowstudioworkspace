'use strict';
const { createRequire } = require('node:module');
const path = require('node:path');
const { projectId, databaseURL } = require('../firebase-config.json');

async function main(target, email, name) {
  if (target !== projectId || !email?.includes('@')) {
    throw new Error(`Informe o projeto de firebase-config.json e o e-mail da conta. Uso: npm run admin:restore -- ${projectId} pessoa@empresa.com`);
  }
  if (!databaseURL) throw new Error('Informe o endereço do Realtime Database em firebase-config.json.');

  const fromFunctions = createRequire(path.resolve(__dirname, '../functions/package.json'));
  const { applicationDefault, initializeApp, deleteApp } = fromFunctions('firebase-admin/app');
  const { getAuth } = fromFunctions('firebase-admin/auth');
  const { getDatabase } = fromFunctions('firebase-admin/database');
  const app = initializeApp({ projectId, databaseURL, credential: applicationDefault() });

  try {
    const user = await getAuth(app).getUserByEmail(email);
    if (user.disabled || !user.emailVerified) throw new Error('Use uma conta ativa com e-mail confirmado no Firebase Authentication.');

    const member = getDatabase(app).ref(`bow_studio_v8/members/${user.uid}`);
    const fallback = (name?.trim() || user.displayName?.trim() || 'Administrador').slice(0, 160);
    await member.transaction(current => ({ name: fallback, ...current, role: 'admin' }));
    console.log('Acesso administrativo salvo. Entre no workspace com a conta informada.');
  } finally {
    await deleteApp(app);
  }
}

main(...process.argv.slice(2)).catch(error => {
  const messages = {
    'auth/user-not-found': 'Cadastre a conta no Firebase Authentication e confirme seu e-mail.',
    'app/invalid-credential': 'Configure uma credencial administrativa no ambiente para recuperar o acesso.'
  };
  console.error(messages[error.code] || (error.code ? `Falha na recuperação de acesso (${error.code}). Confira o projeto e as permissões da credencial.` : error.message));
  process.exitCode = 1;
});
