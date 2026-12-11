import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {forecast,migrateForecast,saveInvoiceDates,saveTermDates} from '../forecast.mjs';
import {migrateLedger} from '../ledger.mjs';

test('projeção prioriza o extrato e as faturas e preserva ciclo, preço e ambiente',t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec(`CREATE TABLE billing_orders(id TEXT PRIMARY KEY,owner INTEGER,name TEXT,subscription TEXT,status TEXT,
      cycle TEXT,due TEXT,cents INTEGER,environment TEXT,method TEXT);
    CREATE TABLE billing_invoices(payment TEXT PRIMARY KEY,order_id TEXT,status TEXT,due TEXT,cents INTEGER);
    CREATE TABLE customer_accounts(owner INTEGER PRIMARY KEY,name TEXT);
    INSERT INTO customer_accounts VALUES(1,'JV');
    INSERT INTO billing_orders VALUES
      ('m',1,'Mensal','sm','pending','monthly','2024-01-31',1000,'sandbox','PIX'),
      ('a',1,'Anual','sa','pending','annual','2024-02-29',12000,'sandbox','PIX'),
      ('t',1,'Teste','st','pending','monthly','2024-03-01',2000,'sandbox','PIX'),
      ('x',1,'Encerrada','sx','cancelled','monthly','2024-01-15',3000,'sandbox','PIX');
    INSERT INTO billing_invoices VALUES
      ('paid','m','RECEIVED','2024-01-31',1000),('due','m','PENDING','2024-04-01',1000),
      ('late','m','OVERDUE','2024-02-29',1000),('annual','a','RECEIVED','2024-02-29',12000),
      ('held','x','CONFIRMED','2024-01-15',3000),('gone','m','DELETED','2024-05-31',1000);`);
  migrateLedger(db);migrateForecast(db);
  const run=(s,...args)=>db.prepare(s).run(...args);
  saveInvoiceDates(run,{id:'due',originalDueDate:'2024-03-31'});
  saveTermDates(run,'m',{nextDueDate:'2024-01-31',endDate:'2024-06-30'});
  run("INSERT INTO finance_entries VALUES('sandbox','credit','2024-01-31','paid','PAYMENT_RECEIVED','gross',1000)");
  run("INSERT INTO finance_periods(env,month,checked,through_day) VALUES('sandbox','2024-01',1,'2024-01-31')");
  const store={query:(s,...args)=>db.prepare(s).all(...args),reject:(status,message)=>{throw Object.assign(new Error(message),{status});}};
  const get=(opts={},cut='2024-03-10')=>forecast(store,new URLSearchParams({env:'sandbox',year:'2024',...opts}),cut);
  const result=get({month:'2024-04'});
  assert.equal(result.months[0].partial,false);assert.equal(result.months[0].actual,1000);
  assert.equal(result.months[1].partial,true);assert.equal(result.months[2].renewals,0);
  assert.equal(result.months[3].invoices,1000);assert.equal(result.months[3].renewals,1000);
  assert.equal(result.months[4].renewals,0);assert.equal(result.months[5].renewals,1000);assert.equal(result.months[6].renewals,0);
  assert.deepEqual(result.rows.map(r=>r.day),['2024-04-01','2024-04-30']);
  assert.equal(result.overdue,1000);assert.equal(result.undated,3000);
  assert.equal(result.mrr,2000);assert.equal(result.arr,24000);
  assert.equal(get({window:'rolling'}).months.at(-1).renewals,12000);
  assert.equal(get({env:'production'}).arr,0);
  saveInvoiceDates(run,{id:'held',estimatedCreditDate:'2024-04-02'});
  assert.equal(get().months[3].invoices,4000);
  run("INSERT INTO finance_entries VALUES('sandbox','already','2024-03-09','held','PAYMENT_RECEIVED','gross',3000)");
  assert.equal(get().months[2].actual,3000);assert.equal(get().months[3].invoices,1000);
  assert.throws(()=>get({month:'2025-01'}),{status:400});
  run("UPDATE billing_orders SET method='CREDIT_CARD' WHERE id='m'");
  saveInvoiceDates(run,{id:'paid',paymentDate:'2024-01-31',creditDate:'2024-03-01'});
  assert.equal(get({month:'2024-05'}).rows.find(r=>r.reference==='sm').day,'2024-05-30');
});
