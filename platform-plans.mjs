export function createPlatformPlanTables(db) {
  db.exec(`CREATE TABLE platform_plans(
    id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE,
    monthly_cents INTEGER CHECK(monthly_cents>=0), annual_cents INTEGER CHECK(annual_cents>=0),
    trial_days INTEGER NOT NULL CHECK(trial_days>=0),
    CHECK(monthly_cents IS NOT NULL OR annual_cents IS NOT NULL)
  );
  CREATE TABLE customer_plan_assignments(
    customer INTEGER PRIMARY KEY REFERENCES customer_accounts(owner),
    plan INTEGER NOT NULL REFERENCES platform_plans(id), cycle TEXT NOT NULL CHECK(cycle IN ('monthly','annual')),
    price_cents INTEGER NOT NULL CHECK(price_cents>=0), trial_ends INTEGER
  );`);
}

export function migratePlanCatalog({db,one,run}){
  const unused=one(`SELECT p.id FROM platform_plans p WHERE is_base=1 AND name COLLATE BINARY='Plano Base'
    AND monthly_cents=1990 AND annual_cents IS NULL AND trial_days=0
    AND NOT EXISTS(SELECT 1 FROM customer_plan_assignments WHERE plan=p.id)
    AND NOT EXISTS(SELECT 1 FROM billing_orders WHERE plan=p.id)
    AND (SELECT COUNT(*) FROM platform_plan_modules WHERE plan=p.id)=2
    AND (SELECT COUNT(*) FROM platform_plan_modules WHERE plan=p.id AND module IN ('users','link'))=2`);
  if(unused){
    run('DELETE FROM platform_plan_modules WHERE plan=?',unused.id);
    run('DELETE FROM platform_plans WHERE id=?',unused.id);
  }
  db.exec(`DROP INDEX only_base_plan;
    ALTER TABLE platform_plans DROP COLUMN is_base;
    ALTER TABLE customer_accounts ADD COLUMN legacy_module_access INTEGER NOT NULL DEFAULT 0;
    UPDATE customer_accounts SET legacy_module_access=1 WHERE NOT EXISTS
      (SELECT 1 FROM customer_plan_assignments WHERE customer=customer_accounts.owner);`);
}

export function setupPlatformPlans({one,query,run,field,reject,transaction}) {
  function list(){
    const items=query('SELECT plan,module FROM platform_plan_modules ORDER BY module');
    return query('SELECT * FROM platform_plans ORDER BY name,id').map(plan=>({...plan,
      modules:items.filter(item=>item.plan===plan.id).map(item=>item.module)}));
  }
  function removeBundledExtras(){
    run(`DELETE FROM customer_module_extras AS x WHERE EXISTS(SELECT 1 FROM customer_plan_assignments a
      JOIN platform_plan_modules pm ON pm.plan=a.plan AND pm.module=x.module WHERE a.customer=x.customer)`);
  }
  function save(id,body){
    const name=field(body.name), monthly=body.monthly_cents??null, annual=body.annual_cents??null, days=body.trial_days??0;
    if(monthly===null && annual===null)reject(400,'Informe o valor mensal, o anual ou ambos.');
    for(const value of [monthly,annual]){
      if(value!==null && (!Number.isSafeInteger(value) || value<0 || value>99999999))reject(400,'Confira os valores em reais.');
    }
    if(!Number.isInteger(days) || days<0 || days>9999)reject(400,'Informe de 0 a 9999 dias inteiros de teste.');
    return transaction(()=>{
      if(id!==null && !one('SELECT id FROM platform_plans WHERE id=?',id))reject(404,'Plano não encontrado.');
      if(one('SELECT id FROM platform_plans WHERE name=? AND id<>?',name,id??0))reject(409,'Já existe um plano com esse nome.');
      if(id===null){
        id=Number(run('INSERT INTO platform_plans(name,monthly_cents,annual_cents,trial_days) VALUES(?,?,?,?)',name,monthly,annual,days).lastInsertRowid);
        if(body.modules===undefined)run("INSERT INTO platform_plan_modules SELECT ?,key FROM platform_modules WHERE key!='repasses'",id);
      }
      else {
        run('UPDATE platform_plans SET name=?,monthly_cents=?,annual_cents=?,trial_days=? WHERE id=?',name,monthly,annual,days,id);
      }
      if(body.modules!==undefined){
        const keys=query('SELECT key FROM platform_modules').map(m=>m.key);
        if(!Array.isArray(body.modules) || body.modules.some(k=>!keys.includes(k)))reject(400,'Selecione módulos válidos.');
        run('DELETE FROM platform_plan_modules WHERE plan=?',id);
        for(const key of new Set(body.modules))run('INSERT INTO platform_plan_modules VALUES(?,?)',id,key);
        removeBundledExtras();
      }
      return id;
    });
  }
  function assigned(customer){
    return one(`SELECT a.plan,p.name,a.cycle,a.price_cents,a.trial_ends FROM customer_plan_assignments a
      JOIN platform_plans p ON p.id=a.plan WHERE a.customer=?`,customer)??null;
  }
  function remove(id,expectedName){
    return transaction(()=>{
      const plan=one('SELECT name FROM platform_plans WHERE id=?',id);
      if(!plan)reject(404,'Plano não encontrado.');
      if(plan.name!==expectedName)reject(409,'O plano mudou. Atualize a lista antes de excluir.');
      if(one('SELECT 1 FROM customer_plan_assignments WHERE plan=? LIMIT 1',id))
        reject(409,'Há contas vinculadas a este plano. Em Contas clientes, altere o plano dessas contas antes de excluir.');
      if(one(`SELECT 1 FROM signup_orders s JOIN billing_orders o ON o.id=s.order_id
        WHERE o.plan=? AND o.status NOT IN ('failed','cancelled')`,id))
        reject(409,'Há uma contratação em andamento para este plano.');
      run('DELETE FROM platform_plan_modules WHERE plan=?',id);
      run('DELETE FROM platform_plans WHERE id=?',id);
    });
  }
  function assign(customer,body){
    if(!Number.isSafeInteger(body.plan) || !['annual','monthly'].includes(body.cycle))reject(400,'Selecione um plano e uma periodicidade.');
    return transaction(()=>{
      const plan=one('SELECT * FROM platform_plans WHERE id=?',body.plan);
      if(!plan)reject(404,'Plano não encontrado.');
      const previous=assigned(customer);
      if(previous?.plan===plan.id && previous.cycle===body.cycle)return previous;
      const price=body.cycle==='annual'?plan.annual_cents:plan.monthly_cents;
      if(price===null)reject(400,'Essa periodicidade não está disponível neste plano.');
      const trialEnd=plan.trial_days?Date.now()+plan.trial_days*86400000:null;
      run(`INSERT INTO customer_plan_assignments(customer,plan,cycle,price_cents,trial_ends) VALUES(?,?,?,?,?)
        ON CONFLICT(customer) DO UPDATE SET plan=excluded.plan,cycle=excluded.cycle,price_cents=excluded.price_cents`,
        customer,plan.id,body.cycle,price,trialEnd);
      removeBundledExtras();
      return assigned(customer);
    });
  }
  return {list,save,remove,assigned,assign};
}
