// Testa as migrações e o RLS num PostgreSQL real em memória (PGlite), com stubs de auth e storage do Supabase.
// Uso: npm run test:db
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const db = new PGlite({ extensions: { pgcrypto } });
const results = [];
const check = async (name, fn) => {
  try { await fn(); results.push(['ok', name]); }
  catch (error) { results.push(['FALHOU', `${name}: ${error.message}`]); }
  finally { await db.exec('reset role'); }
};

// Stubs mínimos do que o Supabase oferece (auth, storage, papéis e publicação do realtime).
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth; create schema storage; create schema extensions;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique not null, raw_user_meta_data jsonb not null default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
  alter table storage.objects enable row level security;
  grant all on storage.objects, storage.buckets to anon, authenticated;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema auth, storage, extensions to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  create publication supabase_realtime;
`);
const dir = 'supabase/migrations';
for (const file of readdirSync(dir).filter(name => name.endsWith('.sql')).sort()) await db.exec(readFileSync(join(dir, file), 'utf8'));

// Simula requisições: anon ou authenticated com o UID no JWT.
const as = async (uid, sql, params = []) => {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid || '']);
  await db.exec(uid ? 'set role authenticated' : 'set role anon');
  try { return (await db.query(sql, params)).rows; } finally { await db.exec('reset role'); }
};
const signup = async (email, name = email.split('@')[0]) => (await db.query(`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [email, { full_name: name }])).rows[0].id;
const fails = async (promise, pattern) => { await assert.rejects(promise, pattern); };

const owner = await signup('bowstudiorioclaro@gmail.com', 'BØW Studio');
const orgA = (await as(owner, `select public.create_organization('BØW Studio') as id`))[0].id;

await check('cadastro sem convite é bloqueado depois da primeira organização', () => fails(signup('estranho@exemplo.com'), /convite/));

// Convites (somente owner) e cadastros convidados.
const [client] = await as(owner, `insert into public.clients (organization_id, name) values ($1, 'Clínica Norte') returning id`, [orgA]);
const [otherClient] = await as(owner, `insert into public.clients (organization_id, name) values ($1, 'Casa Vértice') returning id`, [orgA]);
await as(owner, `insert into public.invitations (organization_id, email, role) values ($1, 'colab@bow.test', 'collaborator'), ($1, 'gestor@bow.test', 'manager'), ($1, 'fin@bow.test', 'admin')`, [orgA]);
await as(owner, `insert into public.invitations (organization_id, email, role, client_id) values ($1, 'cliente@norte.test', 'client', $2)`, [orgA, client.id]);
await as(owner, `update public.invitations set can_view_finance = true where email = 'fin@bow.test'`);
const colab = await signup('colab@bow.test'), manager = await signup('gestor@bow.test'), finance = await signup('fin@bow.test'), clientUser = await signup('cliente@norte.test');
await check('convites viram filiações com o papel certo', async () => {
  const rows = (await db.query(`select u.email, m.role from public.organization_members m join auth.users u on u.id = m.user_id where m.organization_id = $1 order by u.email`, [orgA])).rows;
  assert.deepEqual(rows.map(r => `${r.email}:${r.role}`), ['bowstudiorioclaro@gmail.com:owner', 'cliente@norte.test:client', 'colab@bow.test:collaborator', 'fin@bow.test:admin', 'gestor@bow.test:manager']);
});

// Segunda organização para testar isolamento.
await db.query(`insert into public.invitations (organization_id, email, role) values ($1, 'dono-b@outra.test', 'collaborator')`, [orgA]);
const ownerB = await signup('dono-b@outra.test');
await as(ownerB, `delete from public.organization_members where user_id = auth.uid()`).catch(() => null);
await db.query(`delete from public.organization_members where user_id = $1`, [ownerB]);
const orgB = (await as(ownerB, `select public.create_organization('Outra Agência') as id`))[0].id;

// Dados de A.
const [colabTeam] = await db.query(`insert into public.team_members (organization_id, user_id, name) values ($1, $2, 'Colaborador') returning id`, [orgA, colab]).then(r => r.rows);
const [project] = await as(owner, `insert into public.projects (organization_id, client_id, name) values ($1, $2, 'Landing page Norte') returning id`, [orgA, client.id]);
const [mine] = await as(owner, `insert into public.tasks (organization_id, project_id, client_id, title, assigned_to) values ($1, $2, $3, 'Wireframe', $4) returning id`, [orgA, project.id, client.id, colabTeam.id]);
await as(owner, `insert into public.tasks (organization_id, client_id, title) values ($1, $2, 'Pauta Vértice')`, [orgA, otherClient.id]);
await as(owner, `insert into public.transactions (organization_id, client_id, description, type, amount, status, due_date) values ($1, $2, 'Landing page', 'income', 6500.50, 'pending', '2026-12-20')`, [orgA, client.id]);
const [approval] = await as(owner, `insert into public.approvals (organization_id, client_id, title, requested_by) values ($1, $2, 'Layout v1', $3) returning id`, [orgA, client.id, owner]);

await check('owner vê tudo da própria organização', async () => {
  assert.equal((await as(owner, `select count(*)::int n from public.tasks`))[0].n, 2);
  assert.equal((await as(owner, `select count(*)::int n from public.transactions`))[0].n, 1);
});
await check('outra organização não vê nem altera dados de A', async () => {
  for (const table of ['clients', 'projects', 'tasks', 'transactions', 'approvals', 'organization_members', 'audit_logs']) {
    assert.equal((await as(ownerB, `select count(*)::int n from public.${table} where organization_id = $1`, [orgA]))[0].n, 0, table);
  }
  await fails(as(ownerB, `insert into public.clients (organization_id, name) values ($1, 'Invasão')`, [orgA]), /row-level security/);
  assert.equal((await as(ownerB, `update public.clients set name = 'x' where organization_id = $1 returning id`, [orgA])).length, 0);
});
await check('funcionário vê todas as demandas (padrão) e não mexe em clientes nem no financeiro', async () => {
  const rows = await as(colab, `select title from public.tasks order by title`);
  assert.deepEqual(rows.map(r => r.title), ['Pauta Vértice', 'Wireframe']);
  assert.equal((await as(colab, `update public.tasks set title = 'Wireframe v2' where id = $1 returning title`, [mine.id]))[0].title, 'Wireframe v2');
  await as(colab, `update public.tasks set title = 'Wireframe' where id = $1`, [mine.id]);
  await fails(as(colab, `insert into public.clients (organization_id, name) values ($1, 'Novo')`, [orgA]), /row-level security/);
  assert.equal((await as(colab, `select count(*)::int n from public.transactions`))[0].n, 0);
});
await check('gestor sem permissão financeira não vê finanças; admin com permissão vê', async () => {
  assert.equal((await as(manager, `select count(*)::int n from public.transactions`))[0].n, 0);
  assert.equal((await as(manager, `select count(*)::int n from public.tasks`))[0].n, 2);
  assert.equal((await as(finance, `select count(*)::int n from public.transactions`))[0].n, 1);
  await fails(as(manager, `insert into public.transactions (organization_id, description, type, amount) values ($1, 'x', 'expense', 10)`, [orgA]), /row-level security/);
});
await check('cliente vê só o próprio cliente, projeto e demandas, e decide a aprovação', async () => {
  assert.deepEqual((await as(clientUser, `select name from public.clients`)).map(r => r.name), ['Clínica Norte']);
  assert.deepEqual((await as(clientUser, `select title from public.tasks`)).map(r => r.title), ['Wireframe']);
  assert.equal((await as(clientUser, `select count(*)::int n from public.transactions`))[0].n, 0);
  await fails(as(clientUser, `update public.approvals set title = 'Mudado' where id = $1`, [approval.id]), /aprovar ou pedir ajustes/);
  const [decided] = await as(clientUser, `update public.approvals set status = 'approved' where id = $1 returning decided_by`, [approval.id]);
  assert.equal(decided.decided_by, clientUser);
  assert.equal((await as(owner, `select count(*)::int n from public.notifications where title = 'Material aprovado'`))[0].n, 1);
});
await check('briefing público: lê pelo token, responde uma vez e avisa a equipe', async () => {
  const [briefing] = await as(owner, `insert into public.briefings (organization_id, client_id, client_name, title, types, expires_at) values ($1, $2, 'Clínica Norte', 'Landing page · Clínica Norte', '{landing}', current_date + 7) returning id, token`, [orgA, client.id]);
  assert.match(briefing.token, /^[A-Za-z0-9_-]{20,40}$/);
  const [info] = await as(null, `select public.get_public_briefing($1) as data`, [briefing.token]);
  assert.equal(info.data.state, 'open');
  assert.equal((await as(null, `select count(*)::int n from public.briefings`).catch(() => [{ n: 0 }]))[0].n, 0);
  await as(null, `select public.submit_briefing_response($1, $2::jsonb, 'Paula', 'paula@norte.test')`, [briefing.token, { company: { company: 'Clínica Norte' } }]);
  await fails(as(null, `select public.submit_briefing_response($1, '{}'::jsonb)`, [briefing.token]), /já foi respondido/);
  assert.equal((await as(owner, `select count(*)::int n from public.notifications where title = 'Briefing respondido'`))[0].n, 1);
  assert.equal((await as(ownerB, `select count(*)::int n from public.briefing_responses`))[0].n, 0);
  await as(owner, `update public.briefings set closed_at = now() where id = $1`, [briefing.id]);
  await as(owner, `delete from public.briefing_responses where briefing_id = $1`, [briefing.id]);
  await fails(as(null, `select public.submit_briefing_response($1, '{}'::jsonb)`, [briefing.token]), /não aceita mais/);
});
await check('anônimo não lê nenhuma tabela', async () => {
  for (const table of ['clients', 'tasks', 'transactions', 'profiles', 'organizations']) {
    const rows = await as(null, `select count(*)::int n from public.${table}`).catch(() => [{ n: 0 }]);
    assert.equal(rows[0].n, 0, table);
  }
});
await check('a organização mantém um owner e o owner não se rebaixa', async () => {
  await fails(db.query(`delete from public.organization_members where user_id = $1 and organization_id = $2`, [owner, orgA]), /pelo menos um owner/);
  assert.equal((await as(owner, `update public.organization_members set role = 'admin' where user_id = auth.uid() returning id`)).length, 0);
});
await check('auditoria registra quem alterou', async () => {
  const rows = await as(owner, `select action, entity_type from public.audit_logs where entity_type = 'clients' and organization_id = $1`, [orgA]);
  assert.ok(rows.length >= 2);
  assert.equal((await as(colab, `select count(*)::int n from public.audit_logs`))[0].n, 0);
});
await check('storage: arquivos só da própria organização', async () => {
  await as(owner, `insert into storage.objects (bucket_id, name) values ('org-files', $1)`, [`${orgA}/contratos/norte.pdf`]);
  await fails(as(ownerB, `insert into storage.objects (bucket_id, name) values ('org-files', $1)`, [`${orgA}/invasao.pdf`]), /row-level security/);
  assert.equal((await as(ownerB, `select count(*)::int n from storage.objects`))[0].n, 0);
  assert.equal((await as(clientUser, `select count(*)::int n from storage.objects`))[0].n, 1);
});

// Sócios e acesso por área -------------------------------------------------------------
await as(owner, `insert into public.invitations (organization_id, email, role) values ($1, 'socio2@bow.test', 'owner')`, [orgA]);
await as(owner, `insert into public.invitations (organization_id, email, role, access) values ($1, 'restrito@bow.test', 'collaborator', '{"demandas":"view","crm":"view"}')`, [orgA]);
const partner = await signup('socio2@bow.test'), limited = await signup('restrito@bow.test');
const [limitedTeam] = (await db.query(`select id from public.team_members where user_id = $1`, [limited])).rows;
const [assigned] = await as(owner, `insert into public.tasks (organization_id, title, assigned_to) values ($1, 'Arte do post', $2) returning id`, [orgA, limitedTeam.id]);
await check('existentes mantêm acesso equivalente ao papel e convidados recebem o mapa do convite', async () => {
  const rows = (await db.query(`select u.email, m.access from public.organization_members m join auth.users u on u.id = m.user_id where m.organization_id = $1`, [orgA])).rows;
  const by = Object.fromEntries(rows.map(r => [r.email, r.access]));
  assert.equal(by['fin@bow.test'].financeiro, 'edit');
  assert.equal(by['gestor@bow.test'].financeiro, 'none');
  assert.equal(by['restrito@bow.test'].demandas, 'view');
  assert.ok(limitedTeam, 'convite cria o cadastro da pessoa na equipe');
});
await check('segundo sócio entra por convite com acesso total e gerencia acessos', async () => {
  assert.equal((await db.query(`select role from public.organization_members where user_id = $1`, [partner])).rows[0].role, 'owner');
  assert.equal((await as(partner, `select count(*)::int n from public.transactions`))[0].n, 1);
  const [updated] = await as(partner, `update public.organization_members set access = access || '{"financeiro":"view"}' where user_id = $1 returning access`, [manager]);
  assert.equal(updated.access.financeiro, 'view');
  assert.equal((await as(manager, `select count(*)::int n from public.transactions`))[0].n, 1);
  await fails(as(manager, `insert into public.transactions (organization_id, description, type, amount) values ($1, 'x', 'expense', 10)`, [orgA]), /row-level security/);
});
await check('funcionário não altera o próprio acesso nem convida', async () => {
  assert.equal((await as(limited, `update public.organization_members set access = '{"financeiro":"edit"}' where user_id = auth.uid() returning id`)).length, 0);
  await fails(as(limited, `insert into public.invitations (organization_id, email, role) values ($1, 'x@bow.test', 'owner')`, [orgA]), /row-level security/);
});
await check('acesso "ver" lê sem editar; atribuída a ele só muda o andamento', async () => {
  assert.equal((await as(limited, `select count(*)::int n from public.tasks`))[0].n, 3);
  assert.equal((await as(limited, `update public.tasks set title = 'x' where id = $1 returning id`, [mine.id])).length, 0);
  assert.equal((await as(limited, `update public.tasks set status = 'em_andamento' where id = $1 returning status`, [assigned.id]))[0].status, 'em_andamento');
  await fails(as(limited, `update public.tasks set title = 'Outra' where id = $1`, [assigned.id]), /apenas status/);
  await fails(as(limited, `insert into public.tasks (organization_id, title) values ($1, 'Nova')`, [orgA]), /row-level security/);
  assert.equal((await as(limited, `select count(*)::int n from public.leads`))[0].n, 0 + (await db.query(`select count(*)::int n from public.leads where organization_id = $1`, [orgA])).rows[0].n);
  await fails(as(limited, `insert into public.leads (organization_id, company) values ($1, 'Lead')`, [orgA]), /row-level security/);
  assert.equal((await as(limited, `select count(*)::int n from public.events`))[0].n, 0);
});
await check('sem a área, some a demanda não atribuída', async () => {
  await as(owner, `update public.organization_members set access = '{}' where user_id = $1`, [limited]);
  assert.deepEqual((await as(limited, `select title from public.tasks`)).map(r => r.title), ['Arte do post']);
});

await check('arquivos do cliente: a equipe lê, só quem edita Clientes grava e cliente não vê', async () => {
  const [file] = await as(owner, `insert into public.client_files (organization_id, client_id, name, url) values ($1, $2, 'Pasta do Drive', 'https://drive.google.com/x') returning id`, [orgA, client.id]);
  assert.ok(file.id);
  assert.equal((await as(colab, `select count(*)::int n from public.client_files`))[0].n, 1);
  await fails(as(colab, `insert into public.client_files (organization_id, client_id, name, url) values ($1, $2, 'Outra', 'https://x.test')`, [orgA, client.id]), /row-level security/);
  assert.equal((await as(clientUser, `select count(*)::int n from public.client_files`))[0].n, 0);
  await fails(as(owner, `insert into public.client_files (organization_id, client_id, name, url) values ($1, $2, 'Sem http', 'javascript:alert(1)')`, [orgA, client.id]), /check/);
  await fails(as(owner, `insert into public.client_files (organization_id, client_id, name, kind) values ($1, $2, 'Vazio', 'file')`, [orgA, client.id]), /client_files_target/);
});

await check('mapas e tópicos respeitam organização, projeto, área e vínculo único com demanda', async () => {
  const [map] = await as(colab, "insert into mind_maps(organization_id, title, project_id) values ($1, 'Escopo', $2) returning id", [orgA, project.id]);
  const [root] = await as(colab, 'select * from mind_nodes where map_id = $1', [map.id]);
  assert.equal(root.title, 'Escopo');
  for (const who of [ownerB, clientUser, limited, null]) {
    assert.equal((await as(who, 'select * from mind_nodes').catch(() => [])).length, 0);
    assert.equal((await as(who, 'select * from mind_maps').catch(() => [])).length, 0);
  }
  await fails(as(ownerB, "insert into mind_maps(organization_id,title,project_id) values ($1,'Invasão',$2)", [orgB, project.id]), /Projeto indisponível/);
  const [node] = await as(colab, "insert into mind_nodes(organization_id,map_id,parent_id,title) values ($1,$2,$3,'Site') returning id", [orgA, map.id, root.id]);
  await as(colab, "update mind_nodes set color='blue',note='Início' where id=$1", [node.id]);
  await fails(as(colab, 'update mind_nodes set parent_id = null where id=$1', [node.id]), /permission/);
  await as(colab, 'update mind_nodes set offset_x=-120,offset_y=48 where id=$1', [node.id]);
  assert.deepEqual((await as(owner, 'select offset_x, offset_y from mind_nodes where id=$1', [node.id]))[0], { offset_x: -120, offset_y: 48 });
  await fails(as(colab, 'update mind_nodes set offset_y=null where id=$1', [node.id]), /mind_node_offset/);
  await fails(as(colab, 'update mind_nodes set offset_x=200000 where id=$1', [node.id]), /check/);
  await as(ownerB, 'update mind_nodes set offset_x=0,offset_y=0 where id=$1', [node.id]);
  assert.equal((await as(owner, 'select offset_x from mind_nodes where id=$1', [node.id]))[0].offset_x, -120);
  await as(colab, "insert into mind_nodes(organization_id,map_id,parent_id,title,offset_x,offset_y) values ($1,$2,$3,'Livre',10,20)", [orgA, map.id, root.id]);
  await fails(as(ownerB, "insert into tasks(organization_id,title,mind_node_id) values ($1,'Tarefa',$2)", [orgB, node.id]), /indisponível/);
  const [task] = await as(colab, "insert into tasks(organization_id,title,mind_node_id) values ($1,'Site',$2) returning id", [orgA, node.id]);
  await fails(as(colab, "insert into tasks(organization_id,title,mind_node_id) values ($1,'Cópia',$2)", [orgA, node.id]), /unique/);
  assert.equal((await as(colab, 'delete from mind_nodes where id=$1 returning id', [root.id])).length, 0);
  await as(colab, 'delete from mind_maps where id=$1', [map.id]);
  assert.equal((await as(owner, 'select * from mind_nodes where map_id=$1', [map.id])).length, 0);
  assert.equal((await as(owner, 'select mind_node_id from tasks where id=$1', [task.id]))[0].mind_node_id, null);
});

await check('contrato restrito ao Financeiro, link revogável, versão imutável e aceite único', async () => {
  const create = (org, who) => as(who, "insert into contracts(organization_id,client_id,title,client_name,company_name,contract_value,body) values ($1,$2,'Site','Norte','Estúdio',4800,'Escopo') returning *", [org, client.id]);
  const [doc] = await create(orgA, finance);
  const act = async (command, who = finance) => (await as(who, 'select manage_contract(id, $1, updated_at) token from contracts where id=$2', [command, doc.id]))[0].token;
  for (const who of [colab, ownerB, clientUser, null]) {
    assert.equal((await as(who, 'select * from contracts').catch(() => [])).length, 0);
    await fails(as(who, "select manage_contract($1,'send',$2)", [doc.id, doc.updated_at]), /indisponível|permission/);
  }
  await fails(create(orgB, ownerB), /Cliente indisponível/);
  assert.equal((await as(manager, 'select * from contracts')).length, 1);
  await fails(act('send', manager), /indisponível/);
  await fails(as(owner, "update contracts set contract_status='assinado'"), /permission/);
  const first = await act('send');
  assert.equal(await act('send'), first);
  assert.equal((await as(owner, "update contracts set body='alterado' returning id")).length, 0);
  await act('revoke');
  const read = async key => (await as(null, 'select get_public_contract($1) doc', [key]))[0].doc;
  assert.equal(await read(first), null);
  const token = await act('send');
  assert.notEqual(token, first);
  const info = await read(token);
  assert.equal(info.body, 'Escopo');
  for (const key of ['history','client_id','organization_id','signer_email','link_until']) assert.ok(!(key in info));
  const sign = (key, accepted) => as(null, "select sign_contract($1,'Clara Norte','clara@norte.test',$2)", [key, accepted]);
  await fails(sign(first, true), /indisponível/);
  await fails(sign(token, false), /aceite/);
  await sign(token, true);
  await fails(sign(token, true), /indisponível/);
  assert.equal(await read(token), null);
  const [signed] = await as(owner, 'select * from contracts where id=$1', [doc.id]);
  assert.equal(signed.signer_name, 'Clara Norte');
  assert.equal(signed.contract_status, 'assinado');
  assert.deepEqual(signed.history.map(item => item.kind), ['send','revoke','send','view','sign']);
  assert.equal((await as(owner, "update contracts set client_name='Outra' returning id")).length, 0);
  await act('close');
  await fails(act('send'), /indisponível/);
  const [second] = await create(orgA, owner);
  await as(owner, "select manage_contract(id,'send',updated_at) from contracts where id=$1", [second.id]);
  await db.query("update contracts set link_until=now()-interval '1 day' where id=$1", [second.id]);
  const expired = (await db.query('select token from app.contract_links where contract_id=$1', [second.id])).rows[0].token;
  assert.equal(await read(expired), null);
  await fails(sign(expired, true), /indisponível/);
});

await check('arquivo original e assinatura externa preservados após desvincular o cliente', async () => {
  const [account] = await as(owner, "insert into clients(organization_id,name) values ($1,'Cliente temporário') returning id", [orgA]);
  const [item] = await as(owner, `insert into contracts(organization_id,client_id,title,company_name,client_name,contract_value,attachment_name,attachment_data)
    values ($1,$2,'Identidade','Estúdio','Cliente temporário',3000,'original.pdf','JVBERi0xLjQ=') returning id, updated_at`, [orgA, account.id]);
  await fails(as(owner, "select manage_contract(id, 'register', updated_at, current_date + 1) from contracts where id = $1", [item.id]), /data válida/);
  await as(owner, "select manage_contract(id, 'register', updated_at, current_date - 1) from contracts where id = $1", [item.id]);
  await as(owner, 'delete from clients where id=$1', [account.id]);
  const [copy] = await as(finance, 'select * from contracts where id=$1', [item.id]);
  assert.equal(copy.client_id, null);
  assert.equal(copy.client_name, 'Cliente temporário');
  assert.equal(copy.contract_status, 'assinado');
  assert.equal(copy.attachment_data, 'JVBERi0xLjQ=');
  assert.equal(copy.signer_email, null);
});

for (const [status, name] of results) console.log(`${status === 'ok' ? '✔' : '✖'} ${name}`);
const failed = results.filter(([status]) => status !== 'ok').length;
console.log(`\n${results.length - failed}/${results.length} verificações passaram.`);
process.exitCode = failed ? 1 : 0;
