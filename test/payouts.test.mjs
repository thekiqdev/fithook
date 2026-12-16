import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {migrateDatabase} from '../database.mjs';
import {setupPayouts} from '../payouts.mjs';
import {setupStatements} from '../statements.mjs';
import {setupReconciliation,reconciliationCSV} from '../reconciliation.mjs';
import {payoutIndicators} from '../payout-indicators.mjs';

const terms={provider:'Wellhub',effective:'2026-01',revision:0,model:'visit',rate:1500,cap:12,
  commission:0,threshold:null,discount:0,pay_day:31};
const when=Date.parse('2026-01-15T18:00:00Z');
function pilot(t){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const store={db,one:(sql,...args)=>db.prepare(sql).get(...args),query:(sql,...args)=>db.prepare(sql).all(...args),
    run:(sql,...args)=>db.prepare(sql).run(...args),
    transaction:fn=>{db.exec('BEGIN');try{const result=fn();db.exec('COMMIT');return result;}catch(err){db.exec('ROLLBACK');throw err;}}};
  migrateDatabase(store,{demo:false});
  db.exec(`INSERT INTO units VALUES(1,'JV','a',1),(2,'Outra','b',1);
    INSERT INTO accounts VALUES(1,'Administrador','a@example.test','a','b','c');
    INSERT INTO students(unit,name,provider,member) VALUES(1,'Ana','Wellhub','a'),(1,'Ana','Wellhub','b');
    INSERT INTO student_links VALUES(1,1,'Wellhub','a'),(1,2,'Wellhub','b'),(1,1,'TotalPass','c');`);
  const api=setupPayouts(store);
  let seq=0;
  function visit(at,member='a',env='production',confirmed=1,provider='Wellhub'){
    const id=store.run('INSERT INTO visits(unit,member,provider,event,at,presence,confirmed) VALUES(1,?,?,?,?,1,?)',
      member,provider,'evt'+(++seq),at,confirmed).lastInsertRowid;
    if(env)store.run('INSERT INTO operator_events(visit,expires,outcome,environment) VALUES(?,?,?,?)',id,at+60000,confirmed?'confirmed':'waiting',env);
    return id;
  }
  const report=(month='2026-01',now=when)=>api.report(1,month,now).rows[1];
  return {api,visit,report,...store};
}

test('14 visitas, teto de 12 e vigência mensal com histórico e isolamento por unidade',t=>{
  const {api,visit,report}=pilot(t);
  for(let i=0;i<14;i++)visit(Date.UTC(2026,0,i+1,12));
  assert.equal(report().actual,null);
  api.save(1,1,terms);
  const jan=report();
  assert.equal(jan.actual.net,18000);
  assert.deepEqual([jan.paid,jan.excess,jan.visits],[12,2,14]);
  assert.equal(jan.projection.net,18000);
  assert.equal(jan.due,'2026-02-28');
  assert.equal(api.report(2,'2026-01',when).net,null);
  assert.equal(api.report(1,'2026-01',when).rows[0].terms,null);
  assert.throws(()=>api.save(1,1,terms),{status:409});
  api.save(1,1,{...terms,revision:jan.revision,effective:'2026-02',rate:2000});
  assert.equal(report().actual.net,18000);
  assert.equal(report('2026-02').terms.rate,2000);
  assert.equal(report('2026-02').actual,null);
  assert.equal(report('2026-01',Date.UTC(2026,2,1)).projection,null);
  assert.throws(()=>api.save(1,1,{...terms,commission:10001}),{status:400});
  assert.throws(()=>api.save(1,1,{...terms,discount:1}),{status:400});
});

test('arredondamento por operadora, projeção com teto por aluno e ajustes sem repetição',t=>{
  const {api,visit,report}=pilot(t);
  api.save(1,1,{...terms,rate:1005,cap:2,discount:1000,threshold:3,commission:500});
  visit(Date.UTC(2026,0,1,3));
  visit(Date.UTC(2026,0,1,2,59));
  visit(when,'b');
  assert.equal(report().actual.discount,0);
  assert.equal(report().projection.paid,4);
  visit(when-60000,'b');
  const item={provider:'Wellhub',month:'2026-01',kind:'absence',cents:340,reason:'Falta documentada',requestId:'test-123'};
  api.adjust(1,1,item);api.adjust(1,1,item);
  assert.throws(()=>api.adjust(1,1,{...item,cents:400}),{status:409});
  const r=report();
  assert.equal(r.students.length,2);
  assert.equal(r.adjustments.length,1);
  assert.deepEqual(r.actual,{gross:3015,discount:302,commission:136,adjustments:340,net:2917});
  assert.equal(r.projection.net,3777);
  assert.equal(r.due,'2026-02-28');
});

test('apenas produção e importações conferidas entram no cálculo sem sobreposição',t=>{
  const {api,visit,report,run}=pilot(t);
  api.save(1,1,terms);
  visit(when,'a','sandbox');visit(when,'a',null);visit(when,'a','operator');
  visit(when,'a','production',0);visit(when,'a',null,1,'Particular');
  const reversed=visit(when-86400000);
  run("INSERT INTO visit_reversals(visit,at,actor,reason) VALUES(?,?,1,'Correção')",reversed,when);
  const add=at=>run("INSERT INTO imported_visits(unit,provider,student,at,imported_by,imported_at) VALUES(1,'Wellhub',1,?,1,?)",at,when);
  add(when-86400000*2);
  assert.equal(report().actual,null);
  const review={provider:'Wellhub',month:'2026-01',approve:true,fingerprint:report().fingerprint};
  add(when-86400000*3);
  assert.throws(()=>api.review(1,1,review),{status:409});
  api.review(1,1,{...review,fingerprint:report().fingerprint});
  assert.equal(report().actual.net,3000);
  visit(when-86400000*2);
  const r=report();
  assert.deepEqual([r.production,r.imported,r.duplicates,r.pending,r.simulated,r.unknown,r.sandbox],[1,1,1,1,1,1,1]);
  assert.equal(r.actual.net,3000);
  api.review(1,1,{...review,approve:false,fingerprint:r.fingerprint});
  assert.equal(report().actual.net,1500);
  assert.throws(()=>api.save(1,1,{...terms,revision:r.revision}),{status:409});
  api.save(1,1,{...terms,model:'other',notes:'Por hora',revision:r.revision,replace:true});
  assert.equal(report().actual,null);
  assert.equal(report().versions.length,2);
});

const scope={month:'2026-01',provider:'Wellhub'};
function bankPilot(t){
  const store=pilot(t),{api,visit}=store;
  api.save(1,1,terms);
  for(let i=0;i<12;i++)visit(Date.UTC(2026,0,i+1,12));
  const statements=setupStatements(store),bank=setupReconciliation(store,api,statements);
  const submit=async(overrides={})=>{
    const unit={id:1,name:'JV'};
    const b={...scope,date:'2026-02-04',origin:'total',basis:'net',amount:16500,visits:12,revision:0,...overrides};
    const {token}=await statements.record(unit,1,b);
    return statements.record(unit,1,{...b,confirmation:token});
  };
  const report=(month=scope.month,unit=1)=>bank.report(unit,month);
  const row=()=>report().rows[1];
  const save=body=>bank.save(1,1,{...scope,...body});
  const pay=(reference,cents,splits=[{month:scope.month,cents}])=>save({action:'deposit',reference,cents,splits,date:'2026-02-10'});
  return {...store,bank,submit,row,save,pay,report};
}

test('conciliação separa diferença e saldo, preserva o fechamento e exige reabertura justificada',async t=>{
  const {row,submit,save,pay,visit,api}=bankPilot(t);
  assert.equal(row().status,'Aguardando demonstrativo');
  await submit();
  const old=row().revision;
  pay('Depósito 1',10000);
  assert.deepEqual([row().expected,row().net,row().delta,row().balance,row().bank],[18000,16500,-1500,6500,'Parcial']);
  pay('Depósito 2',6500);
  assert.deepEqual([row().delta,row().balance,row().bank,row().status],[-1500,0,'Recebido','Com divergência']);
  assert.throws(()=>save({action:'close',revision:old,reason:'Motivo'}),{status:409});
  const close={action:'close',revision:row().revision};
  assert.throws(()=>save(close),/justificativa/);
  save({...close,reason:'Contestação em andamento'});
  assert.equal(row().changed,false);
  assert.equal(row().closed,true);
  assert.throws(()=>pay('Outro',500),/Reabra/);
  assert.throws(()=>api.adjust(1,1,{...scope,kind:'adjustment',cents:1,reason:'A',requestId:'novoajuste'}),/Reabra/);
  assert.throws(()=>api.review(1,1,{...scope,approve:false}),/Reabra/);
  assert.throws(()=>api.save(1,1,{...terms,replace:true,revision:1}),/Reabra/);
  api.save(1,1,{...terms,effective:'2025-12',revision:1});
  api.save(1,1,{...terms,effective:'2026-02',revision:2});
  await assert.rejects(submit({revision:1,amount:18000,reason:'Corrigido'}),/Reabra/);
  visit(Date.UTC(2026,0,15,12),'b');
  assert.equal(row().changed,true);
  assert.equal(row().expected,18000);
  const reopen={action:'reopen',revision:row().revision};
  assert.throws(()=>save(reopen),/justificativa/);
  save({...reopen,reason:'Nova confirmação'});
  assert.equal(row().expected,19500);
  assert.equal(row().history[1].expected,18000);
  assert.equal(row().history[0].reason,'Nova confirmação');
});

test('rateio atômico, referência única, isolamento de contas e estorno integral entre competências',async t=>{
  const {pay,report,row,save,bank,submit}=bankPilot(t);
  const parts=[{month:'2026-01',cents:10000},{month:'2025-12',cents:5000}];
  assert.throws(()=>pay('X',12000,parts),/soma/);
  assert.throws(()=>pay('X',20000,[parts[0],parts[0]]),/distintas/);
  assert.equal(row().received,0);
  const {id}=pay(' =PIX 123',15000,parts);
  assert.equal(row().received,10000);
  assert.equal(report('2025-12').rows[1].received,5000);
  assert.equal(report().cashTotal,0);
  assert.equal(report('2026-02').cashTotal,15000);
  assert.equal(report('2026-02',2).cashTotal,0);
  assert.equal(report().rows[0].received,0);
  assert.throws(()=>pay('=pix123',15000,parts),{status:409});
  const reverse={action:'void',credit:id,reason:'Crédito lançado por engano'};
  assert.throws(()=>bank.save(2,1,{...scope,...reverse}),{status:409});
  assert.throws(()=>save({...reverse,reason:''}),/Justifique/);
  const file=reconciliationCSV({id:1,name:'JV'},report('2026-02'),'caixa');
  assert.ok(file.includes("'=PIX 123")&&file.includes('50,00')&&file.includes('100,00'));
  await submit();
  save({action:'close',revision:row().revision,reason:'Pendente'});
  assert.throws(()=>save({...reverse,month:'2025-12'}),/Reabra/);
  save({action:'reopen',revision:row().revision,reason:'Correção'});
  save(reverse);
  assert.equal(report('2026-02').cashTotal,0);
  assert.equal(row().received,0);
  assert.equal(report('2025-12').rows[1].received,0);
  assert.equal(row().credits[0].reason,reverse.reason);
  assert.throws(()=>save(reverse),{status:409});
});

test('bruto isolado, compensação entre operadoras, excedente e exportações',async t=>{
  const {row,submit,pay,save,report,api,visit}=bankPilot(t);
  await submit({basis:'gross',amount:18000});
  assert.deepEqual([row().net,row().delta,row().balance,row().status],[null,null,null,'Em análise']);
  assert.throws(()=>save({action:'close',reason:'Teste',revision:row().revision}),/líquido/);
  await submit({revision:1,reason:'Valor líquido',amount:18000});
  assert.equal(row().status,'Conciliado');
  await submit({revision:2,reason:'Desconto confirmado'});
  pay('Maior',18000);
  assert.equal(row().bank,'Excedente');
  assert.equal(row().balance,-1500);
  api.save(1,1,{...terms,provider:'TotalPass'});
  visit(Date.UTC(2026,0,1,12),'c','production',1,'TotalPass');
  await submit({provider:'TotalPass',visits:1,amount:3000});
  assert.deepEqual(report().rows.map(r=>r.delta),[1500,-1500]);
  for(const kind of ['pendencias','demonstrativos','fechamento']){
    const csv=reconciliationCSV({id:1,name:'JV'},report(),kind);
    assert.ok(csv.includes('TotalPass')&&csv.includes('Wellhub'));
  }
});

const indicators=(bank,options={},unit=1,now=when)=>payoutIndicators(bank,unit,
  new URLSearchParams({month:'2026-01',span:'3',...options}),now);

test('indicadores por competência atravessam o ano e preservam valores desconhecidos e isolamento',async t=>{
  const {bank,submit,pay}=bankPilot(t);
  const blank=indicators(bank,{},2);
  assert.equal(blank.totals.expected,null);
  assert.equal(blank.totals.average,null);
  assert.equal(blank.totals.outstanding,null);
  await submit();
  pay('Crédito parcial',10000);
  const data=indicators(bank,{provider:'Wellhub'});
  assert.deepEqual(data.months.map(x=>x.month),['2025-11','2025-12','2026-01']);
  assert.equal(data.rows.length,3);
  assert.deepEqual(data.groups.map(x=>x.provider),['Wellhub']);
  assert.equal(data.totals.expected,18000);
  assert.equal(data.totals.net,16500);
  assert.equal(data.totals.average,1500);
  assert.equal(data.totals.received,10000);
  assert.equal(data.totals.outstanding,6500);
  assert.equal(data.totals.projection,18000);
  assert.equal(data.months[2].atCap,1);
  assert.equal(data.totals.coverage.net,1);
  assert.equal(data.totals.coverage.total,3);
  assert.ok(data.groups[0].updates.statement&&data.groups[0].updates.bank);
  assert.equal(indicators(bank,{},2).totals.received,0);
  assert.equal(indicators(bank,{provider:'TotalPass'}).totals.received,0);
  assert.equal(indicators(bank,{month:'2026-02',span:'1'}).totals.received,0);
  assert.doesNotMatch(JSON.stringify(data),/Crédito parcial|Ana|Administrador|@example|student|author/);
  for(const options of [{month:'2026-00'},{provider:'Particular'},{span:'13'},{span:'0'}])
    assert.throws(()=>indicators(bank,options),{status:400});
});

test('média ponderada, teto, divergências opostas e créditos excedentes não compensados',async t=>{
  const {bank,submit,pay,api,visit}=bankPilot(t);
  api.save(1,1,{...terms,provider:'TotalPass',rate:2500,cap:1});
  visit(Date.UTC(2026,0,1,12),'c','production',1,'TotalPass');
  visit(Date.UTC(2026,0,2,12),'c','production',1,'TotalPass');
  await submit({provider:'TotalPass',amount:4000,visits:2});
  await submit();
  pay('Crédito acima do informado',18000);
  const {totals}=indicators(bank,{span:'1'});
  assert.equal(totals.expected,totals.net);
  assert.equal(totals.average,Math.round(20500/13));
  assert.equal(totals.atCap,2);
  assert.equal(totals.differences,2);
  assert.deepEqual([totals.below,totals.above],[1500,1500]);
  assert.equal(totals.surplus,1500);
  assert.equal(totals.outstanding,4000);
});

test('indicadores preservam fechamento e detectam alteração posterior à virada do mês em São Paulo',async t=>{
  const {bank,submit,visit,save,row,run}=bankPilot(t);
  await submit({amount:18000});
  save({action:'close',revision:row().revision,reason:'Depósito em conferência'});
  const stats=()=>indicators(bank,{provider:'Wellhub',span:'1'},1,Date.UTC(2026,1,2,12)).rows[0];
  assert.equal(stats().atCap,1);
  assert.equal(stats().changed,false);
  visit(Date.parse('2026-02-01T03:00:00Z'),'b');
  assert.equal(stats().changed,false);
  visit(Date.parse('2026-02-01T02:59:59Z'),'b');
  assert.equal(stats().changed,true);
  assert.equal(stats().expected,18000);
  assert.equal(stats().projection,null);
  run("UPDATE payout_closings SET snapshot=json_remove(snapshot,'$.atCap','$.partial')");
  assert.equal(stats().atCap,null);
  assert.equal(stats().partial,true);
  assert.equal(stats().expected,18000);
});
