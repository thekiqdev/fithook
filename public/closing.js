const categoryNames={gross:'Recebimentos',fees:'Tarifas',adjustments:'Estornos e ajustes',review:'A conferir'};
const monthName=month=>new Intl.DateTimeFormat('pt-BR',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(month+'-01T00:00:00Z'));
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'});

export function showClosing(target,{api,esc,money,shortDate}) {
  const current=today.format(Date.now()).slice(0,7);
  target.innerHTML=`<section class="panel invoice-panel"><form class="invoice-filters" aria-label="Período de fechamento">
    <label>Ambiente<select name="env"><option value="production">Produção</option><option value="sandbox">Teste</option></select></label>
    <label>Mês do extrato<input type="month" name="month" required min="2000-01" max="${current}" value="${current}"></label>
    <button type="button" class="btn small" data-sync>Sincronizar extrato</button></form>
    <p class="closing-feedback" role="status"></p><div class="closing-results" aria-live="polite"></div></section>`;
  const form=target.querySelector('form'),results=target.querySelector('.closing-results'),feedback=target.querySelector('[role=status]');
  const sync=form.querySelector('[data-sync]');
  let serial=0,category='all';
  const valid=ticket=>ticket===serial && target.isConnected;
  function historyChart(history) {
    if(!history.some(h=>h.totals))return '';
    const max=Math.max(1,...history.flatMap(h=>[Math.abs(h.totals?.gross||0),Math.abs(h.totals?.net||0)]));
    return `<details class="closing-history" open><summary>Evolução dos últimos 12 meses</summary><table><thead><tr><th>Mês</th><th>Bruto</th><th>Líquido</th></tr></thead><tbody>${history.map(h=>{
      const cell=key=>`<td>${h.totals?`<span>${money(h.totals[key])}</span><i aria-hidden="true" class="cash-bar ${key} ${h.totals[key]<0?'negative':''}" style="width:${Math.abs(h.totals[key])/max*100}%"></i>`:'—'}</td>`;
      return `<tr><th scope="row"><button class="closing-link" data-month="${h.month}">${monthName(h.month)}</button>${h.totals?.pending?'<small>Parcial</small>':''}</th>${cell('gross')}${cell('net')}</tr>`;
    }).join('')}</tbody></table><small>Traço indica mês sem extrato consultado. Valores em reais.</small></details>`;
  }
  async function load(page=1) {
    const ticket=++serial;
    const params={month:form.elements.month.value,env:form.elements.env.value,category,page};
    if(!form.reportValidity()){results.replaceChildren();return;}
    results.innerHTML='<p class="empty">Consultando fechamento…</p>';
    try {
      const data=await api('admin/closing',null,params);
      if(!valid(ticket))return;
      const p=data.period,t=p.totals;
      const summary=t?`<div class="closing-kpis">${[['gross','Recebido bruto'],['fees','Tarifas'],['adjustments','Estornos e ajustes'],['net','Recebido líquido']].map(([key,label])=>
        `<button data-category="${key==='net'?'all':key}"><span>${label}</span><strong>${money(t[key])}</strong></button>`).join('')}</div>
        <p class="closing-note">Extrato até ${shortDate(p.through_day)} · Consultado em ${esc(new Date(p.checked).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}))} (Brasília).</p>
        ${t.pending?`<p class="closing-note">Saldo parcial. <button class="closing-link" data-category="review">Conferir ${t.pending} lançamento(s)</button> fora do total.</p>`:''}`:
        '<p class="empty">Aguardando conciliação. Sincronize o extrato para consultar os valores deste mês.</p>';
      const details=t?`<div class="invoice-totals"><h2>Lançamentos</h2><label>Mostrar <select data-filter aria-label="Tipo de lançamento">${Object.entries({all:'Todos',...categoryNames}).map(([k,v])=>`<option value="${k}" ${k===category?'selected':''}>${v}</option>`).join('')}</select></label></div>
        ${data.count?`<div class="table-wrap"><table class="invoice-table"><thead><tr><th>Data</th><th>Conta / cobrança</th><th>Lançamento</th><th>Valor</th></tr></thead><tbody>${data.entries.map(r=>
          `<tr><td data-label="Data">${shortDate(r.day)}</td><td data-label="Conta">${esc(r.account||'Sem vínculo')}<small>${esc(r.payment||'')}</small></td><td data-label="Lançamento">${categoryNames[r.category]}<small>${esc(r.type)} · ${esc(r.id)}</small></td><td data-label="Valor">${money(r.cents)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">Nenhum lançamento para este filtro.</p>'}
        ${data.pages>1?`<div class="invoice-pagination"><button class="btn small" data-page="${data.page-1}" ${data.page===1?'disabled':''}>Anterior</button><span>${data.page} de ${data.pages}</span><button class="btn small" data-page="${data.page+1}" ${data.page===data.pages?'disabled':''}>Próxima</button></div>`:''}`:'';
      results.innerHTML=summary+historyChart(data.history)+details;
      for(const el of results.querySelectorAll('[data-category]'))el.onclick=()=>{category=el.dataset.category;load().then(()=>target.querySelector('[data-filter]')?.focus());};
      for(const el of results.querySelectorAll('[data-month]'))el.onclick=()=>{form.elements.month.value=el.dataset.month;form.onchange();};
      for(const el of results.querySelectorAll('[data-page]'))el.onclick=()=>load(Number(el.dataset.page));
      const filter=results.querySelector('[data-filter]');
      if(filter)filter.onchange=()=>{category=filter.value;load();};
    } catch(err) {
      if(valid(ticket)){results.innerHTML=`<p class="empty" role="alert">${esc(err.message)} <button class="btn small">Tentar novamente</button></p>`;results.querySelector('button').onclick=()=>load(page);}
    }
  }
  form.onchange=()=>{feedback.textContent='';category='all';load();};
  form.onsubmit=e=>{e.preventDefault();form.onchange();};
  sync.onclick=async()=>{
    if(!form.reportValidity())return;
    const params={month:form.elements.month.value,env:form.elements.env.value};
    for(const el of form.elements)el.disabled=true;
    results.replaceChildren();++serial;
    try {
      let progress;
      do {
        feedback.textContent=progress?`Consultando extrato · ${progress.offset} registros lidos…`:'Consultando extrato…';
        progress=await api('admin/closing',{},params);
      } while(progress.more && target.isConnected);
      feedback.textContent='Extrato atualizado.';
    } catch(err){feedback.textContent=err.message+' Você pode retomar a sincronização.';}
    finally{for(const el of form.elements)el.disabled=false;if(target.isConnected)await load();}
  };
  load();
}
