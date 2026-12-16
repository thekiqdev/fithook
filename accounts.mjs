import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const secret = () => randomBytes(24).toString('base64url');
const digest = value => createHash('sha256').update(value).digest('hex');
const day = 86400000;

function passwordHash(password) {
  const salt=secret();
  return [salt,scryptSync(password,salt,64).toString('hex')];
}
function insertAccount(run,name,email,credentials) {
  const recovery=secret();
  const id=Number(run('INSERT INTO accounts(name,email,salt,password_hash,recovery) VALUES(?,?,?,?,?)',name,email,...credentials,digest(recovery)).lastInsertRowid);
  return {id,recovery};
}
export function createPlatformLogin(run,email) {
  if (email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Informe um e-mail válido.');
  return insertAccount(run,'Superadmin',email,passwordHash(secret()));
}
export function setupAccounts({one,run,query,field,reject,transaction,createUnit},secureSessions=false,startSignup) {
  const cookieFlags='; Path=/; HttpOnly; SameSite=Strict'+(secureSessions?'; Secure':'');
  function emailOf(value) {
    const email=field(value,254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) reject(400,'Informe um e-mail válido.');
    return email;
  }
  function passwordData(value) {
    if (typeof value!=='string' || value.length<10 || value.length>128) reject(400,'Use uma senha de 10 a 128 caracteres.');
    return passwordHash(value);
  }
  const cookieHash = req => digest((req.headers.cookie||'').match(/(?:^|;\s*)pista_session=([\w-]+)/)?.[1]||'');
  const accountFor = req => one(`SELECT a.id,a.name,(p.account IS NOT NULL) AS superadmin,
    (c.owner IS NOT NULL) AS customer,c.name AS customerName
    FROM sessions s JOIN accounts a ON a.id=s.account LEFT JOIN platform_admins p ON p.account=a.id
    LEFT JOIN customer_accounts c ON c.owner=a.id AND c.internal=0
    WHERE s.hash=? AND s.expires>?`,cookieHash(req),Date.now());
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
  function registerUnit(account,name,requestId=null) {
    const unit=createUnit(name);
    run('INSERT INTO private_units VALUES(?)',unit);
    run("INSERT INTO team VALUES(?,?,'admin')",account,unit);
    run('INSERT INTO unit_registrations(unit,account,created_at,request_id) VALUES(?,?,?,?)',unit,account,Date.now(),requestId);
    return unit;
  }
  function addUnit(account,body) {
    if (!account) reject(401,'Entre na sua conta para adicionar uma unidade.');
    if (!one('SELECT 1 FROM customer_accounts WHERE owner=? AND internal=0',account.id)) reject(403,'Somente o titular da conta cliente pode adicionar unidades.');
    const name=field(body.name), requestId=field(body.requestId,64);
    return transaction(()=>{
      const prior=one(`SELECT u.id,u.name FROM unit_registrations r JOIN units u ON u.id=r.unit
        WHERE r.account=? AND r.request_id=?`,account.id,requestId);
      if (prior && prior.name!==name) reject(409,'Esta solicitação já cadastrou outra unidade.');
      return prior?.id ?? registerUnit(account.id,name,requestId);
    });
  }
  function requirePlatform(account) {
    if (!account) reject(401,'Entre para acessar a administração.');
    if (!account.superadmin) reject(403,'Acesso exclusivo do superadmin.');
  }
  function customers() {
    return query(`SELECT c.owner AS id,c.name,a.name AS contact,a.email,COUNT(r.unit) AS unit_count
      FROM customer_accounts c JOIN accounts a ON a.id=c.owner
      LEFT JOIN unit_registrations r ON r.account=c.owner WHERE c.internal=0 GROUP BY c.owner ORDER BY c.name COLLATE NOCASE,c.owner`);
  }
  function customer(id) {
    const row=one(`SELECT c.owner AS id,c.name,a.name AS contact,a.email,
      NOT EXISTS(SELECT 1 FROM platform_admins p WHERE p.account=a.id) AS editableLogin
      FROM customer_accounts c JOIN accounts a ON a.id=c.owner WHERE c.owner=? AND c.internal=0`,id);
    if (!row) reject(404,'Conta cliente não encontrada.');
    return row;
  }
  function customerUnits(id) {
    return query('SELECT u.id,u.name,r.created_at FROM unit_registrations r JOIN units u ON u.id=r.unit WHERE r.account=? ORDER BY u.id',id);
  }
  function editCustomer(c,body) {
    const name=field(body.name), contact=body.contact===undefined?c.contact:field(body.contact);
    const email=body.email===undefined?c.email:emailOf(body.email);
    if(!c.editableLogin && (email!==c.email || contact!==c.contact)) reject(403,'O login de um superadmin é protegido.');
    if(one('SELECT 1 FROM accounts WHERE email=? AND id<>?',email,c.id)) reject(409,'Este e-mail já pertence a outra conta.');
    return transaction(()=>{
      run('UPDATE customer_accounts SET name=? WHERE owner=?',name,c.id);
      run('UPDATE accounts SET name=?,email=? WHERE id=?',contact,email,c.id);
      if(email!==c.email) run('DELETE FROM sessions WHERE account=?',c.id);
    });
  }
  function changePassword(c,password) {
    if(!c.editableLogin) reject(403,'O login de um superadmin é protegido.');
    const [salt,hash]=passwordData(password),recovery=secret();
    transaction(()=>{
      run('UPDATE accounts SET salt=?,password_hash=?,recovery=? WHERE id=?',salt,hash,digest(recovery),c.id);
      run('DELETE FROM sessions WHERE account=?',c.id);
    });
    return {recovery};
  }
  function renameUnit(id,unit,name) {
    const updated=run('UPDATE units SET name=? WHERE id=? AND EXISTS(SELECT 1 FROM unit_registrations WHERE unit=? AND account=?)',field(name),unit,unit,id);
    if (!updated.changes) reject(404,'Unidade não encontrada nesta conta.');
  }
  function directory(account) {
    requirePlatform(account);
    return query(`SELECT u.id,u.name,a.name AS owner,a.email,NULLIF(r.created_at,0) AS created_at
      FROM unit_registrations r JOIN units u ON u.id=r.unit
      JOIN customer_accounts c ON c.owner=r.account AND c.internal=0
      JOIN accounts a ON a.id=c.owner
      ORDER BY u.id DESC`);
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
      const name=field(body.name), credentials=passwordData(body.password);
      return transaction(()=>{
        const {id,recovery}=insertAccount(run,name,email,credentials);
        if (!body.code) {
          run('INSERT INTO customer_accounts(owner,name) VALUES(?,?)',id,field(body.customerName ?? name));
          startSignup?.(id,body.preference);
        }
        const unit=body.code ? accept(id,body.code) : registerUnit(id,field(body.unitName));
        session(res,id);
        return {unit,recovery};
      });
    }
    if(path==='login') {
      if(typeof body.password!=='string' || body.password.length>128) reject(400,'Senha inválida.');
      const actual=scryptSync(body.password,existing?.salt||'pista-login',64);
      if (!existing || !timingSafeEqual(actual,Buffer.from(existing.password_hash,'hex'))) reject(401,'E-mail ou senha incorretos.');
      return transaction(()=>{
        const unit=body.code ? accept(existing.id,body.code) : visibleUnits(existing)[0]?.id ?? null;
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
        return {unit:visibleUnits(existing)[0]?.id ?? null,recovery};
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
  return {accountFor,visibleUnits,auth,inviteTeam,addUnit,directory,requirePlatform,customers,customer,customerUnits,editCustomer,changePassword,renameUnit};
}
