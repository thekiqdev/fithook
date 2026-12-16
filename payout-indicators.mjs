const operators=['TotalPass','Wellhub'];
const calendar=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'});
const sum=(rows,key)=>rows.reduce((n,x)=>n+x[key],0);
function known(rows,key){
  const values=rows.filter(x=>x[key]!=null);
  return values.length?sum(values,key):null;
}
function summarize(rows){
  const comparable=rows.filter(x=>x.balance!=null);
  const eligible=rows.filter(x=>x.expected!=null&&x.paid>0);
  const paid=sum(eligible,'paid');
  const forecast=sum(eligible,'expected');
  return {
    expected:known(rows,'expected'),net:known(rows,'net'),received:sum(rows,'received'),
    outstanding:comparable.length?sum(comparable.filter(x=>x.balance>0),'balance'):null,
    surplus:-sum(comparable.filter(x=>x.balance<0),'balance')||0,
    differences:rows.filter(x=>x.status==='Com divergência').length,
    below:-sum(rows.filter(x=>x.delta<0),'delta')||0,above:sum(rows.filter(x=>x.delta>0),'delta'),
    average:paid?Math.sign(forecast)*Math.round(Math.abs(forecast)/paid):null,
    paid,atCap:known(rows,'atCap'),projection:known(rows,'projection'),
    coverage:{
      expected:rows.filter(x=>x.expected!=null&&!x.partial&&!x.changed).length,
      net:rows.filter(x=>x.net!=null).length,
      compared:rows.filter(x=>x.delta!=null&&!x.partial&&!x.changed).length,
      total:rows.length
    }
  };
}

export function payoutIndicators(reconciliation,unit,params,now=Date.now()){
  const end=params.get('month'),span=params.get('span')??'6',provider=params.get('provider')??'all';
  if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(end)||!['1','3','6','12'].includes(span)||!['all',...operators].includes(provider))
    throw Object.assign(Error('Confira o mês, o período e a operadora.'),{status:400});
  const [year,m]=end.split('-').map(Number);
  const current=calendar.format(now).slice(0,7);
  const months=[],rows=[];
  for(let step=Number(span)-1;step>=0;step--){
    const month=new Date(Date.UTC(year,m-1-step,1)).toISOString().slice(0,7);
    if(month<'2000-01')continue;
    const report=reconciliation.report(unit,month,{now,provider:provider==='all'?null:provider});
    months.push({month,...summarize(report.rows)});
    rows.push(...report.rows);
  }
  const groups=operators.filter(key=>provider==='all'||provider===key).map(key=>{
    const group=rows.filter(x=>x.provider===key);
    const updates={};
    for(const source of Object.keys(group[0].updates))
      updates[source]=group.reduce((t,x)=>Math.max(t,x.updates[source]??0),0)||null;
    return {provider:key,...summarize(group),updates};
  });
  return {start:months[0].month,end,current,months,groups,rows,totals:summarize(rows)};
}

// Local walkthrough only. No database handles, bank references or personal data.
export function exampleIndicators(params,now=Date.now()){
  const sample={report(_unit,month,{provider}){
    const rows=operators.filter(key=>!provider||provider===key).map(key=>{
      const tp=key==='TotalPass',m=Number(month.slice(-2)),last=month===params.get('month');
      const paid=(tp?78:56)+((m*17+(tp?4:12))%39);
      const expected=paid*(tp?1450:1500);
      const delta=last?(tp?-4200:1800):0,net=expected+delta;
      const received=last&&tp?Math.round(net*0.65):net;
      return {provider:key,month,expected,net,received,balance:net-received,delta,
        status:delta?'Com divergência':'Conciliado',bank:net===received?'Recebido':'Parcial',
        paid,atCap:tp?4:3,partial:false,closed:!last,changed:false,
        projection:month===calendar.format(now).slice(0,7)?Math.round(expected*1.35):null,
        issues:[],notes:[],updates:{}};
    });
    return {rows};
  }};
  return {...payoutIndicators(sample,null,params,now),example:true};
}
