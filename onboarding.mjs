import {createHash} from 'node:crypto';

export function migrateOnboarding(db){
  db.exec(`ALTER TABLE platform_plans ADD COLUMN public_id TEXT;
    UPDATE platform_plans SET public_id=lower(hex(randomblob(16)));
    CREATE UNIQUE INDEX plan_public_id ON platform_plans(public_id);
    CREATE TRIGGER new_plan_public_id AFTER INSERT ON platform_plans WHEN NEW.public_id IS NULL
      BEGIN UPDATE platform_plans SET public_id=lower(hex(randomblob(16))) WHERE id=NEW.id; END;
    CREATE TABLE signup_preferences(
      customer INTEGER PRIMARY KEY REFERENCES customer_accounts(owner),
      offer TEXT, cycle TEXT CHECK(cycle IN ('monthly','annual')),
      revision TEXT, saved_at INTEGER
    );`);
}

export function migrateSignupTerms(db){
  db.exec(`ALTER TABLE signup_preferences ADD COLUMN checkout_at INTEGER;
    CREATE TABLE signup_terms(
      customer INTEGER PRIMARY KEY REFERENCES customer_accounts(owner),
      started_at INTEGER NOT NULL, trial_days INTEGER NOT NULL CHECK(trial_days BETWEEN 0 AND 9999)
    );
    CREATE TABLE signup_orders(
      order_id TEXT PRIMARY KEY REFERENCES billing_orders(id), offer TEXT NOT NULL, revision TEXT NOT NULL
    );`);
}

export function migrateSignupConnections(db){
  db.exec(`CREATE TABLE signup_connections(
    unit INTEGER PRIMARY KEY REFERENCES unit_registrations(unit),
    totalpass TEXT CHECK(totalpass IN ('connected','later')),
    wellhub TEXT CHECK(wellhub IN ('connected','later')),
    CHECK(wellhub IS NULL OR totalpass IS NOT NULL)
  );`);
}

const day=86400000;
const localDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'});
function cycleEnd(due,cycle){
  const [y,m,d]=due.split('-').map(Number),next=m-1+(cycle==='annual'?12:1);
  const last=new Date(Date.UTC(y,next+1,0)).getUTCDate();
  return new Date(Date.UTC(y,next,Math.min(last,d))).toISOString().slice(0,10);
}

export function setupOnboarding({one,run,transaction,reject},plans,modules,localPilot,now=Date.now){
  function catalog(){
    const active=new Map(modules.list().filter(m=>m.enabled).map(m=>[m.key,m.name]));
    return plans.list().map(({public_id:id,name,monthly_cents,annual_cents,trial_days,modules:keys})=>{
      const offer={id,name,monthly_cents,annual_cents,trial_days,modules:keys.filter(k=>active.has(k)).map(k=>active.get(k))};
      const revision=createHash('sha256').update(JSON.stringify(offer)).digest('hex');
      return {...offer,revision};
    });
  }
  // Called inside the signup transaction. The preference never grants access.
  function start(customer,choice){
    // Older clients may submit just the profile. Public signups must still choose a plan.
    if(choice===undefined){
      if(localPilot)return;
      choice={};
    }
    if(!choice||typeof choice!=='object'||Array.isArray(choice))reject(400,'Confira o plano selecionado.');
    const {offer=null,cycle=null,revision=null}=choice;
    if(offer===null?(cycle!==null||revision!==null):
       (typeof offer!=='string'||!/^[a-f0-9]{32}$/.test(offer)||!['monthly','annual'].includes(cycle)||
        typeof revision!=='string'||!/^[a-f0-9]{64}$/.test(revision)))reject(400,'Confira o plano selecionado.');
    run('INSERT INTO signup_preferences(customer,offer,cycle,revision) VALUES(?,?,?,?)',customer,offer,cycle,revision);
  }
  function progress(customer){
    const saved=one(`SELECT offer,cycle,revision,saved_at,checkout_at FROM signup_preferences
      WHERE customer=? AND NOT EXISTS(SELECT 1 FROM customer_plan_assignments WHERE customer=?)`,customer,customer);
    if(!saved)return null;
    const offers=catalog();
    return {...saved,offers,complete:saved.saved_at!==null};
  }
  function save(customer,body){
    return transaction(()=>{
      const current=progress(customer);
      if(!current)reject(403,'Cadastro indisponível para esta conta.');
      if(current.complete)reject(409,'A escolha já foi salva. Atualize a página.');
      const plan=current.offers.find(p=>p.id===body.offer);
      if(!plan||plan.revision!==body.revision||!['monthly','annual'].includes(body.cycle)||plan[body.cycle+'_cents']==null)
        reject(409,'Esta oferta mudou. Confira os planos disponíveis.');
      run('UPDATE signup_preferences SET offer=?,cycle=?,revision=?,saved_at=? WHERE customer=?',
        plan.id,body.cycle,plan.revision,Date.now(),customer);
      return {ok:true};
    });
  }
  function activate(customer,plan,cycle,price,days,time,setupConnections=true,source='sandbox'){
    const end=days?time+days*day:null;
    run('INSERT INTO signup_terms(customer,started_at,trial_days,activation) VALUES(?,?,?,?)',
      customer,time,days,days?'trial':price?source:'free');
    run('INSERT INTO customer_plan_assignments(customer,plan,cycle,price_cents,trial_ends) VALUES(?,?,?,?,?)',
      customer,plan,cycle,price,end);
    if(setupConnections&&modules.available(modules.forCustomer(customer),'link')){
      run(`INSERT INTO signup_connections(unit) SELECT unit FROM unit_registrations
        WHERE account=? ORDER BY created_at,unit LIMIT 1`,customer);
    }
  }
  function connections(customer,unit){
    const row=one(`SELECT totalpass,wellhub FROM signup_connections s JOIN unit_registrations r USING(unit)
      WHERE r.account=? AND s.unit=?`,customer,unit);
    if(!row)return null;
    return {...row,provider:!row.totalpass?'TotalPass':!row.wellhub?'Wellhub':null};
  }
  function requireStep(customer,unit,provider){
    if(!['TotalPass','Wellhub'].includes(provider)||connections(customer,unit)?.provider!==provider)
      reject(409,'A etapa de configuração mudou. Atualize a página.');
  }
  function homeGuide(customer,unit){
    const row=one(`SELECT d.dismissed_at FROM unit_registrations r JOIN signup_terms s ON s.customer=r.account
      LEFT JOIN signup_home_dismissals d ON d.unit=r.unit WHERE r.unit=? AND r.account=?`,unit,customer);
    return row?row.dismissed_at===null:null;
  }
  function needsFirstHome(customer){
    return !!one('SELECT 1 FROM signup_terms WHERE customer=? AND first_home_at IS NULL',customer);
  }
  function recordHome(customer,unit){
    const entitlement=access(customer);
    if(homeGuide(customer,unit)===null||!entitlement||entitlement.blocked||
      (connections(customer,unit)?.provider&&modules.available(modules.forCustomer(customer),'link')))
      reject(403,'Conclua a configuração antes do primeiro acesso.');
    run('UPDATE signup_terms SET first_home_at=? WHERE customer=? AND first_home_at IS NULL',now(),customer);
  }
  function pilotSummary(){
    const totals=one(`SELECT count(*) AS started,
      count(*) FILTER(WHERE t.customer IS NOT NULL OR p.checkout_at IS NOT NULL) AS confirmed,
      count(t.first_home_at) AS opened,
      count(*) FILTER(WHERE t.activation='trial') AS trial,
      count(*) FILTER(WHERE t.activation='free') AS free,
      count(*) FILTER(WHERE t.activation='sandbox') AS sandbox
      FROM signup_preferences p LEFT JOIN signup_terms t USING(customer)`);
    const choices=one(`SELECT
      count(*) FILTER(WHERE totalpass='connected') AS tpConnected,
      count(*) FILTER(WHERE totalpass='later') AS tpLater,
      count(*) FILTER(WHERE wellhub='connected') AS wellConnected,
      count(*) FILTER(WHERE wellhub='later') AS wellLater FROM signup_connections`);
    const {pending}=one(`SELECT count(DISTINCT o.owner) AS pending FROM signup_orders s
      JOIN billing_orders o ON o.id=s.order_id JOIN billing_invoices i ON i.order_id=o.id
      WHERE o.status NOT IN ('failed','cancelled') AND i.status IN ('PENDING','OVERDUE')`);
    return {...totals,...choices,pending};
  }
  function setHomeGuide(customer,unit,show){
    if(typeof show!=='boolean')reject(400,'Escolha se deseja mostrar as orientações.');
    if(homeGuide(customer,unit)===null||access(customer)?.blocked)reject(403,'Orientações indisponíveis para esta unidade.');
    if(show)run('DELETE FROM signup_home_dismissals WHERE unit=?',unit);
    else run('INSERT OR IGNORE INTO signup_home_dismissals(unit,dismissed_at) VALUES(?,?)',unit,now());
  }
  function advance(customer,unit,provider,action,ready){
    return transaction(()=>{
      requireStep(customer,unit,provider);
      if(!['connected','later'].includes(action))reject(400,'Escolha como continuar.');
      if(action==='connected'&&!ready)reject(409,'A conexão ainda não foi confirmada. Atualize a página.');
      const column=provider==='TotalPass'?'totalpass':'wellhub';
      run('UPDATE signup_connections SET '+column+'=? WHERE unit=?',ready?'connected':'later',unit);
    });
  }
  function confirm(customer,body,checkoutEnabled,fromAccount=false){
    return transaction(()=>{
      if(fromAccount){
        if(plans.assigned(customer)||one('SELECT 1 FROM signup_terms WHERE customer=?',customer)||
           one('SELECT 1 FROM signup_preferences WHERE customer=?',customer))
          reject(409,'Confira o plano atual da conta.');
        start(customer,{});
        run('UPDATE signup_preferences SET from_account=1 WHERE customer=?',customer);
      }
      const current=progress(customer);
      if(!current)reject(409,'Confira o plano atual da conta.');
      if((body.checkoutAt??null)!==current.checkout_at)
        reject(409,'A escolha mudou em outra aba. Confira o plano atualizado antes de continuar.');
      if(one("SELECT 1 FROM billing_orders WHERE owner=? AND status NOT IN ('failed','cancelled')",customer))
        reject(409,'Consulte a cobrança em andamento.');
      const offer=current.offers.find(p=>p.id===body.offer);
      const {cycle}=body;
      if(!offer||offer.revision!==body.revision||!['monthly','annual'].includes(cycle)||offer[cycle+'_cents']==null)
        reject(409,'Esta oferta mudou. Confira os planos disponíveis.');
      if(body.accepted!==true)reject(400,'Confirme a escolha do plano.');
      const cents=offer[cycle+'_cents'],days=cents===0?0:offer.trial_days;
      const checkout=cents>0&&!days,time=now();
      if(checkout&&!(localPilot?!!checkoutEnabled:checkoutEnabled==='production'))reject(403,'O pagamento online ainda não está disponível para este plano.');
      run('UPDATE signup_preferences SET offer=?,cycle=?,revision=?,saved_at=?,checkout_at=? WHERE customer=?',
        offer.id,cycle,offer.revision,time,checkout?Math.max(time,(current.checkout_at??0)+1):null,customer);
      const plan=one('SELECT id FROM platform_plans WHERE public_id=?',offer.id).id;
      if(!checkout)activate(customer,plan,cycle,cents,days,time,!one('SELECT from_account FROM signup_preferences WHERE customer=?',customer).from_account);
      return {checkout};
    });
  }
  function access(customer){
    if(customer==null)return null;
    const term=one(`SELECT t.started_at,t.trial_days,a.plan,a.cycle,a.price_cents,a.trial_ends
      FROM signup_terms t JOIN customer_plan_assignments a USING(customer) WHERE t.customer=?`,customer);
    if(!term)return null;
    const time=now(),today=localDay.format(time);
    const base={started:term.started_at,days:term.trial_days,end:term.trial_ends,blocked:false};
    if(!term.price_cents)return {...base,status:'free'};
    if(term.trial_ends>time)return {...base,status:'trial',remaining:Math.ceil((term.trial_ends-time)/day)};
    // An invoice from the pilot can never unlock a public account.
    const invoice=one(`SELECT i.due FROM signup_orders s JOIN billing_orders o ON o.id=s.order_id
      JOIN billing_invoices i ON i.order_id=o.id JOIN platform_plans p ON p.id=o.plan AND p.public_id=s.offer
      WHERE o.owner=? AND o.plan=? AND o.cycle=? AND o.cents=? AND i.cents=o.cents
        AND i.status IN ('CONFIRMED','RECEIVED','RECEIVED_IN_CASH') AND i.due<=?
        AND o.environment=?
      ORDER BY i.due DESC LIMIT 1`,customer,term.plan,term.cycle,term.price_cents,today,localPilot?'sandbox':'production');
    if(invoice&&cycleEnd(invoice.due,term.cycle)>today)return {...base,status:localPilot?'sandbox':'paid'};
    return {...base,status:term.trial_ends?'expired':'unpaid',blocked:true};
  }
  function checkoutChoice(customer){
    const current=progress(customer);
    if(current){
      if(!current.checkout_at)return {pending:true};
      return {offer:current.offer,cycle:current.cycle,revision:current.revision};
    }
    const term=access(customer);
    if(!term)return null;
    if(!term.blocked)return {pending:true};
    return one(`SELECT p.public_id AS offer,a.cycle,a.price_cents AS locked FROM customer_plan_assignments a
      JOIN platform_plans p ON p.id=a.plan WHERE a.customer=?`,customer);
  }
  function bindOrder(customer,id,q,revision){
    const choice=checkoutChoice(customer);
    if(!choice)return;
    const offer=catalog().find(p=>p.id===choice.offer);
    if(!offer||offer.revision!==revision||(choice.revision&&choice.revision!==revision)||
       choice.cycle!==q.cycle||(choice.locked??offer[choice.cycle+'_cents'])!==q.cents||
       !one('SELECT 1 FROM platform_plans WHERE id=? AND public_id=?',q.plan,choice.offer))
      reject(409,'Confira novamente a oferta selecionada.');
    run('INSERT INTO signup_orders VALUES(?,?,?)',id,choice.offer,offer.revision);
  }
  function verifiedInvoice(order){
    if(order.environment!==(localPilot?'sandbox':'production'))return;
    const match=one(`SELECT s.* FROM signup_orders s JOIN billing_orders o ON o.id=s.order_id
      JOIN platform_plans p ON p.id=o.plan AND p.public_id=s.offer
      JOIN billing_invoices i ON i.order_id=o.id AND i.cents=o.cents
      WHERE o.id=? AND o.owner=? AND i.due<=? AND i.status IN ('CONFIRMED','RECEIVED','RECEIVED_IN_CASH')`,
      order.id,order.owner,localDay.format(now()));
    if(!match||plans.assigned(order.owner))return;
    const choice=checkoutChoice(order.owner);
    if(choice?.offer!==match.offer||choice.revision!==match.revision||choice.cycle!==order.cycle)return;
    const fromAccount=one('SELECT from_account FROM signup_preferences WHERE customer=?',order.owner)?.from_account;
    activate(order.owner,order.plan,order.cycle,order.cents,0,now(),!fromAccount,localPilot?'sandbox':'paid');
  }
  return {catalog,start,progress,save,confirm,access,checkoutChoice,bindOrder,verifiedInvoice,connections,requireStep,advance,homeGuide,setHomeGuide,needsFirstHome,recordHome,pilotSummary};
}
