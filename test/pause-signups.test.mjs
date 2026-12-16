import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {once} from 'node:events';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openDatabase} from '../database.mjs';

test('pausar novas contratações mantém login, consulta de faturas e escolha salva',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'fithook-pause-'));
  const profile={email:'titular@example.test',password:'somente-teste-123',name:'Ana Lima',unitName:'Quadra',preference:{}};
  let child,exit,base,cookie;
  async function start(paused){
    child=spawn(process.execPath,['server.mjs'],{cwd:new URL('../',import.meta.url),windowsHide:true,
      env:{...process.env,PISTA_DATA_DIR:dir,PORT:'0',FITHOOK_PAUSE_SIGNUPS:paused?'1':'0'},stdio:['ignore','pipe','inherit']});
    exit=once(child,'exit');
    const [data]=await Promise.race([once(child.stdout,'data'),exit.then(()=>{throw Error('Falha ao iniciar o servidor de teste.');})]);
    base=data.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0]+'/api/';
  }
  const stop=async()=>{child.kill();await exit;};
  t.after(async()=>{if(child)await stop();await rm(dir,{force:true,recursive:true});});
  const request=(path,body)=>fetch(base+path,{method:body?'POST':'GET',body:JSON.stringify(body),
    headers:{'Content-Type':'application/json',...(cookie?{cookie}:{})}});
  await start(false);
  const {db}=openDatabase(dir);
  try{db.exec("INSERT INTO platform_plans(name,monthly_cents,trial_days) VALUES('Ensaio',1990,7)");}
  finally{db.close();}
  const {plans}=await (await request('public/plans')).json();
  const choice={offer:plans[0].id,revision:plans[0].revision,cycle:'monthly',accepted:true};
  const signup=await request('auth/signup',{...profile,preference:choice});
  assert.equal(signup.status,200);
  await stop();
  await start(true);
  assert.equal((await (await request('public/plans')).json()).paused,true);
  assert.equal((await request('auth/signup',{...profile,email:'outro@example.test'})).status,409);
  const login=await request('auth/login',profile);
  assert.equal(login.status,200);
  cookie=login.headers.get('set-cookie').split(';')[0];
  assert.equal((await request('signup-confirm',choice)).status,409);
  assert.equal((await request('billing/checkout',{})).status,409);
  assert.equal((await request('billing/invoices')).status,200);
  const {subscription}=await (await request('state')).json();
  assert.equal(subscription.onboarding.offer,choice.offer);
  assert.equal(subscription.assignment,null);
  await stop();
  await start(false);
  assert.equal((await request('signup-confirm',choice)).status,200);
  const {unit,subscription:active}=await (await request('state')).json();
  assert.equal(active.firstHomePending,true);
  assert.equal((await request('first-home',{unit:unit.id+1})).status,403);
  assert.equal((await request('first-home',{unit:unit.id})).status,200);
  assert.equal((await request('first-home',{unit:unit.id})).status,200);
  assert.equal((await (await request('state')).json()).subscription.firstHomePending,undefined);
  assert.equal((await request('admin/plans?pilot=1')).status,403);
});
