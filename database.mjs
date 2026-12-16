import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { migratePlans } from './plans.mjs';
import { createOperatorTables, createOperatorActivity } from './integrations.mjs';
import { createBookingTables, createBookingLinks } from './bookings.mjs';
import { createIntegrationSettings } from './integration-settings.mjs';
import { createPlatformPlanTables, migratePlanCatalog } from './platform-plans.mjs';
import { migrateModules } from './platform-modules.mjs';
import { migrateBilling, migrateBillingMaster, migrateRecurring } from './billing.mjs';
import { migrateForecast } from './forecast.mjs';
import { migrateLedger } from './ledger.mjs';
import { migrateInvoiceIndex } from './invoices.mjs';
import { migrateHistory } from './history.mjs';
import { migratePayouts } from './payouts.mjs';
import { migrateStatements } from './statements.mjs';
import { migrateReconciliation } from './reconciliation.mjs';
import { migrateImportControls } from './operator-imports.mjs';
import { migrateOnboarding, migrateSignupTerms, migrateSignupConnections } from './onboarding.mjs';

export const providers = ['TotalPass', 'Wellhub'];

export function openDatabase(dir = process.env.PISTA_DATA_DIR || fileURLToPath(new URL('./.data/', import.meta.url))) {
  mkdirSync(dir, {recursive:true});
  const db = new DatabaseSync(join(dir,'pista.sqlite'));
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');
  const query = (sql, ...args) => db.prepare(sql).all(...args);
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  function createUnit(name) {
    const id = Number(run('INSERT INTO units(name,invite) VALUES(?,?)', name, randomUUID()).lastInsertRowid);
    for (const provider of providers) run('INSERT INTO connections(unit,provider) VALUES(?,?)', id, provider);
    return id;
  }
  return {db,one,query,run,createUnit};
}

function seedDemo({one,run,createUnit}) {
  if (!one('SELECT id FROM units LIMIT 1')) {
    const id = createUnit('Arena Central');
    createUnit('Estúdio Norte');
    const names = ['Marina Costa','Bruno Rocha','Lívia Santos','Caio Martins','Ana Ribeiro','Pedro Alves'];
    names.forEach((name, i) => {
      const provider = providers[i % 2], member = 'DEMO-' + (101 + i);
      run('INSERT INTO students(unit,name,provider,member) VALUES(?,?,?,?)', id,name,provider,member);
      run('INSERT INTO visits(unit,provider,member,event,at,presence,confirmed) VALUES(?,?,?,?,?,?,?)',
        id,provider,member,randomUUID(),Date.now() - (i + 1) * 60000, i !== 2 ? 1 : 0, i !== 2 ? 1 : 0);
    });
  }
  // Add the pilot alongside existing demo units, including on older local databases.
  if (one('SELECT id FROM units WHERE name=?','JV Futevolei')) return;
  const unit = createUnit('JV Futevolei');
  const roster = [
    ['Júlia Reis','Particular'], ['Luana Melo','Particular'],
    ['Rafael Lima','TotalPass'], ['Iara Duarte','Wellhub']
  ];
  roster.forEach(([name, provider], index) => {
    const member = 'JV-DEMO-' + (101 + index);
    const student = run('INSERT INTO students(unit,name,provider,member) VALUES(?,?,?,?)',unit,name,provider,member);
    if (provider === 'Particular') {
      run('INSERT INTO packages(student,lessons,price_cents) VALUES(?,?,?)',student.lastInsertRowid,8,16000);
    }
    if (index === 1 || index === 2) {
      run('INSERT INTO visits(unit,provider,member,event,at,presence,confirmed) VALUES(?,?,?,?,?,?,?)',
        unit,provider,member,randomUUID(),Date.now(),Number(index === 1),Number(index === 1));
    }
  });
}

function baseline(store, demo) {
  const {db,one,run,query} = store;
  db.exec(`
    CREATE TABLE IF NOT EXISTS units(id INTEGER PRIMARY KEY, name TEXT NOT NULL, invite TEXT NOT NULL UNIQUE, enrollment INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS connections(unit INTEGER REFERENCES units(id), provider TEXT, enabled INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(unit, provider));
    CREATE TABLE IF NOT EXISTS students(id INTEGER PRIMARY KEY, unit INTEGER REFERENCES units(id), name TEXT NOT NULL, provider TEXT NOT NULL, member TEXT NOT NULL, UNIQUE(unit,provider,member));
    CREATE TABLE IF NOT EXISTS visits(id INTEGER PRIMARY KEY, unit INTEGER REFERENCES units(id), provider TEXT NOT NULL, member TEXT NOT NULL, event TEXT NOT NULL, at INTEGER NOT NULL, presence INTEGER NOT NULL, confirmed INTEGER NOT NULL DEFAULT 0, UNIQUE(unit,provider,event));
    CREATE TABLE IF NOT EXISTS packages(student INTEGER PRIMARY KEY REFERENCES students(id), lessons INTEGER NOT NULL CHECK(lessons>0), price_cents INTEGER NOT NULL CHECK(price_cents>=0));
    CREATE TABLE IF NOT EXISTS pilot_observations(
      unit INTEGER NOT NULL REFERENCES units(id), day TEXT NOT NULL, task TEXT NOT NULL,
      result TEXT NOT NULL, note TEXT NOT NULL, revision INTEGER NOT NULL,
      PRIMARY KEY(unit,day,task)
    );
  `);
  const cols=query('PRAGMA table_info(students)').map(c=>c.name);
  for(const [name,type] of Object.entries({whatsapp:"TEXT NOT NULL DEFAULT ''",status:"TEXT NOT NULL DEFAULT 'active'",revision:'INTEGER NOT NULL DEFAULT 0'})) {
    if(!cols.includes(name))db.exec('ALTER TABLE students ADD COLUMN '+name+' '+type);
  }
  if(!query('PRAGMA table_info(visits)').some(c=>c.name==='former_student'))
    db.exec('ALTER TABLE visits ADD COLUMN former_student INTEGER REFERENCES students(id)');
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts(id INTEGER PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,salt TEXT NOT NULL,password_hash TEXT NOT NULL,recovery TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS private_units(unit INTEGER PRIMARY KEY REFERENCES units(id));
    CREATE TABLE IF NOT EXISTS team(account INTEGER REFERENCES accounts(id),unit INTEGER REFERENCES private_units(unit),role TEXT NOT NULL,PRIMARY KEY(account,unit));
    CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,account INTEGER NOT NULL REFERENCES accounts(id),expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS team_invites(hash TEXT PRIMARY KEY,unit INTEGER NOT NULL REFERENCES private_units(unit),role TEXT NOT NULL,expires INTEGER NOT NULL);
  `);
  createOperatorTables(db);
  if (demo) seedDemo(store);
  migratePlans(store);
  db.exec(`
    CREATE TABLE IF NOT EXISTS student_links(
      unit INTEGER NOT NULL REFERENCES units(id),
      student INTEGER NOT NULL REFERENCES students(id),
      provider TEXT NOT NULL CHECK(provider IN ('TotalPass','Wellhub')),
      member TEXT NOT NULL,
      PRIMARY KEY(unit,provider,member),
      UNIQUE(student,provider)
    );
    INSERT INTO student_links(unit,student,provider,member)
      SELECT unit,id,provider,member FROM students WHERE provider IN ('TotalPass','Wellhub')
      ON CONFLICT DO NOTHING;
  `);
  if (demo) {
    const demoUnit=one("SELECT u.id FROM units u LEFT JOIN private_units p ON p.unit=u.id WHERE u.name='JV Futevolei' AND p.unit IS NULL");
    if (demoUnit) {
      run("INSERT OR IGNORE INTO plans(unit,name,kind,price_cents) VALUES(?,'Mensal de futevôlei','monthly',18000)",demoUnit.id);
      run("INSERT OR IGNORE INTO plans(unit,name,kind,price_cents,lessons) VALUES(?,'Aula avulsa','classes',3000,1)",demoUnit.id);
    }
  }
}

export function migrateDatabase(store, {demo=!process.env.PISTA_PUBLIC_ORIGIN && process.env.NODE_ENV !== 'production'}={}) {
  const {db} = store;
  db.exec('BEGIN IMMEDIATE');
  try {
    const version = store.one('PRAGMA user_version').user_version;
    if (version > 23) throw new Error('O banco exige uma versão mais recente do fithook.');
    if (version === 0) {
      baseline(store, demo);
      db.exec('PRAGMA user_version=1');
    }
    if (version < 2) {
      createBookingTables(db);
      db.exec('PRAGMA user_version=2');
    }
    if (version < 3) {
      db.exec(`
        CREATE TABLE platform_admins(account INTEGER PRIMARY KEY REFERENCES accounts(id));
        CREATE TABLE unit_registrations(
          unit INTEGER PRIMARY KEY REFERENCES private_units(unit), account INTEGER NOT NULL REFERENCES accounts(id),
          created_at INTEGER NOT NULL, request_id TEXT, UNIQUE(account,request_id)
        );
        PRAGMA user_version=3;
      `);
    }
    if (version < 4) {
      db.exec(`
        INSERT INTO unit_registrations(unit,account,created_at)
          SELECT t.unit,MIN(t.account),0 FROM team t
          WHERE t.role='admin' AND NOT EXISTS(SELECT 1 FROM unit_registrations r WHERE r.unit=t.unit)
          GROUP BY t.unit;
        CREATE TABLE customer_accounts(owner INTEGER PRIMARY KEY REFERENCES accounts(id), name TEXT NOT NULL,
          internal INTEGER NOT NULL DEFAULT 0 CHECK(internal IN (0,1)));
        INSERT INTO customer_accounts(owner,name)
          SELECT a.id,a.name FROM accounts a WHERE EXISTS(SELECT 1 FROM unit_registrations r WHERE r.account=a.id);
        PRAGMA user_version=4;
      `);
    }
    if(version<5){
      createIntegrationSettings(db);
      db.exec('PRAGMA user_version=5');
    }
    if(version<6){
      createPlatformPlanTables(db);
      db.exec('PRAGMA user_version=6');
    }
    if(version<7){
      migrateModules(store);
      db.exec('PRAGMA user_version=7');
    }
    if(version<8){
      migrateBilling(db);
      db.exec('PRAGMA user_version=8');
    }
    if(version<9){
      migratePlanCatalog(store);
      db.exec('PRAGMA user_version=9');
    }
    if(version<10){
      migrateInvoiceIndex(db);
      db.exec('PRAGMA user_version=10');
    }
    if(version<11){
      migrateBillingMaster(db);
      db.exec('PRAGMA user_version=11');
    }
    if(version<12){
      createOperatorActivity(db);
      createBookingLinks(db);
      db.exec(`INSERT INTO platform_modules(key,name,icon,enabled) VALUES('repasses','Repasses','repasses',0);
        PRAGMA user_version=12;`);
    }
    if(version<13){
      migrateHistory(db);
      db.exec('PRAGMA user_version=13');
    }
    if(version<14){
      migratePayouts(db);
      db.exec('PRAGMA user_version=14');
    }
    if(version<15){
      migrateStatements(db);
      db.exec('PRAGMA user_version=15');
    }
    if(version<16){
      migrateReconciliation(db);
      db.exec('PRAGMA user_version=16');
    }
    if(version<17){
      migrateImportControls(db);
      db.exec('PRAGMA user_version=17');
    }
    if(version<18){
      migrateOnboarding(db);
      db.exec('PRAGMA user_version=18');
    }
    if(version<19){
      migrateSignupTerms(db);
      db.exec('PRAGMA user_version=19');
    }
    if(version<20){
      migrateSignupConnections(db);
      db.exec('PRAGMA user_version=20');
    }
    if(version<21){
      db.exec(`CREATE TABLE signup_home_dismissals(
        unit INTEGER PRIMARY KEY REFERENCES unit_registrations(unit), dismissed_at INTEGER NOT NULL
      );
      PRAGMA user_version=21;`);
    }
    if(version<22){
      db.exec(`ALTER TABLE signup_terms ADD COLUMN first_home_at INTEGER;
        ALTER TABLE signup_terms ADD COLUMN activation TEXT CHECK(activation IN ('free','trial','sandbox'));
        UPDATE signup_terms SET activation='trial' WHERE trial_days>0;
        PRAGMA user_version=22;`);
    }
    if(version<23){
      migrateRecurring(db);
      db.exec(`ALTER TABLE signup_preferences ADD COLUMN from_account INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE signup_terms RENAME COLUMN activation TO previous_activation;
        ALTER TABLE signup_terms ADD COLUMN activation TEXT CHECK(activation IN ('free','trial','sandbox','paid'));
        UPDATE signup_terms SET activation=previous_activation;
        ALTER TABLE signup_terms DROP COLUMN previous_activation;
        PRAGMA user_version=23;`);
    }
    migrateLedger(db);
    migrateForecast(db);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
