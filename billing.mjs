import { createCipheriv, createDecipheriv, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { migrateForecast, saveInvoiceDates, saveTermDates } from './forecast.mjs';
import { isIP } from 'node:net';

const origins={sandbox:'https://api-sandbox.asaas.com/v3',production:'https://api.asaas.com/v3'};
const events=['PAYMENT_CREATED','PAYMENT_CONFIRMED','PAYMENT_RECEIVED','PAYMENT_OVERDUE','PAYMENT_REFUNDED','PAYMENT_CREDIT_CARD_CAPTURE_REFUSED','PAYMENT_DELETED','PAYMENT_CHARGEBACK_REQUESTED','SUBSCRIPTION_DELETED','SUBSCRIPTION_INACTIVATED'];
const pixEvent='PIX_AUTOMATIC_RECURRING_AUTHORIZATION_';
events.push(...['CREATED','ACTIVATED','CANCELLED','EXPIRED','REFUSED'].map(type=>pixEvent+type));
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'});
const activeOrder="status NOT IN ('failed','cancelled')";
const safeId=value=>typeof value==='string' && /^[a-zA-Z0-9_-]{1,120}$/.test(value);

export function migrateBilling(db){
  db.exec(`CREATE TABLE billing_settings(
    env TEXT PRIMARY KEY, credential TEXT NOT NULL, secret TEXT NOT NULL, instance TEXT NOT NULL,
    email TEXT NOT NULL, webhook_id TEXT, ready INTEGER NOT NULL DEFAULT 0, pilot INTEGER,
    edited_by INTEGER NOT NULL, last_event INTEGER, error TEXT);
  CREATE TABLE IF NOT EXISTS billing_master(id INTEGER PRIMARY KEY CHECK(id=1), key TEXT NOT NULL, created_at INTEGER NOT NULL);
  CREATE TABLE billing_events(env TEXT NOT NULL,id TEXT NOT NULL,event TEXT NOT NULL,resource TEXT,
    received INTEGER NOT NULL, order_id TEXT, processed INTEGER, retry_at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(env,id));
  CREATE TABLE billing_orders(id TEXT PRIMARY KEY,owner INTEGER NOT NULL REFERENCES customer_accounts(owner),
    plan INTEGER NOT NULL, name TEXT NOT NULL, cycle TEXT NOT NULL, cents INTEGER NOT NULL, method TEXT NOT NULL,
    modules TEXT NOT NULL, due TEXT NOT NULL, accepted_at INTEGER NOT NULL, status TEXT NOT NULL,
    customer TEXT, subscription TEXT UNIQUE, terms TEXT NOT NULL DEFAULT 'sandbox-v1');
  CREATE TABLE billing_invoices(payment TEXT PRIMARY KEY,order_id TEXT NOT NULL REFERENCES billing_orders(id),
    due TEXT NOT NULL,cents INTEGER NOT NULL,status TEXT NOT NULL,checked_at INTEGER NOT NULL);
  CREATE UNIQUE INDEX billing_open_order ON billing_orders(owner) WHERE ${activeOrder};`);
  migrateForecast(db);
}

export function migrateBillingMaster(db){
  db.exec(`CREATE TABLE IF NOT EXISTS billing_master(id INTEGER PRIMARY KEY CHECK(id=1), key TEXT NOT NULL, created_at INTEGER NOT NULL)`);
}

export function migrateRecurring(db){
  db.exec(`ALTER TABLE billing_settings ADD COLUMN live INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE billing_orders ADD COLUMN pix_mode TEXT CHECK(pix_mode IN ('OPTIONAL','DISABLED'));
    ALTER TABLE billing_orders ADD COLUMN pix_status TEXT;`);
}

export function setupBilling({one,run,query,transaction,reject,onboarding,localPilot=true},env=process.env,request=fetch){
  let master=Buffer.from(env.FITHOOK_BILLING_MASTER_KEY||'','base64');
  const envLocked=master.length===32;
  const configuredOrigin=env.PISTA_PUBLIC_ORIGIN || '';
  const localOrigin=value=>/^(http:\/\/(localhost|127\.0\.0\.1))(:\d+)?$/.test(value);
  function resolveOrigin(requestOrigin=''){
    if(/^https:\/\/[^/?#]+$/.test(configuredOrigin))return configuredOrigin;
    const candidate=String(requestOrigin||'').replace(/\/$/,'');
    if(/^https:\/\/[^/?#]+$/.test(candidate))return candidate;
    if(!configuredOrigin && localOrigin(candidate))return candidate;
    return '';
  }
  const hookUrl=(e,requestOrigin)=>resolveOrigin(requestOrigin)+'/hooks/payments/'+e;
  const setting=e=>one('SELECT * FROM billing_settings WHERE env=?',e);
  const order=owner=>one("SELECT * FROM billing_orders WHERE owner=? AND "+activeOrder,owner);
  const secure=/^https:\/\/[^/?#]+$/.test(configuredOrigin)&&!localPilot;
  function environment(owner){
    const active=order(owner);
    if(active)return setting(active.environment)?.ready&&(active.environment==='sandbox'||secure)?active.environment:null;
    const test=setting('sandbox');
    if(test?.ready&&test.pilot===owner)return 'sandbox';
    const prod=setting('production');
    if(secure&&prod?.ready&&prod.live)return 'production';
    return null;
  }
  function scheduledCharge(owner,environment='production'){
    const day=today.format(Date.now());
    const active=one(`SELECT o.id,o.cents,o.method,t.next_due,t.end_day FROM billing_orders o
      LEFT JOIN forecast_terms t ON t.order_id=o.id
      WHERE o.owner=? AND o.environment=? AND o.status NOT IN ('failed','cancelled')`,owner,environment);
    if(!active)return null;
    const bill=one(`SELECT cents,due,status FROM billing_invoices WHERE order_id=?
      AND status IN ('PENDING','OVERDUE') ORDER BY due,payment LIMIT 1`,active.id);
    if(bill)return {due:bill.due,cents:bill.cents,method:active.method,open:true,late:bill.status==='OVERDUE'||bill.due<day};
    const due=active.next_due;
    if(!due||due<day||(active.end_day&&due>active.end_day)||
       one('SELECT 1 FROM billing_invoices WHERE order_id=? AND due=?',active.id,due))return null;
    return {due,cents:active.cents,method:active.method,open:false,late:false};
  }
  const editing=new Set(),working=new Set();
  function ensureMaster(){
    if(master.length===32)return;
    const row=one('SELECT key FROM billing_master WHERE id=1');
    if(row?.key){
      const loaded=Buffer.from(row.key,'base64');
      if(loaded.length===32){master=loaded;return;}
    }
    const key=randomBytes(32).toString('base64');
    run('INSERT INTO billing_master(id,key,created_at) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET key=excluded.key,created_at=excluded.created_at',key,Date.now());
    master=Buffer.from(key,'base64');
  }
  function crypt(value,context,decode=false){
    ensureMaster();
    if(master.length!==32)reject(503,'Não foi possível preparar a chave de cifragem.');
    try{
      if(decode){
        const [iv,tag,bytes]=value.split('.').map(part=>Buffer.from(part,'base64'));
        const cipher=createDecipheriv('aes-256-gcm',master,iv);
        cipher.setAAD(Buffer.from(context));cipher.setAuthTag(tag);
        return Buffer.concat([cipher.update(bytes),cipher.final()]).toString();
      }
      const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',master,iv);
      cipher.setAAD(Buffer.from(context));
      const bytes=Buffer.concat([cipher.update(value,'utf8'),cipher.final()]);
      return [iv,cipher.getAuthTag(),bytes].map(b=>b.toString('base64')).join('.');
    }catch{reject(503,'Confira a chave de cifragem do backend.');}
  }
  async function call(e,key,path,method='GET',data){
    let res;
    try{
      res=await request(origins[e]+path,{method,redirect:'error',signal:AbortSignal.timeout(data?.creditCard?65000:25000),
        headers:{access_token:key,'User-Agent':'fithook/1','Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)});
    }catch{reject(503,'A comunicação foi interrompida. Consulte o estado antes de tentar novamente.');}
    if(!res.ok){
      const err=new Error(res.status===401 || res.status===403?'Credencial ou permissão inválida.':res.status===400?'Os dados da operação foram recusados.':'O serviço não concluiu a operação.');
      err.status=res.status===400?422:502;err.remoteStatus=res.status;throw err;
    }
    try{return await res.json();}catch{reject(502,'O serviço retornou uma resposta incompleta. Consulte a situação da operação.');}
  }
  function settings(e,requestOrigin=''){
    if(!Object.hasOwn(origins,e))reject(400,'Ambiente inválido.');
    ensureMaster();
    const s=setting(e),base=resolveOrigin(requestOrigin);
    return {env:e,email:s?.email||'',configured:!!s?.credential,ready:!!s?.ready,lastEvent:s?.last_event??null,
      error:s?.error||'',pilot:s?.pilot??null,url:base?hookUrl(e,requestOrigin):null,
      live:!!s?.live,secure,keyReady:master.length===32,keyManaged:envLocked};
  }
  function rotateMaster(requestOrigin=''){
    if(envLocked)reject(409,'A chave está definida no ambiente do servidor e não pode ser regenerada pelo painel.');
    if(editing.size)reject(409,'Aguarde a sincronização em andamento.');
    const key=randomBytes(32).toString('base64');
    transaction(()=>{
      run('INSERT INTO billing_master(id,key,created_at) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET key=excluded.key,created_at=excluded.created_at',key,Date.now());
      run(`UPDATE billing_settings SET credential='',secret='',webhook_id=NULL,ready=0,live=0,error=?`,
        'Chave regenerada. Informe a chave de API novamente e salve para recriar o webhook.');
    });
    master=Buffer.from(key,'base64');
    return settings('sandbox',requestOrigin);
  }
  async function sync(e,body,admin,requestOrigin=''){
    settings(e,requestOrigin);
    if(editing.has(e))reject(409,'Sincronização em andamento.');
    const base=resolveOrigin(requestOrigin);
    if(!base)reject(409,'Não foi possível definir a origem do webhook. Abra o painel pelo endereço do servidor ou configure PISTA_PUBLIC_ORIGIN.');
    const email=typeof body.email==='string'?body.email.trim():'';
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254)reject(400,'Confira o e-mail de alertas.');
    const pilot=e==='sandbox'?(body.pilot??null):null;
    const live=e==='production'&&body.live===true;
    if(live&&!secure)reject(409,'Configure a origem pública HTTPS antes de liberar o checkout.');
    if(pilot!==null && (!Number.isSafeInteger(pilot) || !one('SELECT 1 FROM customer_accounts WHERE owner=? AND internal=0',pilot)))reject(400,'Selecione uma conta piloto.');
    const old=setting(e),key=body.key || (old?.credential && crypt(old.credential,e+'/key',true));
    if(typeof key!=='string' || !key.trim() || key.length>2048 || /\s/.test(key))reject(400,'Informe a chave do ambiente.');
    const credential=crypt(key,e+'/key'),secret=old?.secret||crypt(randomBytes(32).toString('hex'),e+'/hook');
    const instance=old?.instance||randomUUID();
    const webhook=hookUrl(e,requestOrigin);
    editing.add(e);
    try{
      // Listing also verifies this credential before replacing a working configuration.
      const hooks=[];
      for(let offset=0;;offset+=100){
        const page=await call(e,key,'/webhooks?limit=100&offset='+offset);
        if(!Array.isArray(page.data))reject(502,'Resposta inválida ao consultar webhooks.');
        hooks.push(...page.data);if(!page.hasMore || !page.data.length)break;
      }
      const name='fithook-'+instance;
      const remote=hooks.find(h=>h.id===old?.webhook_id) || hooks.find(h=>h.name===name);
      if(old?.webhook_id && !remote && body.key)reject(409,'Esta chave não localizou o webhook da conta configurada. Confira a conta antes da substituição.');
      run(`INSERT INTO billing_settings(env,credential,secret,instance,email,pilot,edited_by) VALUES(?,?,?,?,?,?,?)
        ON CONFLICT(env) DO UPDATE SET credential=excluded.credential,email=excluded.email,pilot=excluded.pilot,edited_by=excluded.edited_by,ready=0,error=NULL`,e,credential,secret,instance,email,pilot,admin);
      const data={name,url:webhook,email,authToken:crypt(secret,e+'/hook',true),enabled:true,interrupted:false,apiVersion:3,sendType:'SEQUENTIALLY',events};
      const saved=await call(e,key,remote?'/webhooks/'+encodeURIComponent(remote.id):'/webhooks',remote?'PUT':'POST',data);
      if(!safeId(saved.id))reject(502,'A configuração do webhook aguarda conferência.');
      run('UPDATE billing_settings SET webhook_id=?,ready=1,live=?,error=NULL WHERE env=?',saved.id,Number(live),e);
      return settings(e,requestOrigin);
    }catch(err){run('UPDATE billing_settings SET error=? WHERE env=?','Falha na última sincronização.',e);throw err;}
    finally{editing.delete(e);}
  }
  async function statementPage(env,first,last,offset){
    const credential=setting(env)?.credential;
    if(!credential)reject(409,'Configure a credencial de pagamentos deste ambiente em Configurações → Integrações.');
    const params=new URLSearchParams({startDate:first,finishDate:last,limit:100,order:'asc',offset});
    return call(env,crypt(credential,env+'/key',true),'/financialTransactions?'+params);
  }
  function receive(e,token,raw){
    const s=setting(e);
    if(!s || typeof token!=='string')reject(403,'Notificação não autorizada.');
    const expected=Buffer.from(crypt(s.secret,e+'/hook',true)),given=Buffer.from(token);
    if(given.length!==expected.length || !timingSafeEqual(given,expected))reject(403,'Notificação não autorizada.');
    let payload;
    try{payload=JSON.parse(raw);}catch{reject(400,'Notificação inválida.');}
    if(typeof payload?.id!=='string' || !/^[!-~]{1,256}$/.test(payload.id) || !safeId(payload.event))reject(400,'Notificação inválida.');
    const resource=payload.payment?.id || payload.subscription?.id || payload.authorization?.id;
    const sub=payload.payment?.subscription || payload.subscription?.id || payload.authorization?.subscriptionId;
    const reference=payload.payment?.externalReference || payload.subscription?.externalReference;
    const linked=one('SELECT id FROM billing_orders WHERE environment=? AND (subscription=? OR id=?)',e,safeId(sub)?sub:null,safeId(reference)?reference:null);
    transaction(()=>{
      run('INSERT OR IGNORE INTO billing_events(env,id,event,resource,received,order_id) VALUES(?,?,?,?,?,?)',e,payload.id,payload.event,safeId(resource)?resource:null,Date.now(),linked?.id??null);
      run('UPDATE billing_settings SET last_event=? WHERE env=?',Date.now(),e);
    });
  }
  function recordInvoice(o,p){
    if(!safeId(p?.id) || p.customer!==o.customer || p.subscription!==o.subscription || p.billingType!==o.method ||
      !Number.isFinite(p.value) || Math.round(p.value*100)!==o.cents || !/^20\d\d-\d\d-\d\d$/.test(p.dueDate) ||
      !Number.isFinite(Date.parse(p.dueDate)) || new Date(p.dueDate).toISOString().slice(0,10)!==p.dueDate || !p.status)return false;
    return transaction(()=>{
      const saved=run(`INSERT INTO billing_invoices VALUES(?,?,?,?,?,?) ON CONFLICT(payment) DO UPDATE SET status=excluded.status,
        due=excluded.due,checked_at=excluded.checked_at WHERE order_id=excluded.order_id`,p.id,o.id,p.dueDate,o.cents,p.deleted?'DELETED':p.status,Date.now());
      if(!saved.changes)return false;
      saveInvoiceDates(run,p);
      onboarding?.verifiedInvoice(o);
      return true;
    });
  }
  function gateway(e){
    const s=setting(e);
    if(!s?.ready||e==='production'&&!secure)reject(409,'A configuração de pagamentos precisa ser conferida.');
    const key=crypt(s.credential,e+'/key',true);
    return (path,method,data)=>call(e,key,path,method,data);
  }
  async function authorization(api,o){
    const page=await api('/pix/automatic/authorizations?subscriptionId='+encodeURIComponent(o.subscription));
    const auth=page.data?.find(a=>a.subscriptionId===o.subscription&&a.customerId===o.customer);
    if(!auth?.status)return null;
    run('UPDATE billing_orders SET pix_status=? WHERE id=?',auth.status,o.id);
    return auth.status;
  }
  function closeOrder(o){
    transaction(()=>{
      run("UPDATE billing_orders SET status='cancelled' WHERE id=?",o.id);
      run("UPDATE billing_invoices SET status='DELETED',checked_at=? WHERE order_id=? AND status IN ('PENDING','OVERDUE')",Date.now(),o.id);
    });
  }
  let processing=false;
  async function reconcile(){
    if(processing)return;
    processing=true;
    try{
      const batch=query(`SELECT * FROM billing_events WHERE order_id IS NOT NULL AND processed IS NULL
        AND (env='sandbox' OR ?=1) AND retry_at<=? ORDER BY received LIMIT 20`,Number(secure),Date.now());
      for(const event of batch){
        try{
          const o=one('SELECT * FROM billing_orders WHERE id=? AND environment=?',event.order_id,event.env);
          if(!o?.subscription||working.has(o.owner))throw new Error('Assinatura em conferência.');
          const api=gateway(event.env);
          if(event.event.startsWith('PAYMENT_')){
            const p=await api('/payments/'+encodeURIComponent(event.resource));
            if(p.id!==event.resource||!recordInvoice(o,p))throw new Error('Cobrança divergente.');
          }else if(event.event.startsWith('SUBSCRIPTION_')){
            const sub=await api('/subscriptions/'+encodeURIComponent(o.subscription));
            if(sub.customer===o.customer&&sub.id===o.subscription&&(sub.deleted||sub.status==='INACTIVE'))closeOrder(o);
          }else if(event.event.startsWith(pixEvent)&&o.method==='PIX'){
            if(!await authorization(api,o))throw new Error('Autorização em conferência.');
          }
          run("UPDATE billing_events SET processed=? WHERE env=? AND id=?",Date.now(),event.env,event.id);
        }catch{run("UPDATE billing_events SET retry_at=? WHERE env=? AND id=?",Date.now()+60000,event.env,event.id);}
      }
    }finally{processing=false;}
  }
  const enabled=owner=>!!environment(owner);
  const revision=owner=>one(`SELECT MAX(e.rowid) AS id FROM billing_events e JOIN billing_orders o
    ON o.id=e.order_id WHERE e.env=o.environment AND o.owner=? AND e.processed IS NOT NULL`,owner)?.id??0;
  function checkoutEnvironment(owner){
    const e=environment(owner);
    if(!e)reject(403,'Checkout indisponível para esta conta.');
    return e;
  }
  function quote(owner,plan,cycle,choice){
    const p=one('SELECT * FROM platform_plans WHERE id=?',plan);
    const cents=choice?.locked??p?.[cycle+'_cents'];
    if(!p || !['monthly','annual'].includes(cycle) || !Number.isSafeInteger(cents) || cents<=0)reject(400,'Selecione um plano pago e um período disponível.');
    const items=query(`SELECT m.name FROM platform_plan_modules pm JOIN platform_modules m ON m.key=pm.module WHERE pm.plan=? AND m.enabled=1 ORDER BY m.name`,plan).map(m=>m.name);
    const trial=one('SELECT trial_ends FROM customer_plan_assignments WHERE customer=?',owner)?.trial_ends;
    return {plan,name:p.name,cycle,cents,modules:items,due:today.format(Math.max(Date.now(),trial||0))};
  }
  function offers(owner){
    const e=checkoutEnvironment(owner);
    if(order(owner)||e==='sandbox'&&setting(e).pilot!==owner)return [];
    const choice=onboarding?.checkoutChoice(owner);
    if(e==='production'&&!choice)return [];
    const selected=choice&&onboarding.catalog().find(p=>p.id===choice.offer);
    if(choice&&(!selected||choice.revision&&choice.revision!==selected.revision))return [];
    return query('SELECT * FROM platform_plans ORDER BY name,id').flatMap(p=>
      ['monthly','annual'].filter(c=>(choice?.locked??p[c+'_cents'])>0&&(!choice||choice.offer===p.public_id&&choice.cycle===c))
        .map(c=>({...quote(owner,p.id,c,choice),revision:selected?.revision,environment:e})));
  }
  async function status(owner){
    const e=checkoutEnvironment(owner),o=order(owner);
    if(!o)return null;
    const api=gateway(e);
    const result={id:o.id,name:o.name,cycle:o.cycle,cents:o.cents,method:o.method,due:o.due,status:o.status,environment:e};
    if(working.has(owner))return result;
    let id=o.subscription;
    if(!id){
      const found=await api('/subscriptions?externalReference='+encodeURIComponent(o.id));
      const match=found.data?.find(s=>s.externalReference===o.id && s.customer===o.customer);
      if(!match)return {...result,status:'review'};
      id=match.id;
      if(!safeId(id))reject(502,'Assinatura em conferência.');
      run("UPDATE billing_orders SET subscription=?,status='pending' WHERE id=?",id,o.id);
    }
    const sub=await api('/subscriptions/'+encodeURIComponent(id));
    if(sub.id!==id||sub.customer!==o.customer || sub.externalReference!==o.id)reject(409,'Assinatura em conferência.');
    if(working.has(owner)||order(owner)?.id!==o.id)reject(409,'A assinatura mudou. Atualize a situação.');
    if(sub.deleted || sub.status==='INACTIVE'){
      closeOrder(o);return {...result,status:'cancelled'};
    }
    saveTermDates(run,o.id,sub);
    const page=await api('/subscriptions/'+encodeURIComponent(id)+'/payments?limit=100');
    if(working.has(owner)||order(owner)?.id!==o.id)reject(409,'A assinatura mudou. Atualize a situação.');
    const payments=(page.data||[]).filter(p=>recordInvoice({...o,subscription:id},p))
      .sort((a,b)=>String(a.dueDate).localeCompare(String(b.dueDate)));
    const current=payments.filter(p=>p.dueDate<=today.format(Date.now())).at(-1) || payments[0];
    result.charge=scheduledCharge(owner,e);
    if(o.method==='PIX'){
      result.automatic=(sub.pixAutomaticAuthorizationMode??o.pix_mode)==='OPTIONAL';
      if(result.automatic){
        try{result.authorization=await authorization(api,{...o,subscription:id});}
        catch{result.authorization=null;}
        if(!result.authorization&&o.pix_status==='ACTIVE')result.authorization='VERIFYING';
      }
    }
    if(!current)return {...result,status:'pending',canCancel:true};
    result.status=current.status;result.due=current.dueDate;result.canCancel=true;
    const pending=payments.find(p=>!p.deleted&&['PENDING','OVERDUE'].includes(p.status)&&p.dueDate===result.charge?.due);
    if(o.method==='PIX' && pending && result.charge.open && !['ACTIVE','VERIFYING'].includes(result.authorization)){
      result.canSwitch=canSwitch(o,pending)&&(!result.automatic||result.authorization==='CREATED')&&
        (e==='sandbox'||secure&&!!setting(e).live);
      const qr=await api('/payments/'+encodeURIComponent(pending.id)+'/pixQrCode');
      result.qr={image:qr.encodedImage,code:qr.payload,expires:qr.expirationDate};
    }
    if(working.has(owner)||order(owner)?.id!==o.id)reject(409,'A assinatura mudou. Atualize a situação.');
    return result;
  }
  function payer(owner,b,e,ip){
    const test=e==='sandbox';
    const digits=v=>typeof v==='string'?v.replace(/[\s()./-]/g,''):'';
    const text=v=>typeof v==='string'?v.trim():'';
    const person=test?{name:'Titular de homologação',cpfCnpj:'12345678909',email:'teste@example.com',postalCode:'01310100',addressNumber:'100',phone:'11999990000'}:
      {name:text(b.payer?.name),email:one('SELECT email FROM accounts WHERE id=?',owner)?.email,
       cpfCnpj:digits(b.payer?.cpfCnpj),phone:digits(b.payer?.phone)};
    if(!person.email||person.name.length<3||person.name.length>100||!/^(\d{11}|\d{14})$/.test(person.cpfCnpj)||!/^\d{10,11}$/.test(person.phone))
      reject(400,'Confira o nome, CPF ou CNPJ e telefone do pagador.');
    if(b.method!=='CREDIT_CARD')return {person};
    if(!isIP(ip||''))reject(400,'Cartão indisponível. O suporte precisa conferir o IP do pagador no proxy.');
    const number=digits(b.card?.number),month=text(b.card?.month),year=text(b.card?.year),ccv=text(b.card?.ccv);
    const testNumber=['4444444444444444','5184019740373151','4916561358240741'].includes(number);
    if(test&&(!testNumber||ccv!=='123'))reject(400,'Use somente os dados fictícios de teste.');
    if(!test){
      person.postalCode=digits(b.payer?.postalCode);
      person.addressNumber=text(b.payer?.addressNumber);
      if(!/^\d{8}$/.test(person.postalCode)||!person.addressNumber||person.addressNumber.length>20)
        reject(400,'Confira o CEP e número do endereço de cobrança.');
      if(testNumber)reject(400,'Cartão de teste inválido para esta assinatura.');
    }
    const expires=new Date(Date.UTC(Number(year),Number(month),1));
    if(!/^\d{13,19}$/.test(number)||!/^(0[1-9]|1[0-2])$/.test(month)||!/^20\d{2}$/.test(year)||expires<=new Date()||!/^\d{3,4}$/.test(ccv))
      reject(400,'Confira o número, validade e código de segurança do cartão.');
    return {person,card:{holderName:person.name,number,expiryMonth:month,expiryYear:year,ccv}};
  }
  function reserve(owner,id,q,method,e,automatic,revision){
    const mode=method==='PIX'?(automatic?'OPTIONAL':'DISABLED'):null;
    run("INSERT INTO billing_orders(id,owner,plan,name,cycle,cents,method,modules,due,accepted_at,status,environment,terms,pix_mode) VALUES(?,?,?,?,?,?,?,?,?,?,'creating',?,?,?)",
      id,owner,q.plan,q.name,q.cycle,q.cents,method,JSON.stringify(q.modules),q.due,Date.now(),e,e+'-v2',mode);
    onboarding?.bindOrder(owner,id,q,revision);
    return one('SELECT * FROM billing_orders WHERE id=?',id);
  }
  async function createSubscription(api,o,{person,card,ip,customerId}){
    let sent=false;
    try{
      if(!customerId){
        const ref='fithook-'+setting(o.environment).instance+'-'+o.owner;
        const existing=await api('/customers?externalReference='+encodeURIComponent(ref));
        const customer=existing.data?.find(c=>c.externalReference===ref&&!c.deleted&&
          (o.environment==='sandbox'||c.cpfCnpj?.replace(/\D/g,'')===person.cpfCnpj)) ||
          await api('/customers','POST',{...person,externalReference:ref,notificationDisabled:true});
        customerId=customer.id;
      }
      if(!safeId(customerId))reject(502,'Não foi possível confirmar o cadastro do pagador.');
      run('UPDATE billing_orders SET customer=? WHERE id=?',customerId,o.id);
      const data={customer:customerId,billingType:o.method,cycle:o.cycle==='annual'?'YEARLY':'MONTHLY',
        nextDueDate:o.due,value:o.cents/100,externalReference:o.id,description:'fithook · '+o.name};
      if(card)Object.assign(data,{remoteIp:ip,creditCardHolderInfo:person,creditCard:card});
      else data.pixAutomaticAuthorizationMode=o.pix_mode;
      sent=true;
      const sub=await api('/subscriptions','POST',data);
      if(!safeId(sub.id))reject(502,'Assinatura em conferência.');
      run("UPDATE billing_orders SET subscription=?,status='pending' WHERE id=?",sub.id,o.id);
    }catch(err){
      run('UPDATE billing_orders SET status=? WHERE id=?',!sent || err.remoteStatus===400?'failed':'review',o.id);
      if(sent&&err.remoteStatus===400&&o.pix_mode==='OPTIONAL')reject(422,'Pix Automático indisponível. Escolha Pix comum ou cartão.');
      throw err;
    }
  }
  async function checkout(owner,b,ip){
    const e=checkoutEnvironment(owner),api=gateway(e);
    const id=b.attempt;
    if(typeof id!=='string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id))reject(400,'Reabra o checkout.');
    const prior=one('SELECT owner,status FROM billing_orders WHERE id=?',id);
    if(prior && (prior.owner!==owner || ['cancelled','failed'].includes(prior.status)))reject(409,'Esta tentativa foi encerrada. Abra o checkout novamente.');
    if(order(owner))return status(owner);
    if(working.has(owner))reject(409,'Aguarde a operação em andamento.');
    const choice=onboarding?.checkoutChoice(owner);
    if(e==='production'&&(!choice?.offer||b.environment!==e||!secure||!setting(e).live))
      reject(409,'Confira o plano e o ambiente da assinatura.');
    if(e==='sandbox'&&(!localPilot&&choice||b.environment==='production'))reject(403,'O cadastro público não aceita pagamentos de teste.');
    const q=quote(owner,b.plan,b.cycle,choice);
    if(q.cents!==b.cents || q.due!==b.due || b.accepted!==true)reject(409,'Confira novamente o preço e o vencimento.');
    if(!['PIX','CREDIT_CARD'].includes(b.method)||b.automatic!==undefined&&typeof b.automatic!=='boolean'||b.automatic&&b.method!=='PIX')
      reject(400,'Selecione o meio de pagamento.');
    const fields=payer(owner,b,e,ip);
    const o=transaction(()=>reserve(owner,id,q,b.method,e,b.automatic,b.revision));
    working.add(owner);
    try{await createSubscription(api,o,{...fields,ip});}
    finally{working.delete(owner);}
    return status(owner);
  }
  function canSwitch(o,p){
    return o.method==='PIX'&&p?.dueDate===o.due&&!p.deleted&&p.status==='PENDING'&&o.due>=today.format(Date.now())&&
      !one("SELECT 1 FROM billing_invoices WHERE order_id=? AND (payment<>? OR status<>'PENDING')",o.id,p.id);
  }
  async function removeSubscription(api,o){
    const removed=await api('/subscriptions/'+encodeURIComponent(o.subscription),'DELETE');
    if(removed.id!==o.subscription||removed.deleted!==true)reject(409,'Não foi possível confirmar o cancelamento. Atualize a situação.');
  }
  async function switchPix(owner,{id,automatic}){
    const o=order(owner);
    if(!o||o.id!==id||!o.subscription||o.method!=='PIX'||typeof automatic!=='boolean'||working.has(owner))
      reject(409,'A cobrança mudou. Atualize a situação.');
    const e=o.environment,api=gateway(e);
    if(e==='production'&&(!secure||!setting(e).live))reject(409,'Novas assinaturas estão pausadas.');
    if((o.pix_mode==='OPTIONAL')===automatic&&o.pix_mode)return status(owner);
    const choice=onboarding?.checkoutChoice(owner),q=quote(owner,o.plan,o.cycle,choice);
    const revision=onboarding&&one('SELECT revision FROM signup_orders WHERE order_id=?',id)?.revision;
    if(q.cents!==o.cents||q.due!==o.due||(choice&&(!choice.offer||onboarding.catalog().find(p=>p.id===choice.offer)?.revision!==revision)))
      reject(409,'A oferta mudou. Confira sua assinatura.');
    working.add(owner);
    try{
      const path='/subscriptions/'+encodeURIComponent(o.subscription);
      const sub=await api(path);
      if(sub.id!==o.subscription||sub.customer!==o.customer||sub.externalReference!==id||sub.deleted||sub.status!=='ACTIVE'||sub.billingType!=='PIX')
        reject(409,'Assinatura em conferência.');
      if((sub.pixAutomaticAuthorizationMode??o.pix_mode)==='OPTIONAL'&&await authorization(api,o)!=='CREATED')
        reject(409,'A autorização já mudou. Confira no aplicativo do banco.');
      const page=await api(path+'/payments?limit=100'),p=page.data?.[0];
      if(page.hasMore||page.data?.length!==1||!recordInvoice(o,p)||!canSwitch(o,p))
        reject(409,'Só é possível trocar o Pix antes do primeiro pagamento.');
      // The provider ignores mode changes on PUT. Retire the old QR before issuing another.
      await removeSubscription(api,o);
      const after=await api('/payments/'+encodeURIComponent(p.id));
      if(after.id!==p.id||!recordInvoice(o,after)||!after.deleted||['CONFIRMED','RECEIVED','RECEIVED_IN_CASH'].includes(after.status))
        reject(409,'A cobrança anterior está em conferência. Atualize a situação antes de continuar.');
      closeOrder(o);
      const next=transaction(()=>reserve(owner,randomUUID(),q,'PIX',e,automatic,revision));
      await createSubscription(api,next,{customerId:o.customer});
    }finally{working.delete(owner);}
    return status(owner);
  }
  async function cancel(owner,id){
    const o=order(owner);
    if(!o || o.id!==id || !o.subscription||working.has(owner))reject(409,'Atualize a situação da assinatura.');
    working.add(owner);
    try{
      await removeSubscription(gateway(o.environment),o);
      closeOrder(o);
    }finally{working.delete(owner);}
  }
  return {settings,sync,rotateMaster,receive,reconcile,enabled,environment,revision,offers,status,scheduledCharge,checkout,switchPix,cancel,statementPage,hasOrder:owner=>!!order(owner)};
}
