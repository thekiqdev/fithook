const providers=['TotalPass','Wellhub'];

export function migrateImportControls(db){
  db.exec(`CREATE TABLE operator_import_controls(
    id INTEGER PRIMARY KEY,unit INTEGER NOT NULL REFERENCES units(id),provider TEXT NOT NULL,
    paused INTEGER NOT NULL CHECK(paused IN (0,1)),actor INTEGER NOT NULL REFERENCES accounts(id),created INTEGER NOT NULL
  );
  CREATE INDEX operator_import_state ON operator_import_controls(unit,provider,id DESC);`);
}
export function importControl(one,unit,provider){
  const record=one('SELECT id,paused,created FROM operator_import_controls WHERE unit=? AND provider=? ORDER BY id DESC LIMIT 1',unit,provider);
  return {revision:record?.id??0,paused:!!record?.paused,created:record?.created??null};
}
export function requireImports(one,unit,provider){
  if(importControl(one,unit,provider).paused)
    throw Object.assign(Error('Importação de arquivos da '+provider+' pausada. Confira Financeiro → Indicadores → Fontes e importações.'),{status:409});
}
export function setImportControl({one,run,transaction,reject},unit,actor,{provider,revision,paused}){
  if(!providers.includes(provider)||typeof paused!=='boolean')reject(400,'Confira a operadora e a ação.');
  return transaction(()=>{
    const current=importControl(one,unit,provider);
    if(current.revision!==revision)reject(409,'A configuração mudou. Atualize o painel.');
    if(current.paused!==paused)run('INSERT INTO operator_import_controls(unit,provider,paused,actor,created) VALUES(?,?,?,?,?)',
      unit,provider,Number(paused),actor,Date.now());
    return importControl(one,unit,provider);
  });
}
