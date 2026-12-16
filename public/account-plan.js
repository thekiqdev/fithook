const cycles={monthly:'Mensal',annual:'Anual'};
const period=cycle=>cycle==='annual'?'ano':'mês';
const labels={creating:'Registrando pedido',review:'Em conferência',pending:'Aguardando cobrança',
  PENDING:'Aguardando pagamento',CONFIRMED:'Pagamento confirmado',RECEIVED:'Pagamento recebido',
  RECEIVED_IN_CASH:'Pagamento recebido',OVERDUE:'Pagamento vencido',REFUNDED:'Estornado',DELETED:'Cobrança excluída'};
const paid=['CONFIRMED','RECEIVED','RECEIVED_IN_CASH'];

export function accountPlan(target,ui){
  const {subscription:s,access,esc,money,shortDate,icon,api,refresh,showPix,checkoutDialog,activateDialog,cancelDialog,modulesTab}=ui;
  const assignment=s.assignment;
  const extra=s.catalog.filter(m=>m.enabled&&m.extra_cents!=null).reduce((n,m)=>n+m.extra_cents,0);
  const trialEnd=access?.status==='trial'?access.end:!access&&assignment?.trial_ends>Date.now()?assignment.trial_ends:null;
  const endLabel=trialEnd?new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'America/Sao_Paulo'}).format(trialEnd):'';
  const price=(cents,cycle)=>`<strong>${money(cents)}</strong><span>/ ${period(cycle)}</span>`;
  const method=value=>value==='PIX'?'Pix':'Cartão de crédito';

  function card(plan,order=null){
    const isOrder=!!order;
    const charge=isOrder?order.charge:s.charge;
    const pending=charge?.open;
    const late=charge?.late;
    const label=pending?(late?'Pagamento vencido':'Aguardando pagamento'):isOrder?(labels[order.status]||'Em análise'):
      access?.blocked?'Regularização pendente':trialEnd?'Em teste':plan.price_cents===0?'Gratuito':'Ativo';
    const title=late?'Cobrança vencida':charge?'Próxima cobrança':trialEnd?'Fim do teste grátis':'Próxima cobrança';
    const value=charge?shortDate(charge.due):endLabel||(plan.price_cents===0?'Plano gratuito':'Sem data agendada');
    const note=charge?money(charge.cents)+' · '+method(charge.method):trialEnd?'Sem cobrança automática':
      isOrder?method(order.method):access?.blocked?'Consulte o suporte para regularizar.':'';
    return `<section class="membership" aria-label="${isOrder?'Assinatura de teste':'Plano atual'}">
      <div class="membership-info">
        <div class="membership-top">${icon('plans')} ${isOrder?'Assinatura de teste':'Plano atual'}
          <span class="membership-badge ${late||pending||access?.blocked?'attention':''}">${label}</span></div>
        <h2>${esc(plan.name)}</h2>
        <div class="membership-price">${price(plan.price_cents??plan.cents,plan.cycle)}</div>
        ${extra&&!isOrder?`<small>Adicionais ativos · ${money(extra)} / mês</small>`:''}
        ${isOrder?'<small>Homologação · nenhuma cobrança real</small>':''}
      </div>
      <div class="membership-dates">
        <p>${icon('calendar')}${title}</p><strong>${value}</strong>
        ${note?`<small>${note}</small>`:''}
        <div class="actions">
          <a href="#minha-conta/faturas">Ver faturas</a>
          ${!modulesTab&&assignment&&!access?.blocked?'<a href="#minha-conta/planos">Gerenciar módulos</a>':''}
        </div>
      </div>
    </section>`;
  }

  function picker(offers,sandbox){
    const available=Object.keys(cycles).filter(c=>offers.some(o=>o.cycle===c));
    let cycle=available[0];
    const paint=()=>{
      const rows=offers.filter(o=>o.cycle===cycle).sort((a,b)=>a.cents-b.cents);
      const panel=`<section class="panel membership-shop">
        <div class="panel-head"><h2>${sandbox?'Escolha o plano de teste':'Escolha seu plano'}</h2>
        ${available.length>1?`<div class="tabs" aria-label="Período">${available.map(c=>`<button data-period="${c}" aria-pressed="${c===cycle}" class="${c===cycle?'active':''}">${cycles[c]}</button>`).join('')}</div>`:''}</div>
        <div class="membership-options">${rows.map((q,i)=>{
          const days=q.cents?q.trial_days:0;
          const available=sandbox||!q.cents||days>0;
          const text=sandbox?'Simulação · primeiro vencimento em '+shortDate(q.due):days?days+(days===1?' dia grátis':' dias grátis')+' · sem cartão':q.cents?'Pagamento online indisponível':'Sem cobrança';
          const action=sandbox?'Selecionar plano':days?'Iniciar teste grátis':q.cents?'Pagamento indisponível':'Ativar plano gratuito';
          return `<article><small>${cycles[cycle]}</small><h3>${esc(q.name)}</h3>
            <div class="membership-price">${price(q.cents,q.cycle)}</div><p>${text}</p>
            <ul>${q.modules.map(name=>`<li>${icon('check')}${esc(name)}</li>`).join('')}</ul>
            <button class="btn primary" data-offer="${i}" ${available?'':'disabled'}>${action}</button></article>`;
        }).join('')}</div></section>`;
      const mount=target.querySelector('[data-picker]');
      mount.innerHTML=panel;
      for(const b of mount.querySelectorAll('[data-period]'))b.onclick=()=>{cycle=b.dataset.period;paint();mount.querySelector('[aria-pressed=true]').focus({preventScroll:true});};
      for(const b of mount.querySelectorAll('[data-offer]'))b.onclick=()=>{const q=rows[Number(b.dataset.offer)];sandbox?checkoutDialog(q):activateDialog(q);};
    };
    paint();
  }

  async function load(){
    const header=assignment?card(assignment):'';
    const review=s.onboarding?.checkout_at?'<a href="#cadastro/plano">Rever escolha</a>':'';
    target.innerHTML=header;
    if(assignment&&!s.checkout)return;
    target.insertAdjacentHTML('beforeend','<p class="sub membership-loading" role="status">Consultando assinatura…</p>');
    try{
      let order=null;
      if(s.checkout){
        ({order}=await api('billing/status'));
        if(!target.isConnected)return;
        if(order&&paid.includes(order.status)&&(s.onboarding||access?.blocked)){
          await refresh(false);
          if(!target.isConnected)return;
        }
      }
      if(order&&order.status!=='cancelled'){
        const separate=assignment&&access?.status!=='sandbox'&&
          (assignment.name!==order.name||assignment.cycle!==order.cycle||assignment.price_cents!==order.cents||s.charge);
        target.innerHTML=(separate?header:'')+card(order,order)+`<section class="panel billing-order">
          ${order.qr?'<div class="billing-pix"></div>':''}
          <div class="actions"><button class="btn small" data-refresh>${icon('clock')}Atualizar situação</button>
          ${order.canCancel?'<button class="btn small danger" data-cancel>Cancelar renovação de teste</button>':''}</div></section>`;
        if(order.qr)showPix(target,order.qr);
        target.querySelector('[data-refresh]').onclick=load;
        const cancel=target.querySelector('[data-cancel]');
        if(cancel)cancel.onclick=()=>cancelDialog(order);
        return;
      }
      let offers=[],sandbox=false,paused=false;
      if(s.checkout){
        ({offers}=await api('billing/plans'));
        sandbox=offers.length>0;
      }
      if(!sandbox&&!assignment&&!s.onboarding){
        const data=await api('public/plans');
        paused=data.paused;
        if(!paused)offers=data.plans.flatMap(p=>Object.keys(cycles).filter(c=>p[c+'_cents']!=null)
          .map(c=>({...p,cycle:c,cents:p[c+'_cents']})));
      }
      if(!target.isConnected)return;
      target.innerHTML=header;
      if(!offers.length){
        if(!assignment)target.innerHTML=`<section class="card membership-empty"><h2>Escolha seu plano</h2>
          <p class="sub">${paused?'Novas contratações estão pausadas.':'Nenhuma oferta disponível agora.'}</p>${review}</section>`;
        return;
      }
      target.insertAdjacentHTML('beforeend',`<div data-picker></div>${review}`);
      picker(offers,sandbox);
    }catch(err){
      if(!target.isConnected)return;
      target.innerHTML=header+`<div class="card"><p role="alert">${esc(err.message)}</p><button class="btn small" data-retry>Tentar novamente</button></div>`;
      target.querySelector('[data-retry]').onclick=load;
    }
  }
  load();
}
