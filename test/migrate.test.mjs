import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase, migrateDatabase } from '../database.mjs';
import { createPlatformPlanTables } from '../platform-plans.mjs';
import {migrateModules,setupModules} from '../platform-modules.mjs';
import {migrateBilling} from '../billing.mjs';

test('v9 remove só o modelo original sem uso e preserva acesso legado',t=>{
  for(const scenario of ['original','personalizado','vinculado','com pedido']){
    const dir=mkdtempSync(join(tmpdir(),'fithook-catalogo-'));
    const store=openDatabase(dir),{db,one,run}=store;
    t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
    db.exec('CREATE TABLE customer_accounts(owner INTEGER PRIMARY KEY); INSERT INTO customer_accounts VALUES(1)');
    createPlatformPlanTables(db);migrateModules(store);migrateBilling(db);
    db.exec(`INSERT INTO platform_plans VALUES(1,'Plano Base',1990,NULL,0,1);
      INSERT INTO platform_plan_modules VALUES(1,'users'),(1,'link'); PRAGMA user_version=8;`);
    if(scenario==='personalizado')run("UPDATE platform_plans SET name='Clube'");
    if(scenario==='vinculado')run("INSERT INTO customer_plan_assignments VALUES(1,1,'monthly',1990,NULL)");
    if(scenario==='com pedido')run(`INSERT INTO billing_orders(id,owner,plan,name,cycle,cents,method,modules,due,accepted_at,status)
      VALUES('teste',1,1,'Plano Base','monthly',1990,'PIX','[]','2026-12-10',1,'pending')`);
    migrateDatabase(store);migrateDatabase(store);
    assert.equal(one('SELECT COUNT(*) AS n FROM platform_plans').n,scenario==='original'?0:1);
    if(scenario==='vinculado')assert.equal(one('SELECT plan FROM customer_plan_assignments').plan,1);
    const catalog=setupModules(store);
    assert.ok(catalog.available(catalog.forCustomer(1),'users'));
    run('INSERT INTO customer_accounts(owner) VALUES(2)');
    assert.ok(!catalog.available(catalog.forCustomer(2),'users'));
  }
});

test('mantém os módulos e o preço das contas migradas de um catálogo v6 com Plano Base existente',t=>{
  const dir=mkdtempSync(join(tmpdir(),'fithook-modulos-migrate-'));
  const store=openDatabase(dir),{db,one}=store;
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
  db.exec('CREATE TABLE customer_accounts(owner INTEGER PRIMARY KEY); INSERT INTO customer_accounts VALUES(1)');
  createPlatformPlanTables(db);
  db.exec(`INSERT INTO platform_plans VALUES(7,'Plano Base',3500,NULL,0);
    INSERT INTO customer_plan_assignments VALUES(1,7,'monthly',3000,NULL); PRAGMA user_version=6;`);
  migrateDatabase(store);migrateDatabase(store);
  assert.equal(one('SELECT price_cents FROM customer_plan_assignments WHERE customer=1').price_cents,3000);
  assert.equal(one('SELECT COUNT(*) AS n FROM platform_plan_modules WHERE plan=7').n,5);
  assert.equal(one('SELECT COUNT(*) AS n FROM platform_plans').n,1);
  assert.equal(one('SELECT monthly_cents FROM platform_plans WHERE id=7').monthly_cents,3500);
});

test('acrescenta a agenda em uma base versão 1 e preserva os vínculos existentes', t=>{
  const dir=mkdtempSync(join(tmpdir(),'fithook-agenda-migrate-'));
  const store=openDatabase(dir),{db,one}=store;
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
  db.exec(`CREATE TABLE accounts(id INTEGER PRIMARY KEY,name TEXT);
    CREATE TABLE team(account INTEGER,unit INTEGER,role TEXT);
    CREATE TABLE private_units(unit INTEGER PRIMARY KEY); INSERT INTO private_units VALUES(17);
    INSERT INTO accounts VALUES(9,'Titular anterior'); INSERT INTO team VALUES(9,17,'admin'); PRAGMA user_version=1;`);
  migrateDatabase(store);
  db.exec("INSERT INTO booking_sources VALUES(17,'Wellhub','sandbox:123',1)");
  migrateDatabase(store);
  assert.equal(one("SELECT unit FROM booking_sources WHERE identity='sandbox:123'").unit,17);
  assert.equal(one('SELECT COUNT(*) AS n FROM booking_details_queue').n,0);
  assert.equal(one('SELECT account FROM unit_registrations WHERE unit=17').account,9);
  assert.equal(one('SELECT name FROM customer_accounts WHERE owner=9').name,'Titular anterior');
});

test('migra uma base anterior e permite repetir sem duplicar planos ou alunos', t => {
  const dir=mkdtempSync(join(tmpdir(),'fithook-migrate-'));
  const store=openDatabase(dir);
  const {db,one}=store;
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
  db.exec(`
    CREATE TABLE units(id INTEGER PRIMARY KEY,name TEXT,invite TEXT UNIQUE,enrollment INTEGER DEFAULT 1);
    CREATE TABLE students(id INTEGER PRIMARY KEY,unit INTEGER,name TEXT,provider TEXT,member TEXT,UNIQUE(unit,provider,member));
    CREATE TABLE packages(student INTEGER PRIMARY KEY,lessons INTEGER,price_cents INTEGER);
    INSERT INTO units VALUES(1,'Unidade de teste','convite',1);
    INSERT INTO students VALUES(1,1,'Aluna de teste','Particular','teste');
    INSERT INTO packages VALUES(1,8,16000);
  `);
  migrateDatabase(store,{demo:false});
  db.exec("UPDATE students SET whatsapp='5511999990000' WHERE id=1");
  migrateDatabase(store,{demo:false});
  assert.equal(one('PRAGMA user_version').user_version,23);
  assert.equal(one('SELECT COUNT(*) n FROM signup_home_dismissals').n,0);
  assert.equal(one('SELECT COUNT(*) n FROM signup_connections').n,0);
  assert.equal(one('SELECT COUNT(*) n FROM signup_terms').n,0);
  assert.equal(one('SELECT COUNT(*) n FROM signup_preferences').n,0);
  assert.equal(one('SELECT COUNT(*) n FROM operator_import_controls').n,0);
  assert.equal(one('SELECT COUNT(*) n FROM payout_locked').n,0);
  assert.equal(one('SELECT COUNT(*) n FROM payout_statements').n,0);
  assert.equal(one('SELECT COUNT(*) n FROM payout_contracts').n,0);
  assert.equal(one('SELECT COUNT(*) n FROM imported_visits').n,0);
  assert.equal(one('SELECT COUNT(*) AS n FROM platform_plans').n,0);
  assert.equal(one('SELECT COUNT(*) AS n FROM platform_modules').n,6);
  assert.equal(one("SELECT enabled FROM platform_modules WHERE key='repasses'").enabled,0);
  assert.equal(one("SELECT COUNT(*) AS n FROM platform_plan_modules WHERE module='repasses'").n,0);
  assert.equal(one('SELECT COUNT(*) AS n FROM units').n,1);
  assert.equal(one('SELECT whatsapp FROM students WHERE id=1').whatsapp,'5511999990000');
  assert.equal(one('SELECT COUNT(*) AS n FROM sales').n,1);
  assert.equal(one('SELECT lessons FROM plans').lessons,8);
});
