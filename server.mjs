import { setupAccounts } from './accounts.mjs';
import { setupPlans } from './plans.mjs';
import { setupPlatformPlans } from './platform-plans.mjs';
import { setupModules } from './platform-modules.mjs';
import { setupBilling } from './billing.mjs';
import { forecast } from './forecast.mjs';
import { setupLedger } from './ledger.mjs';
import { listInvoices } from './invoices.mjs';
import { setupIntegrations } from './integrations.mjs';
import { setupBookings } from './bookings.mjs';
import { gymSettings } from './integration-settings.mjs';
import { monthlyRanking } from './ranking.mjs';
import { whatsappDigits } from './public/whatsapp.js';
import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { openDatabase, migrateDatabase, providers } from './database.mjs';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';

dns.setDefaultResultOrder('ipv4first');

const publicOrigin=process.env.PISTA_PUBLIC_ORIGIN;
const proxyMode = process.env.FITHOOK_HTTPS_PROXY === '1';
let tls;
if (proxyMode || publicOrigin || process.env.PISTA_TLS_CERT_FILE || process.env.PISTA_TLS_KEY_FILE) {
  if (!publicOrigin || !publicOrigin.startsWith('https://') || new URL(publicOrigin).origin !== publicOrigin)
    throw new Error('Configure PISTA_PUBLIC_ORIGIN com a origem HTTPS pública sem barra final.');
  if (!proxyMode) {
    if (!process.env.PISTA_TLS_CERT_FILE || !process.env.PISTA_TLS_KEY_FILE)
      throw new Error('Configure o certificado e a chave para o HTTPS nativo.');
    tls={cert:readFileSync(process.env.PISTA_TLS_CERT_FILE),key:readFileSync(process.env.PISTA_TLS_KEY_FILE)};
  }
}
const store = openDatabase();
migrateDatabase(store);
const {db,one,run,query,createUnit} = store;
const pilotDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
const unitById = id => one('SELECT * FROM units WHERE id=?', id);
function transaction(fn) {
  db.exec('BEGIN');
  try { const result = fn(); db.exec('COMMIT'); return result; }
  catch (err) { db.exec('ROLLBACK'); throw err; }
}
function reject(status, message) { throw Object.assign(new Error(message), {status}); }
function field(value, max = 80) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) reject(400, 'Confira os campos informados.');
  return value.trim();
}
const shared = {db,one,query,run,field,reject,transaction,createUnit};
const platformPlans=setupPlatformPlans(shared);
const modules=setupModules(shared);
const billing=setupBilling(shared);
const ledger=setupLedger(shared,billing.statementPage);
setInterval(()=>billing.reconcile().catch(()=>console.error('Falha na conciliação de pagamentos de teste.')),15000).unref();
const accounts = setupAccounts(shared,Boolean(publicOrigin));
const operators = setupIntegrations({...shared,requireModule:modules.requireModule});
const bookings = setupBookings({...shared,requireModule:modules.requireModule});
const gyms=gymSettings(shared,process.env);
setInterval(()=>bookings.fetchDetails().catch(()=>console.error('Falha ao consultar detalhes das reservas.')),5000).unref();
const plans = setupPlans(shared);
const featureRoutes={
  calendar:['bookings','booking-connect'],
  users:['students','student-edit','student-pause','student-delete','student-link','enrollment'],
  plans:['plans','assign-plan','private-presence','reverse-presence'],
  link:['connect-operator','connection','simulate','presence']
};
function providerOf(value) {
  if (!providers.includes(value)) reject(400, 'Operadora inválida.');
  return value;
}
function flag(value) { if (typeof value !== 'boolean') reject(400, 'Opção inválida.'); return Number(value); }
// Demonstration rules only. A real connector must use the operator's outcome.
function reconcile(unit) {
  if(!modules.available(modules.forCustomer(modules.owner(unit)),'link'))return;
  run(`UPDATE visits SET confirmed=1 WHERE unit=? AND confirmed=0 AND presence=1
    AND former_student IS NULL
    AND NOT EXISTS(SELECT 1 FROM operator_events e WHERE e.visit=visits.id)
    AND at > ? - CASE provider WHEN 'TotalPass' THEN 90 ELSE 20 END * 60000
    AND EXISTS(SELECT 1 FROM student_links s JOIN students p ON p.id=s.student WHERE s.unit=visits.unit AND s.provider=visits.provider AND s.member=visits.member AND p.status='active')
    AND EXISTS(SELECT 1 FROM connections c WHERE c.unit=visits.unit AND c.provider=visits.provider AND c.enabled=1)`, unit, Date.now());
}
function linkStudent(unit, studentId, provider, member) {
  const student = one("SELECT id FROM students WHERE id=? AND unit=? AND status='active'",studentId,unit);
  if (!student) reject(404,'Ficha não encontrada nesta unidade.');
  const holder = one('SELECT student FROM student_links WHERE unit=? AND provider=? AND member=?',unit,provider,member);
  if (holder?.student === student.id) return;
  if (holder) reject(409,'Este identificador já pertence a outra ficha nesta unidade.');
  if (one('SELECT 1 FROM student_links WHERE student=? AND provider=?',student.id,provider)) {
    reject(409,'Esta ficha já possui um identificador desta operadora.');
  }
  run('INSERT INTO student_links(unit,student,provider,member) VALUES(?,?,?,?)',unit,student.id,provider,member);
}
function whatsappOf(value='') {
  if(typeof value!=='string' || value.length>40) reject(400,'Confira o número de WhatsApp.');
  if(!value.trim())reject(400,'Informe o WhatsApp do aluno.');
  const number=whatsappDigits(value);
  if(number)return number;
  reject(400,'Informe o WhatsApp com DDD ou, para outro país, use + e o código do país.');
}
function addStudent(unit, body) {
  if (!unit.enrollment) reject(409, 'O cadastro está pausado nesta unidade.');
  const provider = body.provider === 'Particular' ? 'Particular' : providerOf(body.provider);
  const member = provider === 'Particular' ? randomUUID() : field(body.member).toUpperCase(), name = field(body.name);
  const result = run('INSERT INTO students(unit,name,provider,member,whatsapp) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING',unit.id,name,provider,member,whatsappOf(body.whatsapp));
  if (!result.changes) reject(409, 'Este identificador já está cadastrado nesta unidade e operadora.');
  if (provider !== 'Particular') linkStudent(unit.id,Number(result.lastInsertRowid),provider,member);
  reconcile(unit.id);
}
function changeStudent(unit,body,action) {
  const s=one("SELECT id,status,revision FROM students WHERE id=? AND unit=? AND status!='deleted'",Number(body.id),unit);
  if(!s)reject(404,'Aluno não encontrado nesta unidade.');
  if(body.revision!==s.revision)reject(409,'A ficha mudou. Feche e reabra o cadastro antes de salvar.');
  if(action==='edit') {
    run('UPDATE students SET name=?,whatsapp=?,revision=revision+1 WHERE id=?',field(body.name),whatsappOf(body.whatsapp),s.id);
    return;
  }
  if(one(`SELECT 1 FROM operator_events e JOIN visits v ON v.id=e.visit
      JOIN student_links k ON k.unit=v.unit AND k.provider=v.provider AND k.member=v.member
      WHERE k.student=? AND e.outcome='sending'`,s.id)) reject(409,'Aguarde a resposta da operadora antes de alterar o cadastro.');
  if(action==='pause') {
    run('UPDATE students SET status=?,revision=revision+1 WHERE id=?',flag(body.paused)?'paused':'active',s.id);
    return;
  }
  const anonymous=randomUUID();
  run(`UPDATE visits SET former_student=?,member=? WHERE unit=? AND EXISTS(
    SELECT 1 FROM student_links k WHERE k.student=? AND k.provider=visits.provider AND k.member=visits.member)`,s.id,anonymous,unit,s.id);
  run('DELETE FROM student_links WHERE student=?',s.id);
  run("UPDATE students SET status='deleted',name='Aluno excluído',whatsapp='',provider='Particular',member=?,revision=revision+1 WHERE id=?",anonymous,s.id);
}
function state(unit, units, account, role) {
  const customer=modules.owner(unit.id), catalog=modules.forCustomer(customer);
  const has=key=>modules.available(catalog,key);
  const canManage=customer!==null && account?.id===customer && !!account.customer;
  const connections = query('SELECT provider,enabled FROM connections WHERE unit=? ORDER BY provider',unit.id)
    .map(c=>({...c,...(role==='demo'?{ready:false,configured:false,sandbox:false}:operators.info(unit.id,c.provider,role==='admin'))}));
  const visits = query(`SELECT v.*,e.outcome,e.expires,e.environment,s.id AS student_id,s.status AS student_status,s.name,r.at AS reversed_at,r.reason AS reversal_reason FROM visits v
    LEFT JOIN operator_events e ON e.visit=v.id
    LEFT JOIN visit_reversals r ON r.visit=v.id
    LEFT JOIN lesson_uses l ON l.visit=v.id LEFT JOIN sales a ON a.id=l.sale
    LEFT JOIN student_links k ON k.unit=v.unit AND k.provider=v.provider AND k.member=v.member
    LEFT JOIN students s ON s.unit=v.unit AND s.id=COALESCE(v.former_student,a.student,k.student)
    WHERE v.unit=? ORDER BY at DESC,id DESC`,unit.id).map(v => {
    const expired = v.outcome ? Date.now()>=v.expires : Date.now() - v.at >= (v.provider === 'TotalPass' ? 90 : 20) * 60000;
    const enabled = connections.some(c => c.provider === v.provider && (v.outcome ? c.ready : c.enabled));
    const status = v.reversed_at ? 'reversed' : v.confirmed ? 'confirmed' : v.outcome==='review' ? 'review' : v.outcome==='sending' ? 'sending' : expired ? 'expired' : !enabled ? 'paused' : !v.name ? 'registration' : !v.presence ? 'presence' : 'pending';
    if(!v.confirmed && !v.reversed_at && !['review','sending'].includes(v.outcome)){
      if(v.student_status==='deleted')return {...v,status:'student_deleted'};
      if(v.student_status==='paused' && !expired)return {...v,status:'student_paused'};
    }
    return {...v,status};
  });
  const students=has('plans')?plans.listStudents(unit.id):has('users') || has('link')?
    query("SELECT id,name,provider,member,whatsapp,status,revision FROM students WHERE unit=? AND status!='deleted' ORDER BY name",unit.id):[];
  for(const s of students){s.links=[];if(!has('users'))delete s.whatsapp;}
  const byId=new Map(students.map(s=>[s.id,s]));
  for (const {student,provider,member} of students.length?query('SELECT student,provider,member FROM student_links WHERE unit=? ORDER BY provider',unit.id):[]) {
    byId.get(student)?.links.push({provider,member});
  }
  return {unit:{...unit,enrollment:has('users')?unit.enrollment:0},units,account,role,
    modules:catalog.filter(m=>has(m.key)).map(({key,name,icon})=>({key,name,icon})),
    subscription:canManage?{assignment:platformPlans.assigned(customer),checkout:billing.enabled(customer),billingRevision:billing.revision(customer),
      catalog:catalog.filter(m=>m.enabled || m.extra_cents!==null)}:null,
    connections:has('link')?connections:[],visits,students,ranking:has('ranking')?monthlyRanking(visits):{},
    plans:has('plans')?query('SELECT * FROM plans WHERE unit=? ORDER BY name',unit.id):[]};
}
async function readRaw(req,limit=8192) {
  const chunks=[];
  let size=0;
  for await (const chunk of req) { size+=chunk.length; if (size>limit) reject(413,'Dados muito longos.'); chunks.push(chunk); }
  return Buffer.concat(chunks);
}
async function readBody(req) {
  const body=await readRaw(req);
  try { const value = JSON.parse(body); if (value && typeof value==='object' && !Array.isArray(value)) return value; }
  catch { /* handled below */ }
  reject(400,'Dados inválidos.');
}
const files = {
  '/landing.js':['landing.js','text/javascript'],
  '/landing.css':['landing.css','text/css'],
  '/dm-sans.woff2':['dm-sans.woff2','font/woff2'],
  '/dm-sans-license.txt':['dm-sans-license.txt','text/plain'],
  '/futevolei.webp':['futevolei.webp','image/webp'],
  '/turma-futevolei.webp':['turma-futevolei.webp','image/webp'],
  '/jiu-jitsu.webp':['jiu-jitsu.webp','image/webp'],
  '/boxe.webp':['boxe.webp','image/webp'],
  '/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/whatsapp.js':['whatsapp.js','text/javascript'],'/forecast.js':['forecast.js','text/javascript'],'/closing.js':['closing.js','text/javascript'],'/invoices.js':['invoices.js','text/javascript'],'/style.css':['style.css','text/css']};
async function handle(req,res) {
  const json = (status, data) => {
    const body=JSON.stringify(data);
    if (res.headersSent) return;
    res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
    res.end(body);
  };
  try {
    const base = publicOrigin || 'http://' + req.headers.host;
    const url = new URL(req.url,base);
    if (url.origin!==base || (publicOrigin && req.headers.host?.toLowerCase()!==new URL(publicOrigin).host)) reject(403,'Endereço inválido.');
    res.setHeader('Referrer-Policy','no-referrer');
    if (req.method==='POST' && url.pathname.startsWith('/hooks/')) {
      if (req.headers['content-type']?.split(';')[0]!=='application/json') reject(415,'Use JSON.');
      const paymentHook=url.pathname.match(/^\/hooks\/payments\/(sandbox|production)$/);
      if(paymentHook){
        billing.receive(paymentHook[1],req.headers['asaas-access-token'],await readRaw(req,128*1024));
        return json(200,{received:true});
      }
      const raw=await readRaw(req),signature=req.headers['x-gympass-signature'];
      if (url.pathname.startsWith('/hooks/bookings/')) {
        const event=await bookings.receive(url.pathname,raw,signature);
        return json(200,event ?? {received:true});
      }
      operators.receive(url.pathname,raw,signature);
      return json(200,{received:true});
    }
    if (req.method==='GET' && /^\/hooks\/totalpass\/\d+\/[0-9a-f]{64}$/.test(url.pathname)) {
      return json(200,{ok:true});
    }
    if (!publicOrigin && !['localhost','127.0.0.1'].includes(new URL(base).hostname)) reject(403,'Acesso local.');
    if (req.method === 'GET' && Object.hasOwn(files,url.pathname)) {
      const [file,type] = files[url.pathname], data = await readFile(new URL('./public/'+file,import.meta.url));
      res.writeHead(200,{'Content-Type':type+'; charset=utf-8','X-Content-Type-Options':'nosniff'}); res.end(data); return;
    }
    if (!['GET','POST'].includes(req.method)) reject(405,'Método inválido.');
    const post = req.method === 'POST';
    if (post && (req.headers.origin && req.headers.origin !== base || req.headers['content-type']?.split(';')[0] !== 'application/json')) reject(403,'Origem inválida.');
    const body = post ? await readBody(req) : {};
    if (post && url.pathname.startsWith('/api/auth/')) {
      return json(200,accounts.auth(url.pathname.slice(10),body,req,res));
    }
    if (url.pathname === '/api/invite') {
      const unit = one('SELECT * FROM units WHERE invite=?',url.searchParams.get('token') || '');
      if (!unit || (publicOrigin && !one('SELECT 1 FROM private_units WHERE unit=?',unit.id))) reject(404,'Convite inválido.');
      modules.requireModule(unit.id,'users');
      if (post) transaction(() => addStudent(unit,body));
      return json(200,{name:unit.name,enrollment:!!unit.enrollment});
    }
    if(!post && url.pathname==='/api/public/plans'){
      const enabled=new Map(modules.list().filter(m=>m.enabled).map(m=>[m.key,m.name]));
      const plans=platformPlans.list().map(({name,monthly_cents,annual_cents,trial_days,modules})=>({
        name,monthly_cents,annual_cents,trial_days,modules:modules.filter(key=>enabled.has(key)).map(key=>enabled.get(key))
      }));
      return json(200,{plans});
    }
    const account=accounts.accountFor(req);
    if (publicOrigin && !account) reject(401,'Entre para acessar o painel da sua unidade.');
    const billingSettings=url.pathname.match(/^\/api\/admin\/payments\/(sandbox|production)$/);
    if(url.pathname==='/api/admin/forecast'){
      accounts.requirePlatform(account);
      if(post)reject(405,'Use GET para consultar a projeção.');
      return json(200,forecast(shared,url.searchParams));
    }
    if(url.pathname==='/api/admin/closing'){
      accounts.requirePlatform(account);
      const params=url.searchParams,env=params.get('env'),month=params.get('month');
      return json(200,post?await ledger.sync(env,month):ledger.report(env,month,Number(params.get('page')??1),params.get('category')??'all'));
    }
    if(!post && url.pathname==='/api/admin/invoices'){
      accounts.requirePlatform(account);
      return json(200,listInvoices(shared,null,url.searchParams));
    }
    if(billingSettings){
      accounts.requirePlatform(account);
      const env=billingSettings[1];
      return json(200,post?await billing.sync(env,body,account.id):billing.settings(env));
    }
    if (!post && url.pathname==='/api/admin/units') return json(200,{units:accounts.directory(account)});
    const planRoute=url.pathname.match(/^\/api\/admin\/plans(?:\/([1-9]\d*)(\/delete)?)?$/);
    if(planRoute){
      accounts.requirePlatform(account);
      if(planRoute[2]){
        if(!post)reject(405,'Use POST para excluir o plano.');
        platformPlans.remove(Number(planRoute[1]),body.name);
        return json(200,{ok:true});
      }
      if(post)return json(200,{id:platformPlans.save(planRoute[1]?Number(planRoute[1]):null,body)});
      if(!planRoute[1])return json(200,{plans:platformPlans.list(),modules:modules.list()});
      reject(404,'Endereço inexistente.');
    }
    if(!post && url.pathname==='/api/admin/modules'){
      accounts.requirePlatform(account);
      return json(200,{modules:modules.list()});
    }
    const moduleRoute=url.pathname.match(/^\/api\/admin\/modules\/([a-z]+)(\/enabled)?$/);
    if(moduleRoute && post){
      accounts.requirePlatform(account);
      if(moduleRoute[2])modules.setEnabled(moduleRoute[1],body.enabled);
      else modules.save(moduleRoute[1],body);
      return json(200,{ok:true});
    }
    if (url.pathname.startsWith('/api/admin/accounts')) {
      accounts.requirePlatform(account);
      if (!post && url.pathname==='/api/admin/accounts') return json(200,{customers:accounts.customers()});
      const match=url.pathname.match(/^\/api\/admin\/accounts\/([1-9]\d*)(?:\/(password|units|plan)(?:\/([1-9]\d*)(?:\/(connections|gym))?)?)?$/);
      if (!match) reject(404,'Endereço inexistente.');
      const customer=accounts.customer(Number(match[1]));
      if(match[2]==='plan'){
        if(!post || match[3])reject(404,'Endereço inexistente.');
        return json(200,{assignment:platformPlans.assign(customer.id,body)});
      }
      if(match[2]==='password'){
        if(!post || match[3])reject(404,'Endereço inexistente.');
        return json(200,accounts.changePassword(customer,body.password));
      }
      if(match[4]){
        if(!post)reject(405,'Use POST.');
        const id=Number(match[3]);
        if(!one('SELECT 1 FROM unit_registrations WHERE unit=? AND account=?',id,customer.id))reject(404,'Unidade não encontrada nesta conta.');
        if(match[4]==='gym') gyms.set(id,body.gym);
        else {
          const provider=providerOf(body.provider);
          if(!['booking','checkin'].includes(body.channel) || !['connect','disconnect'].includes(body.action))reject(400,'Escolha um vínculo válido.');
          const connector=body.channel==='booking'?bookings:operators;
          await connector[body.action](id,provider,body.placeKey);
        }
        return json(200,{ok:true});
      }
      if (!post && !match[2]) {
        const units=accounts.customerUnits(customer.id).map(unit=>{
          const sources=bookings.sources(unit.id,true);
          return {...unit,gym:gyms.get(unit.id)??'',integrations:sources.map(source=>{
            const access=operators.info(unit.id,source.provider,true);
            return {provider:source.provider,checkin:access.ready,booking:source.ready,sandbox:!!source.sandbox,
              checkinBound:access.bound,bookingBound:source.bound,checkinConfigured:access.configured,bookingConfigured:source.configured,
              webhook:source.webhook};
          })};
        });
        return json(200,{customer,units,assignment:platformPlans.assigned(customer.id)});
      }
      if (!post) reject(404,'Endereço inexistente.');
      if (!match[2]) accounts.editCustomer(customer,body);
      else if (match[3]) accounts.renameUnit(customer.id,Number(match[3]),body.name);
      else return json(200,{unit:accounts.addUnit(customer,body)});
      return json(200,{ok:true});
    }
    if (!post && url.pathname==='/api/state' && account?.superadmin && url.searchParams.get('scope')==='platform') {
      return json(200,{account,role:'platform',unit:null,units:accounts.visibleUnits(account)});
    }
    if (post && url.pathname==='/api/units') {
      const id=accounts.addUnit(account,body);
      return json(200,state(unitById(id),accounts.visibleUnits(account),account,'admin'));
    }
    const units=accounts.visibleUnits(account);
    const selected=url.searchParams.has('unit') ? Number(url.searchParams.get('unit')) : (account ? units[0]?.id : units.find(u=>u.name==='JV Futevolei')?.id);
    const access=units.find(u=>u.id===selected);
    if (!access) reject(403,'Você não tem acesso a esta unidade.');
    const unit=unitById(access.id), role=access.role || 'demo';
    if(url.pathname.startsWith('/api/billing/')){
      if(!account?.customer || account.id!==modules.owner(unit.id))reject(403,'Somente o titular pode acessar pagamentos.');
      const customer=account.id;
      if(!post && url.pathname==='/api/billing/invoices')return json(200,listInvoices(shared,customer,url.searchParams));
      if(!post && url.pathname==='/api/billing/plans')return json(200,{offers:billing.offers(customer)});
      if(!post && url.pathname==='/api/billing/status')return json(200,{order:await billing.status(customer)});
      if(post && url.pathname==='/api/billing/checkout'){
        const peer=req.socket.remoteAddress?.replace(/^::ffff:/,'');
        const ip=proxyMode?(peer===process.env.FITHOOK_BILLING_PROXY_IP?req.headers['x-real-ip']:null):peer;
        return json(200,{order:await billing.checkout(customer,body,ip)});
      }
      if(post && url.pathname==='/api/billing/cancel'){
        await billing.cancel(customer,body.id);
        return json(200,{ok:true});
      }
      reject(404,'Endereço inexistente.');
    }
    for(const [key,paths] of Object.entries(featureRoutes)){
      if(paths.includes(url.pathname.slice(5)))modules.requireModule(unit.id,key);
    }
    if(url.pathname==='/api/module-extra' && post){
      if(!account?.customer || account.id!==modules.owner(unit.id))reject(403,'Somente o titular pode alterar o plano da conta.');
      modules.changeExtra(account.id,body);
      return json(200,state(unit,units,account,role));
    }
    if (url.pathname==='/api/bookings' && !post) {
      const day=url.searchParams.get('from') || pilotDate.format(Date.now());
      const from=Date.parse(day+'T00:00:00-03:00');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(from) || pilotDate.format(from)!==day)
        reject(400,'Informe uma data válida.');
      return json(200,{sources:role==='demo'?[]:bookings.sources(unit.id,role==='admin'),rows:bookings.list(unit.id,from,from+7*86400000)});
    }
    if (url.pathname==='/api/booking-connect' && post) {
      if (role!=='admin') reject(403,'A conexão da agenda exige o administrador da unidade.');
      await bookings.connect(unit.id,providerOf(body.provider),body.placeKey);
      return json(200,{ok:true});
    }
    if (url.pathname==='/api/pilot-shift') {
      const day=pilotDate.format(Date.now());
      if(post) {
        if(body.day!==day) reject(409,'O dia do turno mudou. Reabra o roteiro.');
        if(!['plans','arrivals','closing'].includes(body.task) || !['alone','assisted','blocked'].includes(body.result) ||
          typeof body.note!=='string' || body.note.length>500 || !Number.isSafeInteger(body.revision)) reject(400,'Confira o resultado do turno.');
        transaction(()=>{
          const prev=one('SELECT revision FROM pilot_observations WHERE unit=? AND day=? AND task=?',unit.id,day,body.task);
          if((prev?.revision??0)!==body.revision) reject(409,'Outra pessoa atualizou esta atividade. Reabra o roteiro para ver a alteração.');
          run(`INSERT INTO pilot_observations(unit,day,task,result,note,revision) VALUES(?,?,?,?,?,1)
            ON CONFLICT(unit,day,task) DO UPDATE SET result=excluded.result,note=excluded.note,revision=revision+1`,
            unit.id,day,body.task,body.result,body.note.trim());
        });
      }
      const days=query('SELECT DISTINCT day FROM pilot_observations WHERE unit=? AND day<? ORDER BY day DESC',unit.id,day).map(row=>row.day);
      const selectedDay=post?day:(url.searchParams.get('day')||day);
      if(selectedDay!==day && !days.includes(selectedDay)) reject(404,'Turno indisponível nesta unidade.');
      return json(200,{day:selectedDay,today:day,days:[day,...days],observations:query('SELECT task,result,note,revision FROM pilot_observations WHERE unit=? AND day=?',unit.id,selectedDay)});
    }
    const snapshot=()=>state(unitById(unit.id),units,account||null,role);
    if (!post && url.pathname === '/api/state') return json(200,snapshot());
    if (!post) reject(404,'Página inexistente.');
    if (url.pathname==='/api/connect-operator') {
      if (role!=='admin') reject(403,'A ativação exige o administrador da unidade.');
      await operators.connect(unit.id,providerOf(body.provider),body.placeKey);
      return json(200,snapshot());
    }
    if (url.pathname==='/api/presence') {
      const blocked=one(`SELECT 1 FROM visits v LEFT JOIN student_links k ON k.unit=v.unit AND k.provider=v.provider AND k.member=v.member
        LEFT JOIN students s ON s.id=k.student WHERE v.unit=? AND v.id=? AND (v.former_student IS NOT NULL OR s.status='paused')`,unit.id,Number(body.id));
      if(blocked)reject(409,'O cadastro deste aluno está inativo.');
      if(await operators.attend(unit.id,Number(body.id))) return json(200,snapshot());
    }
    if (url.pathname==='/api/team-invite') {
      if(role!=='admin') reject(403,'Somente o administrador pode convidar a equipe.');
      return json(200,accounts.inviteTeam(unit.id,body.role));
    }
    if (role==='desk' && ['/api/plans','/api/assign-plan','/api/connection','/api/enrollment'].includes(url.pathname)) reject(403,'Ação restrita ao professor ou administrador.');
    if (role==='teacher' && ['/api/connection','/api/enrollment'].includes(url.pathname)) reject(403,'Ação restrita ao administrador.');
    transaction(() => {
      switch (url.pathname) {
        case '/api/plans': plans.create(unit.id,body); break;
        case '/api/assign-plan': plans.assign(unit.id,body); break;
        case '/api/private-presence': plans.attend(unit.id,body); break;
        case '/api/reverse-presence': plans.reverse(unit.id,body,account?.id ?? null); break;
        case '/api/students': addStudent(unit,body); break;
        case '/api/student-edit': changeStudent(unit.id,body,'edit');break;
        case '/api/student-pause':
        case '/api/student-delete':
          if(role==='desk')reject(403,'Ação restrita ao professor ou administrador.');
          changeStudent(unit.id,body,url.pathname==='/api/student-pause'?'pause':'delete');break;
        case '/api/student-link':
          linkStudent(unit.id,Number(body.student),providerOf(body.provider),field(body.member).toUpperCase());
          reconcile(unit.id); break;
        case '/api/enrollment': run('UPDATE units SET enrollment=? WHERE id=?',flag(body.enabled),unit.id); break;
        case '/api/connection':
          run('UPDATE connections SET enabled=? WHERE unit=? AND provider=?',flag(body.enabled),unit.id,providerOf(body.provider));
          reconcile(unit.id); break;
        case '/api/simulate':
          if(one(`SELECT 1 FROM student_links k JOIN students s ON s.id=k.student
            WHERE k.unit=? AND k.provider=? AND k.member=? AND s.status='paused'`,unit.id,providerOf(body.provider),field(body.member).toUpperCase()))reject(409,'O cadastro deste aluno está pausado.');
          if (operators.info(unit.id,providerOf(body.provider)).ready || field(body.event).startsWith('operator:')) reject(409,'Esta entrada exige um evento da operadora.');
          run('INSERT INTO visits(unit,provider,member,event,at,presence) VALUES(?,?,?,?,?,?) ON CONFLICT DO NOTHING',
            unit.id,providerOf(body.provider),field(body.member).toUpperCase(),field(body.event),Date.now(),flag(body.presence));
          reconcile(unit.id); break;
        case '/api/presence':
          if (!run('UPDATE visits SET presence=1 WHERE unit=? AND id=?',unit.id,Number(body.id)).changes) reject(404,'Entrada inexistente.');
          reconcile(unit.id); break;
        default: reject(404,'Ação inexistente.');
      }
    });
    json(200,snapshot());
  } catch(err) { if (!err.status) console.error(err); json(err.status || 500,{error:err.status ? err.message : 'Falha ao concluir a operação.'}); }
}
const server=tls?https.createServer(tls,handle):http.createServer(handle);
const listenAddress=publicOrigin?(process.env.PISTA_LISTEN_ADDRESS || '127.0.0.1'):'127.0.0.1';
server.listen(Number(process.env.PORT || 4173),listenAddress,() => {
  const port=server.address().port;
  console.log('fithook em '+(publicOrigin?publicOrigin+' (porta local '+port+')':'http://127.0.0.1:'+port));
});
