import test from 'node:test';
import assert from 'node:assert/strict';
import {billingProxy} from '../billing-proxy.mjs';

const host='tasks.agenciadev_fithook-front';
const config={FITHOOK_HTTPS_PROXY:'1',FITHOOK_BILLING_PROXY_HOST:host};
const request=(peer,ip='203.0.113.44')=>({socket:{remoteAddress:peer},headers:{'x-real-ip':ip}});

test('proxy acompanha o deploy e deixa de aceitar o IP antigo sem reiniciar o servidor',async()=>{
  let records=['10.0.1.4'];
  const inspect=billingProxy(config,async name=>{assert.equal(name,host);return records;});
  const old=request('::ffff:10.0.1.4'),next=request('10.0.1.9','2001:db8::5');
  assert.deepEqual(await inspect(old),{mode:'dns',reason:null,ip:'203.0.113.44'});
  records.push('10.0.1.9');
  assert.equal((await inspect(next)).ip,'2001:db8::5');
  assert.equal((await inspect(old)).ip,'203.0.113.44');
  records=['10.0.1.9'];
  assert.deepEqual(await inspect(old),{mode:'dns',reason:'mismatch',ip:null});
  assert.equal((await inspect(next)).ip,'2001:db8::5');
});

test('falha no DNS não reaproveita endereço antigo, IP manual ou registro externo',async()=>{
  const peer='172.18.0.3';
  let records=[peer];
  const inspect=billingProxy({...config,FITHOOK_BILLING_PROXY_IP:peer},async()=>{
    if(!records)throw Error('DNS indisponível');
    return records;
  });
  assert.equal((await inspect(request(peer))).ip,'203.0.113.44');
  for(records of [null,[],['127.0.0.1','203.0.113.7','172.32.1.1']]){
    assert.deepEqual(await inspect(request(peer)),{mode:'dns',reason:'unresolved',ip:null});
  }
  records=[peer];
  assert.ok((await inspect(request(peer))).ip);
});

test('somente o endereço do proxy configurado pode encaminhar um único IP',async()=>{
  const inspect=billingProxy(config,async()=>['192.168.8.4']);
  assert.equal((await inspect(request('192.168.8.5'))).ip,null);
  for(const value of ['',null,'inválido','203.0.113.1, 203.0.113.2',['203.0.113.1']]){
    const req=request('192.168.8.4',value);
    req.headers['x-forwarded-for']='203.0.113.88';
    assert.deepEqual(await inspect(req),{ip:null,mode:'dns',reason:'header'});
  }
  const invalid=billingProxy({...config,FITHOOK_BILLING_PROXY_HOST:'https://fora.example'},async()=>['192.168.8.4']);
  assert.equal((await invalid(request('192.168.8.4'))).reason,'invalid');
});

test('preserva o proxy manual e o funcionamento local sem confiar em cabeçalhos diretos',async()=>{
  const req=request('10.0.0.4');
  assert.equal((await billingProxy({})(req)).ip,'10.0.0.4');
  const env={FITHOOK_HTTPS_PROXY:'1'};
  assert.equal((await billingProxy(env)(req)).reason,'missing');
  const fixed=billingProxy({...env,FITHOOK_BILLING_PROXY_IP:'10.0.0.4'});
  assert.equal((await fixed(req)).ip,'203.0.113.44');
  assert.equal((await fixed(request('10.0.0.5'))).ip,null);
});
