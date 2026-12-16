import {createHash} from 'node:crypto';
import {Worker} from 'node:worker_threads';
import {requireOpen} from './reconciliation.mjs';
import {requireImports} from './operator-imports.mjs';

const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const hash=value=>createHash('sha256').update(value).digest('hex');
const digest=data=>hash(JSON.stringify(data));
const calendar=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'});
const validMonth=m=>typeof m==='string'&&/^20\d\d-(0[1-9]|1[0-2])$/.test(m);
const validAmount=(n,min=0)=>Number.isSafeInteger(n)&&n>=min&&n<=99999999999;
const columns=`s.id,s.provider,s.month,s.version,s.origin,s.date,s.visits,s.gross,s.commission,s.adjustment,
  s.net,s.filename,s.file_hash,s.gym,s.place,s.created,s.reason,s.visitors,s.unlinked,a.name AS author`;

export function migrateStatements(db){
  db.exec(`CREATE TABLE payout_statements(
    id INTEGER PRIMARY KEY, unit INTEGER NOT NULL REFERENCES units(id), provider TEXT NOT NULL,
    month TEXT NOT NULL, version INTEGER NOT NULL, origin TEXT NOT NULL, date TEXT NOT NULL,
    visits INTEGER NOT NULL, gross INTEGER, commission INTEGER, adjustment INTEGER, net INTEGER,
    filename TEXT, file_hash TEXT, gym TEXT, place TEXT, visitors INTEGER NOT NULL, unlinked INTEGER NOT NULL,
    actor INTEGER NOT NULL REFERENCES accounts(id), created INTEGER NOT NULL, reason TEXT NOT NULL,
    fingerprint TEXT NOT NULL, UNIQUE(unit,month,provider,version), UNIQUE(unit,month,provider,fingerprint)
  );
  CREATE INDEX statement_files ON payout_statements(unit,file_hash);
  CREATE TABLE payout_visitors(
    statement INTEGER NOT NULL REFERENCES payout_statements(id),
    member TEXT NOT NULL, name TEXT NOT NULL, student INTEGER, visits INTEGER NOT NULL, amount INTEGER NOT NULL,
    PRIMARY KEY(statement,member)
  );`);
}

let reading=0;
async function readFileData(b,gym){
  if(typeof b.filename!=='string'||!/^[^/\\\x00-\x1f]{1,150}\.xlsx?$/i.test(b.filename)||
    typeof b.file!=='string'||!b.file||b.file.length>699052||/[^a-zA-Z0-9+/=]/.test(b.file))
    fail('Envie o relatório Excel .xls ou .xlsx de até 512 KB.');
  const bytes=Buffer.from(b.file,'base64');
  if(bytes.length>524288||bytes.toString('base64')!==b.file)fail('Arquivo inválido ou maior que 512 KB.');
  if(reading>=2)fail('Há outras planilhas em análise. Tente novamente em instantes.',429);
  reading++;
  try{
    const parsed=await new Promise((resolve,reject)=>{
      const worker=new Worker(new URL('./statement-reader.mjs',import.meta.url),{
        workerData:{bytes,file:b.filename,month:b.month,gym},execArgv:[],
        resourceLimits:{maxOldGenerationSizeMb:96,maxYoungGenerationSizeMb:16}
      });
      const end=()=>reject(Object.assign(Error('A planilha excedeu o limite de leitura. Confira o arquivo e tente novamente.'),{status:400}));
      const timer=setTimeout(()=>{end();worker.terminate();},8000);
      worker.once('message',resolve);
      worker.once('error',end);
      worker.once('exit',()=>{clearTimeout(timer);end();});
    });
    if(parsed.error)fail(parsed.error);
    return {...parsed,file_hash:hash(bytes)};
  }finally{reading--;}
}

function header(b){
  const {provider,month,origin,date,visits,basis,amount}=b;
  if(!['TotalPass','Wellhub'].includes(provider)||!validMonth(month)||!['portal','total','excel'].includes(origin)
    ||(origin==='excel'&&provider!=='Wellhub')||(origin!=='excel'&&(b.file!=null||b.filename!=null)))fail('Confira a origem, operadora e competência.');
  if(typeof date!=='string'||!/^20\d\d-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||
     new Date(date).toISOString().slice(0,10)!==date||date.slice(0,7)<month||month>calendar.format(Date.now()).slice(0,7))
    fail('Confira a competência e a data do portal. A data deve ser do mesmo mês ou posterior.');
  if(!Number.isInteger(visits)||visits<0||visits>10000000||!['gross','net'].includes(basis)||!validAmount(amount))
    fail('Confira a quantidade de check-ins e o total em reais.');
  const entry={provider,month,origin,date,visits,gross:null,commission:null,adjustment:null,net:null};
  entry[basis]=amount;
  if(origin==='portal'){
    if(basis!=='net'|| !validAmount(b.gross)||!validAmount(b.commission)||b.commission>b.gross||
      !validAmount(b.adjustment,-99999999999)||b.gross-b.commission+b.adjustment!==amount)
      fail('O bruto menos a comissão mais os ajustes deve ser igual ao líquido.');
    Object.assign(entry,{gross:b.gross,commission:b.commission,adjustment:b.adjustment});
  }
  return entry;
}

export function setupStatements({one,query,run,transaction},productionGym=()=>undefined){
  const expectedGym=unit=>String(productionGym(unit)??one("SELECT gym FROM wellhub_gym_settings WHERE unit=? AND environment='production'",unit)?.gym??'');
  function list(unit,month){
    if(!validMonth(month))fail('Informe a competência.');
    const rows=query(`SELECT ${columns} FROM payout_statements s JOIN accounts a ON a.id=s.actor
      WHERE s.unit=? AND s.month=? ORDER BY s.version DESC`,unit,month);
    return {rows,gym:expectedGym(unit)};
  }
  function detail(unit,id){
    if(!Number.isSafeInteger(id))fail('Versão inválida.');
    const row=one(`SELECT ${columns} FROM payout_statements s JOIN accounts a ON a.id=s.actor WHERE s.unit=? AND s.id=?`,unit,id);
    if(!row)fail('Demonstrativo não encontrado.',404);
    return {...row,items:query('SELECT name,substr(member,-4) AS suffix,student,visits,amount FROM payout_visitors WHERE statement=? ORDER BY name,member',id)};
  }
  function checkSource(unit,b,fileHash){
    requireImports(one,unit,'Wellhub');
    const expected=expectedGym(unit);
    if((expected&&expected!==b.gym)||one("SELECT 1 FROM wellhub_gym_settings WHERE environment='production' AND gym=? AND unit<>?",b.gym,unit))
      fail('O ID do relatório não corresponde à unidade selecionada.');
    if(fileHash&&one('SELECT 1 FROM payout_statements WHERE unit=? AND file_hash=? AND month<>?',unit,fileHash,b.month))
      fail('Este arquivo já foi usado em outra competência.',409);
  }
  async function readExcel(unit,b){
    if(b.provider!=='Wellhub'||b.origin!=='excel'||!validMonth(b.month)||b.month>calendar.format(Date.now()).slice(0,7))
      fail('Confira a origem, operadora e competência.');
    if(typeof b.gym!=='string'||!/^[1-9]\d{0,15}$/.test(b.gym))fail('Informe o ID da unidade no Wellhub.');
    checkSource(unit,b);
    const parsed=await readFileData(b,b.gym);
    const visits=parsed.items.reduce((n,x)=>n+x.visits,0);
    const amount=parsed.items.reduce((n,x)=>n+x.amount,0);
    if(visits>10000000||!validAmount(amount))fail('Os totais da planilha excedem os limites do demonstrativo.');
    return {...parsed,visits,amount};
  }
  async function inspect(unit,b){
    const parsed=await readExcel(unit,b);
    checkSource(unit,b,parsed.file_hash);
    const {place,hasPeriod,visits,amount,items}=parsed;
    return {place,hasPeriod,visits,amount,visitors:items.length};
  }
  async function record(unit,actor,b){
    const base=header(b);
    const excel=base.origin==='excel',gym=excel?b.gym:null;
    const parsed=excel?await readExcel(unit.id,b):{items:[],file_hash:null,place:null};
    const {items,file_hash,place}=parsed;
    if(excel&&(parsed.visits!==base.visits||parsed.amount!==b.amount))
      fail('A soma de check-ins ou pagamentos difere dos totais informados. Confira o relatório.');
    const fingerprint=digest([base,gym,items]);
    return transaction(()=>{
      const args=[unit.id,base.month,base.provider];
      requireOpen(one,unit.id,base.provider,base.month);
      if(excel)checkSource(unit.id,b,file_hash);
      const latest=one('SELECT * FROM payout_statements WHERE unit=? AND month=? AND provider=? ORDER BY version DESC LIMIT 1',...args);
      if(latest?.fingerprint===fingerprint)return {duplicate:true,id:latest.id};
      // Evita substituir um detalhamento por um resumo com os mesmos totais.
      if(latest&&base.origin==='total'&&latest.origin!=='total'&&base.date===latest.date&&
         base.visits===latest.visits&&latest[b.basis]===b.amount&&latest.net===base.net)
        return {duplicate:true,id:latest.id};
      if(one('SELECT 1 FROM payout_statements WHERE unit=? AND month=? AND provider=? AND fingerprint=?',...args,fingerprint))
        fail('Esses dados já constam em uma versão substituída. Confira o histórico.',409);
      const reason=typeof b.reason==='string'?b.reason.trim():'';
      if(b.revision!==(latest?.version??0))fail('O demonstrativo mudou. Atualize a página e confira a versão atual.',409);
      if(latest&&(!reason||reason.length>200))fail('Informe o motivo da correção em até 200 caracteres.');
      const links=new Map(items.length?query("SELECT member,student FROM student_links WHERE unit=? AND provider='Wellhub'",unit.id).map(x=>[x.member,x.student]):[]);
      const visitors=items.map(x=>({...x,student:links.get(x.member)??null}));
      const row={...base,version:b.revision+1,filename:excel?b.filename:null,file_hash,gym,place,
        visitors:visitors.length,unlinked:visitors.filter(x=>!x.student).length,reason:latest?reason:''};
      const token=digest([unit.id,unit.name,actor,row,visitors]);
      if(b.confirmation==null)return {token,row:{...row,items:visitors.map(({member,...x})=>({...x,suffix:member.slice(-4)}))}};
      if(b.confirmation!==token)fail('A prévia mudou. Confira os dados novamente.',409);
      const id=run(`INSERT INTO payout_statements(unit,month,provider,version,origin,date,visits,gross,commission,adjustment,net,
        filename,file_hash,gym,place,visitors,unlinked,actor,created,reason,fingerprint) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        ...args,row.version,row.origin,row.date,row.visits,row.gross,row.commission,row.adjustment,row.net,
        row.filename,file_hash,gym,place,row.visitors,row.unlinked,actor,Date.now(),row.reason,fingerprint).lastInsertRowid;
      for(const x of visitors)run('INSERT INTO payout_visitors(statement,member,name,student,visits,amount) VALUES(?,?,?,?,?,?)',id,x.member,x.name,x.student,x.visits,x.amount);
      return {id,version:row.version};
    });
  }
  return {list,detail,record,inspect};
}
