const labels={expected:'Previsto',net:'Informado',received:'Recebido',outstanding:'A receber',differences:'Divergências',
  projection:'Projeção mensal',average:'Média por visita',atCap:'Alunos no teto',month:'Composição mensal'};
const sources={production:'Última visita em produção ou estorno',imports:'Importação ou conferência',terms:'Contrato ou ajuste',statement:'Demonstrativo',bank:'Depósito ou estorno',closing:'Fechamento ou reabertura'};
const descriptions={
  expected:'Líquido previsto com base nos contratos e nas visitas elegíveis. Períodos fechados mantêm os valores do fechamento.',
  net:'Valor líquido dos demonstrativos vigentes. Um relatório só com o bruto não entra na soma.',
  received:'Depósitos registrados para as competências selecionadas, independentemente da data do crédito. Estornos ficam fora.',
  outstanding:'Soma dos saldos positivos por operadora e competência. Excedentes aparecem separados. Sem líquido informado, o saldo fica em aberto.',
  differences:'Cada mês com divergência conta uma vez por operadora. Diferenças de valor, quantidade ou cadastro continuam visíveis após o depósito.',
  average:'Total líquido previsto nas competências com visitas remuneráveis dividido pela quantidade dessas visitas. Inclui deduções e ajustes.',
  projection:'Estimativa para o fim do mês atual pela frequência de cada aluno nos dias corridos, com teto e descontos. Sem projeção para meses fechados.',
  atCap:'Contagem do mês final por operadora. Um aluno pode aparecer nas duas. Sem teto contratual ou sem histórico suficiente, a contagem fica indisponível.',
  month:'Valores atribuídos às visitas do mês. Abra a conciliação para verificar os registros e o caixa.'
};
const stamp=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'});
const months=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
const series=['expected','net','received'];
const last=a=>a[a.length-1];
const compact=new Intl.NumberFormat('pt-BR',{notation:'compact',maximumFractionDigits:1});
const rangeLabel=(a,b)=>a===b?a:a+' a '+b;
const pct=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';
const num=n=>n==null?'—':String(n);

export function showIndicators(panel,{api,unit,month,view,esc,money,shortDate,modal,dialog,submit,notice}){
  const filters=view.filters;
  const price=n=>n==null?'—':money(n);
  const marker=k=>`<i class="pi-dot pi-${k}" aria-hidden="true"></i>`;
  let data,ticket=0,example=false;
  panel.innerHTML=`<div class="pi-controls">
    <div role="group" aria-label="Período">${['1','3','6','12'].map(n=>`<button type="button" data-span="${n}">${n} ${n==='1'?'mês':'meses'}</button>`).join('')}</div>
    <label>Operadora<select aria-label="Operadora"><option value="all">Todas</option><option>TotalPass</option><option>Wellhub</option></select></label>
  </div><div class="pi-content"></div>`;
  const content=panel.querySelector('.pi-content'),select=panel.querySelector('select');
  select.value=filters.provider;
  select.onchange=()=>{filters.provider=select.value;load();};
  const card=(key,value,hint)=>`<button class="pi-card pi-card-${key}" type="button" data-metric="${key}">
    <span>${labels[key]}<span aria-hidden="true">↗</span></span><strong>${value}</strong><small>${hint}</small></button>`;

  function kpis(){
    const t=data.totals,c=t.coverage;
    const coverage=n=>n===c.total?'Cobertura completa':n+' de '+c.total+' apurações completas';
    const gaps=[t.below?money(t.below)+' a menos':'',t.above?money(t.above)+' a mais':''].filter(Boolean).join(' · ');
    return `<div class="pi-grid">
      ${card('expected',price(t.expected),t.expected==null?'Sem previsão':coverage(c.expected))}
      ${card('net',price(t.net),t.net==null?'Aguardando líquido':coverage(c.net))}
      ${card('received',price(t.received),'Por competência')}
      ${card('outstanding',price(t.outstanding),t.surplus?'Excedente de '+money(t.surplus):t.outstanding==null?'Aguardando líquido':c.net<c.total?'Saldo parcial':'Saldo positivo')}
      ${card('differences',c.compared||t.differences?num(t.differences):'—',gaps||(c.compared?coverage(c.compared):'Sem comparação completa'))}
    </div>`;
  }
  function graph(){
    const values=data.months.flatMap(x=>[x.expected,x.net,x.received,x.projection]).filter(x=>x!=null);
    const min=Math.min(0,...values),max=Math.max(0,...values),span=max-min;
    const step=span?10**Math.floor(Math.log10(span/4)):1;
    const interval=Math.max(1,Math.ceil(span/4/step)*step);
    const lo=Math.floor(min/interval)*interval,hi=Math.max(lo+interval,Math.ceil(max/interval)*interval);
    const scale=n=>100*(n-lo)/(hi-lo);
    const projected=data.totals.projection!=null;
    const units=Array.from({length:(hi-lo)/interval+1},(_,i)=>lo+i*interval);
    return `<section class="pi-box pi-chart"><h3>Evolução mensal</h3>
      <div class="pi-legend">${[...series,...(projected?['projection']:[])].map(k=>`<span>${marker(k)}${labels[k]}</span>`).join('')}</div>
      <div class="pi-scroll"><div class="pi-plot" style="--columns:${data.months.length}">
        ${units.map(n=>`<div aria-hidden="true" class="pi-gridline${n===0?' zero':''}" style="bottom:${scale(n)}%"><span>${Math.abs(n)<100?money(n):'R$ '+compact.format(n/100)}</span></div>`).join('')}
        ${data.months.map(x=>{
          const fields=[...series,...(x.projection==null?[]:['projection'])];
          const hint=shortDate(x.month)+' · '+fields.map(k=>labels[k]+' '+price(x[k])).join(' · ');
          return `<button type="button" data-month="${x.month}" title="${hint}" aria-label="${hint}">
            ${fields.map(k=>x[k]==null?'':`<span class="pi-bar pi-${k}" style="bottom:${scale(Math.min(x[k],0))}%;height:${100*Math.abs(x[k])/(hi-lo)}%;min-height:${x[k]?2:0}px"></span>`).join('')}
            <span class="pi-tick">${months[Number(x.month.slice(5))-1]}${x.month.slice(0,4)!==data.end.slice(0,4)?'/'+x.month.slice(2,4):''}</span>
          </button>`;
        }).join('')}
      </div></div>
      <small>Selecione um mês para conferir os valores. ${data.totals.coverage.compared<data.rows.length?'Há meses com dados incompletos.':''}</small>
    </section>`;
  }
  function shares(){
    const t=data.totals;
    const key=t.received?'received':t.net!=null?'net':'expected';
    const total=t[key],positive=total>0&&data.groups.every(x=>x[key]==null||x[key]>=0);
    const arcs=[];
    let offset=0;
    const rows=data.groups.map(g=>{
      const share=positive&&g[key]!=null?100*g[key]/total:null;
      const color=g.provider==='TotalPass'?'tp':'wh';
      if(share>0){
        arcs.push(`<circle class="pi-${color}" cx="60" cy="60" r="51" pathLength="100" stroke-dasharray="${share} ${100-share}" stroke-dashoffset="-${offset}"/>`);
        offset+=share;
      }
      return `<button type="button" data-group="${g.provider}" class="pi-share">
        <span>${marker(color)}${g.provider} <small>${share==null?'—':pct(share)}</small></span><b>${price(g[key])}</b></button>`;
    }).join('');
    return `<section class="pi-box pi-shares"><h3>Por operadora</h3>
      <div class="pi-ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="51"/>${arcs.join('')}</svg>
        <div><small>${labels[key]}</small><strong>${price(total)}</strong></div>
      </div>${rows}</section>`;
  }
  function updated(){
    const paused=data.groups.filter(g=>g.imports.paused).map(g=>g.provider);
    return `<details class="pi-box pi-updates"><summary>Fontes e importações${paused.length?' · Pausa ativa em '+paused.join(' e '):''}</summary>
      <div>${data.groups.map(group=>`<div><h4>${group.provider}</h4><dl class="operator-stats">
        ${Object.entries(sources).map(([key,title])=>`<div><dt>${title}</dt><dd>${group.updates[key]?stamp.format(group.updates[key]):'—'}</dd></div>`).join('')}
      </dl>
        <button class="btn small" type="button" data-imports="${group.provider}">${group.imports.paused?'Retomar':'Pausar'} importações</button>
        ${group.imports.created?`<small>Alterado em ${stamp.format(group.imports.created)}</small>`:''}
      </div>`).join('')}</div><small>Registros do período em horário de São Paulo. As visitas usam a data do evento. Os demais horários indicam o registro local.</small>
    </details>`;
  }
  function changeImports(provider){
    const {revision,paused}=data.groups.find(g=>g.provider===provider).imports;
    const action=paused?'Retomar':'Pausar';
    modal(action+' importações · '+provider,`<form class="payout-form">
      <p>${esc(unit.name)}</p>
      <p class="sub">A alteração vale para todos os meses desta unidade e afeta o CSV de visitas${provider==='Wellhub'?' e a planilha de pagamentos do Wellhub':''}. Check-ins ao vivo, lançamentos manuais e consultas continuam disponíveis.</p>
      <p class="error" role="alert"></p><button class="btn primary" type="submit">${action} importações</button></form>`);
    const form=dialog.querySelector('form');
    form.onsubmit=submit(async()=>{
      if(!panel.isConnected)throw Error('Reabra a unidade para continuar.');
      const state=await api('repasses/indicadores',{revision,provider,paused:!paused});
      if(form.isConnected)dialog.close();
      if(!panel.isConnected)return;
      data.groups.find(g=>g.provider===provider).imports=state;
      const details=content.querySelector('.pi-updates');
      details.outerHTML=updated();
      content.querySelector('.pi-updates').open=true;
      notice('Importações da '+provider+(state.paused?' pausadas.':' retomadas.'));
    });
  }

  function render(){
    const t=data.totals,end=last(data.months),monthLabel=shortDate(data.end);
    const changed=data.rows.filter(x=>x.changed).length;
    const empty=!data.rows.some(x=>x.expected!=null||x.net!=null||x.received);
    const partial=t.coverage.compared<t.coverage.total;
    const hint=changed?'Há alterações após o fechamento. Os indicadores preservam os valores fechados.':
      'Os totais usam apenas os valores disponíveis. O traço indica que faltam dados.';
    const project=data.months.find(x=>x.month===data.current);
    const hasTerms=data.groups.some(x=>x.updates.terms);
    content.innerHTML=`${data.example?'<div class="pi-sample"><strong>Exemplo com dados fictícios</strong><button class="btn small" data-example="off">Voltar aos meus dados</button></div>':''}
      <p class="pi-range">${rangeLabel(shortDate(data.start),monthLabel)} · ${data.example?'Unidade fictícia':esc(unit.name)}</p>
      ${kpis()}
      ${empty?`<section class="pi-box pi-empty">
        <h3>Sem valores líquidos no período</h3>
        <p>${hasTerms?'Confira os check-ins elegíveis no resumo ou registre os totais do portal.':'Cadastre os contratos para calcular a previsão. Você também pode registrar os valores dos portais.'}</p>
        <div class="actions"><button class="btn small primary" data-payout="${hasTerms?'summary':'contracts'}">${hasTerms?'Ver resumo':'Cadastrar contrato'}</button>
          <button class="btn small" data-payout="statements">Ver demonstrativos</button>
          ${data.exampleAvailable?'<button class="btn small" data-example="on">Ver exemplo</button>':''}</div></section>`:
        `${changed||partial?`<button type="button" class="pi-hint" data-metric="month">${hint} <b>Conferir →</b></button>`:''}
        <div class="pi-visuals">${graph()}${shares()}</div>`}
      <div class="pi-supplement">
        ${card('projection',price(t.projection),project?shortDate(project.month)+(project.projection==null?' · Sem estimativa':project.coverage.expected!==project.coverage.total?' · Parcial':' · Fim do mês'):'Mês atual fora do período')}
        ${card('average',price(t.average),t.paid?t.paid+' visitas remuneráveis':'Sem visitas remuneráveis')}
        ${card('atCap',num(end.atCap),monthLabel+' · Por operadora')}
      </div>${data.example?'':updated()}`;
    const scroll=content.querySelector('.pi-scroll');
    if(scroll)scroll.scrollLeft=scroll.scrollWidth;
  }
  function inspect({metric='month',month:selected,group}){
    const end=selected??(metric==='atCap'?data.end:metric==='projection'?data.current:null);
    const rows=data.rows.filter(x=>(!group||x.provider===group)&&(!end||x.month===end)).reverse();
    const scope=rows.length?rangeLabel(shortDate(last(rows).month),shortDate(rows[0].month)):'Mês atual fora do período';
    if(metric==='differences')rows.sort((a,b)=>Number(b.status==='Com divergência')-Number(a.status==='Com divergência'));
    function value(x){
      if(metric==='average')return x.paid?price(x.expected)+' ÷ '+x.paid:'—';
      if(metric==='atCap')return num(x.atCap)+' · Teto '+(x.cap??'—');
      if(metric==='outstanding')return x.balance<0?'Excedente '+price(-x.balance):price(x.balance);
      if(metric==='differences')return x.status+' · '+price(x.delta);
      if(metric==='month')return x.status;
      return price(x[metric]);
    }
    modal(group||labels[metric],`<div class="pi-detail"><p class="sub">${scope} · ${data.example?'Exemplo com dados fictícios':esc(unit.name)}</p>
      <p>${descriptions[metric]}</p>
      ${metric==='differences'?`<p>${price(data.totals.below)} a menos · ${price(data.totals.above)} a mais</p>`:''}
      ${rows.map(x=>`<section>
        <b>${shortDate(x.month)} · ${x.provider}${x.closed?' · Fechado':''}</b>
        <strong>${value(x)}</strong>
        <small>Previsto ${price(x.expected)} · Informado ${price(x.net)} · Recebido ${price(x.received)}</small>
        <small>Saldo ${price(x.balance)} · ${x.bank}${x.projection==null?'':' · Projeção '+price(x.projection)}</small>
        ${x.changed?'<small class="bank-alert">Alterações após fechamento</small>':''}
        ${x.issues.length?`<small>${esc(x.issues.join(' '))}</small>`:''}
        ${x.notes.length?`<small>${esc(x.notes.join(' '))}</small>`:''}
        ${data.example?'':`<button type="button" class="bank-link" data-drill="${x.month}">Abrir ${['expected','average','atCap','projection'].includes(metric)?'resumo':'conciliação'} →</button>`}</section>`).join('')}</div>`);
    dialog.querySelector('.pi-detail').onclick=e=>{
      const b=e.target.closest('[data-drill]');
      if(!b||!panel.isConnected)return;
      dialog.close();view.openMonth(b.dataset.drill,['expected','average','atCap','projection'].includes(metric)?'summary':'reconciliation');
    };
  }
  async function load(){
    const request=++ticket;
    for(const btn of panel.querySelectorAll('[data-span]'))btn.setAttribute('aria-pressed',btn.dataset.span===filters.span);
    content.innerHTML='<p class="empty">Calculando indicadores…</p>';
    try{
      const result=await api('repasses/indicadores',null,{month,...filters,...(example?{example:1}:{})});
      if(request!==ticket||!panel.isConnected)return;
      data=result;render();
    }catch(error){
      if(panel.isConnected&&request===ticket)content.innerHTML=`<p class="empty" role="alert">${esc(error.message)} <button class="btn small" data-retry>Tentar novamente</button></p>`;
    }
  }
  panel.onclick=e=>{
    const btn=e.target.closest('button');
    if(!btn)return;
    if(btn.dataset.example){example=btn.dataset.example==='on';load();}
    else if(btn.dataset.imports)changeImports(btn.dataset.imports);
    else if(btn.dataset.span){filters.span=btn.dataset.span;load();}
    else if(btn.hasAttribute('data-retry'))load();
    else if(btn.dataset.metric||btn.dataset.month||btn.dataset.group)inspect(btn.dataset);
  };
  load();
}
