import {openDatabase} from '../database.mjs';

// Operational tests start with an explicitly contracted plan in their temporary database.
export function assignTestPlan(dir,email){
  const {db,one,run}=openDatabase(dir);
  try{
    db.exec('BEGIN');
    const plan=Number(run("INSERT INTO platform_plans(name,monthly_cents,trial_days) VALUES('Plano do piloto',1990,0)").lastInsertRowid);
    for(const key of ['users','link'])run('INSERT INTO platform_plan_modules VALUES(?,?)',plan,key);
    const customer=one('SELECT id FROM accounts WHERE email=?',email);
    run("INSERT INTO customer_plan_assignments VALUES(?,?,'monthly',1990,NULL)",customer.id,plan);
    db.exec('COMMIT');
    return plan;
  }finally{db.close();}
}
