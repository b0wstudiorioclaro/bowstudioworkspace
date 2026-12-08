'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { ref, get, set, update, serverTimestamp } = require('firebase/database');

async function main() {
  const environment = await initializeTestEnvironment({
    projectId:'demo-bowstudio',
    database:{host:'127.0.0.1',port:Number(process.env.BOW_EMULATOR_PORT || 5900),
      rules:fs.readFileSync(path.join(__dirname,'..','database.rules.json'),'utf8')}
  });
  const root = 'bow_studio_v8';
  try {
    await environment.withSecurityRulesDisabled(async context=>{
      const database = context.database();
      await set(ref(database),{
        bow_studio_v7:{clients:[{id:1,name:'Referência',value:900}]},
        [root]:{
          members:{admin:{name:'Admin Teste',role:'admin'},finance:{name:'Financeiro Teste',role:'finance'},operator:{name:'Operador Teste',role:'operations'}},
          data:{operations:{revision:'original',clients:{r_1:{id:1,name:'Referência'}}},finance:{revision:'original',clientPrivate:{r_1:{id:1,value:900}}}}
        }
      });
    });
    const guest = environment.unauthenticatedContext().database();
    const outside = environment.authenticatedContext('outside').database();
    const operator = environment.authenticatedContext('operator').database();
    const finance = environment.authenticatedContext('finance').database();
    const admin = environment.authenticatedContext('admin').database();
    const getAt = (db, route) => get(ref(db,route));
    await assertFails(getAt(guest,root + '/data/operations'));
    await assertFails(getAt(guest,'bow_studio_v7'));
    await assertFails(getAt(outside,root + '/data/operations'));
    await assertSucceeds(getAt(operator,root + '/members/operator'));
    await assertFails(getAt(operator,root + '/members'));
    await assertSucceeds(getAt(operator,root + '/data/operations'));
    await assertFails(getAt(operator,root + '/data'));
    await assertFails(getAt(operator,root + '/data/finance'));
    await assertFails(set(ref(operator,root + '/data/finance/revision'),'forbidden'));
    await assertFails(set(ref(operator,root + '/members/operator/role'),'admin'));
    await assertFails(getAt(operator,'bow_studio_v7'));
    await assertSucceeds(update(ref(operator,root + '/data/operations'),{revision:'second','clients/r_1/name':'Operação'}));
    await assertFails(set(ref(operator,root + '/data/operations/clients/r_1/value'),1200));
    await assertFails(set(ref(operator,root + '/data/operations/clients/r_1/contractPdfData'),'private'));
    await assertSucceeds(getAt(finance,root + '/data'));
    await assertSucceeds(set(ref(finance,root + '/data/finance/clientPrivate/r_1/value'),1100));
    await assertFails(getAt(finance,'bow_studio_v7'));
    await assertSucceeds(getAt(admin,'bow_studio_v7'));
    await assertFails(set(ref(admin,'bow_studio_v7'),{}));
    await assertFails(set(ref(admin,root + '/members/admin/role'),'operations'));
    await assertSucceeds(set(ref(admin,root + '/members/operator'),{name:'Financeiro',role:'finance'}));
    await assertSucceeds(getAt(operator,root + '/data/finance'));

    const email = 'nova@fixture.test';
    const applicant = environment.authenticatedContext('applicant',{email,email_verified:true}).database();
    const unverified = environment.authenticatedContext('unverified',{email,email_verified:false}).database();
    const acceptance = {terms:'2026-12-02',privacy:'2026-12-02',acceptedAt:serverTimestamp()};
    const request = {name:'Nova pessoa',email,requestedAt:serverTimestamp(),acceptance};
    const requests = root + '/accessRequests';
    const ownRequest = requests + '/applicant';
    await assertFails(getAt(applicant,root + '/data/operations'));
    await assertFails(set(ref(applicant,root + '/members/applicant'),{name:request.name,role:'admin'}));
    await assertFails(set(ref(unverified,requests + '/unverified'),request));
    await assertFails(set(ref(applicant,requests + '/someone-else'),request));
    await assertFails(set(ref(applicant,ownRequest),{...request,email:'outra@fixture.test'}));
    await assertFails(set(ref(applicant,ownRequest),{...request,role:'admin'}));
    await assertFails(set(ref(applicant,ownRequest),{...request,requestedAt:42}));
    await assertFails(set(ref(applicant,ownRequest),{...request,acceptance:null}));
    await assertFails(set(ref(applicant,ownRequest),{...request,acceptance:{...acceptance,privacy:'versão anterior'}}));
    await assertFails(set(ref(applicant,ownRequest),{...request,acceptance:{...acceptance,acceptedAt:42}}));
    await assertSucceeds(set(ref(applicant,ownRequest),request));
    await assertSucceeds(getAt(applicant,ownRequest));
    await assertFails(getAt(applicant,requests));
    await assertFails(getAt(finance,ownRequest));
    await assertFails(set(ref(applicant,ownRequest),request));
    await assertSucceeds(getAt(admin,requests));
    await assertSucceeds(set(ref(admin,root + '/members/applicant'),{name:request.name,role:'operations'}));
    await assertSucceeds(getAt(applicant,root + '/data/operations'));
    await assertFails(getAt(applicant,root + '/data/finance'));
    const legal = root + '/legalAcceptances/applicant/2026-12-02';
    await assertFails(set(ref(unverified, legal), acceptance));
    await assertFails(set(ref(applicant, legal.replace('12-02','11-19')), acceptance));
    await assertFails(set(ref(applicant, legal), {...acceptance, acceptedAt: 0}));
    await assertSucceeds(set(ref(applicant, legal), acceptance));
    await assertFails(set(ref(applicant, legal), acceptance));
    await assertSucceeds(getAt(admin, legal));
    await assertFails(getAt(finance, legal));
    const deletion = {type:'delete-account',name:request.name,email,requestedAt:serverTimestamp()};
    const deletionPath = root + '/privacyRequests/applicant';
    await assertFails(set(ref(unverified, deletionPath), deletion));
    await assertFails(set(ref(applicant, deletionPath), {...deletion, name:'Outra pessoa'}));
    await assertSucceeds(set(ref(applicant, deletionPath), deletion));
    await assertFails(set(ref(applicant, deletionPath), null));
    await assertSucceeds(getAt(applicant, deletionPath));
    await assertSucceeds(getAt(admin, root + '/privacyRequests'));
    await assertFails(getAt(finance, deletionPath));
    await assertFails(getAt(admin, root + '/agentLimits/applicant'));
    await assertFails(set(ref(applicant, root + '/agentLimits/applicant'),{count:0}));

    // Conta principal do estúdio: só o e-mail confirmado cria o próprio perfil de administrador.
    const ownerEmail = 'bowstudiorioclaro@gmail.com';
    const owner = environment.authenticatedContext('owner',{email:ownerEmail,email_verified:true}).database();
    const ownerCase = environment.authenticatedContext('ownercase',{email:'BowStudioRioClaro@Gmail.com',email_verified:true}).database();
    const ownerUnverified = environment.authenticatedContext('ownerpending',{email:ownerEmail,email_verified:false}).database();
    const impostor = environment.authenticatedContext('impostor',{email:'bowstudiorioclaro@gmail.com.fixture.test',email_verified:true}).database();
    await assertFails(set(ref(ownerUnverified, root + '/members/ownerpending'),{name:'Pendente',role:'admin'}));
    await assertFails(set(ref(impostor, root + '/members/impostor'),{name:'Impostor',role:'admin'}));
    await assertFails(set(ref(owner, root + '/members/someone'),{name:'Outra conta',role:'admin'}));
    await assertFails(set(ref(owner, root + '/members/owner'),{name:'B0W Studio',role:'finance'}));
    await assertSucceeds(set(ref(owner, root + '/members/owner'),{name:'B0W Studio',role:'admin'}));
    await assertSucceeds(set(ref(ownerCase, root + '/members/ownercase'),{name:'B0W Studio',role:'admin'}));
    await assertSucceeds(getAt(owner, root + '/data'));
    await assertSucceeds(getAt(owner, root + '/members'));

    // Briefings: link público pelo token e resposta gravada uma vez, enquanto o link estiver aberto.
    const token = 'Tk_abcdefghijklmnopqrstuv';
    const linkPath = root + '/briefingLinks/' + token;
    const responsePath = root + '/briefingResponses/' + token;
    const link = {title:'Briefing LP',clientName:'Clínica',types:'landing,social',status:'open',createdAt:'2026-12-07T00:00:00Z',expiresAt:'2099-12-31',expiresAtMs:4102444800000};
    await assertFails(set(ref(guest, linkPath), link));
    await assertFails(set(ref(outside, linkPath), link));
    await assertFails(set(ref(applicant, linkPath), {...link, types:'landing,outro'}));
    await assertFails(set(ref(applicant, linkPath), {...link, extra:'x'}));
    await assertFails(set(ref(applicant, root + '/briefingLinks/curto'), link));
    await assertSucceeds(set(ref(applicant, linkPath), link));
    await assertSucceeds(getAt(guest, linkPath));
    await assertFails(getAt(guest, root + '/briefingLinks'));
    const answer = {answers:{company:{company:'Clínica Norte'},landing:{goal:'Captar contatos (leads)'}},respondent:{name:'Paula',email:'paula@fixture.test'},submittedAt:serverTimestamp()};
    await assertFails(set(ref(guest, responsePath), {...answer, submittedAt:1}));
    await assertFails(set(ref(guest, responsePath), {...answer, extra:'x'}));
    await assertFails(set(ref(guest, responsePath), {...answer, answers:{admin:{x:'y'}}}));
    await assertFails(set(ref(guest, responsePath), {...answer, answers:{company:{company:'x'.repeat(4001)}}}));
    await assertFails(set(ref(guest, responsePath), {...answer, answers:{company:{'bad-key':'x'}}}));
    await assertFails(set(ref(guest, root + '/briefingResponses/Zz_abcdefghijklmnopqrstuv'), answer));
    await assertSucceeds(set(ref(guest, responsePath), answer));
    await assertFails(set(ref(guest, responsePath), answer));
    await assertFails(set(ref(guest, responsePath), null));
    await assertFails(getAt(guest, responsePath));
    await assertFails(getAt(outside, root + '/briefingResponses'));
    await assertSucceeds(getAt(applicant, root + '/briefingResponses'));
    for (const [suffix, changes] of [['closed', {status:'closed'}], ['expired', {expiresAtMs:1000}]]) {
      const other = `Tk_${suffix}_abcdefghijklmnop`;
      await assertSucceeds(set(ref(admin, root + '/briefingLinks/' + other), {...link, ...changes}));
      await assertFails(set(ref(guest, root + '/briefingResponses/' + other), answer));
    }
    await assertSucceeds(set(ref(applicant, root + '/data/operations/briefings/r_9'), {id:9,title:'Briefing LP',token,types:['landing','social']}));
    await assertSucceeds(set(ref(admin, responsePath), null));
    await assertSucceeds(set(ref(admin, linkPath), null));
    console.log('Verificações de autorização e aceite do Firebase passaram.');
  } finally { await environment.cleanup(); }
}
main().catch(error=>{console.error(error); process.exitCode=1;});
