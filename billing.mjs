import { createCipheriv, createDecipheriv, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { migrateForecast, saveInvoiceDates, saveTermDates } from './forecast.mjs';
import { isIP } from 'node:net';

const origins={sandbox:'https://api-sandbox.asaas.com/v3',production:'https://api.asaas.com/v3'};
const events=['PAYMENT_CREATED','PAYMENT_CONFIRMED','PAYMENT_RECEIVED','PAYMENT_OVERDUE','PAYMENT_REFUNDED','PAYMENT_CREDIT_CARD_CAPTURE_REFUSED','PAYMENT_DELETED','PAYMENT_CHARGEBACK_REQUESTED','SUBSCRIPTION_DELETED','SUBSCRIPTION_INACTIVATED'];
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

export function setupBilling({one,run,query,transaction,reject,onboarding},env=process.env,request=fetch){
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
  const order=owner=>one("SELECT * FROM billing_orders WHERE environment='sandbox' AND owner=? AND "+activeOrder,owner);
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
      res=await request(origins[e]+path,{method,redirect:'error',signal:AbortSignal.timeout(25000),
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
      keyReady:master.length===32,keyManaged:envLocked};
  }
  function rotateMaster(requestOrigin=''){
    if(envLocked)reject(409,'A chave está definida no ambiente do servidor e não pode ser regenerada pelo painel.');
    if(editing.size)reject(409,'Aguarde a sincronização em andamento.');
    const key=randomBytes(32).toString('base64');
    transaction(()=>{
      run('INSERT INTO billing_master(id,key,created_at) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET key=excluded.key,created_at=excluded.created_at',key,Date.now());
      run(`UPDATE billing_settings SET credential='',secret='',webhook_id=NULL,ready=0,error=?`,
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
      run('UPDATE billing_settings SET webhook_id=?,ready=1,error=NULL WHERE env=?',saved.id,e);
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
    const resource=payload.payment?.id || payload.subscription?.id;
    const sub=payload.payment?.subscription || payload.subscription?.id;
    const reference=payload.payment?.externalReference || payload.subscription?.externalReference;
    const linked=e==='sandbox' && one('SELECT id FROM billing_orders WHERE subscription=? OR id=?',safeId(sub)?sub:null,safeId(reference)?reference:null);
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
  let processing=false;
  async function reconcile(){
    if(processing)return;
    const s=setting('sandbox');
    if(!s?.ready)return;
    const batch=query("SELECT * FROM billing_events WHERE env='sandbox' AND order_id IS NOT NULL AND processed IS NULL AND retry_at<=? ORDER BY received LIMIT 20",Date.now());
    processing=true;
    try{
      for(const event of batch){
        try{
          const o=one('SELECT * FROM billing_orders WHERE id=?',event.order_id);
          if(!o?.subscription)throw new Error('Assinatura em conferência.');
          const key=crypt(s.credential,'sandbox/key',true);
          if(event.event.startsWith('PAYMENT_')){
            const p=await call('sandbox',key,'/payments/'+encodeURIComponent(event.resource));
            if(!recordInvoice(o,p))throw new Error('Cobrança divergente.');
          }else if(event.event.startsWith('SUBSCRIPTION_')){
            const sub=await call('sandbox',key,'/subscriptions/'+encodeURIComponent(o.subscription));
            if(sub.customer===o.customer && (sub.deleted || sub.status==='INACTIVE'))run("UPDATE billing_orders SET status='cancelled' WHERE id=?",o.id);
          }
          run("UPDATE billing_events SET processed=? WHERE env='sandbox' AND id=?",Date.now(),event.id);
        }catch{run("UPDATE billing_events SET retry_at=? WHERE env='sandbox' AND id=?",Date.now()+60000,event.id);}
      }
    }finally{processing=false;}
  }
  const enabled=owner=>!!one(`SELECT 1 FROM billing_settings WHERE env='sandbox' AND ready=1 AND
    (pilot=? OR EXISTS(SELECT 1 FROM billing_orders WHERE owner=? AND environment='sandbox' AND ${activeOrder}))`,owner,owner);
  const revision=owner=>one(`SELECT MAX(e.rowid) AS id FROM billing_events e JOIN billing_orders o
    ON o.id=e.order_id WHERE e.env='sandbox' AND o.owner=? AND e.processed IS NOT NULL`,owner)?.id??0;
  function sandbox(owner){
    if(!enabled(owner))reject(403,'Checkout de testes indisponível para esta conta.');
    const s=setting('sandbox');
    return (path,method,data)=>call('sandbox',crypt(s.credential,'sandbox/key',true),path,method,data);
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
    sandbox(owner);
    if(setting('sandbox').pilot!==owner)return [];
    const choice=onboarding?.checkoutChoice(owner);
    const selected=choice&&onboarding.catalog().find(p=>p.id===choice.offer);
    if(choice&&(!selected||choice.revision&&choice.revision!==selected.revision))return [];
    return query('SELECT * FROM platform_plans ORDER BY name,id').flatMap(p=>
      ['monthly','annual'].filter(c=>(choice?.locked??p[c+'_cents'])>0&&(!choice||choice.offer===p.public_id&&choice.cycle===c))
        .map(c=>({...quote(owner,p.id,c,choice),revision:selected?.revision})));
  }
  async function status(owner){
    const api=sandbox(owner),o=order(owner);
    if(!o)return null;
    const result={id:o.id,name:o.name,cycle:o.cycle,cents:o.cents,method:o.method,due:o.due,status:o.status};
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
    if(sub.customer!==o.customer || sub.externalReference!==o.id)reject(409,'Assinatura em conferência.');
    if(sub.deleted || sub.status==='INACTIVE'){
      run("UPDATE billing_orders SET status='cancelled' WHERE id=?",o.id);return {...result,status:'cancelled'};
    }
    saveTermDates(run,o.id,sub);
    const page=await api('/subscriptions/'+encodeURIComponent(id)+'/payments?limit=100');
    const payments=(page.data||[]).filter(p=>recordInvoice({...o,subscription:id},p))
      .sort((a,b)=>String(a.dueDate).localeCompare(String(b.dueDate)));
    const current=payments.filter(p=>p.dueDate<=today.format(Date.now())).at(-1) || payments[0];
    result.charge=scheduledCharge(owner,'sandbox');
    if(!current)return {...result,status:'pending',canCancel:true};
    result.status=current.status;result.due=current.dueDate;result.canCancel=true;
    const pending=payments.find(p=>!p.deleted&&['PENDING','OVERDUE'].includes(p.status)&&p.dueDate===result.charge?.due);
    if(o.method==='PIX' && pending && result.charge.open){
      const qr=await api('/payments/'+encodeURIComponent(pending.id)+'/pixQrCode');
      result.qr={image:qr.encodedImage,code:qr.payload,expires:qr.expirationDate};
    }
    return result;
  }
  async function checkout(owner,b,ip){
    const api=sandbox(owner);
    const id=b.attempt;
    if(typeof id!=='string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id))reject(400,'Reabra o checkout.');
    const prior=one('SELECT owner,status FROM billing_orders WHERE id=?',id);
    if(prior && (prior.owner!==owner || ['cancelled','failed'].includes(prior.status)))reject(409,'Esta tentativa foi encerrada. Abra o checkout novamente.');
    if(order(owner))return status(owner);
    if(setting('sandbox').pilot!==owner)reject(403,'A contratação exige uma conta piloto.');
    const q=quote(owner,b.plan,b.cycle,onboarding?.checkoutChoice(owner));
    if(q.cents!==b.cents || q.due!==b.due || b.accepted!==true)reject(409,'Confira novamente o preço e o vencimento.');
    if(!['PIX','CREDIT_CARD'].includes(b.method))reject(400,'Selecione o meio de pagamento.');
    // Sandbox uses fictitious data exclusively. Never capture a real card during the pilot.
    let card;
    if(b.method==='CREDIT_CARD'){
      const number=typeof b.card?.number==='string'?b.card.number.replace(/\s/g,''):'';
      if(!['4444444444444444','5184019740373151','4916561358240741'].includes(number))reject(400,'Use um dos números de cartão fictícios indicados.');
      const month=b.card.month,year=b.card.year;
      const expires=new Date(Date.UTC(Number(year),Number(month),1));
      if(!/^(0[1-9]|1[0-2])$/.test(month) || !/^\d{4}$/.test(year) || expires<=new Date() || b.card.ccv!=='123')
        reject(400,'Informe uma validade futura e o código de teste 123.');
      if(!isIP(ip||''))reject(409,'O IP do pagador ainda precisa ser configurado no proxy do piloto.');
      card={holderName:'Titular de homologação',number,expiryMonth:month,expiryYear:year,ccv:'123'};
    }
    transaction(()=>{
      run(`INSERT INTO billing_orders(id,owner,plan,name,cycle,cents,method,modules,due,accepted_at,status)
          VALUES(?,?,?,?,?,?,?,?,?,?,'creating')`,id,owner,q.plan,q.name,q.cycle,q.cents,b.method,JSON.stringify(q.modules),q.due,Date.now());
      onboarding?.bindOrder(owner,id,q,b.revision);
    });
    working.add(owner);
    let sent=false;
    try{
      const ref='fithook-'+setting('sandbox').instance+'-'+owner;
      const existing=await api('/customers?externalReference='+encodeURIComponent(ref));
      const person={name:'Titular de homologação',cpfCnpj:'12345678909',email:'teste@example.com',postalCode:'01310100',addressNumber:'100',phone:'11999990000'};
      const customer=existing.data?.find(c=>c.externalReference===ref) || await api('/customers','POST',{...person,externalReference:ref,notificationDisabled:true});
      if(!safeId(customer.id))reject(502,'Cadastro de teste indisponível.');
      run('UPDATE billing_orders SET customer=? WHERE id=?',customer.id,id);
      const data={customer:customer.id,billingType:b.method,cycle:q.cycle==='annual'?'YEARLY':'MONTHLY',nextDueDate:q.due,value:q.cents/100,externalReference:id,description:'fithook · '+q.name};
      if(card)Object.assign(data,{remoteIp:ip,creditCardHolderInfo:person,creditCard:card});
      sent=true;
      const sub=await api('/subscriptions','POST',data);
      if(!safeId(sub.id))reject(502,'Assinatura em conferência.');
      run("UPDATE billing_orders SET subscription=?,status='pending' WHERE id=?",sub.id,id);
    }catch(err){
      run('UPDATE billing_orders SET status=? WHERE id=?',!sent || err.remoteStatus===400?'failed':'review',id);throw err;
    }finally{working.delete(owner);}
    return status(owner);
  }
  async function cancel(owner,id){
    const api=sandbox(owner),o=order(owner);
    if(!o || o.id!==id || !o.subscription)reject(409,'Atualize a situação da assinatura.');
    await api('/subscriptions/'+encodeURIComponent(o.subscription),'DELETE');
    run("UPDATE billing_orders SET status='cancelled' WHERE id=?",id);
  }
  return {settings,sync,rotateMaster,receive,reconcile,enabled,revision,offers,status,scheduledCharge,checkout,cancel,statementPage,hasOrder:owner=>!!order(owner)};
}
