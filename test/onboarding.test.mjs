import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {migrateDatabase} from '../database.mjs';
import {setupPlatformPlans} from '../platform-plans.mjs';
import {setupModules} from '../platform-modules.mjs';
import {setupOnboarding} from '../onboarding.mjs';
import {setupBilling} from '../billing.mjs';
import {setupIntegrations} from '../integrations.mjs';

const day=86400000;
function pilot(t,days,price=1990,time=Date.now()){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const store={db,one:(sql,...args)=>db.prepare(sql).get(...args),query:(sql,...args)=>db.prepare(sql).all(...args),
    run:(sql,...args)=>db.prepare(sql).run(...args),field:value=>value,
    reject:(status,message)=>{throw Object.assign(Error(message),{status});},
    transaction:fn=>{db.exec('BEGIN');try{const result=fn();db.exec('COMMIT');return result;}catch(err){db.exec('ROLLBACK');throw err;}}};
  migrateDatabase(store,{demo:false});
  db.exec(`INSERT INTO units VALUES(1,'JV','a',1),(2,'Outra','b',1);
    INSERT INTO private_units VALUES(1),(2);
    INSERT INTO accounts VALUES(1,'Admin','a@example.test','a','b','c'),(2,'Outra','b@example.test','a','b','c');
    INSERT INTO customer_accounts(owner,name) VALUES(1,'JV'),(2,'Existente');
    INSERT INTO unit_registrations(unit,account,created_at) VALUES(1,1,1),(2,1,1);`);
  const plans=setupPlatformPlans(store),modules=setupModules(store,c=>onboarding.access(c)?.blocked);
  const onboarding=setupOnboarding(store,plans,modules,true,()=>time);
  const spec={name:'Start',monthly_cents:price,annual_cents:19980,trial_days:days,modules:['users','link']};
  const id=plans.save(null,spec);
  onboarding.start(1,{});
  function choice(cycle='monthly'){
    const offer=onboarding.catalog().find(o=>o.name===spec.name);
    return {offer:offer.id,revision:offer.revision,cycle,accepted:true};
  }
  return {...store,plans,modules,onboarding,choice,spec,id,advance:n=>{time+=n;}};
}

test('Minha conta contrata uma vez, sem repetir o cadastro e sem iniciar o teste antes de confirmar',t=>{
  const ctx=pilot(t,7);
  const {onboarding:o,choice,one,plans,run}=ctx;
  run('DELETE FROM signup_preferences WHERE customer=1');
  assert.throws(()=>o.confirm(1,{...choice(),revision:'antiga'},false,true),{status:409});
  assert.throws(()=>o.confirm(1,{...choice(),accepted:false},false,true),{status:400});
  assert.equal(o.progress(1),null);
  assert.equal(plans.assigned(1),null);
  o.confirm(1,choice('annual'),false,true);
  const initial=o.access(1);
  assert.equal(initial.remaining,7);
  assert.equal(plans.assigned(1).price_cents,19980);
  assert.equal(o.connections(1,1),null);
  assert.throws(()=>o.confirm(1,choice(),false,true),{status:409});
  assert.equal(o.access(1).end,initial.end);
  assert.equal(one('SELECT count(*) n FROM billing_orders').n,0);
});

test('cadastro público permite teste e plano gratuito sem liberar o sandbox como pagamento',t=>{
  const ctx=pilot(t,0);
  const {choice,plans,id,spec,modules,one}=ctx;
  const publicFlow=setupOnboarding(ctx,plans,modules,false);
  assert.throws(()=>publicFlow.confirm(1,choice(),true),{status:403});
  assert.equal(plans.assigned(1),null);
  assert.deepEqual(publicFlow.checkoutChoice(1),{pending:true});
  plans.save(id,{...spec,monthly_cents:0});
  publicFlow.confirm(1,choice(),false);
  assert.equal(publicFlow.access(1).status,'free');
  assert.equal(publicFlow.connections(1,1).provider,'TotalPass');
  assert.equal(one('SELECT count(*) n FROM billing_orders').n,0);
});

test('piloto separa a criação, as escolhas de conexão e a primeira abertura de Hoje',t=>{
  const {onboarding:o,choice,one,advance}=pilot(t,7);
  assert.equal(o.pilotSummary().started,1);
  assert.equal(o.pilotSummary().confirmed,0);
  o.confirm(1,choice(),false);
  assert.equal(o.needsFirstHome(1),true);
  assert.throws(()=>o.recordHome(1,1),{status:403});
  o.advance(1,1,'TotalPass','connected',true);
  o.advance(1,1,'Wellhub','later',false);
  assert.throws(()=>o.recordHome(2,1),{status:403});
  o.recordHome(1,1);
  assert.equal(o.needsFirstHome(1),false);
  const at=()=>one('SELECT first_home_at t FROM signup_terms').t;
  const original=at();
  advance(day);
  o.recordHome(1,2);
  assert.equal(at(),original);
  assert.deepEqual(o.pilotSummary(),{started:1,confirmed:1,opened:1,trial:1,free:0,sandbox:0,
    pending:0,tpConnected:1,tpLater:0,wellConnected:0,wellLater:1});
  advance(7*day);
  assert.throws(()=>o.recordHome(1,1),{status:403});
});

test('orientações são dispensadas por unidade e apenas pelo titular com acesso',t=>{
  const {onboarding:o,choice,advance}=pilot(t,7);
  assert.equal(o.homeGuide(1,1),null);
  o.confirm(1,choice(),false);
  assert.equal(o.homeGuide(1,1),true);
  assert.throws(()=>o.setHomeGuide(1,1,'false'),{status:400});
  assert.equal(o.homeGuide(2,1),null);
  assert.throws(()=>o.setHomeGuide(2,1,false),{status:403});
  o.setHomeGuide(1,1,false);
  o.setHomeGuide(1,1,false);
  assert.equal(o.homeGuide(1,1),false);
  assert.equal(o.homeGuide(1,2),true);
  o.setHomeGuide(1,1,true);
  assert.equal(o.homeGuide(1,1),true);
  advance(7*day);
  assert.throws(()=>o.setHomeGuide(1,1,false),{status:403});
});

for(const [days,cycle] of [[1,'monthly'],[7,'annual'],[30,'monthly'],[9999,'annual']]){
  test('teste de '+days+' dia(s) em '+cycle+' respeita o instante exato e todo o cadastro',t=>{
    const start=Date.parse('2028-02-28T23:59:55-03:00');
    const {onboarding:o,choice,advance,modules,plans,spec,id,one}=pilot(t,days,1990,start);
    const order={...choice(cycle),trial_days:9999,cents:0};
    assert.equal(o.access(1),null);
    assert.throws(()=>o.confirm(1,{...order,accepted:false},false),{status:400});
    assert.equal(plans.assigned(1),null);
    advance(30000);
    assert.deepEqual(o.confirm(1,order,false),{checkout:false});
    assert.equal(plans.assigned(1).price_cents,spec[cycle+'_cents']);
    const end=start+30000+days*day;
    assert.equal(plans.assigned(1).trial_ends,end);
    assert.equal(o.access(1).remaining,days);
    assert.equal(o.connections(1,1).provider,'TotalPass');
    assert.equal(one('SELECT count(*) n FROM billing_orders').n,0);
    assert.throws(()=>o.confirm(1,order,false),{status:409});
    plans.save(id,{...spec,trial_days:2});
    assert.equal(o.access(1).days,days);
    const other=plans.save(null,{...spec,name:'Outro',trial_days:90});
    plans.assign(1,{plan:other,cycle:'annual'});
    assert.equal(plans.assigned(1).trial_ends,end);
    advance(days*day-1);
    assert.equal(o.access(1).status,'trial');
    for(const unit of [1,2])modules.requireModule(unit,'users');
    advance(1);
    assert.equal(o.access(1).status,'expired');
    for(const unit of [1,2])assert.throws(()=>modules.requireModule(unit,'users'),{status:403});
    assert.throws(()=>modules.changeExtra(1,{action:'subscribe',module:'plans',price_cents:0}),{status:403});
    assert.throws(()=>o.confirm(1,choice(),false),{status:409});
    assert.equal(o.access(2),null);
  });
}

// The production path is exercised with an in-memory database and a fake HTTP transport.
async function recurringFixture(t,cycle='monthly',fromAccount=false){
  const ctx=pilot(t,0);
  if(fromAccount)ctx.run('DELETE FROM signup_preferences WHERE customer=1');
  const onboarding=setupOnboarding(ctx,ctx.plans,ctx.modules,false);
  const subscriptions=[],payments=[],remote={authorization:'CREATED'};
  const request=async(url,options)=>{
    const {origin,pathname,searchParams}=new URL(url);
    assert.equal(origin,'https://api.asaas.com');
    const path=pathname.slice(3),data=options.body&&JSON.parse(options.body);
    if(path==='/webhooks'&&options.method==='GET')return Response.json({data:remote.hook?[remote.hook]:[]});
    if(path.startsWith('/webhooks')){
      remote.hook={id:'wh_live',...data};
      return Response.json(remote.hook);
    }
    if(path==='/customers')return Response.json(data?{id:'cus_live'}:{data:[]});
    if(path==='/subscriptions'&&data){
      if(remote.refuse)return Response.json({},{status:400});
      const n=subscriptions.length+1;
      const sub={id:'sub_'+n,...data,status:'ACTIVE'};
      subscriptions.push(sub);
      payments.push({id:'pay_'+n,customer:sub.customer,subscription:sub.id,dueDate:sub.nextDueDate,
        status:'PENDING',value:sub.value,billingType:sub.billingType});
      return Response.json(sub);
    }
    const [,resource,id,action]=path.split('/');
    if(resource==='subscriptions'){
      const sub=subscriptions.find(s=>s.id===id),p=payments.find(p=>p.subscription===id);
      if(action==='payments')return Response.json({data:[p]});
      if(options.method==='DELETE'){
        if(remote.failDelete)throw Error('offline');
        sub.deleted=true;
        if(remote.paidDuringDelete)p.status='RECEIVED';
        else p.deleted=true;
      }
      return Response.json(sub);
    }
    if(resource==='payments'){
      const p=payments.find(p=>p.id===id);
      if(action==='pixQrCode'){
        assert.ok(!p.deleted);
        return Response.json({encodedImage:'img_'+id,payload:'code_'+id});
      }
      return Response.json(p);
    }
    if(path==='/pix/automatic/authorizations'){
      return Response.json({data:[{id:'auth',subscriptionId:searchParams.get('subscriptionId'),customerId:'cus_live',status:remote.authorization}]});
    }
    throw Error('Unexpected request');
  };
  const billing=setupBilling({...ctx,onboarding,localPilot:false},{PISTA_PUBLIC_ORIGIN:'https://fithook.example.test'},request);
  const config={key:'fake',email:'ops@example.test'};
  await billing.sync('production',config,1);
  assert.equal(billing.enabled(1),false);
  await billing.sync('production',{...config,live:true},1);
  assert.ok(remote.hook.events.includes('PIX_AUTOMATIC_RECURRING_AUTHORIZATION_ACTIVATED'));
  onboarding.confirm(1,ctx.choice(cycle),billing.environment(1),fromAccount);
  const [offer]=billing.offers(1);
  const body={...offer,attempt:randomUUID(),method:'PIX',accepted:true,
    payer:{name:'Pessoa Fictícia',phone:'11999990000',cpfCnpj:'12345678909',postalCode:'01310100',addressNumber:'100'}};
  return {ctx,onboarding,billing,remote,subscriptions,payments,body};
}

test('Pix comum → automático → comum substitui QR, evita duas abas e preserva cada fatura',async t=>{
  const {billing,subscriptions,body,ctx,payments,onboarding}=await recurringFixture(t);
  const a=await billing.checkout(1,body);
  assert.equal(a.canSwitch,true);
  const change={id:a.id,automatic:true};
  await assert.rejects(billing.switchPix(2,change),{status:409});
  const changing=billing.switchPix(1,change);
  await assert.rejects(billing.switchPix(1,change),{status:409});
  const b=await changing;
  assert.equal(b.authorization,'CREATED');
  assert.equal(b.automatic,true);
  assert.equal(b.canSwitch,true);
  assert.equal((await billing.switchPix(1,{id:b.id,automatic:true})).id,b.id);
  await assert.rejects(billing.switchPix(1,change),{status:409});
  const c=await billing.switchPix(1,{id:b.id,automatic:false});
  assert.deepEqual(subscriptions.map(s=>s.pixAutomaticAuthorizationMode),['DISABLED','OPTIONAL','DISABLED']);
  assert.deepEqual([a,b,c].map(o=>o.qr.code),['code_pay_1','code_pay_2','code_pay_3']);
  assert.equal(new Set([a,b,c].map(o=>o.qr.image)).size,3);
  assert.equal(ctx.one("SELECT count(*) n FROM billing_invoices WHERE status='DELETED'").n,2);
  payments[2].status='RECEIVED';
  await assert.rejects(billing.switchPix(1,{id:c.id,automatic:true}),{status:409});
  assert.equal(subscriptions.length,3);
  assert.equal(onboarding.access(1).status,'paid');
  assert.equal(ctx.onboarding.access(1).blocked,true);
  assert.equal((await billing.status(1)).qr,undefined);
});

test('Pix pago durante a troca ou falha no cancelamento nunca cria uma segunda assinatura',async t=>{
  const {billing,body,subscriptions,remote,onboarding}=await recurringFixture(t);
  const pix=await billing.checkout(1,body);
  const change={id:pix.id,automatic:true};
  remote.failDelete=true;
  await assert.rejects(billing.switchPix(1,change),{status:503});
  remote.failDelete=false;
  remote.paidDuringDelete=true;
  await assert.rejects(billing.switchPix(1,change),{status:409});
  assert.equal(subscriptions.length,1);
  assert.equal(onboarding.access(1).status,'paid');
});

test('Pix Automático indisponível encerra a tentativa e permite nova escolha explícita de Pix comum',async t=>{
  const {billing,body,subscriptions,remote,ctx}=await recurringFixture(t);
  const before=await billing.checkout(1,body);
  remote.refuse=true;
  await assert.rejects(billing.switchPix(1,{id:before.id,automatic:true}),{status:422});
  assert.equal(await billing.status(1),null);
  assert.equal(subscriptions[0].deleted,true);
  assert.equal(ctx.one("SELECT COUNT(*) n FROM billing_invoices WHERE status='PENDING'").n,0);
  remote.refuse=false;
  const next=await billing.checkout(1,{...body,attempt:randomUUID()});
  assert.equal(next.automatic,false);
  assert.notEqual(next.qr.code,before.qr.code);
});

test('autorização de Pix não libera o plano e sua revogação não desfaz um pagamento',async t=>{
  const {billing,body,payments,remote,onboarding,ctx}=await recurringFixture(t);
  const pix=await billing.checkout(1,{...body,automatic:true});
  remote.authorization='ACTIVE';
  billing.receive('production',remote.hook.authToken,JSON.stringify({id:'evt_auth',event:'PIX_AUTOMATIC_RECURRING_AUTHORIZATION_ACTIVATED',authorization:{id:'auth',subscriptionId:'sub_1'}}));
  await billing.reconcile();
  assert.equal(ctx.one('SELECT pix_status FROM billing_orders').pix_status,'ACTIVE');
  assert.equal(onboarding.access(1),null);
  await assert.rejects(billing.switchPix(1,{id:pix.id,automatic:false}),{status:409});
  payments[0].status='RECEIVED';
  remote.authorization='CANCELLED';
  assert.equal((await billing.status(1)).authorization,'CANCELLED');
  assert.equal(onboarding.access(1).status,'paid');
});

test('cartão anual em Minha conta exige IP e aceite, suporta recusa e libera só após evento conferido',async t=>{
  const {billing,body,payments,subscriptions,remote,onboarding,ctx}=await recurringFixture(t,'annual',true);
  const ip='203.0.113.123';
  const data={...body,method:'CREDIT_CARD',card:{number:'4111111111111111',month:'11',year:'2099',ccv:'999'}};
  await assert.rejects(billing.checkout(1,data),{status:400});
  await assert.rejects(billing.checkout(1,{...data,accepted:false},ip),{status:409});
  await assert.rejects(billing.checkout(1,{...data,environment:'sandbox'},ip),{status:409});
  remote.refuse=true;
  await assert.rejects(billing.checkout(1,data,ip),{status:422});
  remote.refuse=false;
  const card=await billing.checkout(1,{...data,attempt:randomUUID()},ip);
  assert.equal(card.status,'PENDING');
  assert.equal(subscriptions[0].cycle,'YEARLY');
  assert.equal(subscriptions[0].remoteIp,ip);
  assert.equal(subscriptions[0].creditCardHolderInfo.email,'a@example.test');
  assert.equal(subscriptions[0].pixAutomaticAuthorizationMode,undefined);
  assert.ok(!JSON.stringify(ctx.query('SELECT * FROM billing_orders')).includes(data.card.number));
  assert.equal(onboarding.access(1),null);
  payments[0].status='CONFIRMED';
  const event=JSON.stringify({id:'evt_card',event:'PAYMENT_CONFIRMED',payment:{id:'pay_1',subscription:'sub_1'}});
  billing.receive('production',remote.hook.authToken,event);
  billing.receive('production',remote.hook.authToken,event);
  await billing.reconcile();
  assert.equal(onboarding.access(1).status,'paid');
  assert.equal(onboarding.connections(1,1),null);
  assert.equal(ctx.one('SELECT COUNT(*) n FROM signup_terms').n,1);
});

test('uma segunda aba não substitui o ciclo do checkout sem rever a escolha atual',t=>{
  const {onboarding:o,choice}=pilot(t,0);
  const annual=choice('annual');
  o.confirm(1,choice(),true);
  assert.throws(()=>o.confirm(1,annual,true),{status:409});
  const current=o.progress(1);
  assert.equal(current.cycle,'monthly');
  o.confirm(1,{...annual,checkoutAt:current.checkout_at},true);
  assert.equal(o.progress(1).cycle,'annual');
  assert.throws(()=>o.confirm(1,{...choice(),checkoutAt:current.checkout_at},true),{status:409});
});

test('mudança antes do aceite exige nova escolha e o preço zero dispensa teste',t=>{
  const {onboarding:o,choice,plans,spec,id,advance}=pilot(t,7);
  const previous=choice();
  plans.save(id,{...spec,trial_days:0});
  assert.throws(()=>o.confirm(1,previous,true),{status:409});
  assert.throws(()=>o.confirm(1,choice(),false),{status:403});
  assert.equal(plans.assigned(1),null);
  plans.save(id,{...spec,monthly_cents:0});
  assert.deepEqual(o.confirm(1,choice(),false),{checkout:false});
  advance(200*day);
  assert.equal(o.access(1).status,'free');
  assert.equal(o.pilotSummary().free,1);
  assert.equal(plans.assigned(1).trial_ends,null);
});

for(const [method,days] of [['PIX',0],['CREDIT_CARD',0],['PIX',7]])test(method+' após '+days+' dias só libera com confirmação verificada, sem duplicar prazo',async t=>{
  const ctx=pilot(t,days,1990,Date.now()-days*day),{onboarding:o,choice,plans,one,advance}=ctx;
  let sub,hook,paid='PENDING',count=0;
  const request=async(url,opt)=>{
    const path=new URL(url).pathname.slice(3),body=opt.body&&JSON.parse(opt.body);
    const reply=data=>Response.json(data);
    if(path==='/webhooks'&&opt.method==='GET')return reply({data:[]});
    if(path==='/webhooks'){hook=body;return reply({...body,id:'wh_test'});}
    if(path==='/customers')return reply(opt.method==='GET'?{data:[]}:{id:'cus_test'});
    if(path==='/subscriptions'){
      if(body.creditCard?.number==='5184019740373151')return Response.json({},{status:400});
      count++;sub={...body,id:'sub_test',status:'ACTIVE'};return reply(sub);
    }
    if(path==='/subscriptions/sub_test')return reply(sub);
    const p={id:'pay_test',customer:'cus_test',billingType:method,subscription:sub.id,status:paid,value:sub.value,dueDate:sub.nextDueDate};
    if(path==='/subscriptions/sub_test/payments')return reply({data:[p]});
    if(path==='/payments/pay_test/pixQrCode')return reply({payload:'PIX-TESTE'});
    if(path==='/payments/pay_test')return reply(p);
    throw Error(path);
  };
  const billing=setupBilling(ctx,{PISTA_PUBLIC_ORIGIN:'https://pilot.example.test'},request);
  await billing.sync('sandbox',{key:'chave-ficticia',email:'ops@example.test',pilot:1},1);
  assert.equal(o.confirm(1,choice(),true).checkout,!days);
  const end=plans.assigned(1)?.trial_ends??null;
  if(days){
    assert.equal(billing.offers(1).length,0);
    plans.save(ctx.id,{...ctx.spec,monthly_cents:9900,trial_days:30});
    advance(days*day);
    assert.equal(o.access(1).status,'expired');
  }
  const offers=billing.offers(1);
  assert.equal(offers.length,1);
  assert.equal(offers[0].cents,1990);
  const data={...offers[0],attempt:randomUUID(),accepted:true,method,card:{number:'4444444444444444',month:'12',year:'2099',ccv:'123'}};
  await assert.rejects(billing.checkout(1,{...data,revision:'alterada'},'127.0.0.1'),{status:409});
  assert.equal(one('SELECT COUNT(*) n FROM billing_orders').n,0);
  const checkout=()=>billing.checkout(1,data,'127.0.0.1');
  if(method==='CREDIT_CARD'){
    const refused={...data,attempt:randomUUID(),card:{...data.card,number:'5184019740373151'}};
    await assert.rejects(billing.checkout(1,refused,'127.0.0.1'),{status:422});
    assert.equal(billing.hasOrder(1),false);
    await assert.rejects(billing.checkout(1,refused,'127.0.0.1'),{status:409});
  }
  const [first,second]=await Promise.all([checkout(),billing.checkout(1,{...data,attempt:randomUUID()},'127.0.0.1')]);
  assert.equal(first.status,'PENDING');
  assert.equal(o.pilotSummary().pending,1);
  assert.equal(first.id,second.id);
  assert.equal(billing.hasOrder(1),true);
  // Reopen on a fresh service instance, including the same stored Pix charge.
  const resumed=await setupBilling(ctx,{},request).status(1);
  assert.equal(resumed.id,first.id);
  if(method==='PIX')assert.equal(resumed.qr.code,'PIX-TESTE');
  await checkout();
  assert.equal(count,1);
  if(days)assert.equal(o.access(1).blocked,true);
  else assert.equal(plans.assigned(1),null);
  paid='RECEIVED';
  const notification=JSON.stringify({id:'evt',event:'PAYMENT_RECEIVED',payment:{id:'pay_test',subscription:'sub_test'}});
  billing.receive('sandbox',hook.authToken,notification);
  billing.receive('sandbox',hook.authToken,notification);
  if(days)assert.equal(o.access(1).blocked,true);
  else assert.equal(plans.assigned(1),null);
  await billing.reconcile();
  assert.equal(o.pilotSummary().pending,0);
  assert.equal(o.pilotSummary().sandbox,days?0:1);
  assert.equal(o.access(1).status,'sandbox');
  assert.equal(o.connections(1,1).provider,'TotalPass');
  assert.equal(plans.assigned(1).trial_ends,end);
  await billing.status(1);
  assert.equal(one('SELECT COUNT(*) n FROM signup_terms').n,1);
  paid='REFUNDED';
  await billing.status(1);
  assert.equal(o.access(1).blocked,true);
  paid='CONFIRMED';
  await billing.status(1);
  advance(32*day);
  assert.equal(o.access(1).blocked,true);
});

test('plano sem Integrações segue ao painel e não abre etapas ao incluir o módulo depois',t=>{
  const {onboarding:o,choice,plans,spec,id}=pilot(t,7);
  plans.save(id,{...spec,modules:['users']});
  o.confirm(1,choice(),false);
  assert.equal(o.connections(1,1),null);
  plans.save(id,spec);
  assert.equal(o.connections(1,1),null);
  assert.throws(()=>o.requireStep(1,1,'TotalPass'),{status:409});
});

for(const tp of [false,true])for(const well of [false,true]){
  test('ativação por unidade · TotalPass '+(tp?'conectada':'adiada')+' e Wellhub '+(well?'conectado':'adiado'),async t=>{
    const ctx=pilot(t,7);
    const {onboarding:o,choice,plans,modules,one}=ctx;
    let auth=0,webhooks=0;
    const ops=setupIntegrations({...ctx,requireModule:modules.requireModule},{
      PISTA_WEBHOOK_ORIGIN:'https://unit.example',PISTA_WEBHOOK_SECRET:'s'.repeat(32),
      PISTA_TOTALPASS_PARTNER_KEY:'erp-test',FITHOOK_TOTALPASS_ENVIRONMENTS:'{"1":"sandbox"}',
      PISTA_WELLHUB_TOKEN:'test',PISTA_WELLHUB_SIGNING_KEY:'test',PISTA_WELLHUB_UNITS:'{"1":123}'
    },async(url,opt)=>{
      const data=JSON.parse(opt.body);
      if(url.endsWith('/auth')){
        auth++;
        if(data.place_api_key!=='unidade-ficticia')return new Response(null,{status:401});
        return Response.json({place:{placeApiKey:'unidade-ficticia'},token:'teste'},{status:201});
      }
      assert.ok(url.endsWith('/webhook/create'));
      assert.equal(data.webhook_type,'CHECKIN');
      webhooks++;return Response.json({},{status:201});
    });
    o.confirm(1,choice(),false);
    const original=plans.assigned(1);
    assert.equal(o.connections(2,1),null);
    assert.equal(o.connections(1,2),null);
    assert.throws(()=>o.advance(1,1,'Wellhub','later',false),{status:409});
    assert.throws(()=>o.advance(1,1,'TotalPass','connected',false),{status:409});
    if(tp){
      await assert.rejects(ops.connect(1,'TotalPass','incorreta'),{status:502});
      assert.equal(o.connections(1,1).provider,'TotalPass');
      await ops.connect(1,'TotalPass','unidade-ficticia');
      assert.equal(ops.info(1,'TotalPass').ready,true);
      await ops.connect(1,'TotalPass');
      assert.equal(auth,2);assert.equal(webhooks,1);
    }
    o.advance(1,1,'TotalPass',tp?'connected':'later',ops.info(1,'TotalPass').ready);
    assert.equal(o.connections(1,1).provider,'Wellhub');
    assert.throws(()=>o.advance(1,1,'TotalPass','later',false),{status:409});
    if(well)await ops.connect(1,'Wellhub');
    o.advance(1,1,'Wellhub',well?'connected':'later',ops.info(1,'Wellhub').ready);
    const result=o.connections(1,1);
    assert.deepEqual(result,{totalpass:tp?'connected':'later',wellhub:well?'connected':'later',provider:null});
    assert.equal(ops.info(1,'TotalPass').ready,tp);
    assert.equal(ops.info(1,'Wellhub').ready,well);
    assert.equal(one('SELECT COUNT(*) n FROM signup_terms').n,1);
    assert.deepEqual(plans.assigned(1),original);
    assert.ok(!JSON.stringify(one('SELECT * FROM signup_connections')).includes('ficticia'));
  });
}
