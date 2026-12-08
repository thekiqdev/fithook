import { DatabaseSync } from 'node:sqlite';
import { linkSync, mkdirSync, mkdtempSync, rmdirSync, unlinkSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function checkDatabase(path) {
  const db=new DatabaseSync(path,{readOnly:true});
  try {
    db.prepare('SELECT u.id,s.id,v.id,p.id FROM units u, students s, visits v, plans p LIMIT 0').all();
    if (db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok' || db.prepare('PRAGMA foreign_key_check').get()) {
      throw new Error('O arquivo falhou na verificação de integridade.');
    }
  } finally { db.close(); }
}

function snapshot(source, destination) {
  const staging=mkdtempSync(join(dirname(destination),'.pista-copia-'));
  const temp=join(staging,'pista.sqlite');
  try {
    const db=new DatabaseSync(source,{readOnly:true});
    try {
      db.exec('PRAGMA busy_timeout=5000');
      db.prepare('VACUUM INTO ?').run(temp);
    } finally { db.close(); }
    checkDatabase(temp);
    // Publish the verified snapshot atomically, even if another job chose the same name.
    linkSync(temp,destination);
  } finally {
    if (existsSync(temp)) unlinkSync(temp);
    rmdirSync(staging);
  }
}

const [action,filename,folder,...rest]=process.argv.slice(2);
try {
  if (action==='backup' && filename && !folder) {
    const source=join(process.env.PISTA_DATA_DIR || fileURLToPath(new URL('../.data/',import.meta.url)),'pista.sqlite');
    snapshot(source,resolve(filename));
    console.log('Backup verificado em '+resolve(filename));
  } else if (action==='restore' && filename && folder && !rest.length) {
    checkDatabase(resolve(filename));
    const destination=resolve(folder);
    mkdirSync(destination);
    try { snapshot(resolve(filename),join(destination,'pista.sqlite')); }
    catch(err) { rmdirSync(destination); throw err; }
    console.log('Banco restaurado e verificado em '+destination);
  } else {
    throw new Error('Use npm run backup -- <arquivo-novo> ou npm run restore -- <backup> <pasta-nova>.');
  }
} catch(err) {
  console.error(err.code==='EEXIST'?'O destino já existe. Escolha outro nome.':err.message);
  process.exitCode=1;
}
