const day=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo'});
const time=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',timeStyle:'short'});
const providers=['TotalPass','Wellhub'];
const kinds={new:'Novos',duplicate:'Duplicados',review:'Para revisar',error:'Erros'};
const rowLabels={new:'Novo',duplicate:'Duplicado',review:'Para revisar',error:'Erro'};

export function showHistory(target,{unit,role,api,esc,providerTag,modal,dialog,notice,filters}){
  const canExport=role==='admin'||role==='demo';
  target.innerHTML=`<div class="heading history-head"><div><h1>Histórico de check-ins</h1>
    <p class="sub">${esc(unit.name)} · Horário de São Paulo</p></div>
    <div class="actions">${role==='admin'?'<button class="btn" id="history-import">Importar CSV</button>':''}
    ${canExport?'<a class="btn primary" id="history-export" hidden download>Exportar CSV</a>':''}</div></div>
    <section class="panel invoice-panel">
      <form class="invoice-filters history-filter" role="search" aria-label="Filtros do histórico">
        <label>Aluno<input type="search" name="q" maxlength="100" placeholder="Nome, ficha ou ID"></label>
        <label>Operadora<select name="provider"><option value="">Todas</option>${providers.map(p=>`<option>${p}</option>`).join('')}</select></label>
        <label>Situação<select name="status"><option value="">Todas</option></select></label>
        <label>Origem<select name="source"><option value="">Todas</option></select></label>
        <label>De<input type="date" name="from"></label><label>Até<input type="date" name="to"></label>
        <div class="actions"><button class="btn primary" type="submit">Filtrar</button><button class="btn" type="reset">Limpar</button></div>
      </form>
      <div class="history-results" aria-live="polite"></div>
    </section><div class="history-coverage"></div>`;
  const form=target.querySelector('form'),results=target.querySelector('.history-results');
  const download=target.querySelector('#history-export');
  const coverage=target.querySelector('.history-coverage');
  let request=0;
  function restore(){
    for(const input of form.elements)if(input.name)input.value=filters[input.name]||'';
  }
  function apply(){
    Object.assign(filters,Object.fromEntries(new FormData(form)),{page:1});
    load();
  }
  async function load(){
    const ticket=++request;
    if(download)download.hidden=true;
    coverage.replaceChildren();
    results.innerHTML='<p class="empty">Consultando histórico…</p>';
    try{
      const data=await api('history',null,filters);
      if(!target.isConnected||request!==ticket)return;
      for(const key of ['source','status']){
        const select=form.elements[key];
        if(select.options.length===1){
          for(const [value,label] of Object.entries(key==='status'?data.statuses:data.sources))select.add(new Option(label,value));
          select.value=filters[key]||'';
        }
      }
      if(download){
        download.href='/api/history.csv?'+new URLSearchParams({...filters,unit:unit.id});
        download.hidden=!data.count;
      }
      results.innerHTML=`<div class="invoice-totals"><strong>${data.count} ${data.count===1?'check-in':'check-ins'}</strong>
        ${data.count?`<span class="sub">Página ${data.page} de ${data.pages}</span>`:''}</div>
        ${data.count?`<div class="table-wrap"><table class="invoice-table history-table"><thead><tr>
        <th>Data e hora</th><th>Aluno</th><th>Operadora</th><th>Origem</th><th>Situação</th>
        </tr></thead><tbody>${data.rows.map(r=>`<tr>
        <td data-label="Data e hora">${day.format(r.at)} · ${time.format(r.at)}</td>
        <td data-label="Aluno"><strong>${esc(r.name||'Sem vínculo')}</strong><small>${r.student?'Ficha '+r.student:''}${r.suffix?(r.student?' · ':'')+'ID final '+esc(r.suffix):''}</small></td>
        <td data-label="Operadora">${providerTag(r.provider)}</td>
        <td data-label="Origem">${esc(data.sources[r.source])}</td>
        <td data-label="Situação"><span class="badge ${r.status}">${esc(data.statuses[r.status])}</span></td>
        </tr>`).join('')}</tbody></table></div>`:'<p class="empty">Nenhum check-in encontrado. Confira os filtros e a cobertura abaixo.</p>'}
        ${data.pages>1?`<div class="invoice-pagination">
          <button class="btn small" data-step="-1" ${data.page===1?'disabled':''}>Anterior</button>
          <span>${data.page} de ${data.pages}</span>
          <button class="btn small" data-step="1" ${data.page===data.pages?'disabled':''}>Próxima</button></div>`:''}`;
      for(const b of results.querySelectorAll('[data-step]'))b.onclick=()=>{
        filters.page=data.page+Number(b.dataset.step);load();form.closest('.panel').scrollIntoView({block:'start'});
      };
      coverage.innerHTML=`<h2>Cobertura da unidade</h2><p>Intervalo entre o primeiro e o último registro da API ou de importação. Simulações e homologações ficam de fora. Dias sem registro podem indicar falta de dados.</p>
        ${providers.map(p=>{
          const c=data.coverage.find(item=>item.provider===p);
          const gaps=c?.gaps?` · ${c.gaps} ${c.gaps===1?'dia':'dias'} sem registros`:'';
          return `<div>${providerTag(p)}<span>${c?day.format(c.first)+' a '+day.format(c.last)+gaps:'Sem histórico recebido'}</span></div>`;
        }).join('')}`;
    }catch(err){
      if(ticket!==request||!target.isConnected)return;
      results.innerHTML=`<p class="empty" role="alert">${esc(err.message)} <button class="btn small">Tentar novamente</button></p>`;
      results.querySelector('button').onclick=load;
    }
  }
  form.onsubmit=e=>{e.preventDefault();apply();};
  form.onreset=e=>{e.preventDefault();for(const field of form.elements)if(field.name)field.value='';apply();};
  form.onchange=e=>{if(e.target.matches('select'))apply();};
  form.oninput=()=>{if(download)download.hidden=true;};
  restore();load();
  if(role==='admin')target.querySelector('#history-import').onclick=()=>openImport();

  function openImport(){
    const example='unidade;operadora;id_aluno;data_hora;situacao;id_evento\r\n'+
      unit.id+';TotalPass;ID_DO_ALUNO;DD/MM/AAAA HH:MM;Confirmado;\r\n'+
      unit.id+';Wellhub;ID_DO_ALUNO;DD/MM/AAAA HH:MM;Confirmado;\r\n';
    modal('Importar check-ins',`<form class="history-upload">
      <strong>${esc(unit.name)} · Unidade ${unit.id}</strong>
      <p class="sub">Use o modelo do fithook. Substitua as linhas de exemplo por visitas confirmadas de dias anteriores, no horário de São Paulo. Use o ID do aluno na operadora e preserve os zeros iniciais. O ID do evento é opcional.</p>
      <a download="modelo-check-ins-${unit.id}.csv" href="data:text/csv;charset=utf-8,%EF%BB%BF${encodeURIComponent(example)}">Baixar modelo CSV</a>
      <label>Arquivo CSV em UTF-8<input required type="file" accept=".csv,text/csv"></label>
      <small class="sub">Até 512 KB e 3.000 linhas por arquivo.</small>
      <p class="error" role="alert"></p><button class="btn primary">Conferir arquivo</button></form>`);
    const upload=dialog.querySelector('.history-upload'),button=upload.querySelector('button');
    upload.onsubmit=async e=>{
      e.preventDefault();button.disabled=true;
      try{
        const file=upload.querySelector('input').files[0];
        if(!/\.csv$/i.test(file.name)||file.size>524288)throw Error('Selecione um CSV de até 512 KB.');
        const csv=await file.text();
        if(!upload.isConnected||!dialog.open||!target.isConnected)return;
        const data=await api('history/import',{csv});
        if(upload.isConnected&&dialog.open&&target.isConnected)preview(csv,data);
      }catch(err){upload.querySelector('.error').textContent=err.message;}
      finally{button.disabled=false;}
    };
  }
  function preview(csv,data){
    const {totals,records,first,last,fingerprint}=data;
    const ready=totals.new>0&&!totals.error;
    modal('Conferir importação',`<div class="history-preview">
      <strong>${esc(unit.name)} · Unidade ${unit.id}</strong>
      <p class="sub">${records.length} linhas ${first?'· '+day.format(first)+' a '+day.format(last):''}</p>
      <div class="history-counts">${Object.entries(kinds).map(([k,label])=>`<span><strong>${totals[k]}</strong>${label}</span>`).join('')}</div>
      <label>Exibir<select><option value="">Todas as linhas</option>${Object.entries(kinds).map(([k,label])=>`<option value="${k}">${label}</option>`).join('')}</select></label>
      <ul></ul><p class="sub">${totals.error?'Corrija os erros no arquivo antes de continuar.':!ready?'Nenhuma visita nova disponível.':'Só as linhas novas serão gravadas no histórico. A importação não confirma entradas nos aplicativos nem gera repasses.'}</p>
      <p class="error" role="alert"></p>
      <button class="btn" type="button">Trocar arquivo</button>
      ${ready?`<button class="btn primary" type="button">Confirmar ${totals.new} ${totals.new===1?'visita':'visitas'}</button>`:''}
    </div>`);
    const panel=dialog.querySelector('.history-preview'),select=panel.querySelector('select');
    select.onchange=()=>{
      const rows=records.filter(r=>!select.value||r.kind===select.value);
      panel.querySelector('ul').innerHTML=rows.map(r=>`<li><strong>Linha ${r.line} · ${rowLabels[r.kind]}</strong>
        <small>${esc([r.provider,r.name,r.student?'Ficha '+r.student:'',r.at?day.format(r.at)+' '+time.format(r.at):''].filter(Boolean).join(' · '))}</small>
        ${r.reason?`<span>${esc(r.reason)}</span>`:''}</li>`).join('')||'<li>Não há linhas nesta categoria.</li>';
    };
    select.onchange();
    panel.querySelector('button').onclick=openImport;
    if(ready)panel.querySelector('.primary').onclick=async()=>{
      for(const b of panel.querySelectorAll('button'))b.disabled=true;
      try{
        const result=await api('history/import',{csv,confirmation:fingerprint});
        if(!target.isConnected)return;
        if(panel.isConnected)dialog.close();
        form.reset();notice('Importação concluída. Visitas adicionadas: '+result.added+'.');
      }catch(err){
        panel.querySelector('.error').textContent=err.message;
        panel.querySelector('button').disabled=false;
      }
    };
  }
}
