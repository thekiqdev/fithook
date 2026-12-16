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
  const id=docker(['run','-d','--network',net,'--network-alias',alias,'--env-file','.env.'+service+'.example',images[service]]);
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
    const redirect=await check('/?inicio=1',308,null,{Host:'www.'+host});
    assert.equal(redirect.headers.location,'https://'+host+'/?inicio=1');
    await check('/api/state',421,null,{Host:'outro.example'});
    for(let i=0;i<15;i++){
      if((await call('/api/public/plans')).status===200)break;
      await sleep(500);
    }
    const plans=await check('/api/public/plans',200);
    assert.deepEqual(JSON.parse(plans.data),{plans:[]});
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
    await check('/api/state?unit=999999',403,null,headers);
    const hook=await check('/hooks/payments/sandbox',403,{});
    assert.match(hook.headers['content-type'],/application.json/);
    await check('/.env.back.example',404);
    console.log('OK: domínio, www, arquivos, API, login, cookie, parâmetros e recusa de webhook sem autenticação.');
  `});
}catch(error){
  for(const id of ids)docker(['logs','--tail','10',id],{stdio:'inherit'});
  throw error;
}finally{
  for(const id of ids)docker(['rm','-f',id]);
  docker(['network','rm',net]);
}
