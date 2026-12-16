import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHmac} from 'node:crypto';
import {setupIntegrations,createOperatorTables} from '../integrations.mjs';
import {createBookingTables} from '../bookings.mjs';
import {createIntegrationSettings} from '../integration-settings.mjs';

function lab(t,request) {
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec(`CREATE TABLE private_units(unit INTEGER PRIMARY KEY);
    INSERT INTO private_units VALUES(1),(2);
    CREATE TABLE visits(id INTEGER PRIMARY KEY,unit,provider,member,event,at,presence,confirmed DEFAULT 0,UNIQUE(unit,provider,event));
    CREATE TABLE student_links(unit,provider,member);`);
  createOperatorTables(db);
  createBookingTables(db);
  createIntegrationSettings(db);
  const one=(sql,...args)=>db.prepare(sql).get(...args);
  const run=(sql,...args)=>db.prepare(sql).run(...args);
  const reject=(status,message)=>{throw Object.assign(new Error(message),{status});};
  const transaction=fn=>{db.exec('BEGIN');try {fn();db.exec('COMMIT');} catch(err){db.exec('ROLLBACK');throw err;}};
  const env={PISTA_WEBHOOK_ORIGIN:'https://unit.example',PISTA_WEBHOOK_SECRET:'s'.repeat(32),
    PISTA_TOTALPASS_PARTNER_KEY:'erp-test',PISTA_WELLHUB_UNITS:'{"1":123,"2":456}',
    FITHOOK_TOTALPASS_ENVIRONMENTS:'{"1":"sandbox","2":"production"}',
    PISTA_WELLHUB_TOKEN:'token-test',PISTA_WELLHUB_SIGNING_KEY:'signing-test'};
  return {one,run,ops:setupIntegrations({db,one,run,reject,transaction},env,request)};
}
test('TotalPass autentica, recupera cadastro interrompido, deduplica eventos e confirma uma única vez',async t=>{
  let registered='',validate=0,creates=0;
  const {ops,one,run}=lab(t,async(url,options)=>{
    const body=options.body && JSON.parse(options.body);
    if (url.endsWith('/auth')) {
      assert.deepEqual(body,{partner_api_key:'erp-test',place_api_key:'unit-test'});
      return Response.json({place:{placeApiKey:'unit-test'},token:'jwt-test'},{status:201});
    }
    if (url.endsWith('/get')) {
      assert.equal(options.headers.Authorization,'Bearer jwt-test');
      return Response.json({webhooks:registered?[{webhook_url:registered,webhook_type:'CHECKIN'}]:[]});
    }
    if(url.endsWith('/delete/CHECKIN')){
      assert.equal(options.method,'DELETE');registered='';return Response.json({});
    }
    if (url.endsWith('/create')) {
      if (registered) return new Response(JSON.stringify({error:'exists'}),{status:400});
      registered=body.webhook_url; creates++;
      throw new Error('Conexão interrompida após o cadastro');
    }
    assert.equal(url,'https://gym-service-api.totalpass.com/webhook_confirmations/abc');
    validate++;
    return new Response(null,{status:200});
  });
  await assert.rejects(ops.connect(1,'TotalPass','unit-test'));
  await ops.connect(1,'TotalPass','unit-test');
  assert.equal(creates,1);
  await assert.rejects(ops.connect(2,'TotalPass','unit-test'),{status:409});
  const now=Date.now();
  const event={type:'CHECK_IN_CREATED',user:{code:'ALUNO'},check_in:{started_at:new Date(now),expires_at:new Date(now+90000)},
    endpoint:'https://gym-service-api.totalpass.com/webhook_confirmations/abc'};
  const path=new URL(registered).pathname;
  const send=(event,pathOverride=path)=>ops.receive(pathOverride,Buffer.from(JSON.stringify(event)));
  assert.throws(()=>send({...event,endpoint:'https://other.example/webhook_confirmations/abc'}),{status:400});
  assert.throws(()=>send(event,path.replace('/1/','/2/')),{status:403});
  assert.equal(ops.info(1,'TotalPass').lastReceived,null);
  send(event);send(event);
  assert.equal(ops.info(1,'TotalPass').sandbox,true);
  assert.ok(ops.info(1,'TotalPass').lastReceived>=now);
  assert.equal(ops.info(2,'TotalPass').lastReceived,null);
  assert.equal(ops.info(2,'TotalPass').environment,'production');
  assert.equal(one('SELECT environment FROM operator_events').environment,'sandbox');
  const {id}=one('SELECT id FROM visits');
  assert.equal(one('SELECT count(*) n FROM visits').n,1);
  assert.equal(await ops.attend(2,id),false);
  await assert.rejects(ops.attend(1,id),{status:409});
  run("INSERT INTO student_links VALUES(1,'TotalPass','ALUNO')");
  const concurrent=await Promise.allSettled([ops.attend(1,id),ops.attend(1,id)]);
  assert.equal(concurrent.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(await ops.attend(1,id),true);
  assert.equal(validate,1);assert.equal(one('SELECT confirmed FROM visits').confirmed,1);
  assert.equal(one('SELECT endpoint FROM operator_events').endpoint,null);
  await assert.rejects(ops.disconnect(1,'TotalPass','errada'),{status:400});
  await ops.disconnect(1,'TotalPass','unit-test');
  assert.equal(registered,'');assert.throws(()=>send(event),{status:403});
  await assert.rejects(ops.connect(1,'TotalPass','unit-test'));
  await ops.connect(1,'TotalPass','unit-test');
  assert.notEqual(new URL(registered).pathname,path);
  assert.throws(()=>send(event),{status:403});
});
test('Wellhub autentica o corpo original, respeita a unidade e pede conferência quando a resposta é incerta',async t=>{
  let calls=0;
  const {ops,one,run}=lab(t,async(url,options)=>{
    assert.equal(url,'https://apitesting.partners.gympass.com/access/v1/validate');
    assert.equal(options.headers['X-Gym-Id'],'123');
    assert.equal(options.headers.Authorization,'Bearer token-test');
    assert.deepEqual(JSON.parse(options.body),{gympass_id:'0123456789012'});
    calls++;
    return new Response(null,{status:calls===1?422:200});
  });
  await ops.connect(1,'Wellhub');
  const now=Math.floor(Date.now()/1000);
  const send=(timestamp,gym=123,valid=true)=>{
    const raw=Buffer.from(JSON.stringify({event_type:'checkin',event_data:{timestamp,gym:{id:gym},user:{unique_token:'0123456789012'}}},null,2));
    ops.receive('/hooks/wellhub',raw,createHmac('sha1','signing-test').update(valid?raw:'{}').digest('hex'));
  };
  assert.throws(()=>send(now,123,false),{status:403});
  assert.throws(()=>send(now,456),{status:403});
  send(now-1300);assert.equal(one('SELECT COUNT(*) n FROM visits').n,0);
  send(now);send(now*1000);
  assert.equal(one('SELECT COUNT(*) n FROM visits').n,1);
  run("INSERT INTO student_links VALUES(1,'Wellhub','0123456789012')");
  await ops.attend(1,1);
  assert.equal(one('SELECT outcome FROM operator_events WHERE visit=1').outcome,'review');
  assert.equal(one('SELECT confirmed FROM visits WHERE id=1').confirmed,0);
  await assert.rejects(ops.attend(1,1),{status:409});
  send(now+1);await ops.attend(1,2);
  assert.equal(one('SELECT confirmed FROM visits WHERE id=2').confirmed,1);
  assert.equal(one('SELECT environment FROM operator_events WHERE visit=2').environment,'sandbox');
});
