const features = [
  {icon:'check',title:'Check-ins',unit:'Equipe Jiu-Jítsu',description:'O aluno faz o check-in na TotalPass ou no Wellhub. Assim que você registra a presença, o fithook envia a confirmação automaticamente.',
    heading:'Entradas de hoje',columns:['Aluno','Origem','Situação'],rows:[
      ['Ana Lima','TotalPass','Confirmado'],['Bia Santos','Wellhub','Confirmado'],['Léo Ramos','Particular','Confirmado'],['Rafa Costa','TotalPass','Confirmado']]},
  {icon:'calendar',title:'Agenda',unit:'Arena Futevôlei',description:'Consulte as reservas recebidas pelas integrações e acompanhe os cancelamentos antes de preparar a aula.',
    heading:'Reservas de hoje',columns:['Aluno','Horário','Situação'],rows:[
      ['Bia Santos','07:00','Confirmada'],['Léo Ramos','08:00','Cancelada'],['Ana Lima','16:30','Confirmada'],['Rafa Costa','18:00','Confirmada']]},
  {icon:'users',title:'Alunos',unit:'Arena Futevôlei',description:'Encontre o contato de WhatsApp, consulte o plano de cada aluno e acompanhe o ranking de frequência do mês.',
    heading:'Ranking do mês',columns:['Aluno','Posição','Presenças'],rows:[
      ['Bia Santos','1º','14 aulas'],['Rafa Costa','2º','12 aulas'],['Ana Lima','3º','10 aulas'],['Léo Ramos','4º','8 aulas']]},
  {icon:'layers',title:'Planos de aula',unit:'Boxe particular',description:'Crie mensalidades e aulas avulsas, registre os pagamentos por Pix e acompanhe o saldo de aulas particulares.',
    heading:'Planos da turma',columns:['Aluno','Plano','Saldo'],rows:[
      ['Léo Ramos','Avulsa','1 aula'],['Ana Lima','Mensal','6 aulas'],['Bia Santos','Mensal','4 aulas'],['Rafa Costa','Avulsa','2 aulas']]},
  {icon:'plans',title:'Pagamento online',unit:'Arena Futevôlei',demo:paymentDemo,
    description:'Veja como seria receber a mensalidade de um aluno por Pix ou cartão. Hoje, a unidade registra os pagamentos de aulas por Pix manualmente.'}
];

const classes = [
  {title:'Futevôlei',photo:'turma-futevolei',alt:'Treino de futevôlei na areia',visit:'Lucas Reis · TotalPass · 18h02'},
  {title:'Jiu-jítsu',photo:'jiu-jitsu',alt:'Professor orientando um aluno no tatame',visit:'Caio Dias · Wellhub · 19h01'},
  {title:'Personal',photo:'boxe',alt:'Aula particular de boxe',visit:'Ana Lima · TotalPass · 07h05'}
];

function paymentDemo(panel,{icon,avatar,money}){
  const amount=money(15000);
  panel.insertAdjacentHTML('beforeend',`<div class="lp-payment">
    <div class="lp-payment-heading"><h3>Mensalidade de futevôlei</h3><span>Prévia</span></div>
    <div class="lp-payment-student">
      <div class="person">${avatar('Ana Lima',1)}Ana Lima</div><strong>${amount}</strong>
    </div>
    <fieldset><legend>Forma de pagamento</legend>
      <label><input type="radio" name="lp-method" value="Pix" checked>Pix</label>
      <label><input type="radio" name="lp-method" value="cartão de crédito">Cartão de crédito</label>
    </fieldset>
    <div class="lp-result" role="status"></div>
    <button type="button" class="lp-button">Simular pagamento</button>
    <small>Simulação sem cobrança real</small>
  </div>`);
  const methods=panel.querySelector('fieldset');
  const result=panel.querySelector('.lp-result');
  const action=panel.querySelector('.lp-payment button');
  action.onclick=()=>{
    const confirmed=!methods.hidden;
    const method=methods.querySelector(':checked').value;
    methods.hidden=confirmed;
    result.innerHTML=confirmed?`<span>${icon('check')}</span><div><strong>Pagamento confirmado</strong><p>${amount} por ${method}</p></div>`:'';
    action.textContent=confirmed?'Simular novamente':'Simular pagamento';
  };
}

function animateCheckin(panel,render){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let timer;
  function update(stage){
    panel.dataset.stage=stage;
    render(stage);
  }
  function play(){
    observer.disconnect();
    clearTimeout(timer);
    if(reduced.matches)return update('done');
    update('new');
    timer=setTimeout(()=>{
      update('sending');
      timer=setTimeout(()=>update('done'),1600);
    },1650);
  }
  const observer=new IntersectionObserver(([entry])=>{
    if(!panel.isConnected){observer.disconnect();return;}
    if(entry.intersectionRatio<0.4)return;
    play();
  },{threshold:0.4});
  if(reduced.matches)update('done');
  else {
    update('ready');
    observer.observe(panel);
  }
  return {play,stop:()=>{observer.disconnect();clearTimeout(timer);}};
}

function checkinDemo(panel,icon){
  const status=panel.querySelector('tbody .badge');
  const message=panel.querySelector('.lp-event');
  const animation=animateCheckin(panel,stage=>{
    const [badge,title,subtitle]=stage==='done'?['Confirmado','Check-in confirmado','Ana Lima · TotalPass']:
      stage==='sending'?['Validando…','Presença registrada','Enviando confirmação à TotalPass']:
      ['Recebido','Novo check-in de Ana Lima','TotalPass · Aguardando presença'];
    status.classList.toggle('confirmed',stage==='done');
    status.textContent=badge;
    message.innerHTML=`<span>${icon(stage==='done'?'check':'clock')}</span><div><strong>${title}</strong><small>${subtitle}</small></div>`;
  });
  panel.querySelector('.lp-replay').onclick=animation.play;
  return animation.stop;
}

function classDemo(section,icon){
  const buttons=section.querySelectorAll('button');
  const figure=section.querySelector('figure');
  const photo=figure.querySelector('img');
  const message=figure.querySelector('.lp-event');
  let selected=classes[0];
  const animation=animateCheckin(figure,stage=>{
    const title=stage==='done'?'Check-in validado':stage==='sending'?'Enviando confirmação':'Check-in recebido';
    message.innerHTML=`<span>${icon(stage==='done'?'check':'clock')}</span><div><strong>${title}</strong><small>${selected.visit}</small></div>`;
  });
  buttons.forEach((button,i)=>button.onclick=()=>{
    selected=classes[i];
    buttons.forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
    photo.src=`/${selected.photo}.webp`;
    photo.alt=selected.alt;
    animation.play();
  });
}

const questions = [
  ['Dou aulas particulares. Posso usar o fithook?', 'Sim. Você pode cadastrar seus alunos, criar planos mensais ou aulas avulsas e registrar cada presença pelo celular.'],
  ['Como conecto a TotalPass e o Wellhub?', 'Em Integrações, escolha a operadora e siga o guia da unidade. A ativação depende do credenciamento e da liberação de acesso pela operadora.'],
  ['O que acontece quando um aluno faz check-in?', 'Com a integração ativa, o fithook recebe o check-in. Ao registrar a chegada de um aluno vinculado, a equipe envia a confirmação à operadora. O painel sinaliza o que ainda precisa de atenção.'],
  ['Posso gerenciar mais de uma unidade?', 'Sim. Adicione outra unidade pelo seletor no topo do painel. Cada local tem sua própria lista de alunos, agenda e conexões.'],
  ['Preciso instalar um aplicativo?', 'Você acessa o fithook pelo navegador do celular ou do computador. A equipe pode entrar com seus próprios convites.']
];

function planCard(plan,{icon,esc,money,signup,canChoose}){
  const card=document.createElement('article');
  const cycles=[['monthly','Mensal'],['annual','Anual']].filter(([key])=>plan[key+'_cents']!=null);
  const {monthly_cents:monthly,annual_cents:annual}=plan;
  const saving=monthly>0&&annual>0?Math.max(0,12*monthly-annual):0;
  const discount=saving?Math.floor(100*saving/(12*monthly)):0;
  card.innerHTML=`
    <div class="lp-rate">
      <div class="lp-rate-title">
        <h3><span class="logomark" aria-hidden="true"><i></i><i></i><i></i></span>${esc(plan.name)}</h3>
        <span class="lp-trial" hidden></span>
      </div>
      <div class="lp-cycles" role="group" aria-label="Período do plano ${esc(plan.name)}" ${cycles.length===1?'hidden':''}>
        ${cycles.map(([key,label])=>`<button type="button" class="lp-period" data-cycle="${key}">${label}${key==='annual'&&discount?`<span>−${discount}%</span>`:''}</button>`).join('')}
      </div>
      <div class="lp-amount" aria-live="polite" aria-atomic="true"></div>
    </div>
    <div class="lp-benefits">
      ${plan.modules.length?`<h4>O que está incluído</h4>
        <ul>${plan.modules.map(name=>`<li>${icon('check')}${esc(name)}</li>`).join('')}</ul>`:''}
      ${canChoose?`<button class="lp-button" data-action="signup" data-offer="${esc(plan.id)}"></button>`:signup('Criar conta')}
    </div>`;
  const buttons=card.querySelectorAll('.lp-period');
  const trial=card.querySelector('.lp-trial');
  const cta=card.querySelector('.lp-button');
  function select(key){
    for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.cycle===key));
    const cents=plan[key+'_cents'];
    const days=cents>0?plan.trial_days:0;
    trial.hidden=!days;
    trial.innerHTML=days?`${icon('clock')}${days} ${days===1?'dia':'dias'} grátis`:'';
    const yearly=key==='annual';
    const detail=yearly&&cents>0?`Equivale a ${money(Math.round(cents/12))} por mês.`:
      saving?`Economize ${money(saving)} com o plano anual.`:'';
    card.querySelector('.lp-amount').innerHTML=`
      <p>${cents?`<strong>${money(cents)}</strong> / ${yearly?'ano':'mês'}`:'<strong>Grátis</strong>'}</p>
      ${detail?`<small>${detail}</small>`:''}`;
    if(canChoose)cta.textContent=days?'Começar teste grátis':'Escolher este plano';
  }
  for(const button of buttons)button.onclick=()=>select(button.dataset.cycle);
  select(cycles[0][0]);
  return card;
}

export function showLanding(app,{brand,icon,avatar,esc,money,signedIn,phoneLink}) {
  const signup=label=>signedIn?'<a class="lp-button" href="/">Abrir painel</a>':`<button class="lp-button" data-action="signup">${label}</button>`;
  app.innerHTML=`<div class="landing" id="inicio">
    <header class="lp-header"><div class="lp-wrap">
      <a href="#inicio" aria-label="fithook, início">${brand}</a>
      <nav aria-label="Sobre o fithook" id="lp-links">
        <a href="#recursos">Recursos</a><a href="#conexoes">Na prática</a><a href="#precos">Planos</a><a href="#duvidas">Dúvidas</a>
      </nav>
      <div class="lp-actions">${signedIn?'':'<button data-action="login">Entrar</button>'}${signup('Criar conta')}
      </div>
      </div></header>
      <nav class="mobile-nav" aria-label="Atalhos do site">
        ${phoneLink('#inicio','Início','today',true)}${phoneLink('#recursos','Recursos','layers')}${phoneLink('#precos','Planos','plans')}
        <button type="button" data-action="public-menu" aria-haspopup="dialog"><span>${icon('more')}</span><b>Mais</b></button>
      </nav>
    <main>
      <section class="lp-hero">
        <img src="/futevolei.webp" width="1859" height="846" alt="Professor de futevôlei orientando uma turma na quadra de areia" fetchpriority="high">
        <div class="lp-wrap">
          <div class="lp-copy">
            <h1>Menos cliques.<br><em>Mais treino.</em></h1>
            <p>Check-ins automáticos, reservas e planos de aula para professores particulares, escolinhas e pequenas academias.</p>
            <div class="lp-actions">${signup('Criar minha conta')}<a class="lp-watch" href="#recursos"><span></span>Ver demonstração</a></div>
          </div>
          <div class="lp-confirm" aria-hidden="true"><span>${icon('check')}</span><div><strong>Check-in confirmado</strong><small>Futevôlei · TotalPass</small></div></div>
        </div>
      </section>
      <div class="lp-band"><div class="lp-wrap"><span>Integrações com</span>
        <img class="lp-total" src="/totalpass.svg" alt="TotalPass" width="198" height="22"><i></i>
        <img class="lp-well" src="/wellhub.svg" alt="Wellhub" width="168" height="31">
      </div></div>
      <section class="lp-wrap lp-section lp-features" id="recursos">
        <div><p class="lp-label">Recursos</p><h2>Sua turma em um só painel.</h2>
          <div class="lp-switch" role="group" aria-label="Explorar recursos">${features.map((f,index)=>`<button data-feature="${index}" aria-pressed="${index===0}">${icon(f.icon)}${f.title}</button>`).join('')}</div>
          <p class="lp-description" aria-live="polite"></p>
        </div>
        <div class="lp-example"><div class="lp-preview"></div><small>Demonstração com dados fictícios</small></div>
      </section>
      <section class="lp-connect" id="conexoes"><div class="lp-wrap lp-section">
        <div>
          <p class="lp-label">O fithook na prática</p>
          <h2>Você dá aula.<br><em>O fithook valida.</em></h2>
          <p class="lp-benefit">O aluno faz o check-in no app da TotalPass ou do Wellhub. Com a presença verificada, o fithook envia a confirmação automaticamente. Você segue com o treino.</p>
          <div class="lp-switch" role="group" aria-label="Ver exemplo por modalidade">
            ${classes.map((item,i)=>`<button aria-pressed="${i===0}">${item.title}</button>`).join('')}
          </div>
        </div>
        <figure>
          <img src="/${classes[0].photo}.webp" loading="lazy" alt="${classes[0].alt}">
          <figcaption><div class="lp-event" role="status" aria-label="Simulação de check-in" aria-atomic="true"></div></figcaption>
        </figure>
      </div></section>
      <section class="lp-wrap lp-section lp-pricing" id="precos">
        <p class="lp-label">Planos do fithook</p><h2>Escolha o plano da sua equipe.</h2>
        <div class="lp-offers"><span role="status">Consultando planos…</span></div>
      </section>
      <section class="lp-wrap lp-section lp-faq" id="duvidas"><h2>Perguntas frequentes</h2>
        <div>${questions.map(([q,a])=>`<details><summary>${q}${icon('plus')}</summary><p>${a}</p></details>`).join('')}</div>
      </section>
      <section class="lp-end"><div class="lp-wrap"><h2>Pronto para a próxima aula?</h2>${signup('Criar minha conta')}</div></section>
    </main>
    <footer class="lp-wrap"><a href="#inicio">${brand}</a><span>© ${new Date().getFullYear()} fithook</span></footer>
  </div>`;
  const root=app.querySelector('.landing');
  const dock=root.querySelector('.mobile-nav');
  const sections=new IntersectionObserver(entries=>{
    if(!root.isConnected){sections.disconnect();return;}
    for(const entry of entries){
      if(!entry.isIntersecting)continue;
      const hash='#'+(entry.target.id||'inicio');
      dock.querySelector('[aria-current]')?.removeAttribute('aria-current');
      (dock.querySelector(`[href="${hash}"]`)||dock.querySelector('button')).setAttribute('aria-current','location');
    }
  },{rootMargin:'-15% 0px -45% 0px'});
  for(const section of root.querySelectorAll('main>section[id],.lp-hero'))sections.observe(section);

  const options=root.querySelectorAll('[data-feature]');
  let stopDemo;
  function preview(index){
    stopDemo?.();
    stopDemo=null;
    const feature=features[index];
    for(const option of options)option.setAttribute('aria-pressed',String(Number(option.dataset.feature)===index));
    root.querySelector('.lp-description').textContent=feature.description;
    const panel=root.querySelector('.lp-preview');
    delete panel.dataset.stage;
    panel.innerHTML=`<div class="lp-preview-top">${brand}<span>${icon('pin')} ${feature.unit}</span></div>`;
    if(feature.demo){
      feature.demo(panel,{icon,avatar,money});
      return;
    }
    panel.insertAdjacentHTML('beforeend',`
      ${index===0?`<div class="lp-flow"><div class="lp-event" role="status" aria-atomic="true"></div>
        <button class="lp-replay" aria-label="Rever animação do check-in">Rever</button></div>`:''}
      <h3>${feature.heading}</h3><table><thead><tr>${feature.columns.map(label=>`<th>${label}</th>`).join('')}</tr></thead>
      <tbody>${feature.rows.map(([name,source,status],i)=>`<tr><td><div class="person">${avatar(name,i+1)}${name}</div></td><td>${source}</td>
        <td>${index<2?`<span class="badge ${status.startsWith('Confirmad')?'confirmed':''}">${status}</span>`:status}</td></tr>`).join('')}</tbody></table>`);
    if(index===0)stopDemo=checkinDemo(panel,icon);
  }
  options.forEach((option,i)=>option.onclick=()=>preview(i));
  classDemo(root.querySelector('.lp-connect'),icon);
  root.querySelector('.lp-watch').onclick=()=>preview(0);
  preview(0);

  const offers=root.querySelector('.lp-offers');
  async function loadPlans(){
    try{
      const response=await fetch('/api/public/plans');
      if(!response.ok)throw new Error();
      const {plans,onboarding}=await response.json();
      if(!root.isConnected)return;
      if(plans.length)offers.replaceChildren(...plans.map(plan=>planCard(plan,{icon,esc,money,signup,canChoose:onboarding&&!signedIn})));
      else offers.innerHTML=`<div><p>Os planos serão publicados em breve.</p>${signup('Criar conta')}</div>`;
    }catch{
      offers.innerHTML='<div><p role="alert">Não foi possível carregar os planos.</p><button class="lp-button">Tentar novamente</button></div>';
      offers.querySelector('button').onclick=loadPlans;
    }
  }
  loadPlans();
  const anchor=location.hash.slice(1);
  if(anchor && root.contains(document.getElementById(anchor)))document.getElementById(anchor).scrollIntoView();
}
