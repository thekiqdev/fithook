import { randomUUID } from 'node:crypto';

const localDay = new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Sao_Paulo'});
const kinds = new Map([
  ['PAYMENT_RECEIVED','gross'],
  ...['PAYMENT_FEE','PAYMENT_FEE_REVERSAL','REFUND_REQUEST_FEE','REFUND_REQUEST_FEE_REVERSAL',
    'PAYMENT_MESSAGING_NOTIFICATION_FEE','PAYMENT_SMS_NOTIFICATION_FEE','RECEIVABLE_ANTICIPATION_FEE'].map(type=>[type,'fees']),
  ...['PAYMENT_REVERSAL','PAYMENT_REFUND_CANCELLED','REFUND_REQUEST_CANCELLED','CHARGEBACK','CHARGEBACK_REVERSAL'].map(type=>[type,'adjustments'])
]);

export function migrateLedger(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS finance_periods(
    env TEXT NOT NULL, month TEXT NOT NULL, checked INTEGER, through_day TEXT,
    batch TEXT, cutoff TEXT, next_offset INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(env,month));
  CREATE TABLE IF NOT EXISTS finance_stage(
    batch TEXT NOT NULL,id TEXT NOT NULL,day TEXT NOT NULL,payment TEXT,type TEXT NOT NULL,
    kind TEXT,cents INTEGER NOT NULL,PRIMARY KEY(batch,id));
  CREATE TABLE IF NOT EXISTS finance_entries(
    env TEXT NOT NULL,id TEXT NOT NULL,day TEXT NOT NULL,payment TEXT,type TEXT NOT NULL,
    kind TEXT,cents INTEGER NOT NULL,PRIMARY KEY(env,id));
  CREATE INDEX IF NOT EXISTS finance_entries_by_day ON finance_entries(env,day);`);
}

const classified = `SELECT e.id,e.day,e.payment,e.type,e.cents,c.name AS account,
  CASE WHEN o.id IS NULL OR e.kind IS NULL THEN 'review' ELSE e.kind END AS category
  FROM finance_entries e LEFT JOIN billing_invoices i ON i.payment=e.payment
  LEFT JOIN billing_orders o ON o.id=i.order_id AND o.environment=e.env
  LEFT JOIN customer_accounts c ON c.owner=o.owner WHERE e.env=? AND e.day BETWEEN ? AND ?`;
const sums = `COALESCE(SUM(CASE WHEN category='gross' THEN cents END),0) AS gross,
  COALESCE(SUM(CASE WHEN category='fees' THEN cents END),0) AS fees,
  COALESCE(SUM(CASE WHEN category='adjustments' THEN cents END),0) AS adjustments,
  COALESCE(SUM(CASE WHEN category!='review' THEN cents END),0) AS net,
  COUNT(CASE WHEN category='review' THEN 1 END) AS pending,COUNT(*) AS count`;

export function setupLedger({one,run,query,transaction,reject}, fetchPage) {
  const active = new Set();
  function period(env,month) {
    const today=localDay.format(Date.now());
    if(!['sandbox','production'].includes(env) || typeof month!=='string' ||
      !/^20\d{2}-(0[1-9]|1[0-2])$/.test(month) || month>today.slice(0,7))reject(400,'Escolha um ambiente e um mês até o atual.');
    const [year,number]=month.split('-').map(Number);
    const end=new Date(Date.UTC(year,number,0)).toISOString().slice(0,10);
    return {first:month+'-01',end,cutoff:end<today?end:today};
  }
  async function sync(env,month) {
    const {first,cutoff}=period(env,month),key=env+'/'+month;
    if(active.has(key))reject(409,'A consulta deste mês já está em andamento.');
    active.add(key);
    try {
      run(`INSERT INTO finance_periods(env,month,batch,cutoff) VALUES(?,?,?,?)
        ON CONFLICT(env,month) DO UPDATE SET batch=excluded.batch,cutoff=excluded.cutoff
        WHERE finance_periods.batch IS NULL OR finance_periods.next_offset=0`,env,month,randomUUID(),cutoff);
      const cursor=one('SELECT batch,cutoff,next_offset FROM finance_periods WHERE env=? AND month=?',env,month);
      const page=await fetchPage(env,first,cursor.cutoff,cursor.next_offset);
      if(!Array.isArray(page?.data) || typeof page.hasMore!=='boolean' || page.data.length>100 || (page.hasMore && !page.data.length))
        reject(502,'Página de extrato incompleta. Tente sincronizar novamente.');
      transaction(()=>{
        const latest=one('SELECT batch,next_offset FROM finance_periods WHERE env=? AND month=?',env,month);
        if(latest.batch!==cursor.batch || latest.next_offset!==cursor.next_offset)reject(409,'O extrato já foi atualizado. Reabra o fechamento.');
        for(const entry of page.data) {
          const {id,date:day,type,value,paymentId}=entry??{};
          if(typeof id!=='string' || !id || typeof type!=='string' || !type || typeof day!=='string' ||
            !/^\d{4}-\d{2}-\d{2}$/.test(day) || day<first || day>cursor.cutoff ||
            typeof value!=='number' || !Number.isSafeInteger(Math.round(value*100)))reject(502,'O extrato contém um lançamento inválido.');
          const kind=kinds.get(type)??null;
          if(!paymentId && !kind)continue;
          run(`INSERT OR REPLACE INTO finance_stage(batch,id,day,payment,type,kind,cents)
            VALUES(?,?,?,?,?,?,?)`,cursor.batch,id,day,paymentId||null,type,kind,Math.round(value*100));
        }
        if(page.hasMore) {
          run('UPDATE finance_periods SET next_offset=next_offset+? WHERE env=? AND month=?',page.data.length,env,month);
        } else {
          run('DELETE FROM finance_entries WHERE env=? AND day BETWEEN ? AND ?',env,first,cursor.cutoff);
          run(`INSERT OR REPLACE INTO finance_entries(env,id,day,payment,type,kind,cents)
            SELECT ?,id,day,payment,type,kind,cents FROM finance_stage WHERE batch=?`,env,cursor.batch);
          run('DELETE FROM finance_stage WHERE batch=?',cursor.batch);
          run(`UPDATE finance_periods SET checked=?,through_day=cutoff,batch=NULL,cutoff=NULL,next_offset=0
            WHERE env=? AND month=?`,Date.now(),env,month);
        }
      });
      return {more:page.hasMore,offset:cursor.next_offset+page.data.length};
    } finally {active.delete(key);}
  }
  function report(env,month,page=1,category='all') {
    const {first,end}=period(env,month);
    if(!Number.isSafeInteger(page) || page<1 || !['all','gross','fees','adjustments','review'].includes(category))reject(400,'Confira os filtros dos lançamentos.');
    const since=new Date(first+'T00:00:00Z');
    since.setUTCMonth(since.getUTCMonth()-11);
    const start=since.toISOString().slice(0,10);
    const amounts=query(`WITH items AS (${classified}) SELECT substr(day,1,7) AS month,${sums}
      FROM items GROUP BY substr(day,1,7)`,env,start,end);
    const periods=query('SELECT month,through_day,checked,next_offset FROM finance_periods WHERE env=? AND month BETWEEN ? AND ?',env,start.slice(0,7),month);
    const history=[];
    for(let n=0;n<12;n++) {
      const m=since.toISOString().slice(0,7),coverage=periods.find(p=>p.month===m);
      const totals=amounts.find(a=>a.month===m)??{gross:0,fees:0,adjustments:0,net:0,pending:0,count:0};
      history.push({month:m,...coverage,totals:coverage?.checked?totals:null});
      since.setUTCMonth(since.getUTCMonth()+1);
    }
    const filter=category==='all'?'':' WHERE category=?',args=[env,first,end];
    if(filter)args.push(category);
    const source='WITH items AS ('+classified+') ';
    const {count}=one(source+'SELECT COUNT(*) AS count FROM items'+filter,...args);
    const pages=Math.max(1,Math.ceil(count/25)),current=Math.min(page,pages);
    const entries=query(source+'SELECT * FROM items'+filter+' ORDER BY day DESC,id LIMIT 25 OFFSET ?',...args,(current-1)*25);
    return {history,period:history.at(-1),entries,page:current,pages,count};
  }
  return {sync,report};
}
