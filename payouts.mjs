import {createHash} from 'node:crypto';
import {requireOpen} from './reconciliation.mjs';

const providers=['TotalPass','Wellhub'];
const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'});
const dateAt=(month,n)=>Date.parse(month+'-'+String(n).padStart(2,'0')+'T00:00:00-03:00');
const validMonth=value=>typeof value==='string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(value);
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const percent=(cents,bps)=>Number((BigInt(cents)*BigInt(bps)+5000n)/10000n);

export function migratePayouts(db){
  db.exec(`
    CREATE TABLE payout_contracts(
      id INTEGER PRIMARY KEY, unit INTEGER NOT NULL REFERENCES units(id), provider TEXT NOT NULL,
      effective TEXT NOT NULL, model TEXT NOT NULL CHECK(model IN ('visit','other')),
      rate INTEGER, cap INTEGER, commission INTEGER NOT NULL, threshold INTEGER, discount INTEGER NOT NULL,
      pay_day INTEGER, notes TEXT NOT NULL, actor INTEGER NOT NULL REFERENCES accounts(id), created INTEGER NOT NULL
    );
    CREATE INDEX payout_terms ON payout_contracts(unit,provider,effective DESC,id DESC);
    CREATE TABLE payout_adjustments(
      id INTEGER PRIMARY KEY, unit INTEGER NOT NULL REFERENCES units(id), provider TEXT NOT NULL,
      month TEXT NOT NULL, kind TEXT NOT NULL, cents INTEGER NOT NULL, reason TEXT NOT NULL,
      actor INTEGER NOT NULL REFERENCES accounts(id), created INTEGER NOT NULL, request_id TEXT NOT NULL,
      UNIQUE(unit,request_id)
    );
    CREATE INDEX payout_items ON payout_adjustments(unit,provider,month);
    CREATE TABLE payout_reviews(
      visit INTEGER PRIMARY KEY REFERENCES imported_visits(id), actor INTEGER NOT NULL REFERENCES accounts(id),
      reviewed INTEGER NOT NULL
    );
  `);
}

function period(month,now){
  if(!validMonth(month))fail('Informe um mês válido.');
  const [year,m]=month.split('-').map(Number);
  const today=day.format(now),current=today.slice(0,7);
  const next=new Date(Date.UTC(year,m,1)).toISOString().slice(0,7);
  const days=new Date(Date.UTC(year,m,0)).getUTCDate();
  return {month,from:dateAt(month,1),end:dateAt(next,1),next,days,
    nextDays:new Date(Date.UTC(year,m+1,0)).getUTCDate(),
    elapsed:month===current?Number(today.slice(-2)):month<current?days:0,
    current:month===current,future:month>current};
}

function calculate(count,terms,adjustments){
  const gross=count*terms.rate;
  if(!Number.isSafeInteger(gross))fail('Valor fora do limite de cálculo.');
  const discount=terms.threshold && count>=terms.threshold?percent(gross,terms.discount):0;
  const commission=percent(gross-discount,terms.commission);
  return {gross,discount,commission,adjustments,net:gross-discount-commission+adjustments};
}

export function setupPayouts({one,query,run,transaction}){
  function contracts(unit,provider){
    return query(`SELECT id,effective,model,rate,cap,commission,threshold,discount,pay_day,notes,created
      FROM payout_contracts WHERE unit=? AND provider=? ORDER BY effective DESC,id DESC`,unit,provider);
  }
  function save(unit,actor,b){
    if(!providers.includes(b.provider)||!validMonth(b.effective)||!['visit','other'].includes(b.model))fail('Confira a operadora, vigência e modelo.');
    const notes=typeof b.notes==='string'?b.notes.trim():'';
    if(notes.length>300 || (b.model==='other'&&!notes))fail('Descreva a regra em até 300 caracteres.');
    if(b.pay_day!=null&&!integer(b.pay_day,1,31))fail('Informe o dia previsto de pagamento de 1 a 31.');
    const perVisit=b.model==='visit';
    if(perVisit){
      if(!integer(b.rate,1,99999999))fail('Informe o valor por check-in em centavos.');
      if(b.cap!=null&&!integer(b.cap,1,10000))fail('Confira o limite mensal por aluno.');
      if(!integer(b.commission,0,10000)||!integer(b.discount,0,10000))fail('Informe percentuais entre 0 e 100%.');
      if(b.discount>0?!integer(b.threshold,1,10000000):b.threshold!=null)fail('Informe o desconto e a quantidade mínima juntos.');
    }
    return transaction(()=>{
      requireOpen(one,unit,b.provider,b.effective,true);
      const latest=one('SELECT MAX(id) AS id FROM payout_contracts WHERE unit=? AND provider=?',unit,b.provider);
      if(b.revision!==(latest.id??0))fail('O contrato mudou. Atualize o resumo antes de salvar.',409);
      if(b.replace!==true && one('SELECT 1 FROM payout_contracts WHERE unit=? AND provider=? AND effective=?',unit,b.provider,b.effective))
        fail('Confirme a correção da vigência existente.',409);
      run(`INSERT INTO payout_contracts(unit,provider,effective,model,rate,cap,commission,threshold,discount,pay_day,notes,actor,created)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,unit,b.provider,b.effective,b.model,perVisit?b.rate:null,perVisit?b.cap??null:null,
        perVisit?b.commission:0,perVisit?b.threshold??null:null,perVisit?b.discount:0,b.pay_day??null,notes,actor,Date.now());
      return {ok:true};
    });
  }
  function adjust(unit,actor,b){
    if(!providers.includes(b.provider)||!validMonth(b.month)||!['adjustment','absence','late_cancel'].includes(b.kind)||
      !integer(b.cents,-99999999,99999999)||!b.cents|| (b.kind!=='adjustment'&&b.cents<0) ||
      typeof b.reason!=='string'||!b.reason.trim()||b.reason.trim().length>200 ||
      typeof b.requestId!=='string'||!/^[-\w]{8,80}$/.test(b.requestId))fail('Informe a competência, o valor e a referência do ajuste.');
    requireOpen(one,unit,b.provider,b.month);
    const result=run(`INSERT INTO payout_adjustments(unit,provider,month,kind,cents,reason,actor,created,request_id)
      VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(unit,request_id) DO NOTHING`,
      unit,b.provider,b.month,b.kind,b.cents,b.reason.trim(),actor,Date.now(),b.requestId);
    if(!result.changes){
      const old=one('SELECT * FROM payout_adjustments WHERE unit=? AND request_id=?',unit,b.requestId);
      if(old.provider!==b.provider||old.month!==b.month||old.kind!==b.kind||old.cents!==b.cents||old.reason!==b.reason.trim())
        fail('Este ajuste já foi registrado com outros dados.',409);
    }
    return {ok:true};
  }
  function imports(unit,provider,p){
    return query(`SELECT i.id,i.at,i.student,i.imported_at,s.name,r.reviewed FROM imported_visits i
      JOIN students s ON s.id=i.student AND s.unit=i.unit
      LEFT JOIN payout_reviews r ON r.visit=i.id
      WHERE i.unit=? AND i.provider=? AND i.at>=? AND i.at<? ORDER BY i.id`,unit,provider,p.from,p.end);
  }
  const batchKey=rows=>createHash('sha256').update(JSON.stringify(rows)).digest('hex');
  function review(unit,actor,b){
    if(!providers.includes(b.provider)||typeof b.approve!=='boolean')fail('Confira a operadora e a ação.');
    const p=period(b.month,Date.now());
    return transaction(()=>{
      requireOpen(one,unit,b.provider,b.month);
      const rows=imports(unit,b.provider,p);
      if(!rows.length||batchKey(rows)!==b.fingerprint)fail('O histórico mudou. Confira a lista atualizada.',409);
      const now=Date.now();
      for(const row of rows){
        if(b.approve)run('INSERT OR IGNORE INTO payout_reviews VALUES(?,?,?)',row.id,actor,now);
        else run('DELETE FROM payout_reviews WHERE visit=?',row.id);
      }
      return {ok:true};
    });
  }
  function summary(unit,provider,p,now){
    const versions=contracts(unit,provider);
    const terms=versions.find(c=>c.effective<=p.month)??null;
    const adjustments=query('SELECT id,kind,cents,reason,created FROM payout_adjustments WHERE unit=? AND provider=? AND month=? ORDER BY id',unit,provider,p.month);
    const adjustment=adjustments.reduce((sum,r)=>sum+r.cents,0);
    const records=query(`SELECT v.at,v.confirmed,e.environment,e.outcome,s.id AS student,s.name,r.visit AS reversed,r.at AS reversalAt
      FROM visits v LEFT JOIN operator_events e ON e.visit=v.id
      LEFT JOIN visit_reversals r ON r.visit=v.id
      LEFT JOIN student_links k ON k.unit=v.unit AND k.provider=v.provider AND k.member=v.member
      LEFT JOIN students s ON s.unit=v.unit AND s.id=COALESCE(v.former_student,k.student)
      WHERE v.unit=? AND v.provider=? AND v.at>=? AND v.at<? AND v.at<=? ORDER BY v.at,v.id`,
      unit,provider,p.from,p.end,now);
    const imported=imports(unit,provider,p);
    const stats={confirmed:0,production:0,sandbox:0,simulated:0,unknown:0,pending:0,unlinked:0,duplicates:0,imported:0};
    const people=new Map(),seenDays=new Set();
    function add(row,fromFile){
      if(!row.student){stats.unlinked++;return;}
      const key=row.student+':'+day.format(row.at);
      // An API confirmation takes precedence over a historical entry on the same day.
      if(fromFile && seenDays.has(key)){stats.duplicates++;return;}
      seenDays.add(key);
      const person=people.get(row.student)??{id:row.student,name:row.name,visits:0,imports:0};
      person.visits++;
      if(fromFile){person.imports++;stats.imported++;}
      people.set(person.id,person);
    }
    for(const r of records){
      if(r.reversed){
        if(r.environment==='production' && r.student)seenDays.add(r.student+':'+day.format(r.at));
        continue;
      }
      if(!r.confirmed){if(r.environment==='production')stats.pending++;continue;}
      stats.confirmed++;
      if(!r.environment)stats.simulated++;
      else if(r.environment==='sandbox')stats.sandbox++;
      else if(r.environment==='production'&&r.outcome==='confirmed'){stats.production++;add(r,false);}
      else stats.unknown++;
    }
    for(const r of imported)if(r.reviewed)add(r,true);
    const awaiting=imported.filter(r=>!r.reviewed).length;
    const students=[...people.values()].sort((a,b)=>b.visits-a.visits||a.id-b.id);
    const visits=students.reduce((n,s)=>n+s.visits,0);
    const supported=terms?.model==='visit';
    const warnings=[];
    if(!terms)warnings.push('Sem contrato vigente.');
    else if(!supported)warnings.push('Modelo sem cálculo automático.');
    if(stats.unknown)warnings.push(stats.unknown===1?'Uma confirmação sem classificação.':stats.unknown+' confirmações sem classificação.');
    if(stats.unlinked)warnings.push(stats.unlinked===1?'Uma entrada sem ficha identificada.':stats.unlinked+' entradas sem ficha identificada.');
    if(stats.pending)warnings.push(stats.pending===1?'Uma entrada sem confirmação.':stats.pending+' entradas sem confirmação.');
    if(awaiting)warnings.push(awaiting===1?'Uma visita importada aguarda conferência.':awaiting+' visitas importadas aguardam conferência.');
    const first=one(`SELECT MIN(at) AS at FROM (
      SELECT v.at FROM visits v JOIN operator_events e ON e.visit=v.id WHERE v.unit=? AND v.provider=? AND e.environment='production'
      UNION ALL SELECT i.at FROM imported_visits i JOIN payout_reviews r ON i.id=r.visit WHERE i.unit=? AND i.provider=?
    )`,unit,provider,unit,provider).at;
    if(!visits)warnings.push(p.future?'Competência futura.':'Sem visitas elegíveis no período.');
    else if(first && day.format(first)>p.month+'-01')warnings.push('Histórico disponível somente a partir de '+day.format(first).split('-').reverse().join('/')+'.');
    let paid=null,excess=null,actual=null,projection=null;
    if(supported && (visits || adjustments.length)){
      const capped=n=>Math.min(n,terms.cap??Infinity);
      paid=0;
      for(const s of students){
        s.paid=capped(s.visits);
        s.excess=s.visits-s.paid;
        s.gross=s.paid*terms.rate;
        paid+=s.paid;
      }
      excess=visits-paid;
      actual=calculate(paid,terms,adjustment);
      if(p.current && p.elapsed>0 && visits){
        const count=students.reduce((n,s)=>n+capped(Math.round(s.visits*p.days/p.elapsed)),0);
        projection={paid:count,...calculate(count,terms,adjustment)};
      }
    }
    const due=terms?.pay_day?p.next+'-'+String(Math.min(terms.pay_day,p.nextDays)).padStart(2,'0'):null;
    const updates={
      production:records.reduce((t,x)=>x.environment==='production'?Math.max(t,x.at,x.reversalAt??0):t,0)||null,
      imports:imported.reduce((t,x)=>Math.max(t,x.imported_at,x.reviewed??0),0)||null,
      terms:adjustments.reduce((t,x)=>Math.max(t,x.created),terms?.created??0)||null
    };
    return {provider,...stats,visits,students,paid,excess,actual,projection,terms,versions,adjustments,due,updates,
      revision:versions.reduce((n,v)=>Math.max(n,v.id),0),warnings,awaiting,imports:imported,fingerprint:batchKey(imported)};
  }
  function report(unit,month,now=Date.now(),provider=null){
    const p=period(month??day.format(now).slice(0,7),now);
    const rows=providers.filter(key=>!provider||key===provider).map(key=>summary(unit,key,p,now));
    function total(field){
      const values=rows.filter(r=>r[field]);
      return values.length?values.reduce((sum,r)=>sum+r[field].net,0):null;
    }
    return {month:p.month,days:p.days,elapsed:p.elapsed,current:p.current,rows,
      partial:rows.some(r=>r.warnings.length>0),net:total('actual'),projected:total('projection')};
  }
  return {save,adjust,review,report};
}
