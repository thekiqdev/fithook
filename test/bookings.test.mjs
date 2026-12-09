import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createHmac } from 'node:crypto';
import { createBookingTables, setupBookings } from '../bookings.mjs';
import { createIntegrationSettings } from '../integration-settings.mjs';

function fixture(t,request) {
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec('CREATE TABLE private_units(unit INTEGER PRIMARY KEY); INSERT INTO private_units VALUES(1),(2); CREATE TABLE operator_bindings(unit INTEGER,provider TEXT,identity TEXT);');
  createBookingTables(db);
  createIntegrationSettings(db);
  const store={
    one:(sql,...args)=>db.prepare(sql).get(...args),query:(sql,...args)=>db.prepare(sql).all(...args),
    run:(sql,...args)=>db.prepare(sql).run(...args),
    transaction:fn=>{db.exec('BEGIN');try{fn();db.exec('COMMIT');}catch(err){db.exec('ROLLBACK');throw err;}}
  };
  const env={PISTA_WEBHOOK_ORIGIN:'https://unit.example',PISTA_WEBHOOK_SECRET:'s'.repeat(32),
    PISTA_TOTALPASS_PARTNER_KEY:'partner-test',PISTA_WELLHUB_UNITS:'{"1":123,"2":456}',
    FITHOOK_WELLHUB_BOOKING_TOKEN:'booking-test',FITHOOK_WELLHUB_BOOKING_SIGNING_KEY:'signature-test'};
  return {store,make:(overrides={})=>setupBookings(store,{...env,...overrides},request)};
}
const when='2026-12-08T14:00:00.000Z', from=Date.parse(when);
const json=value=>Response.json(value);

test('TotalPass importa, recebe e cancela uma única reserva, preservando vínculos de outras unidades',async t=>{
  let webhook='https://another.example/reservas', subscribed=0;
  const {make}=fixture(t,async(url,options)=>{
    const path=new URL(url).pathname;
    if(path==='/partner/auth') {
      assert.deepEqual(JSON.parse(options.body),{partner_api_key:'partner-test',place_api_key:'local-key'});
      return json({place:{placeApiKey:'local-key'},token:'booking-token'});
    }
    assert.equal(options.headers.Authorization,'Bearer booking-token');
    if(path==='/partner/webhook'){
      if(options.method==='DELETE')webhook=null;
      return json({placeWebhookUrl:webhook});
    }
    if(path==='/partner/webhook/subscribe'){webhook=JSON.parse(options.body).webhook_url;subscribed++;return json({});}
    assert.equal(path,'/partner/slot');
    return json([{_id:'s1',user:{name:'Ana'},event:{title:'Futevôlei'},slotDate:when,status:'active'}]);
  });
  const agenda=make();
  await assert.rejects(agenda.connect(1,'TotalPass',''),{status:400});
  await assert.rejects(agenda.connect(1,'TotalPass','local-key'),{status:409});assert.equal(subscribed,0);
  webhook=null;
  await agenda.connect(1,'TotalPass','local-key');
  assert.equal(agenda.sources(1)[0].ready,true);assert.equal(subscribed,1);
  const path=new URL(webhook).pathname;
  const push=(status,target=path)=>agenda.receive(target,JSON.stringify({user:{name:'Ana'},event:{title:'Futevôlei'},slot:{id:'s1',date:when,status}}));
  assert.equal(agenda.list(1,from,from+1)[0].status,'active');
  await assert.rejects(push('active',path.replace(/.{64}$/,'0'.repeat(64))),{status:403});
  await push('canceled');await push('active');await agenda.connect(1,'TotalPass','local-key');
  assert.equal(subscribed,1);const rows=agenda.list(1,from,from+1);
  assert.equal(rows.length,1);assert.equal(rows[0].status,'cancelled');
  assert.deepEqual(agenda.list(2,from,from+1),[]);assert.deepEqual(agenda.list(1,from+1,from+2),[]);
  await assert.rejects(agenda.disconnect(1,'TotalPass','chave-incorreta'),{status:400});
  await agenda.disconnect(1,'TotalPass','local-key');assert.equal(webhook,null);
  await assert.rejects(push('active'),{status:403});
  assert.equal(agenda.list(1,from,from+1)[0].status,'cancelled');
  await agenda.connect(1,'TotalPass','local-key');
  webhook='https://another.example/reservas';
  await agenda.disconnect(1,'TotalPass','local-key');assert.equal(webhook,'https://another.example/reservas');
});

test('Wellhub verifica assinatura, persiste antes da consulta, retoma após falha e preserva cancelamento',async t=>{
  let fail=true, calls=0;
  const {make,store}=fixture(t,async(url,options)=>{
    calls++;
    assert.equal(options.headers.Authorization,'Bearer booking-test');
    assert.ok(url.startsWith('https://apitesting.partners.gympass.com/booking/v1/gyms/123/classes/12'));
    if(fail)return new Response(null,{status:503});
    return url.endsWith('/slots/8')?json({occur_date:when+'[UTC]'}):json({name:'Futevôlei'});
  });
  const agenda=make(), path='/hooks/bookings/wellhub/booking/requested';
  const sign=raw=>createHmac('sha1','signature-test').update(raw).digest('hex').toUpperCase();
  const event=(type,at,gym=123)=>JSON.stringify({event_type:type,event_data:{timestamp:at,user:{name:'Bia'},slot:{id:8,class_id:12,gym_id:gym,booking_number:'BK_A'}}});
  const first=event('booking-requested',from-20000), cancel=event('booking-late-canceled',from-10000);
  await assert.rejects(agenda.receive(path,first,sign(first)),{status:403});
  await agenda.connect(1,'Wellhub');
  await assert.rejects(agenda.receive(path,first,'0'.repeat(40)),{status:403});
  await assert.rejects(agenda.receive(path,event('booking-requested',from,456),sign(event('booking-requested',from,456))),{status:403});
  await assert.rejects(make({PISTA_WELLHUB_ENV:'production'}).receive(path,first,sign(first)),{status:403});
  await agenda.receive(path,first,sign(first));await agenda.receive('/hooks/bookings/wellhub/booking/lateCancelation',cancel,sign(cancel));
  await agenda.receive(path,first,sign(first));assert.equal(calls,0);
  assert.equal(agenda.list(1,from,from+1)[0].starts,null);
  await agenda.fetchDetails();assert.equal(store.one('SELECT attempts FROM booking_details_queue').attempts,1);
  fail=false;store.run('UPDATE booking_details_queue SET retry_at=0');
  await make().fetchDetails();
  const rows=agenda.list(1,from,from+1);
  assert.equal(rows.length,1);assert.equal(rows[0].status,'late_cancelled');
  assert.equal(rows[0].starts,from);assert.equal(rows[0].class_name,'Futevôlei');
  assert.equal(store.one('SELECT COUNT(*) AS n FROM booking_details_queue').n,0);
  assert.deepEqual(agenda.list(2,from,from+1),[]);
});
