import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';

// Use a fresh network and disposable database. No published ports or real credentials.
const cwd=new URL('../',import.meta.url);
const docker=(args,opts={})=>execFileSync('docker',args,{cwd,windowsHide:true,encoding:'utf8',stdio:['pipe','pipe','inherit'],...opts})?.trim();
const net='fithook-check-'+randomUUID();
const images={};
for(const service of ['front','back']){
  images[service]=docker(['build','-q','-f','dockerfile.'+service,'.']);
}
docker(['network','create','--internal',net]);
const ids=[];
function start(service,alias){
  const task=service==='front'?'tasks.agenciadev_fithook-front':'tasks.agenciadev_fithook';
  const id=docker(['run','-d','--network',net,'--network-alias',alias,'--network-alias',task,'--env-file','.env.'+service+'.example',images[service]]);
  ids.push(id);
  return id;
}
try{
  const front=start('front','frontend');
  const back=start('back','agenciadev_fithook');
  await sleep(1500);
  docker(['exec',front,'nginx','-t']);
  docker(['exec','-i',back,'node','--input-type=module','-'],{stdio:['pipe','inherit','inherit'],input:`
    import {request} from 'node:http';
    import {DatabaseSync} from 'node:sqlite';
    import assert from 'node:assert/strict';
    import {setTimeout as sleep} from 'node:timers/promises';
    const host='fithook.com.br';
    const call=(path,body,headers={})=>new Promise((resolve,reject)=>{
      const req=request({hostname:'frontend',port:8080,path,method:body?'POST':'GET',
        headers:{Host:host,Origin:'https://'+host,'Content-Type':'application/json',...headers}},res=>{
        let data='';res.setEncoding('utf8');res.on('data',part=>data+=part);
        res.on('end',()=>resolve({status:res.statusCode,data,headers:res.headers}));
      });
      req.on('error',reject);req.end(body&&JSON.stringify(body));
    });
    const check=async(path,expected,body,headers)=>{
      const result=await call(path,body,headers);
      assert.equal(result.status,expected,path+' respondeu '+result.status);
      return result;
    };
    await check('/healthz',200,null,{Host:'127.0.0.1'});
    await check('/',200);
    await check('/app.js',200);
    await check('/mobile.css',200);
    await check('/account-plan.js',200);
    await check('/favicon.svg',200);
    await check('/favicon.ico',200);
    await check('/apple-touch-icon.png',200);
    const redirect=await check('/?inicio=1',308,null,{Host:'www.'+host});
    assert.equal(redirect.headers.location,'https://'+host+'/?inicio=1');
    await check('/api/state',421,null,{Host:'outro.example'});
    for(let i=0;i<15;i++){
      if((await call('/api/public/plans')).status===200)break;
      await sleep(500);
    }
    const plans=await check('/api/public/plans',200);
    assert.deepEqual(JSON.parse(plans.data),{plans:[],onboarding:true});
    await check('/api/state',401);
    const user={name:'Teste de deploy',email:'deploy@example.test',password:'somente-teste-123',unitName:'Quadra'};
    await check('/api/auth/signup',403,user,{Origin:'https://outro.example'});
    await check('/api/auth/signup',200,user);
    const login=await check('/api/auth/login',200,user);
    const cookie=login.headers['set-cookie'][0];
    assert.match(cookie,/Secure/);assert.match(cookie,/HttpOnly/);
    const headers={Cookie:cookie.split(';')[0]};
    const state=await check('/api/state',200,null,headers);
    assert.equal(JSON.parse(state.data).unit.name,'Quadra');
    assert.deepEqual(JSON.parse(state.data).subscription.onboarding.offers,[]);
    const db=new DatabaseSync('/data/pista.sqlite');
    try{
      db.exec("INSERT INTO platform_plans(name,monthly_cents,annual_cents,trial_days) VALUES('Plano Docker',1990,19980,9); INSERT INTO platform_plan_modules(plan,module) SELECT id,'link' FROM platform_plans");
    }finally{db.close();}
    const [plan]=JSON.parse((await check('/api/public/plans',200)).data).plans;
    const choice={offer:plan.id,revision:plan.revision,cycle:'annual',accepted:true};
    await check('/api/signup-confirm',200,choice,headers);
    await check('/api/signup-confirm',409,choice,headers);
    const read=async()=>JSON.parse((await check('/api/state',200,null,headers)).data);
    const start=await read();
    assert.equal(start.subscription.assignment.price_cents,19980);
    assert.equal(start.entitlement.end-start.entitlement.started,9*86400000);
    assert.equal(start.subscription.checkout,false);
    const defer=provider=>check('/api/signup-connection',200,{signupUnit:start.unit.id,provider,action:'later'},headers);
    assert.equal(start.subscription.setup.provider,'TotalPass');
    await defer('TotalPass');
    const again=await check('/api/auth/login',200,user);
    headers.Cookie=again.headers['set-cookie'][0].split(';')[0];
    assert.equal((await read()).subscription.setup.provider,'Wellhub');
    await defer('Wellhub');
    const home=await read();
    assert.equal(home.subscription.setup.provider,null);
    assert.equal(home.entitlement.end,start.entitlement.end);
    assert.equal(home.subscription.homeGuide,true);
    console.log('OK: cadastro, plano anual, teste de nove dias, TotalPass, retomada no Wellhub e painel.');
    await check('/api/state?unit=999999',403,null,headers);
    const hook=await check('/hooks/payments/sandbox',403,{});
    assert.match(hook.headers['content-type'],/application.json/);
    await check('/.env.back.example',404);
    console.log('OK: domínio, www, arquivos, API, login, cookie, parâmetros e recusa de webhook sem autenticação.');
    const admin=new DatabaseSync('/data/pista.sqlite');
    admin.prepare('INSERT INTO platform_admins(account) SELECT id FROM accounts WHERE email=?').run(user.email);
    admin.close();
  `});
  function checkProxy(frontend){
    docker(['exec','-i',back,'node','--input-type=module','-'],{stdio:['pipe','inherit','inherit'],input:`
      import assert from 'node:assert/strict';
      import {request} from 'node:http';
      const send=(host,path,body,headers={})=>new Promise((resolve,reject)=>{
        const req=request({hostname:host,port:host==='127.0.0.1'?4173:8080,path,
          method:body?'POST':'GET',headers:{Host:'fithook.com.br','Content-Type':'application/json',...headers}},res=>{
          let raw='';res.on('data',part=>raw+=part);res.on('end',()=>resolve({code:res.statusCode,headers:res.headers,data:JSON.parse(raw)}));
        });
        req.on('error',reject);req.end(body&&JSON.stringify(body));
      });
      const front='${frontend}';
      const login=await send(front,'/api/auth/login',{email:'deploy@example.test',password:'somente-teste-123'});
      assert.equal(login.code,200);
      const session={Cookie:login.headers['set-cookie'][0].split(';')[0]};
      const edge={...session,'X-Real-IP':'203.0.113.19'};
      const path='/api/admin/payments/sandbox';
      const via=await send(front,path,null,edge);
      assert.equal(via.code,200);
      assert.equal(via.data.proxyMode,'dns');
      assert.equal(via.data.cardReady,true,via.data.proxyIssue||'frontend não reconhecido');
      assert.equal((await send(front,path,null,session)).data.proxyIssue,'header');
      const direct=await send('127.0.0.1',path,null,edge);
      assert.equal(direct.data.cardReady,false);
      assert.equal(direct.data.proxyIssue,'mismatch');
    `});
  }
  checkProxy('frontend');
  const replacement=start('front','frontend-new');
  await sleep(1500);
  const ip=id=>docker(['inspect','--format','{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}',id]);
  if(!ip(replacement)||ip(front)===ip(replacement))throw Error('A troca de IP não foi exercitada.');
  docker(['network','disconnect',net,front]);
  checkProxy('frontend-new');
  console.log('OK: o backend reconheceu o novo IP do Nginx sem reiniciar e recusou cabeçalhos diretos.');
}catch(error){
  for(const id of ids)docker(['logs','--tail','10',id],{stdio:'inherit'});
  throw error;
}finally{
  for(const id of ids)docker(['rm','-f',id]);
  docker(['network','rm',net]);
}
