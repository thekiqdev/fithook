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

export function setupPlatformPlans({one,query,run,field,reject,transaction}) {
  function list(){
    return query('SELECT * FROM platform_plans ORDER BY name,id');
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
      if(id===null)return Number(run('INSERT INTO platform_plans(name,monthly_cents,annual_cents,trial_days) VALUES(?,?,?,?)',name,monthly,annual,days).lastInsertRowid);
      run('UPDATE platform_plans SET name=?,monthly_cents=?,annual_cents=?,trial_days=? WHERE id=?',name,monthly,annual,days,id);
      return id;
    });
  }
  function assigned(customer){
    return one(`SELECT a.plan,p.name,a.cycle,a.price_cents,a.trial_ends FROM customer_plan_assignments a
      JOIN platform_plans p ON p.id=a.plan WHERE a.customer=?`,customer)??null;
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
      return assigned(customer);
    });
  }
  return {list,save,assigned,assign};
}
