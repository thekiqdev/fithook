import {test} from 'node:test';
import {assignTestPlan} from '../test-support/customer-plan.mjs';
import assert from 'node:assert/strict';
import https from 'node:https';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('piloto HTTPS permite login e convites e compartilha o roteiro entre os perfis da unidade',async t=>{
  const gitSSL=join(process.env.ProgramFiles||'','Git','usr','bin','openssl.exe');
  const openssl=process.platform==='win32' && existsSync(gitSSL)?gitSSL:'openssl';
  try { execFileSync(openssl,['version'],{stdio:'ignore'}); }
  catch(err){if(err.code==='ENOENT')return t.skip('Instale OpenSSL para o teste TLS.');throw err;}
  const dir=await mkdtemp(join(tmpdir(),'pista-https-'));
  const cert=join(dir,'cert.pem'),key=join(dir,'key.pem');
  let child,ended;
  t.after(async()=>{if(child && child.exitCode===null){child.kill();await ended;}await rm(dir,{recursive:true,force:true});});
  execFileSync(openssl,['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost',
    '-addext','subjectAltName=DNS:localhost','-keyout',key,'-out',cert],{stdio:'pipe'});
  const ca=await readFile(cert),origin='https://localhost';
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.toUpperCase().startsWith('PISTA_')));
  child=spawn(process.execPath,['server.mjs'],{cwd:new URL('../',import.meta.url),stdio:['ignore','pipe','inherit'],
    env:{...env,PORT:'0',PISTA_DATA_DIR:dir,PISTA_PUBLIC_ORIGIN:origin,PISTA_TLS_CERT_FILE:cert,PISTA_TLS_KEY_FILE:key}});
  ended=once(child,'exit');
  const [line]=await Promise.race([once(child.stdout,'data'),ended.then(()=>{throw new Error('Falha ao abrir o piloto HTTPS.');})]);
  const port=Number(line.toString().match(/porta local (\d+)/)[1]);
  async function call(path,body,cookie='') {
    return new Promise((resolve,reject)=>{
      const req=https.request({hostname:'127.0.0.1',servername:'localhost',port,path,ca,method:body?'POST':'GET',
        headers:{Host:'localhost',Origin:origin,'Content-Type':'application/json',Cookie:cookie}},res=>{
        let text='';
        res.setEncoding('utf8');res.on('data',part=>text+=part);
        res.on('end',()=>resolve({status:res.statusCode,data:res.headers['content-type']?.includes('application/json')?JSON.parse(text):text,
          cookie:res.headers['set-cookie']?.[0]||''}));
      });
      req.on('error',reject);req.end(body?JSON.stringify(body):undefined);
    });
  }
  const home=await call('/');
  assert.equal(home.status,200);
  assert.doesNotMatch(home.data,/Carregando fithook/i);
  for(const [,path] of home.data.matchAll(/<link rel="modulepreload" href="([^"]+)"/g)){
    assert.equal((await call(path)).status,200,path);
  }
  assert.equal((await call('/landing.js')).status,200);
  assert.equal((await call('/mobile.css')).status,200);
  for(const icon of ['/favicon.svg','/favicon.ico','/apple-touch-icon.png']){
    assert.equal((await call(icon)).status,200);
  }
  assert.deepEqual((await call('/api/public/plans')).data,{plans:[],onboarding:true});
  assert.equal((await call('/api/state')).status,401);
  const credentials={email:'prof@example.test',password:'ficticia-prof-123'};
  const owner=await call('/api/auth/signup',{...credentials,name:'Professora',unitName:'JV piloto'});
  assert.equal(owner.status,200);assert.match(owner.cookie,/; Secure(?:;|$)/);
  const before=(await call('/api/state',null,owner.cookie.split(';')[0])).data;
  assert.deepEqual(before.subscription.onboarding.offers,[]);
  assert.equal(before.entitlement,null);
  assert.deepEqual(before.modules,[]);
  assignTestPlan(dir,credentials.email);
  const login=await call('/api/auth/login',credentials),session=login.cookie.split(';')[0];
  assert.equal(login.status,200);assert.match(login.cookie,/HttpOnly/);
  const state=(await call('/api/state',null,session)).data;
  assert.equal(state.subscription.onboarding,null);
  const studentPath='/api/invite?token='+state.unit.invite;
  assert.equal((await call(studentPath)).data.name,'JV piloto');
  assert.equal((await call(studentPath,{provider:'Particular',name:'Aluno fictício',whatsapp:'11988880005'})).status,200);
  const invite=await call('/api/team-invite',{role:'desk'},session);
  const desk=await call('/api/auth/signup',{name:'Recepção',email:'desk@example.test',password:credentials.password,code:invite.data.code});
  const deskCookie=desk.cookie.split(';')[0];
  assert.equal((await call('/api/state',null,deskCookie)).data.role,'desk');
  assert.equal((await call('/api/state',null,deskCookie)).data.subscription,null);
  const path='/api/pilot-shift',initial=(await call(path,null,session)).data;
  assert.deepEqual(initial.observations,[]);
  const observation={day:initial.day,task:'arrivals',result:'assisted',note:'Precisou localizar a ficha.',revision:0};
  assert.equal((await call(path,observation,deskCookie)).status,200);
  const shared=(await call(path,null,session)).data.observations;
  assert.equal(shared[0].note,observation.note);
  assert.equal((await call(path,observation,session)).status,409);
  assert.equal((await call(path,{...observation,revision:1,result:'alone'},session)).data.observations[0].result,'alone');
  const other=await call('/api/auth/signup',{...credentials,email:'outro@example.test',name:'Outro',unitName:'Outra unidade'});
  assert.deepEqual((await call(path,null,other.cookie.split(';')[0])).data.observations,[]);
  const logout=await call('/api/auth/logout',{},session);
  assert.match(logout.cookie,/Secure/);
  assert.equal((await call('/api/state',null,session)).status,401);
});
