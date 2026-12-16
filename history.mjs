import {createHash} from 'node:crypto';
import {requireImports} from './operator-imports.mjs';

const providers=['TotalPass','Wellhub'];
const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'});
const hour=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',timeStyle:'medium'});
const hash=value=>createHash('sha256').update(value).digest('hex');
const norm=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const sources={production:'API · Produção',sandbox:'API · Homologação',operator:'API · Sem classificação',simulation:'Simulação',import:'Importação'};
const statuses={confirmed:'Confirmado',registration:'Aguardando cadastro',presence:'Aguardando presença',paused:'Integração pausada',student_paused:'Aluno pausado',student_deleted:'Cadastro excluído',expired:'Expirado',pending:'Pendente',sending:'Enviando à operadora',review:'Conferir no portal'};
const pageSize=25;

export function migrateHistory(db){
  // Historical records cannot be used by the live check-in or billing flows.
  db.exec(`CREATE TABLE imported_visits (
    id INTEGER PRIMARY KEY, unit INTEGER NOT NULL REFERENCES units(id),
    provider TEXT NOT NULL CHECK(provider IN ('TotalPass','Wellhub')),
    student INTEGER NOT NULL REFERENCES students(id), at INTEGER NOT NULL,
    external_hash TEXT, imported_by INTEGER NOT NULL REFERENCES accounts(id), imported_at INTEGER NOT NULL,
    UNIQUE(unit,provider,external_hash), UNIQUE(unit,provider,student,at)
  );
  CREATE INDEX imported_visits_unit_time ON imported_visits(unit,at);`);
  if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='visits'").get())
    db.exec('CREATE INDEX IF NOT EXISTS visits_unit_time ON visits(unit,at)');
}

function parseDay(value){
  if(!/^20\d{2}-\d{2}-\d{2}$/.test(value))return NaN;
  const at=Date.parse(value+'T00:00:00-03:00');
  return Number.isFinite(at)&&day.format(at)===value?at:NaN;
}

export function visitStatus(v,enabled,now=Date.now()){
  if(v.reversed_at)return 'reversed';
  if(v.confirmed)return 'confirmed';
  if(v.outcome==='review'||v.outcome==='sending')return v.outcome;
  if(v.student_status==='deleted')return 'student_deleted';
  const expiry=v.expires??v.at+(v.provider==='TotalPass'?90:20)*60000;
  if(now>=expiry)return 'expired';
  if(v.student_status==='paused')return 'student_paused';
  if(!enabled)return 'paused';
  if(!v.name)return 'registration';
  return v.presence?'pending':'presence';
}

// Both the filtered export and the page use the same SQL and status rules.
export function setupHistory({db,query,one,run,transaction}){
  db.function('history_search',{deterministic:true},value=>norm(value||''));
  db.function('history_status',{deterministic:true},(confirmed,outcome,student_status,expires,at,provider,name,presence,enabled,now)=>
    visitStatus({confirmed,outcome,student_status,expires,at,provider,name,presence},enabled,now));

  function list(unit,params,connections,exporting=false){
    const get=k=>params.get(k)||'';
    const from=get('from')?parseDay(get('from')):0;
    const to=get('to')?parseDay(get('to'))+86400000:Date.UTC(2100,0);
    const provider=get('provider'), status=get('status'), source=get('source'), search=norm(get('q'));
    const page=Number(get('page')||1);
    if(!Number.isFinite(from)||!Number.isFinite(to)||from>=to)fail('Confira o período informado.');
    if((provider&&!providers.includes(provider))||(status&&!Object.hasOwn(statuses,status))||
      (source&&!Object.hasOwn(sources,source))||search.length>100||!Number.isSafeInteger(page)||page<1)fail('Confira os filtros do histórico.');
    const args={unit,from,to,now:Date.now()};
    for(const p of providers){
      const connection=connections.find(c=>c.provider===p);
      args[p+'Mode']=connection?.ready?connection.environment:'';
      args[p+'Sim']=Number(!!connection?.enabled);
    }
    const where=[];
    for(const [key,value] of Object.entries({provider,status,source})){
      if(value){where.push(key+'=:'+key);args[key]=value;}
    }
    if(search){
      where.push('(instr(history_search(name),:search)>0 OR instr(history_search(member),:search)>0 OR CAST(student AS TEXT)=:search)');
      args.search=search;
    }
    const sql=`WITH history AS (
      SELECT v.id,v.at,v.provider,s.name,s.id AS student,
        CASE WHEN v.former_student IS NULL THEN v.member END AS member,
        COALESCE(e.environment,'simulation') AS source,
        history_status(v.confirmed,e.outcome,s.status,e.expires,v.at,v.provider,s.name,v.presence,
          CASE WHEN e.visit IS NULL THEN CASE v.provider WHEN 'TotalPass' THEN :TotalPassSim ELSE :WellhubSim END
          ELSE e.environment=CASE v.provider WHEN 'TotalPass' THEN :TotalPassMode ELSE :WellhubMode END END,:now) AS status
      FROM visits v LEFT JOIN operator_events e ON e.visit=v.id
      LEFT JOIN student_links k ON k.unit=v.unit AND k.provider=v.provider AND k.member=v.member
      LEFT JOIN students s ON s.unit=v.unit AND s.id=COALESCE(v.former_student,k.student)
      WHERE v.unit=:unit AND v.provider IN ('TotalPass','Wellhub') AND v.at>=:from AND v.at<:to
      UNION ALL
      SELECT -i.id,i.at,i.provider,s.name,s.id,k.member,'import','confirmed'
      FROM imported_visits i JOIN students s ON s.unit=i.unit AND s.id=i.student
      LEFT JOIN student_links k ON k.unit=i.unit AND k.student=i.student AND k.provider=i.provider
      WHERE i.unit=:unit AND i.at>=:from AND i.at<:to
    )`;
    const clause=' FROM history'+(where.length?' WHERE '+where.join(' AND '):'');
    const select=sql+' SELECT at,provider,name,student,substr(member,-4) AS suffix,source,status'+clause+' ORDER BY at DESC,id DESC';
    if(exporting)return db.prepare(select).iterate(args);
    const {count}=one(sql+' SELECT COUNT(*) AS count'+clause,args);
    const pages=Math.max(1,Math.ceil(count/pageSize)), current=Math.min(page,pages);
    const rows=query(select+' LIMIT :size OFFSET :offset',{...args,size:pageSize,offset:(current-1)*pageSize});
    const coverage=query(`SELECT provider,MIN(at) AS first,MAX(at) AS last,
      COUNT(DISTINCT date(at/1000,'unixepoch','-3 hours')) AS days FROM (
      SELECT v.provider,v.at FROM visits v JOIN operator_events e ON e.visit=v.id WHERE v.unit=? AND e.environment!='sandbox'
      UNION ALL SELECT provider,at FROM imported_visits WHERE unit=?
    ) GROUP BY provider`,unit,unit);
    for(const item of coverage){
      const span=(parseDay(day.format(item.last))-parseDay(day.format(item.first)))/86400000+1;
      item.gaps=Math.max(0,span-item.days);
    }
    return {count,page:current,pages,rows,coverage,sources,statuses};
  }

  function analyze(unit,csv){
    const lines=parseCSV(csv);
    const seen=new Map(), byPerson=new Map(), records=[];
    const now=Date.now(),today=day.format(now);
    const links=new Map(query(`SELECT k.provider,k.member,k.student,s.name FROM student_links k
      JOIN students s ON s.unit=k.unit AND s.id=k.student WHERE k.unit=?`,unit).map(s=>[s.provider+':'+s.member,s]));
    const existing=new Map(query('SELECT external_hash,student,at FROM imported_visits WHERE unit=? AND external_hash IS NOT NULL',unit)
      .map(row=>[row.external_hash,row]));
    const times=query(`SELECT provider,student,at FROM imported_visits WHERE unit=?
      UNION ALL SELECT v.provider,k.student,v.at FROM visits v
      JOIN operator_events e ON e.visit=v.id JOIN student_links k ON k.unit=v.unit AND k.provider=v.provider AND k.member=v.member
      WHERE v.unit=? AND e.environment!='sandbox'`,unit,unit);
    function bucket(provider,student,at){
      const key=[provider,student,day.format(at)].join(':');
      if(!byPerson.has(key))byPerson.set(key,[]);
      return byPerson.get(key);
    }
    for(const row of times)bucket(row.provider,row.student,row.at).push(row.at);
    for(const {line,values} of lines){
      const [local,origin,memberRaw,time,situation,external='']=values;
      const provider=providers.find(p=>p.toLowerCase()===origin?.toLowerCase());
      const member=memberRaw?.toUpperCase();
      const row={line,provider,kind:'error'};
      records.push(row);
      if(local!==String(unit))fail('Linha '+line+' pertence a outra unidade ou está sem o ID correto. Nenhum dado foi importado.');
      if(!provider || !/^[\w-]{1,80}$/.test(member||'') || (external&&!/^[\w.-]{1,100}$/.test(external))){
        row.reason='Confira a operadora e os identificadores.';continue;
      }
      if(!['confirmado','confirmed'].includes(norm(situation))){
        row.reason='Somente check-ins confirmados são aceitos.';continue;
      }
      const date=time.replace(/^(\d\d)\/(\d\d)\/(\d{4})/,'$3-$2-$1');
      const at=Date.parse(date.replace(' ','T')+'-03:00');
      if(!/^20\d\d-\d\d-\d\d[ T]([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(date) ||
        !Number.isFinite(at)||day.format(at)!==date.slice(0,10)||day.format(at)>=today||now-at<90*60000){
        row.reason='Informe uma data e hora válidas de um dia anterior, há pelo menos 90 minutos.';continue;
      }
      row.at=at;
      const link=links.get(provider+':'+member);
      if(!link){row.kind='review';row.reason='Identificador sem ficha vinculada. Confira em Alunos.';continue;}
      row.student=link.student;row.name=link.name;
      const key=external?hash(JSON.stringify([provider,external])):null;
      const previous=key && (existing.get(key)||seen.get(key));
      if(previous){
        if(previous.student!==row.student||previous.at!==at){row.reason='Mesmo ID de evento com dados divergentes.';continue;}
        row.kind='duplicate';row.reason='ID de evento repetido.';continue;
      }
      if(key)seen.set(key,row);
      const matches=bucket(provider,row.student,at);
      if(matches.length){
        const close=matches.find(t=>Math.floor(at/60000)===Math.floor(t/60000));
        row.kind=close?'duplicate':'review';
        row.reason=close?'Mesma ficha, operadora e minuto.':'Outra visita no dia às '+hour.format(matches[0])+'. Confira o horário.';
        continue;
      }
      matches.push(at);
      row.kind='new';row.key=key;
    }
    const totals={new:0,duplicate:0,review:0,error:0};
    for(const r of records)totals[r.kind]++;
    const dates=records.filter(r=>r.at).map(r=>r.at);
    return {records,totals,first:dates.length?Math.min(...dates):null,last:dates.length?Math.max(...dates):null};
  }
  function importFile(unit,actor,{csv,confirmation}){
    return transaction(()=>{
      const result=analyze(unit,csv);
      for(const provider of new Set(result.records.map(x=>x.provider).filter(Boolean)))requireImports(one,unit,provider);
      const fingerprint=hash(JSON.stringify([unit,actor,csv,result.records]));
      const {records,...summary}=result;
      if(confirmation===undefined)return {...summary,fingerprint,records:records.map(({key,...row})=>row)};
      if(fingerprint!==confirmation)fail('Os dados mudaram. Gere uma nova prévia.',409);
      if(summary.totals.error || !summary.totals.new)fail('Confira a prévia antes de importar.',409);
      const now=Date.now();
      for(const r of records)if(r.kind==='new')
        run('INSERT INTO imported_visits(unit,provider,student,at,external_hash,imported_by,imported_at) VALUES(?,?,?,?,?,?,?)',
          unit,r.provider,r.student,r.at,r.key,actor,now);
      return {added:summary.totals.new};
    });
  }
  return {list,importFile};
}

function parseCSV(csv){
  if(typeof csv!=='string'||!csv.trim()||Buffer.byteLength(csv)>512*1024||/[\0\uFFFD]/.test(csv))fail('Use um CSV em UTF-8 de até 512 KB.');
  const lines=csv.replace(/^\uFEFF/,'').split(/\r\n?|\n/);
  const delimiter=lines[0].includes(';')?';':',';
  function fields(line,index){
    const result=[];
    let part='',quoted=false,closed=false;
    for(let i=0;i<line.length;i++){
      const c=line[i];
      if(quoted){
        if(c!=='"')part+=c;
        else if(line[i+1]==='"'){part+='"';i++;}
        else{quoted=false;closed=true;}
      }else if(c===delimiter){result.push(part.trim());part='';closed=false;}
      else if(c==='"'&&!part&&!closed)quoted=true;
      else if(c==='"'||closed)fail('Aspas inválidas na linha '+index+'.');
      else part+=c;
    }
    if(quoted)fail('Aspas abertas na linha '+index+'.');
    return [...result,part.trim()];
  }
  const header=fields(lines[0],1).map(norm);
  if(!['unidade;operadora;id_aluno;data_hora;situacao;id_evento','unidade;operadora;id_aluno;data_hora;situacao'].includes(header.join(';')))
    fail('Cabeçalho inválido. Baixe o modelo do fithook e mantenha a ordem das colunas.');
  const rows=[];
  for(let i=1;i<lines.length;i++){
    if(!lines[i].trim())continue;
    if(rows.length>=3000)fail('Divida o arquivo em lotes de até 3.000 visitas.');
    const values=fields(lines[i],i+1);
    if(values.length!==header.length)fail('Quantidade de colunas incorreta na linha '+(i+1)+'.');
    rows.push({line:i+1,values});
  }
  if(!rows.length)fail('O arquivo não contém visitas.');
  return rows;
}

export function* exportHistory(rows){
  const cell=value=>{
    let text=String(value??'').replace(/[\r\n\t]/g,' ');
    if(/^\s*[=+@-]/.test(text))text="'"+text;
    return '"'+text.replaceAll('"','""')+'"';
  };
  yield '\uFEFFData;Hora;Aluno;Ficha;Operadora;Situação;Origem\r\n';
  for(const row of rows)yield [day.format(row.at),hour.format(row.at),row.name||'Sem vínculo',row.student,
    row.provider,statuses[row.status],sources[row.source]].map(cell).join(';')+'\r\n';
}
