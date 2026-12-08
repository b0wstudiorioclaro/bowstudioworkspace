'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const D = require('../app/domain.js');
const schedule = require('../app/schedule-parser.js');

test('classifica o ajuste bancário no caixa e preserva saldo, datas, IDs e pendências', () => {
  const data = D.blank();
  data.clients.push({ id: 1, name: 'Rendimento banco ajuste', status: 'Ativo' }, { id: 2, name: 'Cliente de teste' });
  data.incomes.push(
    { id: 3, clientId: 1, description: 'Juros creditados', value: 32.25, status: 'Recebido', due: '2026-11-30', paidAt: '2026-12-01', history: [{ text: 'Confirmado' }] },
    { id: 4, client: 'Rendimento banco ajuste', description: 'Crédito previsto', value: 12.75, status: 'Pendente', due: '2026-12-07' },
    { id: 5, clientId: 2, description: 'Projeto', value: 200, status: 'Recebido', due: '2026-11-30' }
  );
  data.cashEntries.push({ id: 6, clientId: 1, description: 'Outro rendimento', type: 'in', value: 8, date: '2026-12-02' });
  const before = D.financially(data);
  assert.equal(D.reclassifyBankYield(data, '2026-12-03T12:00:00Z'), true);
  assert.deepEqual(D.active(data.clients).map(client => client.id), [2]);
  assert.equal(D.find(data.clients, 1).name, 'Rendimento banco ajuste');
  const cash = D.find(data.cashEntries, 3);
  assert.equal(cash.category, D.BANK_YIELD);
  assert.equal(cash.date, '2026-12-01');
  assert.equal(cash.migratedFrom.paidAt, '2026-12-01');
  assert.deepEqual(cash.history, [{ text: 'Confirmado' }]);
  assert.equal(D.find(data.cashEntries, 6).clientId, undefined);
  assert.equal(D.find(data.incomes, 4).status, 'Pendente');
  assert.equal(D.find(data.incomes, 4).client, undefined);
  const after = D.financially(data);
  assert.equal(after.balance, before.balance);
  assert.equal(after.balanceAt('2026-11-30'), before.balanceAt('2026-11-30'));
  assert.equal(after.balanceAt('2026-12-01'), before.balanceAt('2026-12-01'));
  assert.equal(after.receivable, before.receivable);
  assert.equal(after.monthlyIncome, 200);
  assert.equal(D.reclassifyBankYield(data), false);
  assert.equal(data.cashEntries.length, 2);
});

test('mantém o cadastro quando há risco de lançamento duplicado ou vínculo operacional', () => {
  for (const extra of [
    { cashEntries: [{ id: 9, description: 'Juros', type: 'in', date: '2026-12-02', value: 20 }] },
    { projects: [{ id: 9, name: 'Projeto de teste', clientId: 1 }] }
  ]) {
    const data = { ...D.blank(), ...extra, clients: [{ id: 1, name: 'Rendimento banco ajuste' }],
      incomes: [{ id: 2, clientId: 1, description: 'Juros', value: 20, status: 'Recebido', paidAt: '2026-12-02' }] };
    const before = structuredClone(data);
    assert.equal(D.reclassifyBankYield(data), false);
    assert.deepEqual(data, before);
  }
});

test('anonimiza cadastros e mantém IDs, vínculos legados e lançamentos independentes', () => {
  const data = D.blank();
  data.clients.push({ id: 1, name: 'Cliente legado', email: 'pessoa@fixture.test', contractPdfData: 'exemplo' });
  data.projects.push({ id: 2, name: 'Projeto vinculado', clientId: 1 });
  data.services.push({ id: 3, title: 'Demanda vinculada', clientName: 'Cliente legado', archivedAt: '2026-11-10' });
  data.incomes.push({ id: 4, description: 'Honorário', client: 'Cliente legado', value: 200 });
  data.leads.push({ id: 5, company: 'Pessoa', contact: 'pessoa@fixture.test', notes: 'Texto privado', value: 20, clientId: 1, projectId: 2 });
  data.activity.push({ id: 'alteracao', target: 'client-open', targetId: 1, text: 'Criou Cliente legado' });
  assert.equal(D.subjectData(data, 'clients', 1).links.length, 4);
  D.anonymizeSubject(data, 'clients', 1);
  D.anonymizeSubject(data, 'leads', 5);
  assert.match(data.clients[0].name, /^Cliente anonimizado /);
  assert.equal(data.clients[0].email, undefined);
  assert.equal(data.clients[0].contractPdfData, undefined);
  assert.equal(data.services[0].clientId, 1);
  assert.equal(data.services[0].clientName, data.clients[0].name);
  assert.equal(data.services[0].archivedAt, '2026-11-10');
  assert.equal(data.incomes[0].value, 200);
  assert.equal(data.incomes[0].client, data.clients[0].name);
  assert.equal(data.leads[0].contact, undefined);
  assert.equal(data.leads[0].value, undefined);
  assert.equal(data.leads[0].projectId, 2);
  assert.equal(data.leads[0].clientId, 1);
  assert.equal(data.activity[0].text.includes('Cliente legado'), false);
  const snapshot = structuredClone(data);
  D.anonymizeSubject(data, 'clients', 1);
  assert.deepEqual(data, snapshot);
});

test('migra mapas do Firebase, contratos, arquivos e vínculos sem duplicar tarefas', () => {
  const legacy = {
    updatedAt:123987,
    clients:{61:{id:61,name:'Cliente Um',contractPdfData:'data:application/pdf;base64,cGRm',value:750,project:{
      name:'Website',groups:[{id:'g',title:'Design'}],files:[{id:'f',data:'data:application/pdf;base64,cGRm'}],
      team:[{id:'member',name:'Pessoa',partnerId:2}] } }},
    services:{62:{id:62,client:'Cliente Um',title:'Desenhar',status:'Agendado',projectGroupId:'g',assigneeId:'member'}},
    incomes:[{id:3,client:'Cliente Um',value:750}],partners:[{id:2,name:'Pessoa',pix:'teste'}], invoiceDefaults:{pixKey:'teste'}
  };
  const db = D.migrateLegacy(legacy);
  const again = D.migrateLegacy(db);
  assert.equal(db.projects[0].id,'legacy-61');
  assert.equal(db.projects[0].deliverables[0].id,'g');
  assert.equal(db.projects[0].files[0].data,legacy.clients[61].project.files[0].data);
  assert.equal(db.services[0].projectId,'legacy-61');
  assert.equal(db.services[0].deliverableId,'g');
  assert.deepEqual(D.getOwners(db.services[0]),['p-2']);
  assert.equal(db.incomes[0].clientId,61);
  assert.equal(again.projects.length,1);
  assert.equal(again.services.length,1);
  assert.equal(db.clients[0].contractPdfData,legacy.clients[61].contractPdfData);
  const encoded = D.encode(db);
  const operations = D.decode({operations:encoded.operations});
  assert.equal(operations.clients[0].contractPdfData,undefined);
  assert.equal(operations.clients[0].value,undefined);
  assert.equal(operations.partners.length,0);
  assert.equal(operations.team[0].pix,undefined);
  assert.equal(D.decode(encoded).clients[0].value,750);
});

test('escopos mantêm orçamento e valor estimado dentro do financeiro', () => {
  const data = D.blank();
  data.campaigns.push({id:'c',name:'Campanha',investment:0,budget:550,impressions:20});
  data.leads.push({id:'l',company:'Lead',value:1700,stage:'Novo lead'});
  const encoded = D.encode(data);
  assert.equal(encoded.operations.campaigns.r_c.investment,undefined);
  assert.equal(encoded.operations.leads.r_l.value,undefined);
  assert.equal(D.decode(encoded).campaigns[0].investment,0);
  assert.equal(D.decode(encoded).leads[0].value,1700);
});

test('saldo confirma contas apenas uma vez, incluindo pró-labore pago e entradas manuais', () => {
  const db = {
    incomes:[{value:1000,status:'Recebido',due:'2026-11-20',paidAt:'2026-12-03'},{value:650,status:'Pendente',due:'2026-12-15'}],
    expenses:[{value:100,status:'Pago',due:'2026-12-03'},{value:50,status:'Pago',due:'2026-12-05',category:'Pagamento Pró-labore'},{value:25,status:'Pendente',due:'2026-12-10'}],
    cashEntries:[{value:20,type:'in',date:'2026-11-01'},{value:30,type:'out',date:'2026-12-03'}],
    partners:[{value:50,status:'Pago'}], clients:[{value:650,status:'Ativo',clientCategory:'Serviço'},{value:300,status:'Ativo',clientCategory:'Projeto'}]
  };
  const f = D.financially(db,'2026-12-01','2026-12-31');
  assert.deepEqual([f.balance,f.projected,f.receivable,f.payable,f.proLaboreTotal],[840,1465,650,25,50]);
  assert.deepEqual([f.monthlyIncome,f.monthlyExpense,f.recurring],[1000,150,650]);
  assert.equal(f.balanceAt('2026-11-30'),20);
  assert.equal(f.movements.length,5);
  db.incomes[1].status = 'Recebido';
  assert.equal(D.financially(db).balance,1490);
  assert.equal(D.financially(db).projected,1465);
  db.expenses[1].archivedAt = '2026-12-30';
  assert.equal(D.financially(db).balance,1540);
});

test('progresso conta folhas e demandas vinculadas, preservando cancelamentos', () => {
  const project = {id:'1',deliverables:[{id:'a',tasks:[
    {status:'Concluído'},{status:'Pendente',subtasks:[{status:'Concluído'},{status:'Pendente'},{status:'Cancelado'}]},{status:'Cancelado'}
  ]}]};
  const items = [{projectId:'1',deliverableId:'a',status:'Concluído'},{projectId:'1',status:'Pendente'},{projectId:'2',deliverableId:'a',status:'Concluído'}];
  assert.deepEqual(D.projectProgress(project,items),{done:3,total:4,percent:75});
});

test('atraso por dia e hora é derivado e mantém status operacional', () => {
  const now = new Date(2026,11,1,11,30);
  const item = {date:'2026-12-01',time:'11:00',status:'Aguardando material'};
  assert.equal(D.overdue(item,now),true);
  assert.equal(D.status(item),'Aguardando material');
  assert.equal(D.overdue({...item,time:''},now),false);
  assert.equal(D.overdue({...item,status:'Concluído'},now),false);
  assert.equal(D.overdue({...item,status:'Cancelado'},now),false);
});

test('agenda usa as fontes e não duplica uma publicação no mesmo horário', () => {
  const db = {...D.blank(),services:[{id:1,title:'Publicação',date:'2026-12-01',time:'14:00',editorial:{scheduledAt:'2026-12-01T14:00'}}],
    incomes:[{id:2,due:'2026-12-01',description:'Vencimento',status:'Pendente'}]};
  assert.deepEqual(D.agenda(db,false).map(item=>item.type),['publication']);
  assert.deepEqual(D.agenda(db,true).map(item=>item.type),['income','publication']);
  assert.equal(db.services[0].editorial.publishedAt,undefined);
});

test('rebase une gravações independentes e detecta conflito na mesma propriedade', () => {
  const before = { records:{a:{title:'Um',status:'Pendente'},b:{title:'Dois'}} };
  const draft = { records:{a:{title:'Um',status:'Concluído'},b:{title:'Dois'}} };
  const remote = { records:{a:{title:'Renomeada',status:'Pendente'},b:{title:'Dois'},c:{title:'Três'}} };
  assert.deepEqual(D.rebase(before,draft,remote).records.a,{title:'Renomeada',status:'Concluído'});
  assert.equal(D.rebase(before,draft,remote).records.c.title,'Três');
  remote.records.a.status = 'Agendado';
  assert.throws(()=>D.rebase(before,draft,remote),/outro dispositivo/);
});

test('gravações simultâneas evitam duplicar clientes e projetos normalizados', () => {
  const first = { clients:{a:{id:'a',name:'Estúdio Linha'}}, projects:{a:{id:'a',name:'Site',clientId:'a'}} };
  assert.throws(()=>D.validateMergedOperations({ ...first, clients:{...first.clients,b:{id:'b',name:'Estudio linha'}} },first),/cliente com este nome/);
  assert.throws(()=>D.validateMergedOperations({ ...first, projects:{...first.projects,b:{id:'b',name:'site',clientId:'a'}} },first),/projeto deste cliente/);
  assert.doesNotThrow(()=>D.validateMergedOperations({ ...first, projects:{...first.projects,b:{id:'b',name:'site',clientId:'b'}} },first));
});

test('exclusões desvinculam projetos, demandas e lançamentos com IDs atuais e anteriores', () => {
  const db = { ...D.blank(),
    clients:[{id:1,name:'Estúdio',contractPdfData:'contrato'},{id:2,name:'Outro'}],
    projects:[{id:'p',clientId:'1'},{id:'outro',clientId:2}],
    services:[{id:10,client:'Estudio',projectId:'p',deliverableId:'e',projectGroupId:'e',assigneeId:'antigo'}],
    incomes:[{id:20,clientId:1,projectId:'p',value:400}],
    activity:[{id:'a',target:'client-open',targetId:1,text:'Criou Estúdio'}]
  };
  const initial = D.encode(db);
  D.removeRecord(db,'clients',1);
  assert.deepEqual(db.clients,[{id:2,name:'Outro'}]);
  assert.equal(db.projects[0].clientId,undefined);
  assert.equal(db.services[0].client,undefined);
  assert.equal(db.services[0].projectId,'p');
  assert.equal(db.incomes[0].clientId,undefined);
  assert.equal(db.activity[0].target,undefined);
  assert.equal(db.activity[0].text,'Criou Estúdio');
  assert.equal(D.encode(db).finance?.clientPrivate,undefined);
  const afterClient = D.encode(db);
  assert.ok(D.needsFullData(initial,afterClient));
  assert.doesNotThrow(()=>D.validateLinks(afterClient,initial));
  D.removeRecord(db,'projects','p');
  assert.deepEqual(db.projects,[{id:'outro',clientId:2}]);
  assert.deepEqual(db.services,[{id:10}]);
  assert.deepEqual(db.incomes,[{id:20,value:400}]);
  assert.doesNotThrow(()=>D.validateLinks(D.encode(db),afterClient));
});

test('exclusão de entregável libera a demanda e as aprovações para o projeto', () => {
  const db = { ...D.blank(),
    projects:[{id:'p',deliverables:[{id:'e'}],approvals:[{id:'a',deliverableId:'e'}]},{id:'outro',deliverables:[{id:'e'}]}],
    services:[{id:10,projectId:'p',deliverableId:'e',projectGroupId:'e'},{id:11,projectId:'outro',deliverableId:'e'}]
  };
  const before = D.encode(db);
  const project = db.projects[0];
  D.unlinkDeliverable(db,project,'e');
  project.deliverables = D.without(project.deliverables,'e');
  assert.deepEqual(db.services,[{id:10,projectId:'p'},{id:11,projectId:'outro',deliverableId:'e'}]);
  assert.deepEqual(project.approvals,[{id:'a'}]);
  assert.doesNotThrow(()=>D.validateLinks(D.encode(db),before));
});

test('validação protege vínculos adicionados em outra sessão durante a exclusão', () => {
  const db = { ...D.blank(),
    clients:[{id:'c',name:'Cliente'}],
    services:[{id:10,clientId:'legado',title:'Registro antigo'}]
  };
  const before = D.encode(db);
  db.incomes.push({id:1,clientId:'c',value:50});
  const remote = D.encode(db);
  assert.ok(D.needsFullData(before,remote));
  db.clients = [];
  const dangling = D.encode(db);
  assert.throws(()=>D.validateLinks(dangling,remote),/vínculo mudou/);
  db.incomes = [];
  assert.doesNotThrow(()=>D.validateLinks(D.encode(db),before));
  assert.equal(D.canRemove('services',false),true);
  assert.equal(D.canRemove('clients',false),false);
  assert.equal(D.canRemove('clients',true),true);
});

test('exclusão de sócio retira as atribuições atuais e legadas da equipe', () => {
  const db = { ...D.blank(),
    partners:[{id:1,name:'Sócio'}], team:[{id:'p-1'},{id:'outra'}],
    projects:[{id:'p',legacyTeam:[{id:'antigo',partnerId:1}],deliverables:[{id:'d',tasks:[{id:'t',ownerIds:['p-1','outra']}]}]}],
    services:[{id:10,projectId:'p',responsiblePartnerId:1,assigneeId:'antigo'}],
    expenses:[{id:20,partnerName:'Sócio',value:400}]
  };
  const original = D.encode(db);
  D.removeRecord(db,'partners','1');
  assert.deepEqual(db.team,[{id:'outra'}]);
  assert.deepEqual(db.projects[0].legacyTeam,[]);
  assert.deepEqual(db.projects[0].deliverables[0].tasks[0].ownerIds,['outra']);
  assert.deepEqual(db.services,[{id:10,projectId:'p'}]);
  assert.deepEqual(db.expenses,[{id:20,partnerName:'Sócio',value:400}]);
  const updated = D.encode(db);
  assert.doesNotThrow(()=>D.validateLinks(updated,original));
  assert.throws(()=>D.editable(db.partners,1),/não está mais disponível/);
  db.services.push({id:11,ownerIds:['p-1']});
  assert.throws(()=>D.validateLinks(D.encode(db),updated),/vínculo mudou/);
});

test('importador mantém horários e encaminha condições de expediente', () => {
  const client = { service:'Social Media' };
  const result = schedule.parse('**De 30/11 a 02/12/2026**\nSeg 30/11, ter 01/12 · 18h: Stories\n02/12 - Reels às 12h e às 18h\n02/12 · 16h: Stories se a loja estiver aberta',2025,client);
  assert.deepEqual(result.entries.map(({date,time})=>[date,time]),[
    ['2026-11-30','18:00'],['2026-12-01','18:00'],['2026-12-02','12:00'],['2026-12-02','18:00']
  ]);
  assert.equal(result.pending.length,1);
  assert.ok(schedule.parse('31/02 - Feed às 9h',2026,client).invalid.length);
});
