import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthlyRanking } from '../ranking.mjs';

test('ranking usa o mês de São Paulo, preserva empates e conta somente presenças particulares confirmadas',()=>{
  const visit=(id,name,at,changes={})=>({student_id:id,name,at:Date.parse(at),provider:'Particular',status:'confirmed',...changes});
  const first='2026-12-01T03:00:00Z';
  const ranking=monthlyRanking([
    visit(1,'Ana','2026-12-01T02:59:59Z'),visit(1,'Ana',first),visit(1,'Ana',first),
    visit(2,'Bia',first),visit(2,'Bia',first),visit(3,'Caio',first),
    visit(3,'Caio',first,{provider:'TotalPass'}),visit(3,'Caio',first,{provider:'Wellhub'}),
    visit(3,'Caio',first,{status:'reversed'}),visit(3,'Caio',first,{status:'expired'})
  ]);
  assert.deepEqual(ranking['2026-11'].map(r=>[r.student,r.count]),[[1,1]]);
  assert.deepEqual(ranking['2026-12'].map(r=>[r.student,r.count,r.position]),[[1,2,1],[2,2,1],[3,1,3]]);
});
