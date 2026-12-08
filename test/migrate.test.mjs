import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase, migrateDatabase } from '../database.mjs';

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
  assert.equal(one('PRAGMA user_version').user_version,1);
  assert.equal(one('SELECT COUNT(*) AS n FROM units').n,1);
  assert.equal(one('SELECT whatsapp FROM students WHERE id=1').whatsapp,'5511999990000');
  assert.equal(one('SELECT COUNT(*) AS n FROM sales').n,1);
  assert.equal(one('SELECT lessons FROM plans').lessons,8);
});
