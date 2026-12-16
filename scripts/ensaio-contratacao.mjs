import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const [backup,...extra]=process.argv.slice(2);
if(!backup||extra.length)throw Error('Use npm run ensaio:contratacao -- <backup SQLite>');
const root=mkdtempSync(join(tmpdir(),'fithook-ensaio-'));
const copy=join(root,'copia'),restored=join(root,'restaurado'),snapshot=join(root,'migrado.sqlite');
const dbPath=folder=>join(folder,'pista.sqlite');
function run(script,...args){
  execFileSync(process.execPath,[fileURLToPath(new URL(script,import.meta.url)),...args],{
    env:{...process.env,PISTA_DATA_DIR:copy,NODE_ENV:'production'},windowsHide:true,stdio:'pipe'
  });
}
// Check content independently of row order. Never print records or hashes.
function inspect(path){
  const db=new DatabaseSync(path,{readOnly:true});
  try{
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
    assert.ok(!db.prepare('PRAGMA foreign_key_check').get(),'Referência inválida no banco.');
    const tables={};
    for(const {name} of db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'").all()){
      const rows=[],sql='SELECT * FROM "'+name.replaceAll('"','""')+'"';
      for(const data of db.prepare(sql).iterate())rows.push(createHash('sha256').update(JSON.stringify(data)).digest('hex'));
      tables[name]={count:rows.length,hash:createHash('sha256').update(rows.sort().join('')).digest('hex')};
    }
    return {version:db.prepare('PRAGMA user_version').get().user_version,tables};
  }finally{db.close();}
}
function compare(a,b){
  assert.equal(a.version,b.version);
  assert.equal(Object.keys(a.tables).length,Object.keys(b.tables).length);
  for(const [name,t] of Object.entries(a.tables))assert.ok(t.hash===b.tables[name]?.hash,'Divergência em '+name);
}
try{
  const before=inspect(resolve(backup));
  run('banco.mjs','restore',resolve(backup),copy);
  compare(before,inspect(dbPath(copy)));
  run('migrate.mjs');
  const after=inspect(dbPath(copy));
  for(const name of ['accounts','units','customer_accounts','unit_registrations','students','visits','billing_orders','billing_invoices','signup_terms']){
    if(before.tables[name])assert.equal(after.tables[name]?.count,before.tables[name].count,'Contagem alterada em '+name);
  }
  run('migrate.mjs');
  compare(after,inspect(dbPath(copy)));
  run('banco.mjs','backup',snapshot);
  run('banco.mjs','restore',snapshot,restored);
  compare(after,inspect(dbPath(restored)));
  console.log(`Migração v${before.version} → v${after.version}, repetição e restauração verificadas. Conteúdo preservado nas ${Object.keys(after.tables).length} tabelas do banco migrado.`);
}finally{
  rmSync(root,{recursive:true,force:true,maxRetries:3});
}
