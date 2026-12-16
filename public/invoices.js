export function showInvoices(target,{api,esc,money,shortDate,modal,platform,pilot}){
  const groups={open:'Em aberto',late:'Vencidas',due:'A vencer',clearing:'A liquidar',received:'Recebidas',all:'Todas'};
  const labels={due:'A vencer',late:'Vencida',clearing:'A liquidar',received:'Recebida'};
  const statusNames={REFUNDED:'Estornada',REFUND_REQUESTED:'Estorno solicitado',REFUND_IN_PROGRESS:'Estorno em andamento',DELETED:'Excluída',CHARGEBACK_REQUESTED:'Contestada',CHARGEBACK_DISPUTE:'Contestação em disputa',AWAITING_RISK_ANALYSIS:'Em análise',DUNNING_REQUESTED:'Em cobrança',DUNNING_RECEIVED:'Recuperada'};
  const methodName=method=>method==='PIX'?'Pix':'Cartão';
  const statusName=r=>labels[r.bucket]||statusNames[r.status]||r.status;
  target.innerHTML=`<section class="panel invoice-panel"><div class="panel-head"><h2>Faturas</h2></div>
    <form class="invoice-filters" role="search" aria-label="Filtros de faturas">
      <label>Ambiente<select name="env"><option value="production">Produção</option><option value="sandbox" ${pilot?'selected':''}>Teste</option></select></label>
      <label>Situação<select name="group">${Object.entries(groups).map(([k,v])=>`<option value="${k}" ${k===(platform?'open':'all')?'selected':''}>${v}</option>`).join('')}</select></label>
      <label>Pagamento<select name="method"><option value="">Todos</option><option value="PIX">Pix</option><option value="CREDIT_CARD">Cartão</option></select></label>
      <label>Buscar<input name="q" maxlength="100" type="search" placeholder="${platform?'Conta, e-mail, plano ou fatura':'Plano ou fatura'}"></label>
      <label>Vencimento de<input type="date" name="from"></label><label>Até<input type="date" name="to"></label>
      <button class="btn small" type="submit">Filtrar</button></form>
    <div class="invoice-results" aria-live="polite"></div></section>`;
  const form=target.querySelector('form'),results=target.querySelector('.invoice-results');
  let request=0;
  async function load(page=1){
    const ticket=++request,params=Object.fromEntries(new FormData(form));
    results.innerHTML='<p class="empty">Buscando faturas…</p>';
    try{
      const data=await api(platform?'admin/invoices':'billing/invoices',null,{...params,page});
      if(ticket!==request || !target.isConnected)return;
      const empty=data.env==='production'?'Nenhuma fatura de produção registrada para estes filtros.':'Nenhuma fatura de teste registrada para estes filtros.';
      results.innerHTML=`<div class="invoice-totals"><span>${data.count} ${data.count===1?'fatura':'faturas'}</span><span>Em aberto nesta lista <strong>${money(data.openCents)}</strong></span></div>
        ${data.rows.length?`<div class="table-wrap"><table class="invoice-table"><thead><tr>${platform?'<th>Conta</th>':''}<th>Plano</th><th>Vencimento</th><th>Valor</th><th>Situação</th><th></th></tr></thead><tbody>${data.rows.map((r,i)=>`<tr>
          ${platform?`<td data-label="Conta"><a href="#contas/${r.owner}">${esc(r.account)}</a></td>`:''}<td data-label="Plano">${esc(r.plan)}<small>${methodName(r.method)} · ${r.cycle==='annual'?'Anual':'Mensal'}</small></td>
          <td data-label="Vencimento">${esc(shortDate(r.due))}</td><td data-label="Valor">${money(r.cents)}</td><td data-label="Situação"><span class="invoice-status ${r.bucket}">${esc(statusName(r))}</span></td>
          <td><button type="button" class="btn small" data-index="${i}" aria-label="Ver fatura ${esc(r.payment)}">Detalhes</button></td></tr>`).join('')}</tbody></table></div>`:`<p class="empty">${empty}</p>`}
        ${data.pages>1?`<div class="invoice-pagination"><button class="btn small" data-step="-1" ${data.page===1?'disabled':''}>Anterior</button><span>${data.page} de ${data.pages}</span><button class="btn small" data-step="1" ${data.page===data.pages?'disabled':''}>Próxima</button></div>`:''}`;
      for(const b of results.querySelectorAll('[data-step]'))b.onclick=()=>{
        load(data.page+Number(b.dataset.step));
        target.scrollIntoView({block:'start'});
      };
      for(const b of results.querySelectorAll('[data-index]'))b.onclick=()=>{
        const r=data.rows[Number(b.dataset.index)];
        const daysLate=r.bucket==='late'?Math.max(0,Math.round((Date.parse(data.day)-Date.parse(r.due))/86400000)):0;
        const fields=[['Fatura',r.payment],...(platform?[['Conta',r.account]]:[]),['Plano',r.plan],['Ciclo',r.cycle==='annual'?'Anual':'Mensal'],['Vencimento',shortDate(r.due)],['Valor',money(r.cents)],['Pagamento',methodName(r.method)],['Situação',statusName(r)],['Ambiente',data.env==='sandbox'?'Teste':'Produção'],['Última consulta',new Date(r.checked_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})]];
        if(daysLate)fields.push(['Dias de atraso',daysLate]);
        modal('Detalhes da fatura','<dl class="invoice-detail">'+fields.map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')+'</dl>');
      };
    }catch(err){
      if(ticket!==request || !target.isConnected)return;
      results.innerHTML=`<p class="empty" role="alert">${esc(err.message)} <button class="btn small" type="button">Tentar novamente</button></p>`;
      results.querySelector('button').onclick=()=>load(page);
    }
  }
  form.onsubmit=e=>{e.preventDefault();load();};
  form.onchange=e=>{if(e.target.matches('select'))load();};
  load();
}
