const saoPauloDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'});
const groups={
  all:'1=1',open:"bucket IN ('due','late')",due:"bucket='due'",late:"bucket='late'",
  clearing:"bucket='clearing'",received:"bucket='received'"
};
export function migrateInvoiceIndex(db){
  db.exec(`ALTER TABLE billing_orders ADD COLUMN environment TEXT NOT NULL DEFAULT 'sandbox'
    CHECK(environment IN ('sandbox','production'));
    CREATE INDEX billing_orders_environment_owner ON billing_orders(environment,owner);
    CREATE INDEX billing_invoices_order_due ON billing_invoices(order_id,due,payment);`);
}

export function listInvoices({one,query,reject},owner,params){
  const env=params.get('env')??'production',group=params.get('group')??(owner===null?'open':'all');
  const method=params.get('method')??'',search=(params.get('q')??'').trim();
  const page=Number(params.get('page')??1),size=20;
  if(!['sandbox','production'].includes(env) || !Object.hasOwn(groups,group) || !['','PIX','CREDIT_CARD'].includes(method)
    || search.length>100 || !Number.isSafeInteger(page) || page<1)reject(400,'Confira os filtros de faturas.');
  const day=saoPauloDay.format(Date.now()),rules=['o.environment=?'],args=[day,env];
  const from=params.get('from')||'',to=params.get('to')||'';
  for(const d of [from,to].filter(Boolean)){
    const parsed=new Date(d+'T00:00:00Z');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0,10)!==d)reject(400,'Confira as datas de vencimento.');
  }
  if(from && to && from>to)reject(400,'O início do período deve vir antes do fim.');
  if(from){rules.push('i.due>=?');args.push(from);}
  if(to){rules.push('i.due<=?');args.push(to);}
  if(owner!==null){rules.push('o.owner=?');args.push(owner);}
  if(method){rules.push('o.method=?');args.push(method);}
  if(search){
    const columns=['i.payment','o.name',...(owner===null?['c.name','a.email']:[])];
    rules.push('('+columns.map(col=>"instr(lower("+col+"),lower(?))>0").join(' OR ')+')');
    args.push(...columns.map(()=>search));
  }
  const source=`WITH invoices AS (
    SELECT i.payment,i.due,i.cents,i.status,i.checked_at,o.name AS plan,o.cycle,o.method,
      ${owner===null?'o.owner,c.name AS account,':''}
      CASE WHEN i.status='OVERDUE' OR (i.status='PENDING' AND i.due<?) THEN 'late'
        WHEN i.status='PENDING' THEN 'due' WHEN i.status='CONFIRMED' THEN 'clearing'
        WHEN i.status IN ('RECEIVED','RECEIVED_IN_CASH') THEN 'received' ELSE 'other' END AS bucket
    FROM billing_invoices i JOIN billing_orders o ON o.id=i.order_id
    JOIN customer_accounts c ON c.owner=o.owner JOIN accounts a ON a.id=c.owner
    WHERE ${rules.join(' AND ')}) `;
  const filtered=' FROM invoices WHERE '+groups[group];
  const totals=one(source+`SELECT COUNT(*) AS count,COALESCE(SUM(CASE WHEN bucket IN ('late','due') THEN cents ELSE 0 END),0) AS openCents`+filtered,...args);
  const pages=Math.max(1,Math.ceil(totals.count/size)),current=Math.min(page,pages);
  const ordering=group==='open'?"CASE WHEN bucket='late' THEN 0 ELSE 1 END,due ASC":['late','due'].includes(group)?'due ASC':'due DESC';
  const rows=query(source+'SELECT *'+filtered+' ORDER BY '+ordering+',payment LIMIT ? OFFSET ?',...args,size,(current-1)*size);
  return {rows,...totals,env,day,page:current,pages};
}
