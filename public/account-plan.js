const cycles={monthly:'Mensal',annual:'Anual'};
const period=cycle=>cycle==='annual'?'ano':'mês';
const labels={creating:'Registrando pedido',review:'Em conferência',pending:'Aguardando cobrança',
  PENDING:'Aguardando pagamento',CONFIRMED:'Pagamento confirmado',RECEIVED:'Pagamento recebido',
  RECEIVED_IN_CASH:'Pagamento recebido',OVERDUE:'Pagamento vencido',REFUNDED:'Estornado',DELETED:'Cobrança excluída'};
const paid=['CONFIRMED','RECEIVED','RECEIVED_IN_CASH'];

export function accountPlan(target,ui){
  const {subscription:s,access,esc,money,shortDate,icon,api,refresh,showPix,checkoutDialog,activateDialog,cancelDialog,modulesTab}=ui;
  const live=s.checkout&&s.billingEnvironment==='production';
  const assignment=s.assignment;
  const extra=s.catalog.filter(m=>m.enabled&&m.extra_cents!=null).reduce((n,m)=>n+m.extra_cents,0);
  const trialEnd=access?.status==='trial'?access.end:!access&&assignment?.trial_ends>Date.now()?assignment.trial_ends:null;
  const endLabel=trialEnd?new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'America/Sao_Paulo'}).format(trialEnd):'';
  const price=(cents,cycle)=>`<strong>${money(cents)}</strong><span>/ ${period(cycle)}</span>`;
  const method=value=>value==='PIX'?'Pix':'Cartão de crédito';

  function card(plan,order=null){
    const isOrder=!!order;
    const test=isOrder&&order.environment==='sandbox';
    const charge=isOrder?order.charge:s.charge;
    const pending=charge?.open;
    const late=charge?.late;
    const label=pending?(late?'Pagamento vencido':order?.authorization==='ACTIVE'?'Débito automático':order?.method==='CREDIT_CARD'?'Aguardando cobrança':'Aguardando pagamento'):isOrder?(labels[order.status]||'Em análise'):
      access?.blocked?'Regularização pendente':trialEnd?'Em teste':plan.price_cents===0?'Gratuito':'Ativo';
    const title=late?'Cobrança vencida':charge?'Próxima cobrança':trialEnd?'Fim do teste grátis':'Próxima cobrança';
    const value=charge?shortDate(charge.due):endLabel||(plan.price_cents===0?'Plano gratuito':'Sem data agendada');
    const note=charge?money(charge.cents)+' · '+method(charge.method):trialEnd?'Sem cobrança automática':
      isOrder?method(order.method):access?.blocked?'Consulte o suporte para regularizar.':'';
    return `<section class="membership" aria-label="${test?'Assinatura de teste':isOrder&&!assignment?'Assinatura':'Plano atual'}">
      <div class="membership-info">
        <div class="membership-top">${icon('plans')} ${test?'Assinatura de teste':isOrder&&!assignment?'Assinatura':'Plano atual'}
          <span class="membership-badge ${late||pending||access?.blocked?'attention':''}">${label}</span></div>
        <h2>${esc(plan.name)}</h2>
        <div class="membership-price">${price(plan.price_cents??plan.cents,plan.cycle)}</div>
        ${extra&&(!isOrder||assignment&&!test)?`<small>Adicionais ativos · ${money(extra)} / mês</small>`:''}
        ${test?'<small>Homologação · nenhuma cobrança real</small>':''}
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

  function picker(offers,checkout){
    const sandbox=checkout&&!live;
    const available=Object.keys(cycles).filter(c=>offers.some(o=>o.cycle===c));
    let cycle=available[0];
    const paint=()=>{
      const rows=offers.filter(o=>o.cycle===cycle).sort((a,b)=>a.cents-b.cents);
      const panel=`<section class="panel membership-shop">
        <div class="panel-head"><h2>${sandbox?'Escolha o plano de teste':'Escolha seu plano'}</h2>
        ${available.length>1?`<div class="tabs" aria-label="Período">${available.map(c=>`<button data-period="${c}" aria-pressed="${c===cycle}" class="${c===cycle?'active':''}">${cycles[c]}</button>`).join('')}</div>`:''}</div>
        <div class="membership-options">${rows.map((q,i)=>{
          const days=q.cents?q.trial_days:0;
          const available=checkout||live||!q.cents||days>0;
          const text=checkout?(sandbox?'Simulação · ':'')+'Primeiro vencimento em '+shortDate(q.due):days?days+(days===1?' dia grátis':' dias grátis')+' · sem cartão':q.cents?live?'Pix ou cartão de crédito':'Pagamento online indisponível':'Sem cobrança';
          const action=checkout?'Escolher pagamento':days?'Iniciar teste grátis':q.cents?live?'Continuar para pagamento':'Pagamento indisponível':'Ativar plano gratuito';
          return `<article><small>${cycles[cycle]}</small><h3>${esc(q.name)}</h3>
            <div class="membership-price">${price(q.cents,q.cycle)}</div><p>${text}</p>
            <ul>${q.modules.map(name=>`<li>${icon('check')}${esc(name)}</li>`).join('')}</ul>
            <button class="btn primary" data-offer="${i}" ${available?'':'disabled'}>${action}</button></article>`;
        }).join('')}</div></section>`;
      const mount=target.querySelector('[data-picker]');
      mount.innerHTML=panel;
      for(const b of mount.querySelectorAll('[data-period]'))b.onclick=()=>{cycle=b.dataset.period;paint();mount.querySelector('[aria-pressed=true]').focus({preventScroll:true});};
      for(const b of mount.querySelectorAll('[data-offer]'))b.onclick=()=>{const q=rows[Number(b.dataset.offer)];checkout?checkoutDialog(q):activateDialog(q);};
    };
    paint();
  }

  async function load(updated){
    const header=assignment?card(assignment):'';
    const review=s.onboarding?.checkout_at?'<a href="#cadastro/plano">Rever escolha</a>':'';
    target.innerHTML=header;
    if(assignment&&!s.checkout)return;
    target.insertAdjacentHTML('beforeend','<p class="sub membership-loading" role="status">Consultando assinatura…</p>');
    try{
      let order=updated;
      if(s.checkout){
        if(!order)({order}=await api('billing/status'));
        if(!target.isConnected)return;
        if(order&&paid.includes(order.status)&&(s.onboarding||access?.blocked)){
          await refresh(false);
          if(!target.isConnected)return;
        }
      }
      if(order&&order.status!=='cancelled'){
        const separate=assignment&&!['sandbox','paid'].includes(access?.status)&&
          (assignment.name!==order.name||assignment.cycle!==order.cycle||assignment.price_cents!==order.cents);
        const pixStatus={ACTIVE:'Pix Automático autorizado no banco. As próximas cobranças serão debitadas no vencimento.',
          CREATED:'Após pagar ou agendar, autorize os próximos débitos no aplicativo do banco.',
          CANCELLED:'Autorização cancelada. Pague os próximos vencimentos manualmente.',
          EXPIRED:'Autorização expirada. Pague os próximos vencimentos manualmente.',
          REFUSED:'O banco não confirmou a autorização. Confira o pagamento da fatura.'};
        const explanation=order.automatic?pixStatus[order.authorization]||'Autorização em consulta. Confira a situação no banco antes de pagar.':
          order.method==='PIX'?'Pague cada vencimento com um novo código Pix.':'Cobrança automática no cartão de crédito.';
        target.innerHTML=(separate?header:'')+card(order,order)+`<section class="panel billing-order">
          <div class="renewal">
            ${order.canSwitch?`<label class="pix-switch"><input type="checkbox" role="switch" ${order.automatic?'checked':''} data-pix-mode>Pix Automático</label>`:
              `<strong>${order.automatic?'Pix Automático':method(order.method)}</strong>`}
            <p>${explanation}</p>
            ${order.canSwitch?'<small>Ao trocar, descarte o código anterior. Se já pagou ou agendou, atualize a situação.</small>':''}
          </div>
          ${order.qr?'<div class="billing-pix"></div>':''}
          <div class="actions"><button class="btn small" data-refresh>${icon('clock')}Atualizar situação</button>
          ${order.canCancel?'<button class="btn small danger" data-cancel>Cancelar renovação</button>':''}</div></section>`;
        if(order.qr)showPix(target,order.qr);
        const toggle=target.querySelector('[data-pix-mode]');
        if(toggle)toggle.onchange=async()=>{
          const automatic=toggle.checked;
          const area=target.querySelector('.billing-order');
          area.innerHTML='<p role="status">Atualizando o QR Code e o Pix copia e cola…</p>';
          try{
            const data=await api('billing/pix-mode',{id:order.id,automatic});
            if(target.isConnected)await load(data.order);
          }catch(err){
            if(!target.isConnected)return;
            area.innerHTML=`<p role="alert">${esc(err.message)} Use apenas o código exibido após atualizar.</p><button class="btn" data-reload>Atualizar situação</button>`;
            area.querySelector('[data-reload]').onclick=()=>load();
          }
        };
        target.querySelector('[data-refresh]').onclick=()=>load();
        const cancel=target.querySelector('[data-cancel]');
        if(cancel)cancel.onclick=()=>cancelDialog(order);
        return;
      }
      let offers=[],checkout=false,paused=false;
      if(s.checkout){
        ({offers}=await api('billing/plans'));
        checkout=offers.length>0;
      }
      if(!checkout&&!assignment&&!s.onboarding){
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
      picker(offers,checkout);
    }catch(err){
      if(!target.isConnected)return;
      target.innerHTML=header+`<div class="card"><p role="alert">${esc(err.message)}</p><button class="btn small" data-retry>Tentar novamente</button></div>`;
      target.querySelector('[data-retry]').onclick=()=>load();
    }
  }
  load();
}
