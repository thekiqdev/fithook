const cycles={monthly:'Mensal',annual:'Anual'};
const period=cycle=>cycle==='monthly'?'mês':'ano';
const options=p=>Object.keys(cycles).filter(c=>p[c+'_cents']!=null);

export function signupScreens({app,brand,esc,icon,money,submit,api,refresh,create,environmentName}){
  function layout(step,title,subtitle,content,deferred=false){
    const steps=['Cadastro','Plano','TotalPass','Wellhub'];
    app.innerHTML=`<div class="join-flow">
      <div class="join-side">${brand}
        <ol aria-label="Etapas da contratação">${steps.map((label,i)=>deferred&&i===2?
          '<li aria-label="TotalPass adiada"><span>–</span>TotalPass</li>':
          `<li ${i+1===step?'aria-current="step"':''} class="${i+1<step?'done':''}"><span>${i+1<step?icon('check'):i+1}</span>${label}</li>`).join('')}</ol>
      </div>
      <main class="join-main">
        <div class="join-top">${step===1?'<a href="/">← Voltar ao início</a><button data-action="login">Já tenho conta</button>':'<span>Cadastro salvo</span><button data-action="logout">Sair e continuar depois</button>'}</div>
        <section><p class="join-progress">Etapa ${step} de 4</p><h1 tabindex="-1">${title}</h1>
          <p class="join-sub">${subtitle}</p>${content}</section>
      </main></div>`;
    window.scrollTo(0,0);
    app.querySelector('h1').focus({preventScroll:true});
  }
  function signup(plans,offer,cycle){
    const plan=plans.find(p=>p.id===offer&&options(p).includes(cycle));
    const preference=plan?{offer,cycle,revision:plan.revision}:{};
    const hint=plan?`<p class="join-choice">${icon('check')}<span><strong>${esc(plan.name)} · ${cycles[cycle]}</strong> · ${money(plan[cycle+'_cents'])}<small>Você pode mudar na próxima etapa.</small></span></p>`:
      offer?'<p class="join-choice">Essa oferta mudou. Escolha outra na próxima etapa.</p>':'';
    layout(1,'Crie sua conta','Cadastre seu negócio e a primeira unidade que você vai gerenciar.',
      `${plans.length?hint:'<p class="join-choice">Os planos serão publicados em breve. Você pode criar a conta agora e escolher o plano depois.</p>'}<form class="join-form">
      <label>Seu nome<input name="name" required maxlength="80" autocomplete="name" placeholder="Nome e sobrenome"></label>
      <label>E-mail<input type="email" name="email" required maxlength="254" autocomplete="email" placeholder="voce@exemplo.com"></label>
      <label>Senha<input type="password" name="password" required minlength="10" maxlength="128" autocomplete="new-password" placeholder="Pelo menos 10 caracteres"></label>
      <div class="join-pair">
        <label>Nome do negócio<input name="customerName" required maxlength="80" autocomplete="organization" placeholder="Ex. Arena Praia"></label>
        <label>Primeira unidade<input name="unitName" required maxlength="80" placeholder="Ex. Arena Praia Centro"></label>
      </div>
      <p class="error" role="alert"></p><button class="btn primary" type="submit">Criar conta e continuar →</button></form>`);
    const f=app.querySelector('.join-form');
    const {customerName,unitName}=f.elements;
    let custom=false;
    customerName.oninput=()=>{if(!custom)unitName.value=customerName.value;};
    unitName.oninput=()=>{custom=unitName.value!==customerName.value;};
    unitName.onblur=()=>{if(!unitName.value.trim()){unitName.value=customerName.value;custom=false;}};
    f.onsubmit=submit(data=>create({...data,preference}));
  }

  function selection(progress,customer,checkout){
    const {offers,offer,cycle,revision}=progress;
    const initial=offers.find(p=>p.id===offer&&p.revision===revision&&options(p).includes(cycle));
    const cards=offers.map((p,i)=>{
      const selected=initial===p;
      const trial=p.trial_days&&options(p).every(c=>p[c+'_cents']>0)?`${p.trial_days} ${p.trial_days===1?'dia':'dias'} de teste grátis`:'';
      return `<fieldset><legend>${esc(p.name)}</legend>${trial?`<small>${trial}</small>`:''}
        <div class="join-rates">${options(p).map(c=>`<label>
          <input type="radio" name="rate" value="${i}-${c}" required ${selected&&c===cycle?'checked':''}>
          <span>${cycles[c]}<strong>${money(p[c+'_cents'])} <em>/ ${period(c)}</em></strong></span></label>`).join('')}</div>
        ${p.modules.length?`<ul>${p.modules.map(m=>`<li>${icon('check')}${esc(m)}</li>`).join('')}</ul>`:'<p>Sem módulos incluídos</p>'}
      </fieldset>`;
    }).join('');
    layout(2,'Escolha seu plano',`Confira os recursos e o valor total de cada período para <strong>${esc(customer)}</strong>.`,
      offers.length?`${offer&&!initial?'<p class="join-choice">A oferta selecionada mudou. Confira as opções atualizadas.</p>':''}
        <form class="join-form">${cards}
        <div class="join-review" aria-live="polite"></div>
        <p class="error" role="alert"></p>
        <button class="btn primary" type="submit">Continuar →</button></form>`:
        '<div class="join-choice">Seu cadastro está salvo. Assim que os planos estiverem disponíveis, entre novamente para escolher o seu. Nenhum período de teste foi iniciado.</div><button class="btn" data-reload>Atualizar planos</button>');
    const form=app.querySelector('.join-form');
    if(!form){
      app.querySelector('[data-reload]').onclick=()=>location.reload();
      return;
    }
    const review=form.querySelector('.join-review'),next=form.querySelector('[type=submit]');
    function update(){
      const rate=form.elements.rate.value;
      next.disabled=!rate;
      if(!rate){review.textContent='Selecione um período para continuar.';return;}
      const [i,cycle]=rate.split('-'),p=offers[i],price=p[cycle+'_cents'];
      const days=price?p.trial_days:0;
      const summary=price===0?'Acesso gratuito para todas as unidades desta conta.':
        days?`Sem cartão e sem cobrança automática. O teste começa ao confirmar e dura ${days} ${days===1?'dia':'dias'}. Depois, o acesso aos módulos requer pagamento.`:
        checkout?'Sem teste grátis. Escolha Pix ou cartão no checkout de teste. Os módulos só serão liberados após a confirmação.':
        'O pagamento online ainda não está disponível. Escolha uma opção gratuita ou com período de teste, ou fale com o suporte do fithook.';
      review.innerHTML=`<strong>${esc(p.name)} · ${cycles[cycle]} · ${money(price)} / ${period(cycle)}</strong><p>${summary}</p>`;
      next.textContent=price===0?'Ativar plano gratuito →':days?`Iniciar ${days} ${days===1?'dia grátis':'dias grátis'} →`:checkout?'Continuar para pagamento →':'Pagamento indisponível';
      next.disabled=!!price&&!days&&!checkout;
    }
    form.onchange=update;update();
    form.onsubmit=submit(async({rate})=>{
      const [index,cycle]=rate.split('-'),p=offers[index];
      try{
        const result=await api('signup-confirm',{offer:p.id,cycle,revision:p.revision,checkoutAt:progress.checkout_at,accepted:true});
        history.replaceState(null,'',result.checkout?'/#minha-conta':'/');
      }catch(err){
        if(err.status!==409)throw err;
        const message=err.message;
        await refresh(true);
        const warning=app.querySelector('.join-form .error');
        if(warning)warning.textContent=message;
        return;
      }
      await refresh(true);
      window.scrollTo(0,0);
    });
  }
  function connection(state,setup){
    const {provider}=setup,tp=provider==='TotalPass';
    const info=state.connections.find(c=>c.provider===provider);
    const {ready,configured}=info,unit=state.unit;
    const guide=tp?'https://ajuda.totalpass.com.br/hc/pt-br/articles/19099708739611-Como-habilitar-a-integra%C3%A7%C3%A3o-com-meu-ERP':'https://wellhub.com/pt-br/partners/integrate-with-wellhub/';
    const next=tp?'Continuar para o Wellhub →':'Acessar painel →';
    const status=ready?'Conectada':!configured?'Aguardando configuração':info.bound?'Conexão incompleta':'Pronta para conectar';
    const event=info.lastReceived?'Último evento em '+new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(info.lastReceived)+'.':'Aguardando o primeiro evento de check-in.';
    const helper=ready?environmentName(info.environment)+' · '+event:
      !configured?(tp?'O suporte do fithook precisa concluir a configuração da TotalPass. Você pode seguir e conectar depois.':
        'O suporte do fithook precisa configurar o Gym ID liberado pelo Wellhub para esta unidade. Você pode seguir e conectar depois.'):
      tp?'No portal da TotalPass, copie a chave da unidade e cole abaixo.':
        'O Gym ID foi configurado para esta unidade. Confirme o vínculo para receber check-ins. Ambiente de '+environmentName(info.environment).toLowerCase()+'.';
    const title=ready?'Conexão configurada':tp?'Conecte a TotalPass':'Conecte o Wellhub';
    layout(tp?3:4,title,`Check-ins da unidade <strong>${esc(unit.name)}</strong>`,
      `<form class="join-form join-connect" autocomplete="off">
        <div class="join-operator">
          <div><img class="operator-logo" src="/${provider.toLowerCase()}.svg" alt="${provider}">
          <span class="${ready?'linked':!configured?'waiting':''}">${status}</span></div>
          <p>${esc(helper)}</p>
          ${ready?'':`<a href="${guide}" target="_blank" rel="noopener noreferrer">${tp?'Onde encontro a chave?':'Guia de integração do Wellhub'} ↗</a>`}
        </div>
        ${tp&&!ready?`<label>Chave da unidade<input name="placeKey" type="password" maxlength="256" autocomplete="off" required
          placeholder="${configured?'Cole a chave da TotalPass':'Disponível após a configuração'}" ${configured?'':'disabled'}></label>`:''}
        <p class="error" role="alert"></p>
        ${ready||configured?`<button type="submit" class="btn primary">${ready?next:'Conectar '+provider}</button>`:
          '<button type="button" class="btn" data-recheck>Verificar novamente</button>'}
        ${ready?'':`<button type="button" class="btn ${configured?'':'primary'}" data-later>Configurar depois${configured?'':' →'}</button>`}
        ${ready?'':'<small>Você pode concluir esta etapa em Integrações.</small>'}
      </form>`,setup.totalpass==='later');
    const form=app.querySelector('.join-connect'),error=form.querySelector('.error');
    const key=form.elements.placeKey,buttons=form.querySelectorAll('button');
    let busy=false;
    async function run(button,action){
      if(busy)return;
      const original=button.textContent;
      busy=true;
      for(const b of buttons)b.disabled=true;
      error.textContent='';
      button.textContent=action==='connect'?'Conectando…':action==='check'?'Verificando…':'Continuando…';
      const data={signupUnit:unit.id,provider};
      try{
        if(action==='connect'){
          const placeKey=key?.value.trim();
          if(key){key.value='';key.disabled=true;}
          if(tp&&!placeKey){error.textContent='Informe a chave da unidade.';return;}
          await api('connect-operator',{...data,placeKey});
        }else if(action!=='check'){
          await api('signup-connection',{...data,action});
        }
        if(form.isConnected){
          await refresh(true);
          if(action==='check'){
            const pending=app.querySelector('.join-connect [data-recheck]');
            if(pending)pending.textContent='Ainda pendente · Verificar novamente';
          }
        }
      }catch(err){
        if(!form.isConnected)return;
        if(err.status===403||err.status===409||action==='connect'&&!err.status){
          try{await refresh(true);}catch{}
        }
        const current=app.querySelector('.join-connect');
        if(!current||current.dataset.provider!==provider||action==='connect'&&current.querySelector('.linked'))return;
        const message=err.status?err.message:'Não foi possível confirmar a conexão. Confira sua rede e tente novamente.';
        current.querySelector('.error').textContent=tp&&/chave|autenticou/i.test(message)?'Revise a chave da unidade. '+message:message;
      }finally{
        busy=false;
        if(key)key.disabled=!configured;
        for(const b of buttons)b.disabled=false;
        button.textContent=original;
      }
    }
    form.dataset.provider=provider;
    form.onsubmit=e=>{e.preventDefault();run(e.submitter||form.querySelector('[type=submit]'),ready?'connected':'connect');};
    const later=form.querySelector('[data-later]'),recheck=form.querySelector('[data-recheck]');
    if(later)later.onclick=()=>run(later,'later');
    if(recheck)recheck.onclick=()=>run(recheck,'check');
  }
  return {signup,selection,connection};
}
