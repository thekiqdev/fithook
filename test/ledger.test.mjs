import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {setupLedger,migrateLedger} from '../ledger.mjs';

test('fechamento por data de caixa, retomada, reimportação e pendências por ambiente',async t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec(`CREATE TABLE billing_orders(id TEXT PRIMARY KEY,environment TEXT,owner INTEGER);
    CREATE TABLE billing_invoices(payment TEXT PRIMARY KEY,order_id TEXT);
    CREATE TABLE customer_accounts(owner INTEGER PRIMARY KEY,name TEXT);
    INSERT INTO customer_accounts VALUES(1,'JV');
    INSERT INTO billing_orders VALUES('sub','sandbox',1);
    INSERT INTO billing_invoices VALUES('pay','sub');`);
  migrateLedger(db);
  migrateLedger(db);
  const store={
    one:(sql,...args)=>db.prepare(sql).get(...args),query:(sql,...args)=>db.prepare(sql).all(...args),
    run:(sql,...args)=>db.prepare(sql).run(...args),
    reject:(status,message)=>{throw Object.assign(new Error(message),{status});},
    transaction:fn=>{db.exec('BEGIN');try{fn();db.exec('COMMIT');}catch(err){db.exec('ROLLBACK');throw err;}}
  };
  const entry=(id,type,value,paymentId='pay',date='2024-01-31')=>({id,type,value,paymentId,date});
  let fail=true;
  const api=setupLedger(store,async(env,start,end,offset)=>{
    if(start==='2024-02-01')return {hasMore:false,data:[entry('refund','PAYMENT_REVERSAL',-19.9,'pay','2024-02-01')]};
    if(start==='2024-03-01')return {hasMore:false,data:[]};
    assert.equal(end,'2024-01-31');
    if(!offset)return {hasMore:true,data:[entry('gross','PAYMENT_RECEIVED',19.9)]};
    assert.equal(offset,1);
    if(fail)throw new Error('Indisponível');
    return {hasMore:false,data:[entry('fee','PAYMENT_FEE',-0.99),entry('foreign','PAYMENT_RECEIVED',100,'other'),
      entry('transfer','TRANSFER',-20,null),entry('unknown','NEW_TYPE',40),entry('gross','PAYMENT_RECEIVED',19.9)]};
  });
  const month='2024-01',env='sandbox',read=()=>api.report(env,month);
  assert.equal(read().period.totals,null);
  assert.ok((await api.sync(env,month)).more);
  await assert.rejects(api.sync(env,month),/Indisponível/);
  assert.equal(read().period.totals,null);
  fail=false;
  assert.equal((await api.sync(env,month)).more,false);
  assert.deepEqual({...read().period.totals},{month,gross:1990,fees:-99,adjustments:0,net:1891,pending:2,count:4});
  assert.equal(api.report(env,month,1,'review').count,2);
  await api.sync(env,month);
  assert.equal(read().period.totals.net,1891);
  await api.sync(env,month);
  assert.equal(read().count,4);
  await api.sync(env,'2024-02');
  const feb=api.report(env,'2024-02');
  assert.equal(feb.period.totals.net,-1990);assert.equal(feb.history.at(-2).totals.net,1891);
  assert.equal(api.report('production',month).period.totals,null);
  await api.sync('production',month);await api.sync('production',month);
  assert.equal(api.report('production',month).period.totals.net,0);
  await api.sync(env,'2024-03');
  assert.equal(api.report(env,'2024-03').period.totals.net,0);
  assert.throws(()=>api.report('production','2024-13'),{status:400});
});
