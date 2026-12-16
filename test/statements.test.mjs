import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {utils,write} from 'xlsx';
import {migrateDatabase} from '../database.mjs';
import {setupStatements} from '../statements.mjs';
import {setupPayouts} from '../payouts.mjs';
import {setupReconciliation} from '../reconciliation.mjs';

function pilot(t){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const store={db,one:(sql,...args)=>db.prepare(sql).get(...args),query:(sql,...args)=>db.prepare(sql).all(...args),
    run:(sql,...args)=>db.prepare(sql).run(...args),
    transaction:fn=>{db.exec('BEGIN');try{const result=fn();db.exec('COMMIT');return result;}catch(err){db.exec('ROLLBACK');throw err;}}};
  migrateDatabase(store,{demo:false});
  db.exec(`INSERT INTO units VALUES(1,'JV','a',1),(2,'Outra','b',1);
    INSERT INTO accounts VALUES(1,'Admin','a@example.test','a','b','c'),(2,'Outra','b@example.test','a','b','c');
    INSERT INTO students(unit,name,provider,member) VALUES(1,'Ana','Wellhub','0012345678912'),(2,'Bia','Wellhub','2222222222222');
    INSERT INTO student_links VALUES(1,1,'Wellhub','0012345678912'),(2,2,'Wellhub','2222222222222');`);
  const api=setupStatements(store,id=>id===1?'95':'96');
  const record=(b,actor=1)=>api.record({id:1,name:'JV'},actor,b);
  return {...store,...api,record};
}
const portal={origin:'portal',provider:'TotalPass',month:'2025-05',date:'2025-06-10',visits:12,
  basis:'net',amount:16500,gross:18000,commission:2000,adjustment:500,revision:0};
const header=['ID da unidade','Unidade','Visitante','ID do Wellhub','Total de check-ins','Pagamento total'];
const rows=[[95,'JV','Ana','0012345678912',10,130.25],[95,'JV','Bia',2222222222222,2,'R$ 34,75']];
function excel(lines=[header,...rows],ext='xlsx',format){
  const book=utils.book_new(),sheet=utils.aoa_to_sheet(lines);
  if(format)sheet.F2.z=format;
  utils.book_append_sheet(book,sheet,'Pagamento por visitante');
  const file=write(book,{bookType:ext,type:'base64'});
  return {...portal,provider:'Wellhub',origin:'excel',gym:'95',filename:'pagamentos-2025-05.'+ext,file};
}

test('conciliação por ficha mantém visitante sem vínculo e não distribui comissão global',async t=>{
  const store=pilot(t);
  const payouts=setupPayouts(store),bank=setupReconciliation(store,payouts,store);
  const body=excel();
  const {token}=await store.record(body);
  await store.record({...body,confirmation:token});
  const contract={provider:'Wellhub',effective:body.month,rate:1500,model:'visit',commission:0,discount:0,cap:1,revision:0};
  payouts.save(1,1,contract);
  for(let n=1;n<=2;n++){
    const id=store.run("INSERT INTO visits(unit,member,provider,event,at,presence,confirmed) VALUES(1,'0012345678912','Wellhub',?,?,1,1)",'v'+n,Date.UTC(2025,4,n,12)).lastInsertRowid;
    store.run("INSERT INTO operator_events(visit,expires,outcome,environment) VALUES(?,1,'confirmed','production')",id);
  }
  const row=()=>bank.report(1,body.month).rows[1];
  const ana=row().people.find(x=>x.student===1);
  assert.deepEqual([ana.visits,ana.paid,ana.excess,ana.amount,ana.delta],[2,1,1,13025,11525]);
  assert.ok(row().people.some(x=>x.student===null&&x.issues.includes('Sem ficha vinculada')));
  payouts.save(1,1,{...contract,replace:true,revision:1,commission:1000});
  assert.equal(row().people.find(x=>x.student===1).delta,null);
  assert.equal(row().delta,16500-1350);
});

test('TotalPass exige prévia, valida centavos e mantém versões sem duplicar nem registrar vendas',async t=>{
  const {record,list,detail,one}=pilot(t);
  await assert.rejects(record({...portal,amount:16501}),/líquido/);
  await assert.rejects(record({...portal,date:'2025-02-30'}),/competência/);
  const {token}=await record(portal);
  assert.equal(list(1,portal.month).rows.length,0);
  await assert.rejects(record({...portal,visits:13,confirmation:token}),/prévia/);
  await assert.rejects(record({...portal,confirmation:token},2),/prévia/);
  const saved=await record({...portal,confirmation:token});
  assert.equal((await record({...portal,confirmation:token})).duplicate,true);
  assert.throws(()=>detail(2,saved.id),/encontrado/);
  assert.equal(list(2,portal.month).rows.length,0);
  const change={...portal,origin:'total',basis:'gross',amount:18700,revision:1};
  await assert.rejects(record(change),/motivo/);
  change.reason='Revisão do portal';
  const preview=await record(change);
  assert.equal(preview.row.net,null);
  const updated=await record({...change,confirmation:preview.token});
  assert.equal(detail(1,updated.id).reason,change.reason);
  assert.equal(detail(1,saved.id).net,16500);
  await assert.rejects(record({...change,amount:100}),/mudou/);
  await assert.rejects(record(portal),/substituída/);
  assert.deepEqual(list(1,portal.month).rows.map(r=>r.version),[2,1]);
  assert.equal(one('SELECT COUNT(*) n FROM sales').n,0);
});

for(const ext of ['xls','xlsx'])test('Wellhub '+ext+' mantém totais por ID, isola vínculos e rejeita reimportação em outro mês',async t=>{
  const {record,detail,list}=pilot(t);
  const body=excel(undefined,ext,'"R$" #,##0.00');
  body.filename='2025-05-01_2025-05-31.'+ext;
  const {token,row}=await record(body);
  assert.equal(row.unlinked,1);
  assert.equal(list(1,body.month).rows.length,0);
  const {id}=await record({...body,confirmation:token});
  const report=detail(1,id);
  assert.equal(report.author,'Admin');
  assert.equal(report.file_hash.length,64);
  assert.deepEqual(report.items.map(x=>[x.suffix,x.visits,x.amount,x.student]),[['8912',10,13025,1],['2222',2,3475,null]]);
  assert.equal((await record({...body,filename:'copia.'+ext})).duplicate,true);
  await assert.rejects(record({...body,filename:'copia.'+ext,month:'2025-04'}),/outra competência/);
  assert.equal(list(1,body.month).rows.length,1);
});

test('verificação sem gravação resume a planilha, sem expor visitantes ou gerar confirmação',async t=>{
  const {inspect,one}=pilot(t);
  const body=excel();
  const summary={place:'JV',visits:12,visitors:2,amount:16500,hasPeriod:false};
  assert.deepEqual(await inspect(1,{...body,confirmation:'ignorar'}),summary);
  const withPeriod=excel([[...header,'Competência'],...rows.map(row=>[...row,'05/2025'])],'xls');
  assert.deepEqual(await inspect(1,withPeriod),{...summary,hasPeriod:true});
  await assert.rejects(inspect(2,body),/unidade/);
  await assert.rejects(inspect(1,{...body,provider:'TotalPass'}),/operadora/);
  await assert.rejects(inspect(1,{...body,month:'2025-04'}),/competência/);
  await assert.rejects(inspect(1,excel([[...header.slice(0,5),'Nota'],...rows])),/Pagamento total/);
  assert.equal(one('SELECT COUNT(*) n FROM payout_statements').n,0);
  assert.equal(one('SELECT COUNT(*) n FROM payout_visitors').n,0);
});

test('planilha incompatível ou lote incompleto não deixa dados parciais',async t=>{
  const {record,one,db}=pilot(t);
  const file=excel();
  await assert.rejects(record({...file,file:'A'.repeat(700000)}),/512 KB/);
  await assert.rejects(record({...file,filename:'2025-04.xlsx'}),/competência/);
  await assert.rejects(record({...file,gym:'96'}),/unidade/);
  await assert.rejects(record({...file,amount:16501}),/soma/);
  await assert.rejects(record({...file,visits:11}),/soma/);
  await assert.rejects(record(excel([['aluno','visita'],['Ana',1]])),/Cabeçalho/);
  await assert.rejects(record(excel([header,rows[0],rows[0]])),/repetido/);
  await assert.rejects(record(excel([[...header,'Competência'],[...rows[0],'06/2025']])),/Competência/);
  await assert.rejects(record(excel(undefined,'xlsx','"USD" 0.00')),/moeda/);
  await assert.rejects(record(excel([header,[...rows[0].slice(0,5),{t:'n',f:'1+2',v:130.25}]])),/fórmulas/);
  const {token}=await record(file);
  db.exec("CREATE TRIGGER reject_second BEFORE INSERT ON payout_visitors WHEN NEW.member='2222222222222' BEGIN SELECT RAISE(ABORT,'interrupção'); END;");
  await assert.rejects(record({...file,confirmation:token}),/interrupção/);
  assert.equal(one('SELECT count(*) n FROM payout_statements').n,0);
  assert.equal(one('SELECT count(*) n FROM payout_visitors').n,0);
});

for(const sample of [portal,excel()])test(sample.provider+' preserva o detalhamento ao receber o mesmo total do período',async t=>{
  const {record,list,detail}=pilot(t);
  const {token}=await record(sample);
  const {id}=await record({...sample,confirmation:token});
  const total={...portal,provider:sample.provider,origin:'total',revision:1,reason:'Conferência'};
  assert.deepEqual(await record(total),{duplicate:true,id});
  assert.equal(detail(1,id).origin,sample.origin);
  const corrected=await record({...total,amount:16400});
  assert.equal(corrected.row.version,2);
  assert.equal(list(1,total.month).rows.length,1);
});
