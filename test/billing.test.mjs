import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { migrateBilling, migrateRecurring, setupBilling } from '../billing.mjs';
import { migrateInvoiceIndex } from '../invoices.mjs';

test('checkout sandbox, configuração protegida, repetição segura e conciliação do webhook',async t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec(`CREATE TABLE customer_accounts(owner INTEGER PRIMARY KEY,internal INTEGER);
    INSERT INTO customer_accounts VALUES(1,0),(2,0);
    CREATE TABLE platform_plans(id INTEGER,name TEXT,is_base INTEGER, monthly_cents INTEGER, annual_cents INTEGER);
    INSERT INTO platform_plans VALUES(1,'Base',1,1990,19900);
    CREATE TABLE customer_plan_assignments(customer INTEGER, trial_ends INTEGER);
    CREATE TABLE platform_plan_modules(plan INTEGER,module TEXT);
    CREATE TABLE platform_modules(key TEXT,name TEXT,enabled INTEGER);`);
  migrateBilling(db);
  migrateInvoiceIndex(db);
  migrateRecurring(db);
  const one=(s,...a)=>db.prepare(s).get(...a),run=(s,...a)=>db.prepare(s).run(...a);
  const shared={one,run,query:(s,...a)=>db.prepare(s).all(...a),reject:(n,m)=>{throw Object.assign(new Error(m),{status:n});},
    transaction:fn=>{db.exec('BEGIN');try{const value=fn();db.exec('COMMIT');return value;}catch(e){db.exec('ROLLBACK');throw e;}}};
  const env={FITHOOK_BILLING_MASTER_KEY:Buffer.alloc(32,1).toString('base64'),PISTA_PUBLIC_ORIGIN:'https://pilot.example.test'};
  let hook,sub,person,count=0,lost=true,paid=false,submitted;
  const request=async(url,opt)=>{
    assert.match(url,/^https:\/\/api-sandbox\.asaas\.com\/v3\//);
    const path=new URL(url).pathname.slice(3),data=opt.body && JSON.parse(opt.body);
    const payment=()=>({id:'pay_1',value:sub.value,billingType:sub.billingType,dueDate:sub.nextDueDate,customer:person.id,subscription:sub.id,status:paid?'RECEIVED':'PENDING'});
    const reply=d=>Response.json(d);
    if(path==='/webhooks' && opt.method==='GET')return reply({data:hook?[hook]:[]});
    if(path==='/webhooks' || path==='/webhooks/wh_1'){
      assert.equal(opt.method,hook?'PUT':'POST');hook={...data,id:'wh_1'};return reply(hook);
    }
    if(path==='/customers' && opt.method==='GET')return reply({data:person?[person]:[]});
    if(path==='/customers'){person={...data,id:'cus_1'};return reply(person);}
    if(path==='/subscriptions' && opt.method==='GET')return reply({data:sub?[sub]:[]});
    if(path==='/subscriptions'){
      count++;submitted=data;
      sub={...data,id:'sub_'+count,status:'ACTIVE'};
      if(lost){lost=false;throw new Error('Resposta perdida');}
      return reply(sub);
    }
    if(path==='/subscriptions/'+sub.id && opt.method==='DELETE'){sub.deleted=true;return reply(sub);}
    if(path==='/subscriptions/'+sub.id)return reply(sub);
    if(path==='/subscriptions/'+sub.id+'/payments')return reply({data:[payment()]});
    if(path==='/payments/pay_1/pixQrCode')return reply({encodedImage:'AAAA',payload:'PIX-TESTE',expirationDate:'2030-01-01'});
    if(path==='/payments/pay_1')return reply(payment());
    throw new Error('Rota de teste inesperada');
  };
  const api=setupBilling(shared,env,request),config={key:'chave-local-de-teste',email:'ops@example.test',pilot:1};
  assert.equal(api.enabled(1),false);
  await api.sync('sandbox',config,10);
  const after=await api.sync('sandbox',{...config,key:''},10);
  assert.equal(after.ready,true);assert.equal(after.url,'https://pilot.example.test/hooks/payments/sandbox');
  const local=setupBilling(shared,{FITHOOK_BILLING_MASTER_KEY:env.FITHOOK_BILLING_MASTER_KEY},request);
  const localSync=await local.sync('sandbox',config,10,'http://127.0.0.1:4173');
  assert.equal(localSync.url,'http://127.0.0.1:4173/hooks/payments/sandbox');
  assert.equal(local.settings('sandbox','http://localhost:4173').url,'http://localhost:4173/hooks/payments/sandbox');
  await assert.rejects(local.sync('sandbox',config,10,''),{status:409});
  assert.throws(()=>api.rotateMaster(),{status:409});
  assert.equal(api.enabled(2),false);
  assert.throws(()=>api.offers(2),{status:403});
  assert.ok(!JSON.stringify(one('SELECT * FROM billing_settings')).includes(config.key));
  assert.ok(!JSON.stringify(after).includes(hook.authToken));
  const q=api.offers(1)[0],body={...q,attempt:randomUUID(),accepted:true,method:'PIX'};
  await assert.rejects(api.checkout(1,{...body,cents:1}),{status:409});
  await assert.rejects(api.checkout(1,body),{status:503});
  const pix=await api.checkout(1,body);
  assert.equal(pix.qr.code,'PIX-TESTE');assert.equal(count,1);
  assert.equal(pix.charge.open,true);
  assert.equal(pix.charge.due,pix.due);
  assert.equal(api.scheduledCharge(1),null);
  assert.equal(api.scheduledCharge(2,'sandbox'),null);
  run(`INSERT INTO billing_orders(id,owner,plan,name,cycle,cents,method,modules,due,accepted_at,status,environment)
       VALUES('real-test',2,1,'Base','monthly',1990,'PIX','[]','2099-05-10',1,'pending','production')`);
  run("INSERT INTO billing_invoices VALUES('future','real-test','2099-05-10',1990,'PENDING',1),('prior','real-test','2020-04-01',1990,'OVERDUE',1)");
  assert.deepEqual(api.scheduledCharge(2),{due:'2020-04-01',cents:1990,method:'PIX',open:true,late:true});
  assert.equal(api.enabled(2),false);
  assert.equal(api.scheduledCharge(2,'sandbox'),null);
  run("UPDATE billing_invoices SET status='RECEIVED' WHERE payment='prior'");
  assert.equal(api.scheduledCharge(2).due,'2099-05-10');
  run("UPDATE billing_orders SET status='cancelled' WHERE id='real-test'");
  assert.equal(api.scheduledCharge(2),null);
  const notification=JSON.stringify({id:'evt_1&123',event:'PAYMENT_RECEIVED',payment:{id:'pay_1',subscription:sub.id}});
  assert.throws(()=>api.receive('sandbox','outro',notification),{status:403});
  paid=true;
  api.receive('sandbox',hook.authToken,notification);api.receive('sandbox',hook.authToken,notification);
  await api.reconcile();
  assert.equal(one('SELECT COUNT(*) AS n FROM billing_events').n,1);
  assert.ok(one('SELECT processed FROM billing_events').processed);
  assert.equal(one('SELECT status FROM billing_invoices').status,'RECEIVED');
  assert.equal((await api.status(1)).qr,undefined);
  assert.equal(api.scheduledCharge(1,'sandbox'),null);
  run("UPDATE forecast_terms SET next_due='2099-05-11' WHERE order_id=?",pix.id);
  assert.deepEqual(api.scheduledCharge(1,'sandbox'),{due:'2099-05-11',cents:1990,method:'PIX',late:false,open:false});
  run("UPDATE forecast_terms SET end_day='2099-04-11' WHERE order_id=?",pix.id);
  assert.equal(api.scheduledCharge(1,'sandbox'),null);
  await api.cancel(1,pix.id);
  assert.equal(api.scheduledCharge(1,'sandbox'),null);
  assert.equal(await api.status(1),null);
  await assert.rejects(api.checkout(1,body),{status:409});
  const fields={number:'4444444444444444',month:'12',year:String(new Date().getFullYear()+1),ccv:'123'};
  const checkout={...api.offers(1)[1],attempt:randomUUID(),accepted:true,method:'CREDIT_CARD',card:fields};
  await assert.rejects(api.checkout(1,{...checkout,card:{...fields,number:'0000000000000000'}},'127.0.0.1'),{status:400});
  const card=await api.checkout(1,checkout,'127.0.0.1');
  assert.equal(card.cents,19900);assert.equal(submitted.cycle,'YEARLY');assert.ok(submitted.creditCard);
  assert.ok(!JSON.stringify(shared.query('SELECT * FROM billing_orders')).includes(submitted.creditCard.number));
  assert.equal(one('SELECT COUNT(*) AS n FROM customer_plan_assignments').n,0);
  const generated=setupBilling(shared,{},request);
  assert.equal(generated.settings('sandbox','http://127.0.0.1:4173').keyReady,true);
  assert.equal(generated.settings('sandbox','http://127.0.0.1:4173').keyManaged,false);
  const rotated=generated.rotateMaster('http://127.0.0.1:4173');
  assert.equal(rotated.configured,false);assert.equal(rotated.ready,false);assert.match(rotated.error,/regenerada/i);
});
