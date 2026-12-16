import {test} from 'node:test';
import {assignTestPlan} from '../test-support/customer-plan.mjs';
import {openDatabase} from '../database.mjs';
import assert from 'node:assert/strict';
import {spawn, execFile} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {join, dirname, resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {promisify} from 'node:util';

const exec=promisify(execFile);
const cwd=new URL('../',import.meta.url);
// A rehearsal must never inherit live operator credentials or unit bindings.
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.toUpperCase().startsWith('PISTA_')));
async function start(dir) {
  const child=spawn(process.execPath,['server.mjs'],{cwd,env:{...env,PORT:'0',PISTA_DATA_DIR:dir},stdio:['ignore','pipe','inherit']});
  const ended=once(child,'exit');
  const [output]=await Promise.race([once(child.stdout,'data'),ended.then(()=>{throw new Error('Falha ao iniciar o piloto.');})]);
  const base=output.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  return {
    async call(path,body,cookie='') {
      const res=await fetch(base+'/api/'+path,{method:body?'POST':'GET',
        headers:{'Content-Type':'application/json',Cookie:cookie},body:body?JSON.stringify(body):undefined});
      const data=await res.json();
      assert.equal(res.status,200,path+' · '+(data.error||res.status));
      return {data,cookie:res.headers.get('set-cookie')?.split(';')[0]};
    },
    async close(){child.kill();await ended;}
  };
}

test('turno fictício da JV com professor e recepção, seguido de recuperação em outra instância',async t=>{
  const temp=await mkdtemp(join(tmpdir(),'pista-turno-'));
  const original=join(temp,'turno'), backup=join(temp,'turno.sqlite'), restored=join(temp,'restaurado');
  const servers=[];
  t.after(async()=>{
    await Promise.all(servers.map(server=>server.close()));
    if (dirname(resolve(temp))===resolve(tmpdir())) await rm(temp,{recursive:true,force:true});
  });
  const app=await start(original);servers.push(app);
  const password='senha-ficticia-do-turno';
  const owner=await app.call('auth/signup',{name:'Responsável do piloto',unitName:'JV Futevolei · Ensaio',email:'coord@example.test',password});
  const pilotPlan=assignTestPlan(original,'coord@example.test');
  const store=openDatabase(original);
  try{
    store.run("UPDATE platform_modules SET enabled=1 WHERE key='repasses'");
    store.run("INSERT INTO platform_plan_modules VALUES(?,'repasses')",pilotPlan);
  }finally{store.db.close();}
  for(const module of ['plans','ranking']){
    await app.call('module-extra',{module,action:'subscribe',price_cents:0},owner.cookie);
  }
  async function team(role,name) {
    const invite=await app.call('team-invite',{role},owner.cookie);
    const session=await app.call('auth/signup',{name,email:role+'@example.test',password,code:invite.data.code});
    return async (path,body)=>(await app.call(path,body,session.cookie)).data;
  }
  const teacher=await team('teacher','Professor do turno'), desk=await team('desk','Recepção do turno');
  for (const [kind,name,amount,lessons] of [['monthly','Mensal piloto',18000,null],['classes','Aula avulsa piloto',3000,1]]) {
    await teacher('plans',{kind,name,price_cents:amount,lessons});
  }
  for (const [name,planName] of [['Nina da Areia','Mensal piloto'],['Caio da Quadra','Aula avulsa piloto']]) {
    const state=await desk('students',{name,provider:'Particular',whatsapp:'11988880006'});
    const student=state.students.find(s=>s.name===name).id,plan=state.plans.find(p=>p.name===planName).id;
    await teacher('assign-plan',{student,plan,paid:true,event:'pix-'+student});
    await desk('private-presence',{student,event:'aula-'+student});
  }
  for (const provider of ['TotalPass','Wellhub']) {
    const member='JV-FICTICIO-'+provider.toUpperCase(),event='primeira-'+provider;
    let state=await desk('simulate',{provider,member,event,presence:false});
    assert.equal(state.visits.find(v=>v.event===event).status,'registration');
    const student=state.students.find(s=>s.name==='Nina da Areia').id;
    state=await desk('student-link',{student,provider,member});
    const arrival=state.visits.find(v=>v.event===event);
    assert.equal(arrival.status,'presence');
    await desk('presence',{id:arrival.id});
    const repeat={provider,member,event:'retorno-'+provider,presence:true};
    await desk('simulate',repeat);await desk('simulate',repeat);
  }
  const end=await desk('state');
  assert.equal(end.students.length,2);
  assert.equal(end.visits.length,6);
  assert.ok(end.visits.every(v=>v.status==='confirmed'));
  assert.equal(end.students.find(s=>s.name==='Caio da Quadra').remaining,0);
  assert.ok(end.students.find(s=>s.name==='Nina da Areia').plan_active);
  const rank=Object.values(end.ranking).flat();
  assert.equal(rank.length,2);assert.ok(rank.every(r=>r.position===1 && r.count===1));

  const indicatorPath='repasses/indicadores?month=2025-03&span=3';
  const bankPath='repasses/conciliacao';
  const statementPath='repasses/demonstrativos';
  const scope={provider:'Wellhub',month:'2025-03'};
  const report={...scope,date:'2025-04-02',visits:4,basis:'net',amount:6000,origin:'total',revision:0};
  const preview=await app.call(statementPath,report,owner.cookie);
  await app.call(statementPath,{...report,confirmation:preview.data.token},owner.cookie);
  await app.call(bankPath,{...scope,action:'deposit',date:report.date,reference:'Crédito JV',cents:4000,
    splits:[{month:scope.month,cents:4000}]},owner.cookie);
  const snapshot=(await app.call(indicatorPath,null,owner.cookie)).data;
  assert.equal(snapshot.totals.outstanding,2000);
  const database=(...args)=>exec(process.execPath,['scripts/banco.mjs',...args],{cwd,env:{...env,PISTA_DATA_DIR:original}});
  await database('backup',backup);
  await assert.rejects(database('backup',backup),/destino já existe/i);
  await assert.rejects(database('restore',backup,original),/destino já existe/i);
  const corrupt=join(temp,'invalido.sqlite');
  await writeFile(corrupt,'arquivo fictício');
  await assert.rejects(database('restore',corrupt,restored));
  await database('restore',backup,restored);
  const copy=await start(restored);servers.push(copy);
  const ownerLogin=await copy.call('auth/login',{email:'coord@example.test',password});
  assert.deepEqual((await copy.call(indicatorPath,null,ownerLogin.cookie)).data,snapshot);
  const login=await copy.call('auth/login',{email:'desk@example.test',password});
  const saved=(await copy.call('state',undefined,login.cookie)).data;
  for (const key of ['unit','role','plans','students','visits','ranking']) assert.deepEqual(saved[key],end[key],key);
  await copy.call('students',{name:'Teste de escrita na cópia',provider:'Particular',whatsapp:'11988880007'},login.cookie);
  assert.equal((await desk('state')).students.length,2);
});
