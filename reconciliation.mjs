import {createHash} from 'node:crypto';

const calendar=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'});
const stamp=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'});
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const validMonth=m=>typeof m==='string'&&/^20\d\d-(0[1-9]|1[0-2])$/.test(m);
const amount=n=>Number.isSafeInteger(n)&&n>0&&n<=99999999999;
const digest=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
const text=(v,max)=>typeof v==='string'&&v.trim().length<=max&&!/[\x00-\x1f]/.test(v)?v.trim():'';
const sum=rows=>rows.reduce((total,row)=>total+row.cents,0);
const brDate=d=>d.split('-').reverse().join('/');
const difference=(a,b)=>a==null||b==null?null:a-b;

export function migrateReconciliation(db){
  db.exec(`CREATE TABLE payout_credits(
    id INTEGER PRIMARY KEY, unit INTEGER NOT NULL REFERENCES units(id), provider TEXT NOT NULL,
    date TEXT NOT NULL, reference TEXT NOT NULL, ref_key TEXT NOT NULL, cents INTEGER NOT NULL CHECK(cents>0),
    actor INTEGER NOT NULL REFERENCES accounts(id), created INTEGER NOT NULL, UNIQUE(unit,ref_key)
  );
  CREATE INDEX payout_cash_date ON payout_credits(unit,date);
  CREATE TABLE payout_splits(
    credit INTEGER NOT NULL REFERENCES payout_credits(id), month TEXT NOT NULL, cents INTEGER NOT NULL CHECK(cents>0),
    PRIMARY KEY(credit,month)
  );
  CREATE INDEX payout_by_month ON payout_splits(month,credit);
  CREATE TABLE payout_voids(
    credit INTEGER PRIMARY KEY REFERENCES payout_credits(id), actor INTEGER NOT NULL REFERENCES accounts(id),
    created INTEGER NOT NULL, reason TEXT NOT NULL
  );
  CREATE TABLE payout_closings(
    id INTEGER PRIMARY KEY, unit INTEGER NOT NULL REFERENCES units(id), provider TEXT NOT NULL, month TEXT NOT NULL,
    action TEXT NOT NULL CHECK(action IN ('close','reopen')), actor INTEGER NOT NULL REFERENCES accounts(id),
    created INTEGER NOT NULL, reason TEXT NOT NULL, snapshot TEXT
  );
  CREATE INDEX payout_closing_history ON payout_closings(unit,provider,month,id DESC);
  CREATE VIEW payout_locked AS SELECT c.* FROM payout_closings c WHERE c.action='close' AND c.id=(
    SELECT MAX(x.id) FROM payout_closings x WHERE x.unit=c.unit AND x.provider=c.provider AND x.month=c.month
  );`);
}

// A new contract affects each month up to, but not including, its next effective version.
export function requireOpen(one,unit,provider,month,contract=false){
  const end=contract?one('SELECT MIN(effective) AS m FROM payout_contracts WHERE unit=? AND provider=? AND effective>?',unit,provider,month).m:null;
  const locked=one(`SELECT month FROM payout_locked WHERE unit=? AND provider=? AND month>=? AND month${contract?'<':'='}? ORDER BY month LIMIT 1`,
    unit,provider,month,contract?end??'2100-01':month);
  if(locked)fail('Reabra '+brDate(locked.month)+' em Conciliação antes de alterar o fechamento de '+provider+'.',409);
}

function compareStudents(r,s){
  if(!s?.visitors)return [];
  const students=new Map(r.students.map(x=>[x.id,x]));
  const comparable=s.gross!=null||(r.actual&&r.actual.discount===0&&r.actual.commission===0&&!r.adjustments.length);
  function match(x,y){
    const student=x?.id??y?.student??null;
    const forecast=comparable?x?.gross??null:null;
    const issues=[];
    if(!student)issues.push('Sem ficha vinculada');
    else if(!x)issues.push('Sem visitas elegíveis');
    else if(!y)issues.push('Ausente no demonstrativo');
    else{
      if(x.visits!==y.visits)issues.push('Quantidade diferente');
      if(forecast!=null&&forecast!==y.amount)issues.push('Valor diferente');
    }
    return {student,name:x?.name??y.name,suffix:y?.suffix,visits:x?.visits??null,paid:x?.paid??null,excess:x?.excess??null,
      reported:y?.visits??null,forecast,amount:y?.amount??null,delta:difference(y?.amount,forecast),issues};
  }
  const rows=s.items.map(y=>{
    const x=students.get(y.student);
    students.delete(y.student);
    return match(x,y);
  });
  return rows.concat([...students.values()].map(x=>match(x,null))).sort((a,b)=>b.issues.length-a.issues.length);
}

function compare(r,s,credits){
  const actual=r.actual,net=s?.net??null,expected=actual?.net??null;
  const received=sum(credits.filter(c=>!c.voided)),balance=difference(net,received);
  const delta=difference(net,expected),people=compareStudents(r,s);
  const issues=[],notes=[...r.warnings];
  if(s){
    if(net==null)notes.push('Falta o líquido da operadora. O bruto fica fora da comparação líquida.');
    if(s.visits!==r.visits)issues.push('Quantidade de check-ins diferente.');
    if(delta)issues.push('Valor líquido diferente.');
    if(difference(s.gross,actual?.gross))issues.push('Valor bruto diferente.');
    if(difference(s.commission,actual?.commission))issues.push('Comissão diferente.');
    if(difference(s.adjustment,actual?.adjustments))issues.push('Ajustes diferentes.');
    if(r.excess)notes.push(`${r.excess} ${r.excess===1?'visita':'visitas'} acima do teto de ${r.terms.cap} por aluno.`);
    const conflicts=people.filter(x=>x.issues.length).length;
    if(conflicts)issues.push(`Confira cadastro, quantidade ou valor de ${conflicts} ${conflicts===1?'visitante':'visitantes'}.`);
    if(s.visitors&&net!=null&&(actual?.commission||actual?.discount||r.adjustments.length))
      notes.push('Deduções ou ajustes do período impedem comparar valores líquidos por visitante.');
    if(r.due&&s.date!==r.due)notes.push('Data no portal diferente da previsão contratual.');
  }
  const status=!s?'Aguardando demonstrativo':issues.length?'Com divergência':
    delta==null||r.warnings.length?'Em análise':'Conciliado';
  const bank=balance==null?(received?'A conferir':'Pendente'):balance<0?'Excedente':balance===0?'Recebido':received?'Parcial':'Pendente';
  return {provider:r.provider,expected,net,delta,received,balance,status,bank,issues,notes,people,
    visits:r.visits,paid:r.paid,excess:r.excess,cap:r.terms?.cap??null,contract:r.terms?.id??null,
    atCap:r.actual&&r.terms.cap&&r.visits?r.students.filter(x=>x.visits>=r.terms.cap).length:null,
    partial:r.warnings.length>0,
    due:r.due,actual,adjustments:r.adjustments,statement:s?{id:s.id,version:s.version,origin:s.origin,date:s.date,
      gross:s.gross,net,commission:s.commission,adjustment:s.adjustment,visits:s.visits,visitors:s.visitors}:null,
    credits:credits.map(c=>({id:c.id,cents:c.cents,voided:c.voided}))};
}

export function setupReconciliation({one,query,run,transaction},payouts,statements){
  const selectCredits=`SELECT c.id,c.provider,c.date,c.reference,c.cents AS total,c.created,a.name AS author,
    x.month,x.cents,v.created AS voided,v.reason,b.name AS voidAuthor
    FROM payout_credits c JOIN payout_splits x ON c.id=x.credit JOIN accounts a ON a.id=c.actor
    LEFT JOIN payout_voids v ON v.credit=c.id LEFT JOIN accounts b ON b.id=v.actor WHERE c.unit=? `;
  function report(unit,month,metrics=null){
    if(!validMonth(month))fail('Selecione uma competência válida.');
    const forecast=payouts.report(unit,month,metrics?.now,metrics?.provider);
    const versions=statements.list(unit,month).rows;
    const credits=query(selectCredits+'AND x.month=? ORDER BY c.date DESC,c.id DESC',unit,month);
    const portions=metrics?[]:query(`SELECT x.credit,x.month,x.cents FROM payout_splits x JOIN payout_credits c ON c.id=x.credit
      JOIN payout_splits p ON p.credit=x.credit AND p.month=? WHERE c.unit=? ORDER BY x.month`,month,unit);
    const distribution=new Map();
    for(const part of portions){
      if(!distribution.has(part.credit))distribution.set(part.credit,[]);
      distribution.get(part.credit).push({month:part.month,cents:part.cents});
    }
    for(const credit of credits)credit.splits=distribution.get(credit.id);
    const cash=metrics?[]:query(selectCredits+"AND c.date BETWEEN ? AND ? AND v.credit IS NULL ORDER BY c.date DESC,c.id DESC,x.month",unit,month+'-01',month+'-31');
    const rows=forecast.rows.map(r=>{
      const provider=r.provider;
      const entries=credits.filter(c=>c.provider===provider);
      const latest=versions.find(x=>x.provider===provider);
      const current=compare(r,latest?statements.detail(unit,latest.id):null,entries);
      const history=query(`SELECT h.id,h.action,h.reason,h.created,a.name AS author,
        json_extract(h.snapshot,'$.expected') AS expected,json_extract(h.snapshot,'$.net') AS net,
        json_extract(h.snapshot,'$.received') AS received,json_extract(h.snapshot,'$.statement.version') AS version
        FROM payout_closings h JOIN accounts a ON a.id=h.actor WHERE h.unit=? AND h.provider=? AND h.month=? ORDER BY h.id DESC`,unit,provider,month);
      const closed=history[0]?.action==='close';
      const row=closed?JSON.parse(one('SELECT snapshot FROM payout_closings WHERE id=?',history[0].id).snapshot):current;
      // Older v16 closings have no cap count or coverage flag. Never reconstruct them from newer visits.
      if(closed&&!Object.hasOwn(row,'atCap')){delete current.atCap;delete current.partial;}
      const changed=closed&&digest(row)!==digest(current);
      if(metrics){
        const {expected,net,received,balance,delta,status,bank,paid,visits,cap,excess}=row;
        return {provider,month,expected,net,received,balance,delta,status,bank,paid,visits,cap,excess,
          atCap:row.atCap??null,partial:row.partial??true,closed,changed,
          projection:closed?null:r.projection?.net??null,issues:row.issues,notes:row.notes,
          updates:{...r.updates,statement:latest?.created??null,closing:history[0]?.created??null,
            bank:entries.reduce((t,c)=>Math.max(t,c.created,c.voided??0),0)||null}};
      }
      return {...row,credits:entries,history,closed,changed,revision:digest([unit,month,history[0]?.id,current])};
    });
    return {month,rows,cash,cashTotal:sum(cash),today:calendar.format(Date.now())};
  }

  function deposit(unit,actor,b){
    const {date,cents,splits,provider,month}=b;
    const reference=text(b.reference,100),key=reference.normalize('NFKC').toUpperCase().replace(/\s+/g,'');
    if(!reference||!amount(cents)||typeof date!=='string'||!/^20\d\d-\d\d-\d\d$/.test(date)||
      !Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date>calendar.format(Date.now()))
      fail('Confira a referência, o valor e a data do crédito. A data não pode ser futura.');
    if(!Array.isArray(splits)||!splits.length||splits.length>12||splits.some(x=>!validMonth(x?.month)||x.month>date.slice(0,7)||!amount(x.cents))||
       !splits.some(x=>x.month===month)||new Set(splits.map(x=>x.month)).size!==splits.length)
      fail('Distribua o crédito entre competências distintas até o mês do depósito, incluindo a selecionada.');
    if(sum(splits)!==cents)fail('A soma das parcelas precisa ser igual ao valor do depósito.');
    if(one('SELECT 1 FROM payout_credits WHERE unit=? AND ref_key=?',unit,key))fail('Referência bancária já utilizada nesta unidade.',409);
    for(const x of splits)requireOpen(one,unit,provider,x.month);
    const id=run(`INSERT INTO payout_credits(unit,provider,date,reference,ref_key,cents,actor,created) VALUES(?,?,?,?,?,?,?,?)`,
      unit,provider,date,reference,key,cents,actor,Date.now()).lastInsertRowid;
    for(const x of splits)run('INSERT INTO payout_splits VALUES(?,?,?)',id,x.month,x.cents);
    return {id};
  }
  function save(unit,actor,b){
    if(!['TotalPass','Wellhub'].includes(b.provider)||!validMonth(b.month))fail('Confira a operadora e a competência.');
    const {provider,month,action}=b;
    return transaction(()=>{
      if(action==='deposit')return deposit(unit,actor,b);
      const reason=text(b.reason,240);
      if(action==='void'){
        if(!Number.isSafeInteger(b.credit)||b.credit<1)fail('Selecione um depósito válido.');
        const parts=query(selectCredits+'AND c.provider=? AND c.id=? AND v.credit IS NULL',unit,provider,Number(b.credit));
        if(!parts.some(x=>x.month===month))fail('Crédito indisponível.',409);
        if(!reason)fail('Justifique o estorno de todo o depósito.');
        for(const part of parts)requireOpen(one,unit,provider,part.month);
        run('INSERT INTO payout_voids VALUES(?,?,?,?)',b.credit,actor,Date.now(),reason);
        return {ok:true};
      }
      if(!['close','reopen'].includes(action))fail('Ação inválida.');
      const {history,revision,closed,changed,credits,...row}=report(unit,month).rows.find(x=>x.provider===provider);
      if(b.revision!==revision||closed!==(action==='reopen'))fail('O período mudou. Atualize a conciliação antes de continuar.',409);
      if(!closed&&row.delta==null)fail('Confira a previsão e informe o líquido do demonstrativo para fechar.');
      if(!reason&&(closed||row.status!=='Conciliado'||row.balance!==0))fail('Informe a justificativa em até 240 caracteres.');
      row.credits=credits.map(c=>({id:c.id,cents:c.cents,voided:c.voided}));
      run(`INSERT INTO payout_closings(unit,provider,month,action,actor,created,reason,snapshot) VALUES(?,?,?,?,?,?,?,?)`,
        unit,provider,month,action,actor,Date.now(),reason,closed?null:JSON.stringify(row));
      return {ok:true};
    });
  }
  return {report,save};
}

const money=n=>n==null?'':(n/100).toFixed(2).replace('.',',');
const cell=v=>{
  let str=String(v??'').replace(/[\r\n\t]/g,' ');
  if(/^\s*[=+@-]/.test(str)&&!/^-\d+,\d{2}$/.test(str))str="'"+str;
  return '"'+str.replaceAll('"','""')+'"';
};
export function reconciliationCSV(unit,data,kind){
  const lines=[];
  function line(...values){lines.push([unit.id,unit.name,...values].map(cell).join(';'));}
  const {rows,month,cash}=data;
  let headings;
  if(kind==='caixa'){
    headings=['Operadora','Data do crédito','Referência','Competência','Valor atribuído','Conferido por'];
    for(const x of cash)line(x.provider,brDate(x.date),x.reference,x.month,money(x.cents),x.author);
  }else if(kind==='demonstrativos'){
    headings=['Competência','Operadora','Versão','Data do portal','Check-ins','Bruto','Comissão','Ajustes','Líquido','Detalhe'];
    for(const r of rows){
      const s=r.statement;
      if(s)line(month,r.provider,s.version,brDate(s.date),s.visits,money(s.gross),money(s.commission),money(s.adjustment),money(s.net),s.visitors?'Por visitante':'Por período');
    }
  }else if(kind==='pendencias'||kind==='fechamento'){
    headings=['Competência','Operadora','Situação','Previsto líquido','Informado líquido','Diferença','Recebido','Saldo','Banco','Fechamento','Responsável','Data da ação','Justificativa','Conferir'];
    for(const r of rows){
      if(kind==='pendencias'&&r.status==='Conciliado'&&r.balance===0&&!r.changed)continue;
      const last=r.history[0];
      line(month,r.provider,r.status,money(r.expected),money(r.net),money(r.delta),money(r.received),money(r.balance),r.bank,
        r.closed?'Fechado':'Aberto',last?.author,last?stamp.format(last.created):'',last?.reason,
        [...r.issues,...r.notes,...(r.changed?['Dados alterados após fechamento']:[])].join(' '));
    }
  }else fail('Relatório não encontrado.');
  return '\uFEFF'+['Unidade ID','Unidade',...headings].join(';')+'\r\n'+lines.join('\r\n')+(lines.length?'\r\n':'');
}
