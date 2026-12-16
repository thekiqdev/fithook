const route='repasses/conciliacao';
const stamp=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'});
const decimal=n=>n>0?(n/100).toFixed(2).replace('.',','):'';
const button=(key,title,primary=false)=>`<button type="button" class="btn small${primary?' primary':''}" data-bank="${key}">${title}</button>`;

export function reconciliationPanel({api,unit,month,esc,money,shortDate,modal,dialog,submit,notice,reaisToCents,providerTag,entry,viewStatement}){
  const period=shortDate(month),price=n=>n==null?'—':money(n);
  const signed=n=>n==null?'—':(n>0?'+':'')+money(n);
  const link=(tab,title)=>`<button type="button" data-payout="${tab}" class="bank-link">${title}</button>`;
  const paired=(x,y)=>price(x)+' / '+price(y);
  function breakdown(r){
    const s=r.statement;
    return `<details><summary>Conferir apuração</summary>
      <dl class="operator-stats">
        ${entry('Check-ins locais / portal',r.visits+' / '+(s?.visits??'—'))}
        ${entry('Remuneráveis / excedentes',(r.paid??'—')+' / '+(r.excess??'—'))}
        ${entry('Teto mensal por aluno',r.cap??(r.actual?'Sem limite':'—'))}
        ${entry('Bruto previsto / portal',paired(r.actual?.gross,s?.gross))}
        ${entry('Desconto previsto',price(r.actual?.discount))}
        ${entry('Comissão prevista / portal',paired(r.actual?.commission,s?.commission))}
        ${entry('Ajustes previstos / portal',paired(r.actual?.adjustments,s?.adjustment))}
        ${entry('Pagamento previsto / portal',(r.due?shortDate(r.due):'—')+' / '+(s?shortDate(s.date):'—'))}
      </dl>
      ${r.adjustments.map(a=>`<small>${price(a.cents)} · ${esc(a.reason)}</small>`).join('')}
      ${r.people.length?`<h4>Por visitante · ${s.net==null?'bruto':'líquido'}</h4>
        <ul class="payout-imports">${r.people.map(x=>`<li><strong>${esc(x.name)} · ${x.student?'Ficha '+x.student:'Sem ficha'}</strong>
          <small>Check-ins locais / portal · ${x.visits??'—'} / ${x.reported??'—'}${x.excess?' · '+x.excess+' acima do teto':''}</small>
          <small>Previsto / portal · ${paired(x.forecast,x.amount)} · Diferença ${signed(x.delta)}</small>
          ${x.issues.length?`<small class="bank-alert">${esc(x.issues.join(' · '))}</small>`:''}</li>`).join('')}</ul>`:''}
      <div class="actions">
        ${r.actual&&!r.changed?`<button class="bank-link" data-payout="details" data-provider="${r.provider}">Ver cálculo</button>`:link('summary','Resumo')}
        ${link('contracts','Contratos')}
        ${s?`<button class="bank-link" data-bank="statement">Demonstrativo v${s.version}</button>`:link('statements','Demonstrativos')}
      </div>
    </details>`;
  }
  function activity(r){
    if(!r.credits.length&&!r.history.length)return '';
    const logs=r.history.map(x=>({at:x.created,html:`<strong>${x.action==='close'?'Fechamento':'Reabertura'} · ${esc(x.author)}</strong>
      <small>${stamp.format(x.created)} · ${esc(x.reason)}</small>
      ${x.action==='close'?`<small>Demonstrativo v${x.version} · Previsto ${price(x.expected)} · Informado ${price(x.net)} · Recebido ${price(x.received)}</small>`:''}`}));
    for(const c of r.credits){
      logs.push({at:c.created,html:`<strong>${shortDate(c.date)} · ${price(c.cents)}${c.voided?' · Estornado':''}</strong>
        <small>${esc(c.reference)}${c.total!==c.cents?' · Rateio de '+money(c.total):''}</small>
        <small>${esc(c.author)} · ${stamp.format(c.created)}</small>
        ${r.closed||c.voided?'':button('void-'+c.id,'Estornar crédito')}`});
      if(c.voided)logs.push({at:c.voided,html:`<strong>Estorno · ${esc(c.reference)}</strong>
        <small>${esc(c.voidAuthor)} · ${stamp.format(c.voided)} · ${esc(c.reason)}</small>`});
    }
    return `<details><summary>Depósitos e histórico (${logs.length})</summary>
      ${logs.sort((a,b)=>b.at-a.at).map(x=>`<div class="payout-version">${x.html}</div>`).join('')}</details>`;
  }
  function card(r){
    const pending=r.status!=='Conciliado';
    return `<article class="card" data-operadora="${r.provider}">
      <div class="payout-title">${providerTag(r.provider)}<span class="bank-tag${pending?' pending':''}">${r.status}</span></div>
      <h3 class="${r.delta?'bank-alert':''}">${signed(r.delta)}</h3>
      <p class="sub">Diferença de apuração${r.closed?' · Fechado':''}</p>
      <dl class="operator-stats">
        ${entry('Previsto líquido',price(r.expected))}${entry('Informado líquido'+(r.statement?' · v'+r.statement.version:''),price(r.net))}
      </dl>
      ${r.changed?'<p class="payout-warning">Há dados novos após o fechamento. Reabra para recalcular.</p>':''}
      ${r.issues.length?`<p class="payout-warning">${esc(r.issues.join(' '))}</p>`:''}
      ${r.notes.length?`<p class="bank-notes">${esc(r.notes.join(' '))}</p>`:''}
      <div class="bank-totals">
        <div class="payout-title"><strong>Depósito bancário</strong><span>${r.bank}</span></div>
        <dl class="operator-stats">${entry('Recebido',price(r.received))}${entry('Saldo a conferir',price(r.balance))}</dl>
      </div>
      <div class="actions">
        ${r.closed?button('reopen','Reabrir período'):
          (r.net==null?link('statements','Informar líquido'):'')+(!r.contract?link('contracts','Cadastrar contrato'):'')+
          button('deposit','Registrar depósito',r.balance!==0)+(r.delta!=null?button('close','Fechar período',r.balance===0):'')}
      </div>${breakdown(r)}${activity(r)}
    </article>`;
  }
  function dialogForm(panel,r,title,content,save,payload){
    modal(title+' · '+r.provider,`<form class="payout-form bank-form">
      <p class="sub">${esc(unit.name)} · ${period}</p>${content}
      <p class="error" role="alert"></p><button class="btn primary" type="submit">${save}</button></form>`);
    const f=dialog.querySelector('form');
    f.onsubmit=submit(async v=>{
      if(!panel.isConnected)throw Error('Reabra a unidade antes de salvar.');
      await api(route,{provider:r.provider,month,revision:r.revision,...payload(v,f)});
      if(!panel.isConnected)return;
      if(f.isConnected)dialog.close();
      await load(panel);notice('Conciliação atualizada.');
    });
    return f;
  }
  const reason=required=>`<label>Justificativa${required?'':' (opcional)'}<input name="reason" maxlength="240" ${required?'required':''}></label>`;
  function closing(panel,r){
    const reopen=r.closed,needed=reopen||r.status!=='Conciliado'||r.balance!==0;
    dialogForm(panel,r,reopen?'Reabrir':'Fechar',`<dl class="operator-stats">
        ${entry('Diferença de apuração',signed(r.delta))}${entry('Saldo a conferir',price(r.balance))}</dl>
      <p class="sub">${reopen?'Os valores serão recalculados com os dados atuais. O fechamento anterior ficará no histórico.':
        'O fechamento preserva os valores e bloqueia alterações e novos depósitos até a reabertura.'}</p>
      ${!reopen&&needed?'<p class="payout-warning">Há pendências. Elas continuarão visíveis após o fechamento.</p>':''}${reason(needed)}`,
      reopen?'Confirmar reabertura':'Confirmar fechamento',v=>({action:reopen?'reopen':'close',reason:v.reason}));
  }

  function deposit(panel,r,today){
    const split=first=>`<div class="bank-split">
      <label>Competência<input type="month" required name="period" min="2000-01" max="${today.slice(0,7)}" ${first?'readonly value="'+month+'"':''}></label>
      <label>Parcela (R$)<input name="part" inputmode="decimal" required placeholder="0,00" value="${first?decimal(r.balance):''}"></label>
      ${first?'':'<button type="button" aria-label="Remover parcela" class="close">×</button>'}</div>`;
    const form=dialogForm(panel,r,'Depósito',`<div class="statement-pair">
        <label>Data do crédito<input type="date" required name="date" min="${month}-01" max="${today}" value="${today}"></label>
        <label>Total (R$)<input required name="total" inputmode="decimal" placeholder="0,00" value="${decimal(r.balance)}"></label></div>
      <label>Referência única do extrato<input name="reference" required maxlength="100" placeholder="Identificador da transação"></label>
      <div class="bank-parts">${split(true)}</div><output class="sub"></output>
      <button class="btn small" type="button" data-add>Dividir com outra competência</button>
      <label class="check"><input type="checkbox" required>Conferi este crédito no extrato da unidade.</label>`,
      'Registrar crédito',(v,f)=>({action:'deposit',date:v.date,reference:v.reference,cents:reaisToCents(v.total),
        splits:[...f.querySelectorAll('.bank-split')].map(el=>({month:el.querySelector('[name=period]').value,cents:reaisToCents(el.querySelector('[name=part]').value)}))}));
    const parts=form.querySelector('.bank-parts'),total=form.elements.total,add=form.querySelector('[data-add]'),out=form.querySelector('output');
    function update(){
      const inputs=parts.querySelectorAll('[name=part]');
      add.disabled=inputs.length>=12;
      if(inputs.length===1)inputs[0].value=total.value;
      inputs[0].readOnly=inputs.length===1;
      try{
        const left=reaisToCents(total.value)-[...inputs].reduce((n,x)=>n+reaisToCents(x.value),0);
        out.textContent=inputs.length===1?'Para uma baixa parcial, informe o valor recebido.':!total.value?'Informe o total do depósito.':left===0?'Total distribuído.':left>0?'Falta distribuir '+money(left):'Excedente de '+money(-left);
      }catch{out.textContent='Use valores em reais.';}
    }
    add.onclick=()=>{parts.insertAdjacentHTML('beforeend',split(false));update();};
    parts.onclick=e=>{if(e.target.closest('button')){e.target.closest('.bank-split').remove();update();}};
    form.oninput=update;update();
  }
  function reverse(panel,r,c){
    dialogForm(panel,r,'Estornar',`<p>${shortDate(c.date)} · ${esc(c.reference)} · ${money(c.total)}</p>
      <dl class="operator-stats">${c.splits.map(x=>entry(shortDate(x.month),money(x.cents))).join('')}</dl>
      <p class="payout-warning">O estorno remove o crédito de todas as competências do rateio. A referência permanece no histórico. Nenhuma transação bancária será realizada.</p>${reason(true)}`,
      'Estornar crédito inteiro',v=>({action:'void',credit:c.id,reason:v.reason}));
  }
  async function load(panel){
    panel.innerHTML='<p class="sub">Conferindo repasses…</p>';
    try{
      const data=await api(route,null,{month});
      if(!panel.isConnected)return;
      const csv={pendencias:'Pendências',demonstrativos:'Demonstrativos',fechamento:'Fechamento',caixa:'Caixa'};
      panel.innerHTML=`<div class="bank-head"><div><strong>Caixa de ${period} · ${money(data.cashTotal)}</strong>
        <p>Créditos pela data do depósito, inclusive de outras competências.</p></div>
        <details><summary>Exportar CSV</summary><div>${Object.entries(csv).map(([key,label])=>
          `<a download href="/api/${route}?unit=${unit.id}&amp;month=${month}&amp;csv=${key}">${label}</a>`).join('')}</div></details></div>
        ${data.cash.length?`<details class="bank-cash"><summary>Ver entradas de ${period}</summary>
          <ul class="payout-imports">${data.cash.map(c=>`<li><strong>${shortDate(c.date)} · ${c.provider} · ${price(c.cents)}</strong>
            <small>${esc(c.reference)} · Competência ${shortDate(c.month)}</small></li>`).join('')}</ul></details>`:''}
        <div class="payout-grid">${data.rows.map(card).join('')}</div>
        <p class="payout-note">A diferença compara o líquido informado com o previsto para ${period}. O saldo desconta os depósitos atribuídos à competência, mesmo que recebidos em outro mês. Um saldo negativo indica crédito excedente.</p>`;
      panel.onclick=e=>{
        const btn=e.target.closest('[data-bank]');
        if(!btn)return;
        const key=btn.dataset.bank,r=data.rows.find(x=>x.provider===btn.closest('article').dataset.operadora);
        if(key==='statement')viewStatement(panel,r.statement.id).catch(err=>notice(err.message));
        else if(key==='deposit')deposit(panel,r,data.today);
        else if(key.startsWith('void-'))reverse(panel,r,r.credits.find(c=>c.id===Number(key.slice(5))));
        else closing(panel,r);
      };
    }catch(err){
      panel.innerHTML=`<p class="empty" role="alert">${esc(err.message)} <button class="btn small" data-payout="reload">Tentar novamente</button></p>`;
    }
  }
  return load;
}
