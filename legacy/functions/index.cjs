'use strict';

const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getDatabase } = require('firebase-admin/database');
const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret, defineString } = require('firebase-functions/params');
const logger = require('firebase-functions/logger');
const Anthropic = require('@anthropic-ai/sdk').default;
const { createAgentService, problem } = require('./agent-service.cjs');
const D = require('./domain.cjs');
const F = require('./briefing-forms.cjs');

const ROOT = 'bow_studio_v8';
const MODEL = 'claude-opus-5-5';
const apiKey = defineSecret('ANTHROPIC_API_KEY');
const origins = defineString('AGENTS_ORIGINS', { default: 'https://b0wstudiorioclaro.github.io' });
const model = defineString('AGENTS_MODEL', { default: MODEL });
initializeApp();
let client;

async function read(path) {
  return (await getDatabase().ref(`${ROOT}/${path}`).get()).val();
}

async function readLinked(collection, field, id, limit) {
  const table = getDatabase().ref(`${ROOT}/data/operations/${collection}`);
  const numeric = Number(id);
  const values = Number.isSafeInteger(numeric) && String(numeric) === String(id) ? [String(id),numeric] : [id];
  const results = await Promise.all(values.map(value => table.orderByChild(field).equalTo(value).limitToFirst(limit).get()));
  return results.flatMap(snapshot => D.list(snapshot.val())).slice(0,limit);
}

async function authenticate(token) {
  let identity;
  try { identity = await getAuth().verifyIdToken(token, true); }
  catch (_) { return null; }
  if (!/^[\w-]{1,128}$/.test(identity.uid)) return null;
  const member = await read(`members/${identity.uid}`);
  return { uid: identity.uid, role: member?.role };
}

async function take(uid, now) {
  const day = new Date(now).toISOString().slice(0, 10);
  const limit = getDatabase().ref(`${ROOT}/agentLimits/${uid}`);
  const result = await limit.transaction(previous => {
    const count = previous?.day === day ? Number(previous.count || 0) : 0;
    if (count >= 20 || now - (previous?.last || 0) < 3500) return undefined;
    return { day, count: count + 1, last: now };
  });
  return result.committed;
}

// Claude gera a resposta no formato JSON do esquema; o serviço valida o resultado antes de devolver ao workspace.
async function generate({ instructions, input, schema }) {
  client ||= new Anthropic({ apiKey: apiKey.value(), timeout: 100000, maxRetries: 1 });
  let response;
  try {
    response = await client.beta.messages.create({
      model: model.value(),
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: instructions,
      output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
      messages: [{ role: 'user', content: JSON.stringify(input) }]
    });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) throw problem(429, 'O agente está com muitas solicitações. Tente em alguns minutos.');
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      logger.error('agents_provider_auth', { status: error.status });
      throw problem(503, 'A chave do agente precisa ser configurada pelo administrador.');
    }
    logger.warn('agents_provider_error', { status: error?.status, name: error?.name });
    throw problem(502, 'A geração do rascunho está indisponível. Tente novamente.');
  }
  if (response.stop_reason === 'refusal') throw problem(422, 'O agente não pode ajudar com esse pedido. Reformule a mensagem.');
  const content = response.content.filter(block => block.type === 'text').map(block => block.text).join('');
  let result = null;
  if (response.stop_reason !== 'max_tokens') {
    try { result = JSON.parse(content); } catch (_) { result = null; }
  }
  return { result, usage: { inputTokens: response.usage?.input_tokens, outputTokens: response.usage?.output_tokens } };
}

const ask = createAgentService({ D, F, authenticate, read, readLinked, take, generate, report: usage => logger.info('agents_usage', usage) });

exports.bowAgents = onRequest({
  region: 'us-central1', timeoutSeconds: 120, memory: '256MiB', maxInstances: 3, secrets: [apiKey]
}, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.vary('Origin');
  const origin = req.get('Origin');
  if (origin) {
    if (!origins.value().split(',').map(value => value.trim()).includes(origin)) return res.status(403).json({ error: 'Origem indisponível.' });
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST para pedir um rascunho.' });
  if (!req.is('application/json')) return res.status(415).json({ error: 'Envie uma solicitação JSON.' });
  if ((req.rawBody?.length || 0) > 24000) return res.status(413).json({ error: 'O contexto enviado é muito longo.' });
  try {
    return res.json(await ask({ authorization: req.get('Authorization'), body: req.body }));
  } catch (error) {
    if (!error.status) logger.error('agents_internal_error', { name: error.name });
    return res.status(error.status || 502).json({ error: error.status ? error.message : 'Não foi possível consultar o agente. Tente novamente.' });
  }
});
