const features = {
  calendar:'Agenda', users:'Alunos', plans:'Planos de aula', ranking:'Ranking', link:'Integrações', repasses:'Repasses'
};
const icons = [...Object.keys(features),'directory','pulse','clock','pin','check'];

export function migrateModules({db,run}) {
  db.exec(`CREATE TABLE platform_modules (
    key TEXT PRIMARY KEY, name TEXT NOT NULL, icon TEXT NOT NULL,
    price_cents INTEGER NOT NULL DEFAULT 0 CHECK(price_cents>=0),
    enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1))
  );
  CREATE TABLE platform_plan_modules (
    plan INTEGER NOT NULL REFERENCES platform_plans(id),
    module TEXT NOT NULL REFERENCES platform_modules(key), PRIMARY KEY(plan,module)
  );
  CREATE TABLE customer_module_extras (
    customer INTEGER NOT NULL REFERENCES customer_accounts(owner),
    module TEXT NOT NULL REFERENCES platform_modules(key),
    price_cents INTEGER NOT NULL CHECK(price_cents>=0), PRIMARY KEY(customer,module)
  );
  ALTER TABLE platform_plans ADD COLUMN is_base INTEGER NOT NULL DEFAULT 0;
  CREATE UNIQUE INDEX only_base_plan ON platform_plans(is_base) WHERE is_base=1;`);
  for(const [key,name] of Object.entries(features)){
    if(key!=='repasses')run('INSERT INTO platform_modules(key,name,icon) VALUES(?,?,?)',key,name,key);
  }
  db.exec('INSERT INTO platform_plan_modules SELECT p.id,m.key FROM platform_plans p CROSS JOIN platform_modules m');
}

export function setupModules({one,run,query,field,reject,transaction},blocked=()=>false) {
  const list=()=>query('SELECT * FROM platform_modules ORDER BY name COLLATE NOCASE,key');
  const owner=unit=>one('SELECT account FROM unit_registrations WHERE unit=?',unit)?.account??null;
  function setEnabled(key,enabled){
    if(typeof enabled!=='boolean')reject(400,'Confira a disponibilidade.');
    if(!run('UPDATE platform_modules SET enabled=? WHERE key=?',Number(enabled),key).changes)reject(404,'Módulo inexistente.');
  }
  function save(key,body){
    if(!Object.hasOwn(features,key))reject(404,'Módulo inexistente.');
    const name=field(body.name);
    if(!icons.includes(body.icon) || (body.enabled!==undefined && typeof body.enabled!=='boolean'))reject(400,'Confira o ícone e a disponibilidade.');
    if(!Number.isSafeInteger(body.price_cents) || body.price_cents<0 || body.price_cents>99999999)reject(400,'Informe um valor mensal válido.');
    run('UPDATE platform_modules SET name=?,icon=?,price_cents=?,enabled=COALESCE(?,enabled) WHERE key=?',name,body.icon,body.price_cents,body.enabled===undefined?null:Number(body.enabled),key);
  }
  function forCustomer(customer){
    if(blocked(customer))return [];
    return query(`SELECT m.*, x.price_cents AS extra_cents,
        CASE WHEN ((? IS NULL OR (a.plan IS NULL AND c.legacy_module_access=1)) AND m.key!='repasses')
          OR pm.module IS NOT NULL THEN 1 ELSE 0 END AS included
      FROM platform_modules m LEFT JOIN customer_accounts c ON c.owner=?
      LEFT JOIN customer_plan_assignments a ON a.customer=c.owner
      LEFT JOIN platform_plan_modules pm ON pm.plan=a.plan AND pm.module=m.key
      LEFT JOIN customer_module_extras x ON x.customer=a.customer AND x.module=m.key
      ORDER BY m.name COLLATE NOCASE,m.key`,customer,customer);
  }
  function available(rows,key){
    return rows.some(m=>m.key===key && m.enabled && (m.included || m.extra_cents!==null));
  }
  function requireModule(unit,key){
    if(!available(forCustomer(owner(unit)),key))reject(403,'Módulo indisponível para esta conta.');
  }
  function changeExtra(customer,body){
    return transaction(()=>{
      if(blocked(customer))reject(403,'Regularize o plano antes de alterar módulos.');
      const m=forCustomer(customer).find(item=>item.key===body.module);
      if(!m)reject(404,'Módulo inexistente.');
      if(body.action==='cancel'){
        run('DELETE FROM customer_module_extras WHERE customer=? AND module=?',customer,m.key);
        return;
      }
      if(body.action!=='subscribe')reject(400,'Ação inválida.');
      if(!one('SELECT 1 FROM customer_plan_assignments WHERE customer=?',customer))reject(409,'Vincule um plano à conta antes de contratar adicionais.');
      if(!m.enabled || m.included)reject(409,'Este módulo não está disponível como adicional.');
      if(m.extra_cents!==null)return;
      if(m.price_cents!==body.price_cents)reject(409,'O preço mudou. Atualize a página e confirme o novo valor.');
      run('INSERT INTO customer_module_extras VALUES(?,?,?)',customer,m.key,m.price_cents);
    });
  }
  return {list,save,setEnabled,owner,forCustomer,available,requireModule,changeExtra};
}
