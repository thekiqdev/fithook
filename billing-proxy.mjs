import {Resolver} from 'node:dns/promises';
import {isIP} from 'node:net';

const address=value=>{
  if(typeof value!=='string')return null;
  const ip=value.replace(/^::ffff:/i,'');
  return isIP(ip)?ip:null;
};

// The frontend connects to the backend over the private Docker IPv4 network.
const internal=ip=>isIP(ip)===4&&/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(ip);

export function billingProxy(env=process.env,resolve){
  const host=env.FITHOOK_BILLING_PROXY_HOST?.trim();
  const fixed=address(env.FITHOOK_BILLING_PROXY_IP?.trim());
  const mode=env.FITHOOK_HTTPS_PROXY!=='1'?'direct':host?'dns':fixed?'fixed':'missing';
  if(mode==='dns'&&!resolve){
    const resolver=new Resolver({timeout:900,tries:1});
    resolver.setServers(['127.0.0.11']);
    resolve=name=>resolver.resolve4(name);
  }

  // Resolve once per billing request. Never keep an old address after a redeploy.
  return async req=>{
    const peer=address(req.socket.remoteAddress);
    const result=(ip,reason=null)=>({ip,mode,reason});
    if(mode==='direct')return result(peer);
    if(mode==='missing')return result(null,'missing');
    if(mode==='dns'){
      if(!/^(?:tasks\.)?[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$/.test(host))return result(null,'invalid');
      let addresses;
      try{addresses=(await resolve(host)).filter(internal);}
      catch{return result(null,'unresolved');}
      if(!addresses.length)return result(null,'unresolved');
      if(!addresses.includes(peer))return result(null,'mismatch');
    }else if(peer!==fixed)return result(null,'mismatch');
    const ip=address(req.headers['x-real-ip']);
    return result(ip,ip?null:'header');
  };
}
