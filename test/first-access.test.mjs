import test from 'node:test';
import assert from 'node:assert/strict';
import {firstAccess,realVisit} from '../public/first-access.js';

function unit(...keys){
  return {subscription:{homeGuide:true},unit:{enrollment:1},modules:keys.map(key=>({key})),
    students:[],plans:[],visits:[],connections:[{provider:'TotalPass'},{provider:'Wellhub'}]};
}
const action=state=>firstAccess(state)?.steps[0]?.[3];

test('guia respeita os módulos, os cadastros pausados e o vínculo particular',()=>{
  const s=unit('users','plans');
  assert.equal(action(s),'new');
  assert.deepEqual(firstAccess(s).pending,[]);
  s.unit.enrollment=0;
  assert.equal(action(s),'#alunos');
  s.unit.enrollment=1;
  s.students.push({status:'paused'});
  assert.equal(action(s),'#alunos');
  s.students[0].status='active';
  assert.equal(action(s),'createplan');
  s.plans.push({id:17});
  assert.equal(action(s),'assign:17');
  s.plans.push({id:19});
  assert.equal(action(s),'#planos');
  s.students[0].plan_active=true;
  assert.equal(action(s),'court');
  s.visits.push({status:'confirmed',provider:'Particular'});
  assert.equal(firstAccess(s),null);
  s.visits[0].status='reversed';
  assert.equal(action(s),'court');
  assert.equal(firstAccess(unit('ranking')),null);
});

test('pendências acompanham conexões e independem da primeira presença',()=>{
  const s=unit('link');
  assert.equal(firstAccess(s).pending.length,2);
  Object.assign(s.connections[0],{ready:true,environment:'sandbox'});
  assert.equal(action(s),'#integracoes');
  assert.deepEqual(firstAccess(s).pending,[s.connections[1]]);
  const visit={provider:'TotalPass',status:'confirmed',outcome:'confirmed',environment:'production'};
  for(const change of [{environment:null},{environment:'sandbox'},{status:'reversed'},{outcome:'sending'}]){
    assert.equal(realVisit({...visit,...change}),false);
  }
  s.connections[0].environment='production';
  assert.match(firstAccess(s).steps[0][1],/TotalPass/);
  s.visits.push(visit);
  assert.deepEqual(firstAccess(s),{first:false,steps:[],pending:[s.connections[1]]});
  s.connections[1].ready=true;
  assert.equal(firstAccess(s),null);
});

test('sem orientações para equipe, contas antigas, acesso bloqueado ou guia dispensado',()=>{
  const s=unit('users','link');
  assert.equal(firstAccess({...s,entitlement:{blocked:true}}),null);
  for(const subscription of [undefined,null,{homeGuide:null},{homeGuide:false}]){
    assert.equal(firstAccess({...s,subscription}),null);
  }
});
