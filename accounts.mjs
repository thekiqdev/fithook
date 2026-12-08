import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const secret = () => randomBytes(24).toString('base64url');
const digest = value => createHash('sha256').update(value).digest('hex');
const day = 86400000;

export function setupAccounts({one,run,query,field,reject,transaction,createUnit},secureSessions=false) {
  const cookieFlags='; Path=/; HttpOnly; SameSite=Strict'+(secureSessions?'; Secure':'');
  function emailOf(value) {
    const email=field(value,254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) reject(400,'Informe um e-mail válido.');
    return email;
  }
  function passwordData(value) {
    if (typeof value!=='string' || value.length<10 || value.length>128) reject(400,'Use uma senha de 10 a 128 caracteres.');
    const salt=secret();
    return [salt,scryptSync(value,salt,64).toString('hex')];
  }
  const cookieHash = req => digest((req.headers.cookie||'').match(/(?:^|;\s*)pista_session=([\w-]+)/)?.[1]||'');
  const accountFor = req => one('SELECT a.id,a.name FROM sessions s JOIN accounts a ON a.id=s.account WHERE s.hash=? AND s.expires>?',cookieHash(req),Date.now());
  function session(res,id) {
    const token=secret();
    run('DELETE FROM sessions WHERE expires<=?',Date.now());
    run('INSERT INTO sessions VALUES(?,?,?)',digest(token),id,Date.now()+7*day);
    res.setHeader('Set-Cookie',`pista_session=${token}${cookieFlags}; Max-Age=604800`);
  }
  function visibleUnits(account) {
    if (!account) return query('SELECT id,name FROM units WHERE id NOT IN (SELECT unit FROM private_units) ORDER BY id');
    return query('SELECT u.id,u.name,t.role FROM team t JOIN units u ON u.id=t.unit WHERE t.account=? ORDER BY u.id',account.id);
  }
  function accept(account,token) {
    const hash=digest(field(token));
    const invite=one('SELECT unit,role FROM team_invites WHERE hash=? AND expires>?',hash,Date.now());
    if (!invite) reject(400,'Convite de equipe inválido ou expirado.');
    if (one('SELECT 1 FROM team WHERE account=? AND unit=?',account,invite.unit)) reject(409,'Sua conta já participa desta unidade.');
    run('INSERT INTO team VALUES(?,?,?)',account,invite.unit,invite.role);
    run('DELETE FROM team_invites WHERE hash=?',hash);
    return invite.unit;
  }
  function auth(path,body,req,res) {
    if(path==='logout') {
      run('DELETE FROM sessions WHERE hash=?',cookieHash(req));
      res.setHeader('Set-Cookie','pista_session='+cookieFlags+'; Max-Age=0');
      return {};
    }
    if(path==='join') {
      const account=accountFor(req);
      if (!account) reject(401,'Entre na sua conta para aceitar o convite.');
      return {unit:transaction(()=>accept(account.id,body.code))};
    }
    const email=emailOf(body.email);
    const existing=one('SELECT * FROM accounts WHERE email=?',email);
    if(path==='signup') {
      if(existing) reject(409,'Este e-mail já tem uma conta. Use Entrar.');
      const name=field(body.name), [salt,hash]=passwordData(body.password), recovery=secret();
      return transaction(()=>{
        const id=Number(run('INSERT INTO accounts(name,email,salt,password_hash,recovery) VALUES(?,?,?,?,?)',name,email,salt,hash,digest(recovery)).lastInsertRowid);
        let unit;
        if (body.code) unit=accept(id,body.code);
        else {
          unit=createUnit(field(body.unitName));
          run('INSERT INTO private_units VALUES(?)',unit);
          run("INSERT INTO team VALUES(?,?,'admin')",id,unit);
        }
        session(res,id);
        return {unit,recovery};
      });
    }
    if(path==='login') {
      if(typeof body.password!=='string' || body.password.length>128) reject(400,'Senha inválida.');
      const actual=scryptSync(body.password,existing?.salt||'pista-login',64);
      if (!existing || !timingSafeEqual(actual,Buffer.from(existing.password_hash,'hex'))) reject(401,'E-mail ou senha incorretos.');
      return transaction(()=>{
        const unit=body.code ? accept(existing.id,body.code) : visibleUnits(existing)[0].id;
        session(res,existing.id);
        return {unit};
      });
    }
    if(path==='recover') {
      if (!existing || digest(field(body.code))!==existing.recovery) reject(400,'Dados de recuperação inválidos.');
      const [salt,hash]=passwordData(body.password), recovery=secret();
      return transaction(()=>{
        run('UPDATE accounts SET salt=?,password_hash=?,recovery=? WHERE id=?',salt,hash,digest(recovery),existing.id);
        run('DELETE FROM sessions WHERE account=?',existing.id);
        session(res,existing.id);
        return {unit:visibleUnits(existing)[0].id,recovery};
      });
    }
    reject(404,'Ação inexistente.');
  }
  function inviteTeam(unit,role) {
    if(!['teacher','desk'].includes(role)) reject(400,'Perfil inválido.');
    const code=secret();
    run('INSERT INTO team_invites VALUES(?,?,?,?)',digest(code),unit,role,Date.now()+2*day);
    return {code};
  }
  return {accountFor,visibleUnits,auth,inviteTeam};
}
