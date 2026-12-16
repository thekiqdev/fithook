const route='repasses/demonstrativos';
const stamp=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'});
const sources={portal:'Detalhes do portal',total:'Total do período',excel:'Pagamento por visitante'};
const guides={
  TotalPass:'https://ajuda.totalpass.com.br/hc/pt-br/articles/18969861899803-Como-visualizo-os-pagamentos-realizados',
  Wellhub:'https://wellhub.com/pt-br/partner-academy/como-navegar-no-portal/'
};
const date=s=>s.split('-').reverse().join('/');
const error='<p class="error" role="alert"></p>';

function encodeFile(file){
  if(!file?.size||file.size>524288||!(/\.xlsx?$/i.test(file.name)))throw Error('Escolha um Excel .xls ou .xlsx de até 512 KB.');
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.onerror=()=>reject(Error('Não foi possível abrir a planilha.'));
    reader.readAsDataURL(file);
  });
}

export function statementPanel({api,unit,month,esc,money,modal,dialog,submit,notice,reaisToCents,providerTag,entry}){
  const label=esc(unit.name)+' · '+date(month);
  const amount=r=>money(r.net??r.gross);
  const basis=r=>r.net==null?'Bruto informado':'Líquido informado';
  const scope=r=>r.visitors?'Por visitante':'Por período';
  const stats=r=>`<dl class="operator-stats">
    ${entry('Data no portal',date(r.date))}${entry('Check-ins validados',r.visits)}
    ${r.visitors?entry('Visitantes',r.visitors):''}
    ${r.commission!=null?entry('Bruto',money(r.gross))+entry('Comissão',money(r.commission))+entry('Ajustes',money(r.adjustment)):''}
    ${entry(basis(r),amount(r))}</dl>`;
  function details(r){
    return `<div class="payout-details statement-details">
      <p class="sub">${label} · ${sources[r.origin]} · v${r.version}</p>
      ${r.author?`<small>Registrado por ${esc(r.author)} em ${stamp.format(r.created)}</small>`:''}
      ${r.reason?`<p>Correção · ${esc(r.reason)}</p>`:''}
      ${r.filename?`<p>${esc(r.place)} · ID ${esc(r.gym)}<br><small>${esc(r.filename)} · SHA-256 ${r.file_hash.slice(0,12)}…</small></p>`:''}
      ${stats(r)}
      ${r.net==null?'<p class="payout-warning">Somente bruto. A comparação com a previsão líquida fica bloqueada até informar o líquido.</p>':''}
      ${r.unlinked?`<p class="payout-warning">${r.unlinked===1?'1 visitante sem ficha incluído no total.':r.unlinked+' visitantes sem ficha incluídos no total.'}</p>`:''}
      ${r.visitors?`<ul class="payout-imports">${r.items.map(x=>`<li><strong>${esc(x.name)} · ${money(x.amount)}</strong>
        <small>ID final ${esc(x.suffix)} · ${x.visits} check-ins · ${x.student?'Ficha '+x.student:'Sem ficha'}</small></li>`).join('')}</ul>`:''}
    </div>`;
  }
  function card(provider,rows,excelPaused){
    const r=rows[0];
    const well=provider==='Wellhub';
    const action=(key,text,primary=false,id='')=>`<button class="btn small${primary?' primary':''}" data-statement="${key}" data-provider="${provider}" data-id="${id}">${text}</button>`;
    return `<article class="card">
      <div class="payout-title">${providerTag(provider)}<span>${r?'Versão '+r.version:'Aguardando demonstrativo'}</span></div>
      ${r?`<h3>${amount(r)}</h3><p class="sub">${basis(r)} · ${scope(r)}</p>
        <dl class="operator-stats">${entry('Origem',sources[r.origin])}${entry('Data no portal',date(r.date))}
        ${entry('Check-ins validados',r.visits)}${r.visitors?entry('Visitantes',r.visitors):''}</dl>
        ${r.net==null?'<p class="payout-warning">Falta o valor líquido para comparar com a previsão.</p>':''}
        <div class="actions">${action('view','Ver detalhes',true,r.id)}${action('create','Corrigir')}</div>
        ${rows.length>1?`<details><summary>Versões anteriores (${rows.length-1})</summary>
          ${rows.slice(1).map(old=>`<div class="payout-version"><strong>v${old.version} · ${basis(old)} · ${amount(old)}</strong>
            <small>${esc(old.author)} · ${stamp.format(old.created)}</small>${action('view','Consultar versão',false,old.id)}</div>`).join('')}</details>`:''}`:
        `<h3>${well?'Histórico de pagamentos':'Pagamentos da academia'}</h3>
         <p class="sub">${well?'No Portal do Parceiro, confira o mês em Financeiro → Histórico de Pagamentos. Para baixar uma planilha, abra Relatórios.':'No Portal de Academias, selecione a unidade em Academias e abra Pagamentos → Detalhes. Confira o período e os valores do mês.'}</p>
         <div class="actions">${action('create','Lançar valores',true)}${well&&!excelPaused?action('excel','Importar Excel'):''}</div>`}
      ${well&&excelPaused?'<p class="payout-warning">Importação de Excel pausada em Indicadores → Fontes e importações. O lançamento manual continua disponível.</p>':''}
      <a class="statement-guide" href="${guides[provider]}" target="_blank" rel="noopener noreferrer">Guia oficial ${provider} ↗</a>
      </article>`;
  }
  function edit(panel,provider,r,gym,excel,paused){
    const defaultOrigin=provider==='TotalPass'?'portal':'total';
    const origin=excel?'excel':paused&&r?.origin==='excel'?'total':r?.origin??defaultOrigin;
    const input=(key,text,value)=>`<label>${text}<input name="${key}" inputmode="decimal" required placeholder="0,00" value="${value==null?'':(value/100).toFixed(2).replace('.',',')}"></label>`;
    modal((r?'Corrigir':'Registrar')+' · '+provider,`<form class="payout-form statement-form">
      <div class="statement-fields">
        <p class="sub">${label}</p>
        <label>Origem<select name="origin">${Object.entries(sources).filter(([k])=>k!=='excel'||(provider==='Wellhub'&&!paused))
          .map(([k,v])=>`<option value="${k}" ${origin===k?'selected':''}>${v}</option>`).join('')}</select></label>
        <fieldset class="statement-file">
          <label>Planilha por visitante · .xls ou .xlsx<input name="file" type="file" required accept=".xls,.xlsx"></label>
          <small>Use o formato do fithook. Até 512 KB e 3.000 visitantes em uma aba por unidade e mês.</small>
          <details><summary>Colunas exigidas pelo fithook</summary>ID da unidade, Unidade, Visitante, ID do Wellhub, Total de check-ins e Pagamento total. Competência é opcional.</details>
          <label>ID da unidade no Wellhub<input required name="gym" inputmode="numeric" pattern="[1-9][0-9]{0,15}" value="${esc(gym||r?.gym||'')}" ${gym?'readonly':''}></label>
          <button type="button" class="btn small" data-inspect>Verificar planilha sem salvar</button>
          <div class="statement-check" data-result role="status" hidden></div>
        </fieldset>
        <div class="statement-pair"><label>Data no portal<input type="date" required name="date" min="${month}-01" value="${r?.date||''}"></label>
          <label>Check-ins validados<input type="number" required min="0" max="10000000" name="visits" value="${r?.visits??''}"></label></div>
        <fieldset class="statement-breakdown">
          <div class="statement-pair">${input('gross','Bruto (R$)',r?.gross)}${input('commission','Comissão (R$)',r?.commission)}</div>
          ${input('adjustment','Ajustes (R$) · use − para descontos',r?.adjustment??0)}
        </fieldset>
        <label>Tipo de valor<select name="basis" required><option value="">Selecione conforme o portal</option>
          <option value="net" ${r?.net!=null?'selected':''}>Líquido</option><option value="gross" ${r?.gross!=null&&r.net==null?'selected':''}>Bruto</option></select></label>
        ${input('amount','Total do portal (R$)',r?.net??r?.gross)}
        <div class="statement-check" data-comparison role="status" hidden></div>
        ${r?`<label>Motivo da correção<input name="reason" required maxlength="200"></label><small>A versão ${r.version} será preservada no histórico. A nova versão substitui todo o período.</small>`:''}
      </div>
      <div class="statement-preview" hidden></div>
      <div class="statement-actions">${error}<button type="button" class="btn" hidden data-back>Editar</button>
      <button type="submit" class="btn primary">Conferir demonstrativo</button></div></form>`);
    const form=dialog.querySelector('form'),f=form.elements,fields=form.querySelector('.statement-fields');
    const preview=form.querySelector('.statement-preview'),back=form.querySelector('[data-back]'),next=form.querySelector('[type=submit]');
    const active=()=>panel.isConnected&&form.isConnected&&dialog.open;
    const inspect=form.querySelector('[data-inspect]'),resultBox=form.querySelector('[data-result]');
    const comparison=form.querySelector('[data-comparison]');
    let pending,report;
    function adjustment(){
      const a=f.adjustment.value.trim().replace('−','-');
      if(!/^[+-]?\d+(?:[.,]\d{1,2})?$/.test(a))throw Error('Informe os ajustes ou use 0,00.');
      return (a.startsWith('-')?-1:1)*reaisToCents(a.replace(/^[+-]/,''));
    }
    function compare(){
      comparison.hidden=true;
      let message,warning=false;
      try{
        const amount=reaisToCents(f.amount.value);
        if(f.origin.value==='portal'){
          const gross=reaisToCents(f.gross.value),commission=reaisToCents(f.commission.value);
          if(gross==null||commission==null)return;
          const net=gross-commission+adjustment();
          warning=commission>gross||net<0||amount!=null&&amount!==net;
          message=commission>gross?'A comissão supera o bruto.':net<0?'O líquido calculado ficou negativo. Confira os ajustes.':
            'Líquido calculado de '+money(net)+'.'+(amount==null?'':amount===net?' O valor informado confere.':' Diferença de '+money(Math.abs(amount-net))+' em relação ao portal.');
        }else if(f.origin.value==='excel'&&report&&amount!=null&&f.visits.value!==''){
          const delta=[];
          if(report.visits!==Number(f.visits.value))delta.push('quantidade de check-ins');
          if(report.amount!==amount)delta.push('valor total');
          warning=delta.length>0;
          message=warning?'Confira a divergência de '+delta.join(' e ')+'.':'Check-ins e valor conferem com a planilha.';
        }else return;
      }catch{return;}
      comparison.classList.toggle('payout-warning',warning);
      comparison.textContent=message;
      comparison.hidden=false;
    }
    fields.oninput=e=>{
      if([f.file,f.gym,f.origin].includes(e.target)){
        report=null;
        resultBox.hidden=true;
      }
      compare();
    };
    inspect.onclick=async()=>{
      if(!f.file.reportValidity()||!f.gym.reportValidity())return;
      const file=f.file.files[0],gym=f.gym.value;
      report=null;compare();
      fields.inert=true;next.disabled=true;resultBox.hidden=false;
      resultBox.classList.remove('payout-warning');
      resultBox.textContent='Verificando planilha…';
      try{
        const encoded=await encodeFile(file);
        if(!active())return;
        const data=await api(route,{action:'inspect',provider,origin:'excel',month,gym,filename:file.name,file:encoded});
        if(!active())return;
        report=data;
        resultBox.innerHTML=`<strong>Formato compatível · ${esc(data.place)}</strong>
          <dl class="operator-stats">${entry('Visitantes',data.visitors)}${entry('Check-ins',data.visits)}${entry('Total da planilha',money(data.amount))}</dl>
          <small>${data.hasPeriod?'Competência conferida nas linhas.':'Sem coluna de competência. Confira o mês no portal.'} Nenhum registro foi salvo.</small>`;
        compare();
      }catch(err){
        resultBox.classList.add('payout-warning');
        resultBox.textContent=err.message;
      }finally{fields.inert=false;next.disabled=false;}
    };
    function update(){
      const full=f.origin.value==='portal';
      for(const [key,hidden] of [['file',f.origin.value!=='excel'],['breakdown',!full]]){
        const el=fields.querySelector('.statement-'+key);
        el.disabled=el.hidden=hidden;
      }
      f.basis.closest('label').hidden=f.basis.disabled=full;
      f.amount.closest('label').firstChild.textContent=full?'Líquido (R$)':'Total do portal (R$)';
      compare();
    }
    f.origin.onchange=update;update();
    back.onclick=()=>{
      pending=null;preview.replaceChildren();preview.hidden=back.hidden=true;fields.hidden=false;
      form.querySelector('.error').textContent='';next.textContent='Conferir demonstrativo';dialog.scrollTop=0;
    };
    form.onsubmit=submit(async v=>{
      if(!active())throw Error('Reabra a unidade antes de continuar.');
      if(pending){
        back.disabled=true;
        try{
          await api(route,pending);
          if(active()){dialog.close();await load(panel);notice('Demonstrativo registrado.');}
        }finally{back.disabled=false;}
        return;
      }
      const body={month,provider,revision:r?.version??0,origin:v.origin,date:v.date,visits:Number(v.visits),
        basis:v.basis||'net',amount:reaisToCents(v.amount),reason:v.reason};
      if(v.origin==='portal'){
        Object.assign(body,{gross:reaisToCents(v.gross),commission:reaisToCents(v.commission),adjustment:adjustment()});
      }
      fields.inert=true;
      let result;
      try{
        if(v.origin==='excel')Object.assign(body,{filename:v.file.name,file:await encodeFile(v.file),gym:v.gym});
        if(!active())return;
        result=await api(route,body);
      }finally{fields.inert=false;}
      if(!active())return;
      if(result.duplicate)throw Error('Este demonstrativo já está registrado. Nenhuma alteração foi feita.');
      pending={...body,confirmation:result.token};
      fields.hidden=true;preview.hidden=back.hidden=false;
      preview.innerHTML=details(result.row)+`<label class="check"><input type="checkbox" required>Conferi a unidade, o mês ${date(month)} e os valores no portal.</label>`;
      next.textContent='Confirmar registro';
      dialog.scrollTop=0;
    });
  }
  async function view(panel,id){
    const row=await api(route,null,{id});
    if(panel.isConnected&&!dialog.open)modal('Demonstrativo · '+row.provider,details(row));
  }
  async function load(panel){
    panel.innerHTML='<p class="sub">Consultando demonstrativos…</p>';
    try{
      const {rows,gym,excelPaused}=await api(route,null,{month});
      if(!panel.isConnected)return;
      const reports=p=>rows.filter(r=>r.provider===p);
      panel.innerHTML=`<div class="payout-grid">${['TotalPass','Wellhub'].map(p=>card(p,reports(p),excelPaused)).join('')}</div>
        <p class="payout-note">Registre os valores informados pela operadora para ${label}. O demonstrativo não registra um depósito nem altera o caixa.</p>`;
      panel.onclick=async e=>{
        const btn=e.target.closest('[data-statement]');
        if(!btn)return;
        const {provider,statement,id}=btn.dataset;
        if(statement!=='view')return edit(panel,provider,reports(provider)[0],gym,statement==='excel',excelPaused);
        btn.disabled=true;
        try{await view(panel,id);}catch(err){notice(err.message);}finally{btn.disabled=false;}
      };
    }catch(err){
      panel.innerHTML=`<p class="empty" role="alert">${esc(err.message)} <button class="btn small" data-payout="reload">Tentar de novo</button></p>`;
    }
  }
  return {load,view};
}
