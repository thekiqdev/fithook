import {statementPanel} from './statements.js';
import {reconciliationPanel} from './reconciliation.js';
import {showIndicators} from './payout-indicators.js';
const monthLabel=m=>m.slice(5)+'/'+m.slice(0,4);
const day=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo'});
const percent=bps=>(bps/100).toLocaleString('pt-BR')+'%';
const decimal=n=>n==null?'':(n/100).toFixed(2).replace('.',',');
const kinds={adjustment:'Ajuste',absence:'Falta remunerada',late_cancel:'Cancelamento tardio'};

export async function showPayouts(target,{api,unit,month,esc,money,shortDate,modal,dialog,submit,notice,reaisToCents,providerTag,view}){
  const price=value=>value==null?'—':money(value);
  const entry=(label,value)=>`<div><dt>${label}</dt><dd>${value}</dd></div>`;
  const button=(action,r,label,primary=false)=>`<button type="button" class="btn small${primary?' primary':''}" data-payout="${action}" data-provider="${r.provider}">${label}</button>`;
  const revisionLabel=c=>c.model==='other'?'Outro modelo':price(c.rate)+' por check-in';
  let data;
  const tabs={indicators:'Indicadores',summary:'Resumo',contracts:'Contratos',statements:'Demonstrativos',reconciliation:'Conciliação'};
  const statements=statementPanel({api,unit,month,esc,money,modal,dialog,submit,notice,reaisToCents,providerTag,entry});
  const reconcile=reconciliationPanel({api,unit,month,esc,money,shortDate,modal,dialog,submit,notice,reaisToCents,providerTag,entry,viewStatement:statements.view});
  const container=target.closest('.content');
  function summary(){
    const count=data.rows.reduce((n,r)=>n+r.visits,0);
    return `<section class="payout-summary" aria-label="Resumo de repasses">
      <div><span>Líquido previsto${data.partial && data.net!=null?' · Parcial':''}</span><strong>${price(data.net)}</strong>
      <small>${data.net==null?'Aguardando dados para cálculo':'Acumulado de '+monthLabel(month)}</small></div>
      <div><span>Projeção de fim do mês${data.partial && data.projected!=null?' · Parcial':''}</span><strong>${price(data.projected)}</strong>
      <small>${data.current?data.elapsed+' de '+data.days+' dias corridos':'Disponível no mês atual'}</small></div>
      <div><span>Visitas elegíveis</span><strong>${count}</strong><small>Antes dos limites por aluno</small></div>
    </section>
    <div class="payout-grid">${data.rows.map(r=>{
      const a=r.actual;
      return `<article class="card">
        <div class="payout-title">${providerTag(r.provider)}<span>${r.terms?r.terms.model==='visit'?price(r.terms.rate)+' / visita':'Outro modelo':'Sem contrato'}</span></div>
        <h3>${price(a?.net)}</h3><p class="sub">${a?'Líquido previsto':'Previsão indisponível'}${a && r.warnings.length?' · Parcial':''}</p>
        <dl class="operator-stats">
          ${entry('Produção / importações válidas',r.production+' / '+r.imported)}
          ${entry('Remuneráveis / acima do limite',r.paid==null?'—':r.paid+' / '+r.excess)}
          ${entry('Valor bruto',price(a?.gross))}
          ${entry('Desconto por volume',price(a?.discount))}
          ${entry('Comissão',price(a?.commission))}
          ${entry('Ajustes',r.adjustments.length?price(r.adjustments.reduce((n,x)=>n+x.cents,0)):'—')}
          ${data.current?entry('Projeção líquida',price(r.projection?.net)):''}
          ${entry('Pagamento previsto',r.due?shortDate(r.due):'Não informado')}
        </dl>
        ${r.warnings.length?`<p class="payout-warning">${esc(r.warnings.join(' '))}</p>`:''}
        ${r.duplicates?'<small class="sub">Importações já cobertas pela API foram excluídas.</small>':''}
        <div class="actions">
          ${r.terms?button('details',r,'Ver cálculo',true):button('terms',r,'Cadastrar contrato',true)}
          ${r.terms?button('adjust',r,'Adicionar ajuste'):''}
          ${r.imports.length?button('review',r,r.awaiting?'Conferir importações':'Importações conferidas'):''}
        </div>
        <details><summary>Entradas fora da previsão</summary><dl class="operator-stats">
          ${entry('Homologação',r.sandbox)}${entry('Simulação',r.simulated)}${entry('Sem classificação',r.unknown)}
          ${entry('Sem confirmação em produção',r.pending)}${entry('Sem ficha',r.unlinked)}
          ${entry('Importações para conferir',r.awaiting)}${entry('Importações sobrepostas',r.duplicates)}
        </dl></details>
      </article>`;
    }).join('')}</div>
    <p class="payout-note">A previsão usa visitas confirmadas em produção e importações conferidas. Valores em aberto não comprovam depósito. ${data.current?'A projeção extrapola a frequência de cada aluno pelos dias corridos do mês, incluindo hoje. Aplica o teto e os descontos previstos, sem repetir ajustes.':''}</p>`;
  }
  function contracts(){
    return `<div class="payout-grid">${data.rows.map(r=>{
      const c=r.terms;
      return `<article class="card">
        <div class="payout-title">${providerTag(r.provider)}<span>Competência ${monthLabel(month)}</span></div>
        <h3>${c?revisionLabel(c):'Sem contrato vigente'}</h3>
        ${c?`<dl class="operator-stats">
          ${entry('Vigência desde',monthLabel(c.effective))}
          ${c.model==='visit'?entry('Limite mensal por aluno',c.cap??'Sem limite')+entry('Comissão',percent(c.commission))+
            entry('Desconto por volume',c.threshold?percent(c.discount)+' a partir de '+c.threshold+' visitas':'Nenhum'):''}
          ${entry('Ciclo','Mensal')}${entry('Dia do pagamento',c.pay_day?c.pay_day+' do mês seguinte':'Não informado')}
        </dl>${c.notes?`<p class="sub">${esc(c.notes)}</p>`:''}`:'<p class="sub">Registre as condições acordadas com a operadora para calcular os repasses.</p>'}
        ${button('terms',r,r.versions.length?'Nova vigência ou correção':'Cadastrar contrato',true)}
        ${r.versions.length?`<details><summary>Versões do contrato (${r.versions.length})</summary>
          ${r.versions.map((v,i)=>`<div class="payout-version"><strong>${monthLabel(v.effective)} · ${revisionLabel(v)}</strong>
            <small>${v.id===c?.id?'Vigente no período':r.versions[i-1]?.effective===v.effective?'Substituída':v.effective>month?'Futura':'Anterior'} · Salva em ${day.format(v.created)}</small>
            ${v.model==='visit'?`<small>Teto ${v.cap??'ilimitado'} · Comissão ${percent(v.commission)} · Desconto ${percent(v.discount)}${v.threshold?' a partir de '+v.threshold+' visitas':''}</small>`:''}
            <small>${v.pay_day?'Pagamento dia '+v.pay_day+' do mês seguinte':''} ${esc(v.notes)}</small></div>`).join('')}
        </details>`:''}
      </article>`;
    }).join('')}</div><p class="payout-note">Cada versão vale a partir do mês escolhido até o início da próxima vigência. Alterações ficam registradas por unidade e operadora.</p>`;
  }
  function render(){
    const dashboard=view.tab==='indicators';
    container.querySelector('#payout-date-label').textContent=dashboard?'Mês final':'Competência';
    target.innerHTML=`<nav class="payout-tabs" aria-label="Repasses">
      ${Object.entries(tabs).map(([key,title])=>`<button data-payout="${key}" aria-pressed="${key===view.tab}">${title}</button>`).join('')}
      </nav>${dashboard?'<section class="payout-dashboard" aria-label="Indicadores de repasses"></section>':view.tab==='reconciliation'?'<section class="reconciliation" aria-label="Conciliação"></section>':
        view.tab==='statements'?'<section class="statement-panel" aria-label="Demonstrativos"></section>':view.tab==='contracts'?contracts():summary()}`;
    if(dashboard)showIndicators(target.querySelector('.payout-dashboard'),{api,unit,month,view,esc,money,shortDate,modal,dialog,submit,notice});
    if(view.tab==='reconciliation')reconcile(target.querySelector('.reconciliation'));
    if(view.tab==='statements')statements.load(target.querySelector('.statement-panel'));
  }
  async function load(){
    if(view.tab==='indicators'){render();return;}
    try{
      data=await api('repasses',null,{month});
      if(target.isConnected)render();
    }catch(error){
      if(target.isConnected)target.innerHTML=`<p class="empty" role="alert">${esc(error.message)} <button data-payout="reload" class="btn small">Tentar novamente</button></p>`;
    }
  }
  function edit(r,title,fields,save,body,success){
    modal(title+' · '+r.provider,`<form class="payout-form"><p class="sub">${esc(unit.name)} · ${monthLabel(month)}</p>
      ${fields}<p class="error" role="alert"></p><button type="submit" class="btn primary">${save}</button></form>`);
    const form=dialog.querySelector('form');
    form.onsubmit=submit(async values=>{
      if(!target.isConnected||!container.isConnected)throw Error('Reabra a unidade antes de salvar.');
      await api('repasses',{...body(values),provider:r.provider,month});
      if(!target.isConnected)return;
      if(form.isConnected)dialog.close();
      await load();notice(success);
    });
    return form;
  }
  function contractDialog(r){
    const c=r.terms;
    const form=edit(r,'Contrato',`
      <label>Vigência a partir de<input required name="effective" type="month" min="2000-01" max="2099-12" value="${month}"></label>
      <label>Modelo de remuneração<select name="model"><option value="visit">Por check-in</option><option value="other" ${c?.model==='other'?'selected':''}>Outro modelo · sem cálculo automático</option></select></label>
      <fieldset class="payout-inputs">
        <label>Por visita (R$)<input name="rate" inputmode="decimal" required placeholder="0,00" value="${decimal(c?.rate)}"></label>
        <label>Teto por aluno/mês<input name="cap" type="number" min="1" max="10000" placeholder="Sem limite" value="${c?.cap??''}"></label>
        <label>Comissão (%)<input name="commission" inputmode="decimal" placeholder="0" value="${decimal(c?.commission)}"></label>
        <label>Desconto (%)<input name="discount" inputmode="decimal" placeholder="0" value="${decimal(c?.discount)}"></label>
        <label>A partir de quantas visitas remuneráveis?<input type="number" min="1" max="10000000" name="threshold" placeholder="Sem desconto" value="${c?.threshold??''}"></label>
        <small>Ao atingir o volume mensal, o desconto incide sobre o bruto total. A comissão incide sobre o valor após o desconto.</small>
      </fieldset>
      <label>Dia do pagamento no mês seguinte<input type="number" min="1" max="31" name="pay_day" placeholder="Opcional" value="${c?.pay_day??''}"></label>
      <label>Observações<input name="notes" maxlength="300" value="${esc(c?.notes||'')}"></label>
      <label class="check"><input type="checkbox" name="replace">Corrigir a versão deste mês e recalcular o período até a próxima vigência.</label>
      `,'Salvar contrato',v=>({action:'contract',revision:r.revision,replace:v.replace==='on',effective:v.effective,model:v.model,notes:v.notes,
        rate:reaisToCents(v.rate||''),cap:Number(v.cap)||null,commission:reaisToCents(v.commission||'')??0,
        discount:reaisToCents(v.discount||'')??0,threshold:Number(v.threshold)||null,pay_day:Number(v.pay_day)||null}),
      'Contrato salvo. Selecione a competência para conferir o cálculo.');
    const f=form.elements;
    function update(){
      const other=f.model.value==='other',replace=r.versions.some(v=>v.effective===f.effective.value);
      const fields=form.querySelector('fieldset');
      fields.hidden=fields.disabled=other;f.notes.required=other;
      f.replace.closest('label').hidden=!replace;f.replace.required=replace;f.replace.checked=false;
    }
    f.model.onchange=update;f.effective.onchange=update;update();
  }
  function adjustmentDialog(r){
    const requestId=crypto.randomUUID();
    edit(r,'Ajuste da previsão',`
      <label>Tipo<select name="kind">${Object.entries(kinds).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
      <label>Operação<select name="sign"><option value="1">Somar</option><option value="-1">Descontar</option></select></label>
      <label>Valor líquido (R$)<input required name="amount" inputmode="decimal" placeholder="0,00"></label>
      <label>Motivo e referência do comprovante<input required maxlength="200" name="reason"></label>
      <p class="sub">O ajuste vale apenas para esta competência e entra após as deduções. Para corrigir um lançamento, registre um ajuste contrário.</p>
      `,'Registrar ajuste',v=>({action:'adjust',requestId,kind:v.kind,cents:Number(v.sign)*reaisToCents(v.amount),reason:v.reason}),
      'Ajuste registrado na previsão.');
  }
  function reviewDialog(r){
    const approve=!!r.awaiting;
    const rows=r.imports.filter(i=>approve?!i.reviewed:i.reviewed);
    edit(r,'Importações',`<p>${rows.length} visitas de ${monthLabel(month)}.</p>
      <ul class="payout-imports">${rows.map(i=>`<li>${day.format(i.at)} · ${esc(i.name)} · Ficha ${i.student}</li>`).join('')}</ul>
      <p class="sub">O cálculo prioriza a API em caso de sobreposição no mesmo dia para o mesmo aluno.</p>
      <label class="check"><input type="checkbox" required>${approve?'Conferi todas as visitas acima no relatório da operadora e confirmo que são reais.':'Quero remover estas importações da previsão e manter o histórico.'}</label>`,
      approve?'Incluir na previsão':'Retirar da previsão',()=>({action:'review',approve,fingerprint:r.fingerprint}),'Conferência atualizada.');
  }
  function details(r){
    modal('Cálculo · '+r.provider,`<div class="payout-details">
      <p class="sub">${esc(unit.name)} · ${monthLabel(month)} · ${revisionLabel(r.terms)}</p>
      ${r.terms.model==='visit'?`<p>Limite mensal por aluno · ${r.terms.cap??'Sem limite'}</p>`:''}
      <ul class="payout-imports">${r.students.map(s=>`<li><strong>${esc(s.name)} · Ficha ${s.id}</strong>
        <small>${s.visits} visitas · ${s.imports} importadas</small>
        ${s.paid!=null?`<small>${s.paid} remuneráveis · ${s.excess} excedentes · ${money(s.gross)} brutos</small>`:''}</li>`).join('')||'<li>Sem visitas elegíveis</li>'}</ul>
      ${r.actual?`<dl class="operator-stats">${entry('Bruto',money(r.actual.gross))}
        ${entry('Desconto ('+percent(r.terms.discount)+')',money(r.actual.discount))}
        ${entry('Comissão ('+percent(r.terms.commission)+')',money(r.actual.commission))}
        ${entry('Ajustes',money(r.actual.adjustments))}${entry('Líquido previsto',money(r.actual.net))}</dl>`:''}
      ${r.adjustments.map(a=>`<p><strong>${kinds[a.kind]} · ${money(a.cents)}</strong><br>${esc(a.reason)}</p>`).join('')}
      <p class="sub">O desconto por volume é calculado sobre o bruto da operadora. A comissão é aplicada depois. Cada dedução é arredondada ao centavo mais próximo.</p>
    </div>`);
  }
  target.onclick=e=>{
    const button=e.target.closest('[data-payout]');
    if(!button)return;
    const key=button.dataset.payout;
    if(key==='reload'){load();return;}
    if(Object.hasOwn(tabs,key)){view.tab=key;load();return;}
    const r=data.rows.find(row=>row.provider===button.dataset.provider);
    if(key==='terms')contractDialog(r);
    if(key==='adjust')adjustmentDialog(r);
    if(key==='review')reviewDialog(r);
    if(key==='details')details(r);
  };
  await load();
}
