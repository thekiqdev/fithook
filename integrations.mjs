import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { gymSettings, operatorEnvironment } from './integration-settings.mjs';
import https from 'node:https';

const total = 'https://gym-service-api.totalpass.com';
const digest = value => createHash('sha256').update(value).digest('hex');

function withDeadline(promise, ms) {
  return new Promise((resolve,rejectPromise) => {
    const timer=setTimeout(() => rejectPromise(Object.assign(new Error('Timeout'),{name:'TimeoutError'})), ms);
    promise.then(value => { clearTimeout(timer); resolve(value); }, err => { clearTimeout(timer); rejectPromise(err); });
  });
}

export function httpsRequest(url, options={}) {
  return new Promise((resolve,rejectPromise) => {
    const target=new URL(url);
    const method=options.method || 'GET';
    const headers={Connection:'close',...(options.headers||{})};
    const body=options.body;
    if (body!=null && headers['Content-Length']==null && headers['content-length']==null) {
      headers['Content-Length']=Buffer.byteLength(body);
    }
    let settled=false;
    const finish=(fn,value) => {
      if (settled) return;
      settled=true;
      fn(value);
    };
    const req=https.request({
      protocol:'https:',
      hostname:target.hostname,
      port:target.port || 443,
      path:target.pathname+target.search,
      method,
      headers,
      timeout:4000,
      family:4,
      servername:target.hostname
    }, res => {
      const chunks=[];
      res.setTimeout(4000, () => {
        req.destroy();
        finish(rejectPromise,Object.assign(new Error('Timeout'),{name:'TimeoutError'}));
      });
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => finish(resolve,new Response([204,205,304].includes(res.statusCode)?null:Buffer.concat(chunks),{status:res.statusCode||0,headers:res.headers})));
    });
    const abort=err => {
      req.destroy();
      finish(rejectPromise,err);
    };
    req.on('timeout', () => abort(Object.assign(new Error('Timeout'),{name:'TimeoutError'})));
    req.on('error', err => abort(err));
    if (options.signal) {
      if (options.signal.aborted) return abort(Object.assign(new Error('Aborted'),{name:'AbortError'}));
      options.signal.addEventListener('abort', () => abort(Object.assign(new Error('Aborted'),{name:'AbortError'})),{once:true});
    }
    if (body!=null) req.write(body);
    req.end();
  });
}

export function createOperatorActivity(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS operator_activity(
    unit INTEGER NOT NULL REFERENCES private_units(unit), provider TEXT NOT NULL, environment TEXT NOT NULL,
    received_at INTEGER NOT NULL, PRIMARY KEY(unit,provider,environment)
  )`);
}

export function createOperatorTables(db) {
  createOperatorActivity(db);
  db.exec(`
    CREATE TABLE IF NOT EXISTS operator_bindings(
      unit INTEGER NOT NULL REFERENCES private_units(unit), provider TEXT NOT NULL, identity TEXT NOT NULL,
      ready INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(unit,provider), UNIQUE(provider,identity)
    );
    CREATE TABLE IF NOT EXISTS operator_events(
      visit INTEGER PRIMARY KEY REFERENCES visits(id), expires INTEGER NOT NULL, endpoint TEXT,
      outcome TEXT NOT NULL DEFAULT 'waiting', environment TEXT NOT NULL
    );
  `);
}

export function setupIntegrations({db,one,run,reject,transaction,requireModule}, env=process.env, request=httpsRequest) {
  db.exec("UPDATE operator_events SET outcome='review',endpoint=NULL WHERE outcome='sending'");
  const gyms=gymSettings({one,run},env);
  const environment=operatorEnvironment(env);
  const sandbox=env.PISTA_WELLHUB_ENV !== 'production';
  const origin=env.PISTA_WEBHOOK_ORIGIN || '';
  const partnerKey=env.PISTA_TOTALPASS_PARTNER_KEY?.trim() || '';
  const webhookSecret=env.PISTA_WEBHOOK_SECRET?.trim() || '';
  if (origin && (new URL(origin).protocol!=='https:' || new URL(origin).origin !== origin)) {
    throw new Error('PISTA_WEBHOOK_ORIGIN deve conter apenas a origem HTTPS pública.');
  }
  const tpPath=unit=>{
    const nonce=one('SELECT nonce FROM totalpass_hook_keys WHERE unit=?',unit)?.nonce;
    return '/hooks/totalpass/'+unit+'/'+createHmac('sha256',webhookSecret).update(nonce?unit+':'+nonce:String(unit)).digest('hex');
  };
  const binding=(unit,provider)=>one('SELECT * FROM operator_bindings WHERE unit=? AND provider=?',unit,provider);
  const totalPassPending=[];
  if (!origin) totalPassPending.push('PISTA_WEBHOOK_ORIGIN');
  if (!partnerKey) totalPassPending.push('PISTA_TOTALPASS_PARTNER_KEY');
  if (webhookSecret.length<32) totalPassPending.push('PISTA_WEBHOOK_SECRET');
  function info(unit,provider,admin=false) {
    const row=binding(unit,provider);
    const configured=provider==='TotalPass'
      ? totalPassPending.length===0
      : !!(origin && env.PISTA_WELLHUB_TOKEN && env.PISTA_WELLHUB_SIGNING_KEY && /^\d+$/.test(String(gyms.get(unit)??'')));
    const ready=!!row?.ready && configured && (provider==='TotalPass' || row.identity===wellIdentity(unit));
    const mode=environment(unit,provider);
    const lastReceived=one('SELECT received_at FROM operator_activity WHERE unit=? AND provider=? AND environment=?',unit,provider,mode)?.received_at??null;
    const status={configured,ready,environment:mode,sandbox:mode==='sandbox',lastReceived,...(admin?{bound:!!row}:{})};
    if (admin && provider==='TotalPass') status.pendingSettings=totalPassPending;
    return status;
  }
  const wellIdentity=unit=>(sandbox?'sandbox:':'production:')+gyms.get(unit);
  const inProgress=new Set();
  async function readJson(response) {
    const text=await response.text();
    if (!text) return {};
    try {return JSON.parse(text);}
    catch {return null;}
  }
  async function connect(unit,provider,key) {
    if (!info(unit,provider).configured) reject(409,'Aguardando configuração da operadora pelo responsável técnico.');
    if (info(unit,provider).ready) return;
    const lock=unit+provider;
    if (inProgress.has(lock)) reject(409,'A ativação desta unidade está em andamento.');
    inProgress.add(lock);
    try {
      let identity, token;
      if (provider==='TotalPass') {
        if (typeof key!=='string' || !key.trim() || key.length>256) reject(400,'Informe a chave da unidade.');
        key=key.trim();
        console.info('TotalPass connect: autenticando unidade',unit);
        const auth=await remote(total+'/partner/auth',{partner_api_key:partnerKey,place_api_key:key});
        const data=await readJson(auth);
        if (auth.status===401) reject(502,'Chave da unidade ou chave do parceiro inválida. Confira no portal TotalPass.');
        if (auth.status!==201) reject(502,'A TotalPass não autenticou a unidade. Confira a chave no portal.');
        if (!data || data.place?.placeApiKey!==key || typeof data.token!=='string' || !data.token) reject(502,'Resposta de autenticação inesperada da TotalPass.');
        identity=digest(key);
        token=data.token;
      } else identity=wellIdentity(unit);
      const other=one('SELECT unit FROM operator_bindings WHERE provider=? AND identity=?',provider,identity);
      if (other && other.unit!==unit) reject(409,'Esta identificação já está vinculada a outra unidade.');
      const previous=binding(unit,provider);
      if (previous && previous.identity!==identity) reject(409,'Confira o vínculo anterior com a equipe técnica.');
      const agenda=one("SELECT unit,identity FROM booking_sources WHERE provider=? AND identity NOT LIKE 'unlinked:%' AND ((unit=? AND identity<>?) OR (unit<>? AND identity=?))",provider,unit,identity,unit,identity);
      if(agenda) reject(409,'Confira o vínculo da agenda antes de conectar o check-in.');
      transaction(()=>{
        run('INSERT OR IGNORE INTO operator_bindings(unit,provider,identity) VALUES(?,?,?)',unit,provider,identity);
        if(provider==='TotalPass' && !previous)run('INSERT OR REPLACE INTO totalpass_hook_keys VALUES(?,?)',unit,randomUUID());
      });
      if (provider==='TotalPass') {
        const url=origin+tpPath(unit), headers={Authorization:'Bearer '+token};
        console.info('TotalPass connect: cadastrando webhook',unit);
        const created=await remote(total+'/partner/webhook/create',{webhook_url:url,webhook_type:'CHECKIN'},headers);
        if (created.status!==201) {
          console.info('TotalPass connect: conferindo webhooks existentes',unit,created.status);
          const listing=await remote(total+'/partner/webhook/get',null,headers);
          const payload=listing.status===200 ? await readJson(listing) : null;
          const list=Array.isArray(payload?.webhooks) ? payload.webhooks : null;
          if (!list?.some(h=>h.webhook_type==='CHECKIN' && h.webhook_url===url)) {
            reject(502,'A TotalPass não confirmou o recebimento de check-ins. Confira o endereço do webhook com o suporte.');
          }
        }
      }
      run('UPDATE operator_bindings SET ready=1 WHERE unit=? AND provider=?',unit,provider);
      console.info('Conexão de check-in configurada',provider,unit);
    } catch(err) {
      if (err.status) throw err;
      console.error('Falha ao conectar operadora',provider,unit);
      if (err.name==='TimeoutError' || err.name==='AbortError') reject(502,'A TotalPass demorou para responder. Tente novamente.');
      reject(502,'Não foi possível concluir a conexão com a operadora. Tente novamente.');
    } finally {inProgress.delete(lock);}
  }
  async function disconnect(unit,provider,key) {
    const lock=unit+provider;
    if(inProgress.has(lock)) reject(409,'Já existe uma alteração em andamento.');
    const row=binding(unit,provider);
    if(!row)return;
    inProgress.add(lock);
    try {
      if(provider==='TotalPass'){
        if(typeof key!=='string' || digest(key.trim())!==row.identity) reject(400,'Informe a chave da unidade vinculada.');
        const auth=await readJson(await remote(total+'/partner/auth',{partner_api_key:partnerKey,place_api_key:key.trim()}));
        if(auth?.place?.placeApiKey!==key.trim() || !auth.token) reject(502,'A TotalPass não autenticou a unidade.');
        const headers={Authorization:'Bearer '+auth.token};
        const listing=await remote(total+'/partner/webhook/get',null,headers);
        const data=listing.ok?await readJson(listing):null;
        if(!Array.isArray(data?.webhooks)) reject(502,'A TotalPass não confirmou os endereços de check-in.');
        const hooks=data.webhooks.filter(h=>h.webhook_type==='CHECKIN');
        if(hooks.some(h=>h.webhook_url===origin+tpPath(unit))){
          if(hooks.some(h=>h.webhook_url!==origin+tpPath(unit))) reject(409,'Há mais de um destino de check-in. Confira no portal TotalPass.');
          const deleted=await remote(total+'/partner/webhook/delete/CHECKIN',null,headers,'DELETE');
          if(!deleted.ok)reject(502,'A TotalPass não confirmou a remoção do webhook.');
        }
      }
      transaction(()=>{
        run("UPDATE operator_events SET outcome='review',endpoint=NULL WHERE outcome='waiting' AND visit IN (SELECT id FROM visits WHERE unit=? AND provider=?)",unit,provider);
        run('DELETE FROM operator_bindings WHERE unit=? AND provider=?',unit,provider);
        if(provider==='TotalPass')run('DELETE FROM totalpass_hook_keys WHERE unit=?',unit);
      });
    } finally {inProgress.delete(lock);}
  }
  async function remote(url,body,headers={},method=body===null?'GET':'POST') {
    const reqHeaders=body===null?{...headers}:{'Content-Type':'application/json',...headers};
    try {
      return await withDeadline(request(url,{method,redirect:'error',signal:AbortSignal.timeout(4000),
        headers:reqHeaders,body:body===null?undefined:JSON.stringify(body)}),4500);
    } catch(err) {
      if (err.status) throw err;
      console.error('Falha na chamada remota da operadora',err.name);
      if (err.name==='TimeoutError' || err.name==='AbortError') reject(502,'A TotalPass demorou para responder. Tente novamente.');
      reject(502,'Não foi possível alcançar a API da TotalPass a partir do servidor.');
    }
  }
  function receive(path,raw,signature) {
    let provider, unit, member, at, expires, endpoint=null, key;
    const invalid=()=>reject(400,'Evento inválido.');
    let data;
    try {data=JSON.parse(raw.toString('utf8'));} catch {invalid();}
    if (path==='/hooks/wellhub') {
      provider='Wellhub';
      if (!env.PISTA_WELLHUB_SIGNING_KEY || !/^[0-9a-f]{40}$/i.test(signature || '') ||
        !timingSafeEqual(createHmac('sha1',env.PISTA_WELLHUB_SIGNING_KEY).update(raw).digest(),Buffer.from(signature,'hex'))) reject(403,'Assinatura inválida.');
      const e=data?.event_data;
      if (data?.event_type!=='checkin' || !/^\d{13}$/.test(e?.user?.unique_token || '') || typeof e.user.unique_token!=='string' ||
        !Number.isSafeInteger(e.timestamp) || !Number.isSafeInteger(e.gym?.id)) invalid();
      const row=one("SELECT unit FROM operator_bindings WHERE provider='Wellhub' AND identity=?", (sandbox?'sandbox:':'production:')+e.gym.id);
      unit=row?.unit;
      member=e.user.unique_token;
      at=e.timestamp<1e12?e.timestamp*1000:e.timestamp;
      expires=at+20*60000;
      key=JSON.stringify([unit,member,at]);
    } else {
      provider='TotalPass';
      const match=/^\/hooks\/totalpass\/(\d+)\/([0-9a-f]{64})$/.exec(path);
      if (!match || !webhookSecret || !timingSafeEqual(Buffer.from(path),Buffer.from(tpPath(match[1])))) reject(403,'Endereço inválido.');
      unit=Number(match[1]);
      // TotalPass may probe the webhook URL while it is being registered.
      if (data?.type!=='CHECK_IN_CREATED') {
        if (binding(unit,'TotalPass')) return;
        invalid();
      }
      if (typeof data.user?.code!=='string' || !/^[\w-]{1,80}$/.test(data.user.code)) invalid();
      member=data.user.code.toUpperCase();
      endpoint=data.endpoint;
      if (typeof endpoint!=='string' || endpoint.length>2048 ||
        !/^https:\/\/gym-service-api\.totalpass\.com\/webhook_confirmations\/[a-zA-Z0-9_=-]+$/.test(endpoint)) invalid();
      at=Date.parse(data.check_in?.started_at);
      expires=Math.min(Date.parse(data.check_in?.expires_at),at+90*60000);
      key=endpoint;
    }
    if (!unit || !info(unit,provider).ready) reject(403,'Unidade sem conexão.');
    requireModule?.(unit,'link');
    if (!Number.isSafeInteger(at) || !Number.isSafeInteger(expires) || expires<=at || at>Date.now()+60000) invalid();
    const event='operator:'+digest(key);
    transaction(()=>{
      const mode=environment(unit,provider);
      run(`INSERT INTO operator_activity VALUES(?,?,?,?) ON CONFLICT(unit,provider,environment)
        DO UPDATE SET received_at=excluded.received_at`,unit,provider,mode,Date.now());
      if (one('SELECT id FROM visits WHERE unit=? AND provider=? AND event=?',unit,provider,event)) return;
      if (expires<=Date.now()) return;
      const visit=run('INSERT INTO visits(unit,provider,member,event,at,presence) VALUES(?,?,?,?,?,0)',unit,provider,member,event,at).lastInsertRowid;
      run('INSERT INTO operator_events(visit,expires,endpoint,environment) VALUES(?,?,?,?)',visit,expires,endpoint,mode);
    });
  }
  async function attend(unit,id) {
    const row=one(`SELECT v.*,e.expires,e.endpoint,e.outcome,e.environment FROM operator_events e JOIN visits v ON v.id=e.visit
      WHERE v.unit=? AND v.id=?`,unit,id);
    if (!row) return false;
    if (row.confirmed) return true;
    if (row.environment!==environment(unit,row.provider)) reject(409,'O ambiente da operadora mudou. Confira esta entrada no portal.');
    if (inProgress.has(unit+row.provider)) reject(409,'A conexão está sendo atualizada. Tente novamente.');
    if (row.outcome!=='waiting') reject(409,'Consulte a situação da entrada no painel e no portal da operadora.');
    if (row.expires<=Date.now()) reject(409,'O prazo desta entrada expirou.');
    if (!info(unit,row.provider).ready) reject(409,'A conexão da unidade está indisponível.');
    if (!one('SELECT 1 FROM student_links WHERE unit=? AND provider=? AND member=?',unit,row.provider,row.member)) reject(409,'Vincule o aluno antes de registrar a presença.');
    transaction(()=>{
      run("UPDATE operator_events SET outcome='sending' WHERE visit=?",id);
      run('UPDATE visits SET presence=1 WHERE id=?',id);
    });
    let ok=false;
    try {
      const response=row.provider==='TotalPass'
        ? await request(row.endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000)})
        : await remote((sandbox?'https://apitesting.partners.gympass.com':'https://api.partners.gympass.com')+'/access/v1/validate',
          {gympass_id:row.member},{Authorization:'Bearer '+env.PISTA_WELLHUB_TOKEN,'X-Gym-Id':String(gyms.get(unit))});
      ok=response.status===200;
    } catch { /* A timeout may follow a successful remote validation. */ }
    transaction(()=>{
      run('UPDATE operator_events SET outcome=?,endpoint=NULL WHERE visit=?',ok?'confirmed':'review',id);
      if (ok) run('UPDATE visits SET confirmed=1 WHERE id=?',id);
    });
    return true;
  }
  return {info,connect,disconnect,receive,attend};
}
