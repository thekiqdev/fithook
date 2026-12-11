const brDay = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'});

export function migrateForecast(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS forecast_invoice_dates(
    payment TEXT PRIMARY KEY REFERENCES billing_invoices(payment), original_due TEXT, credit TEXT, paid_day TEXT);
    CREATE TABLE IF NOT EXISTS forecast_terms(
    order_id TEXT PRIMARY KEY REFERENCES billing_orders(id), next_due TEXT, end_day TEXT);`);
}

function isoDay(value) {
  if(typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
  const d=new Date(value+'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().startsWith(value)?value:null;
}
export function saveInvoiceDates(run,p) {
  run(`INSERT INTO forecast_invoice_dates VALUES(?,?,?,?) ON CONFLICT(payment) DO UPDATE SET
    original_due=COALESCE(excluded.original_due,forecast_invoice_dates.original_due),credit=excluded.credit,paid_day=excluded.paid_day`,
    p.id,isoDay(p.originalDueDate),isoDay(p.creditDate)||isoDay(p.estimatedCreditDate),isoDay(p.paymentDate)||isoDay(p.confirmedDate));
}
export function saveTermDates(run,order,sub) {
  if(isoDay(sub.nextDueDate))run('INSERT OR REPLACE INTO forecast_terms VALUES(?,?,?)',order,sub.nextDueDate,isoDay(sub.endDate));
}
function offsetMonth(month,delta) {
  const [y,m]=month.split('-').map(Number);
  return new Date(Date.UTC(y,m-1+delta,1)).toISOString().slice(0,7);
}
function monthEnd(month) {
  const [y,m]=month.split('-').map(Number);
  return new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);
}
const paid=new Set(['CONFIRMED','RECEIVED','RECEIVED_IN_CASH']);
const monthId=date=>Number(date.slice(0,4))*12+Number(date.slice(5,7));

export function forecast({query,reject},params,today=brDay.format(Date.now())) {
  const env=params.get('env')??'production',currentYear=Number(today.slice(0,4));
  const year=Number(params.get('year')??currentYear),window=params.get('window')??'year';
  if(!['production','sandbox'].includes(env) || !Number.isInteger(year) || year<2000 || year>currentYear+5 ||
      !['year','rolling'].includes(window))reject(400,'Confira o ano e o ambiente da projeção.');
  const first=window==='rolling'?today.slice(0,7):year+'-01',last=offsetMonth(first,11);
  const detail=params.get('month'),page=Number(params.get('page')??1);
  if((detail!==null && (!/^\d{4}-(0[1-9]|1[0-2])$/.test(detail) || detail<first || detail>last)) ||
    !Number.isSafeInteger(page) || page<1)reject(400,'Confira o mês selecionado.');
  const periods=query('SELECT month,through_day FROM finance_periods WHERE env=? AND checked IS NOT NULL AND month BETWEEN ? AND ?',env,first,last);
  const months=new Map();
  for(let n=0;n<12;n++) {
    const month=offsetMonth(first,n),cut=monthEnd(month)<today?monthEnd(month):today;
    const through=periods.find(p=>p.month===month)?.through_day;
    months.set(month,{month,actual:0,invoices:0,renewals:0,through:through||null,
      partial:month<=today.slice(0,7) && (!through || through<cut)});
  }
  const details=[];
  function add(day,kind,cents,account,plan,reference,basis) {
    const m=months.get(day.slice(0,7));
    if(!m)return;
    m[kind]+=cents;
    if(m.month===detail)details.push({day,kind,cents,account,plan,reference,basis});
  }
  const orders=query(`SELECT o.*,c.name AS account,t.next_due,t.end_day FROM billing_orders o
    JOIN customer_accounts c ON c.owner=o.owner LEFT JOIN forecast_terms t ON t.order_id=o.id WHERE o.environment=?`,env);
  const allInvoices=query(`SELECT i.*,d.original_due,d.credit,d.paid_day FROM billing_invoices i JOIN billing_orders o ON o.id=i.order_id
    LEFT JOIN forecast_invoice_dates d ON d.payment=i.payment WHERE o.environment=?`,env);
  const byOrder=Map.groupBy(allInvoices,i=>i.order_id);
  const gross=new Map();
  const byId=new Map(orders.map(o=>[o.id,o]));
  for(const e of query(`SELECT e.payment,e.id,e.day,e.cents,i.order_id FROM finance_entries e
    JOIN billing_invoices i ON i.payment=e.payment JOIN billing_orders o ON o.id=i.order_id AND o.environment=e.env
    WHERE e.env=? AND e.kind='gross' AND e.day<=?`,env,today)) {
    gross.set(e.payment,(gross.get(e.payment)||0)+e.cents);
    const o=byId.get(e.order_id);
    add(e.day,'actual',e.cents,o.account,o.name,e.payment,'Crédito no extrato');
  }
  const pendingMonths=query(`SELECT DISTINCT substr(e.day,1,7) AS month FROM finance_entries e
    LEFT JOIN billing_invoices i ON i.payment=e.payment LEFT JOIN billing_orders o ON o.id=i.order_id AND o.environment=e.env
    WHERE e.env=? AND e.day BETWEEN ? AND ? AND (o.id IS NULL OR e.kind IS NULL)`,env,first+'-01',today);
  for(const {month} of pendingMonths)if(months.has(month))months.get(month).partial=true;
  let overdue=0,undated=0,arr=0;
  for(const o of orders) {
    const invoices=byOrder.get(o.id)||[];
    const issued=new Set(invoices.map(i=>(i.original_due||i.due).slice(0,7)));
    const reference=invoices.filter(i=>i.credit && i.paid_day && paid.has(i.status) && i.credit>=i.paid_day)
      .sort((a,b)=>b.due.localeCompare(a.due))[0];
    const lag=o.method==='CREDIT_CARD' && reference?Date.parse(reference.credit)-Date.parse(reference.paid_day):0;
    const estimatedDay=due=>new Date(Date.parse(due)+lag).toISOString().slice(0,10);
    for(const i of invoices) {
      const remaining=Math.max(0,i.cents-(gross.get(i.payment)||0));
      if(!remaining)continue;
      if(i.status==='OVERDUE' || (i.status==='PENDING' && i.due<today)){overdue+=remaining;continue;}
      if(i.status!=='PENDING' && i.status!=='CONFIRMED')continue;
      const day=i.credit || (i.status==='PENDING'?estimatedDay(i.due):null);
      if(!day || day<today){undated+=remaining;continue;}
      add(day,'invoices',remaining,o.account,o.name,i.payment,i.credit?'Crédito previsto':lag?'Prazo observado no cartão':'Estimativa pelo vencimento');
    }
    if(!o.subscription || o.status!=='pending' || !['annual','monthly'].includes(o.cycle) ||
      (o.end_day && o.end_day<today) || !invoices.some(i=>paid.has(i.status) || (gross.get(i.payment)>0 && !['REFUNDED','DELETED'].includes(i.status))))continue;
    arr+=o.cents*(o.cycle==='annual'?1:12);
    const anchor=isoDay(o.next_due)||isoDay(o.due);
    if(!anchor)continue;
    const firstDue=new Date(Date.parse(first+'-01')-lag).toISOString().slice(0,7);
    for(let month=firstDue<today.slice(0,7)?today.slice(0,7):firstDue;month<=last;month=offsetMonth(month,1)) {
      const distance=monthId(month)-monthId(anchor);
      if(distance<0 || (o.cycle==='annual' && distance%12!==0) || issued.has(month))continue;
      const day=month+'-'+String(Math.min(Number(anchor.slice(8)),Number(monthEnd(month).slice(8)))).padStart(2,'0');
      if(day<today || (o.end_day && day>o.end_day))continue;
      add(estimatedDay(day),'renewals',o.cents,o.account,o.name,o.subscription,lag?'Renovação com prazo observado no cartão':'Renovação estimada pelo vencimento');
    }
  }
  details.sort((a,b)=>a.day.localeCompare(b.day)||a.reference.localeCompare(b.reference));
  const pages=Math.max(1,Math.ceil(details.length/25)),current=Math.min(page,pages);
  return {today,months:[...months.values()],overdue,undated,arr,mrr:Math.round(arr/12),
    page:current,pages,count:details.length,rows:details.slice((current-1)*25,current*25)};
}
