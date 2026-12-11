const monthLabel=m=>new Intl.DateTimeFormat('pt-BR',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(m+'-01T00:00:00Z'));
export function showForecast(target,{api,esc,money,shortDate}) {
  const year=Number(new Intl.DateTimeFormat('en',{year:'numeric',timeZone:'America/Sao_Paulo'}).format(new Date()));
  target.innerHTML=`<section class="panel invoice-panel"><form class="invoice-filters" aria-label="Filtros da projeção">
    <label>Ambiente<select name="env"><option value="production">Produção</option><option value="sandbox">Teste</option></select></label>
    <label>Período<select name="window"><option value="year">Ano-calendário</option><option value="rolling">Próximos 12 meses</option></select></label>
    <label>Ano<input type="number" name="year" min="2000" max="${year+5}" value="${year}" required></label></form>
    <div aria-live="polite" data-forecast></div></section>`;
  const form=target.querySelector('form'),result=target.querySelector('[data-forecast]');
  let ticket=0,month=null;
  async function load(page=1) {
    const id=++ticket;
    form.elements.year.disabled=form.elements.window.value==='rolling';
    if(!form.reportValidity()){result.replaceChildren();return;}
    const params=Object.fromEntries(new FormData(form));
    if(month)Object.assign(params,{month,page});
    result.innerHTML='<p class="empty">Calculando projeção…</p>';
    try {
      const d=await api('admin/forecast',null,params);
      if(id!==ticket || !target.isConnected)return;
      const total=key=>d.months.reduce((sum,m)=>sum+m[key],0);
      const realized=total('actual'),estimated=total('invoices')+total('renewals'),partial=d.months.some(m=>m.partial);
      const kpi=(label,amount)=>`<div><span>${label}</span><strong>${money(amount)}</strong></div>`;
      const scale=Math.max(1,...d.months.map(m=>m.actual+m.invoices+m.renewals));
      result.innerHTML=`<div class="forecast-kpis">${kpi('Bruto conciliado',realized)}${kpi('Entradas previstas',estimated)}${kpi(partial?'Total com histórico parcial':'Total projetado',realized+estimated)}</div>
        <p class="closing-note">Corte em ${shortDate(d.today)}. Faturas emitidas e renovações nas condições da carteira atual. Para faturas pendentes e renovações, usamos o vencimento e, no cartão, o prazo observado no último pagamento com datas conhecidas.</p>
        ${partial?'<p class="closing-note">Histórico parcial. Confira os meses sinalizados no fechamento mensal.</p>':''}
        <div class="forecast-months"><h2>Composição por mês</h2><p class="forecast-key"><span>Realizado</span><span>Faturas</span><span>Renovações</span></p>
        ${d.months.map(m=>`<button data-month="${m.month}" aria-expanded="${month===m.month}">
        <span>${monthLabel(m.month)}${m.partial?'<small>Histórico parcial</small>':''}</span>
        <span class="forecast-track" aria-hidden="true">${['actual','invoices','renewals'].map(k=>`<i class="${k}" style="width:${100*m[k]/scale}%"></i>`).join('')}</span>
        <strong>${money(m.actual+m.invoices+m.renewals)}</strong></button>`).join('')}</div>
        <div data-detail></div>
        <details class="closing-history"><summary>Carteira na data de corte</summary><dl class="invoice-detail">
        ${[['Mensal recorrente (MRR)',d.mrr],['Anual recorrente (ARR)',d.arr],['Vencidas fora da previsão',d.overdue],['A liquidar sem previsão atualizada',d.undated]].map(([label,value])=>`<div><dt>${label}</dt><dd>${money(value)}</dd></div>`).join('')}</dl>
        <p>Recorrência calculada pelo preço contratado das assinaturas vigentes com pagamento confirmado. O cenário considera a carteira atual, sem novas vendas.</p></details>`;
      const detail=result.querySelector('[data-detail]');
      if(month){
        const m=d.months.find(m=>m.month===month);
        detail.innerHTML=`<div class="invoice-totals"><h2 tabindex="-1">${monthLabel(month)}</h2></div><p class="closing-note">Realizado ${money(m.actual)} · Faturas ${money(m.invoices)} · Renovações ${money(m.renewals)}</p>
          ${d.count?`<div class="table-wrap"><table class="invoice-table"><thead><tr><th>Data</th><th>Conta e plano</th><th>Origem</th><th>Valor</th></tr></thead>
          <tbody>${d.rows.map(r=>`<tr><td data-label="Data">${shortDate(r.day)}</td><td data-label="Conta">${esc(r.account)}<small>${esc(r.plan)}</small></td><td data-label="Origem">${esc(r.basis)}<small>${esc(r.reference)}</small></td><td data-label="Valor">${money(r.cents)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">Nenhuma entrada identificada neste mês.</p>'}
          ${d.pages>1?`<div class="invoice-pagination"><button class="btn small" data-page="${d.page-1}" ${d.page===1?'disabled':''}>Anterior</button><span>${d.page} de ${d.pages}</span><button class="btn small" data-page="${d.page+1}" ${d.page===d.pages?'disabled':''}>Próxima</button></div>`:''}`;
        detail.querySelector('h2').focus();
      }
      for(const b of result.querySelectorAll('[data-month]'))b.onclick=()=>{month=month===b.dataset.month?null:b.dataset.month;load();};
      for(const b of result.querySelectorAll('[data-page]'))b.onclick=()=>load(Number(b.dataset.page));
    } catch(err){
      if(id!==ticket || !target.isConnected)return;
      result.innerHTML=`<p class="empty" role="alert">${esc(err.message)} <button class="btn small">Tentar novamente</button></p>`;
      result.querySelector('button').onclick=()=>load(page);
    }
  }
  form.onchange=()=>{month=null;load();};
  form.onsubmit=e=>{e.preventDefault();form.onchange();};
  load();
}
