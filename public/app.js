import {showHistory} from './history.js';
import {showLanding} from './landing.js';
import {signupScreens} from './onboarding.js';
import {firstAccess,realVisit} from './first-access.js';
import {showForecast} from './forecast.js';
import {showClosing} from './closing.js';
import {showInvoices} from './invoices.js';
import {accountPlan} from './account-plan.js';
import { maskWhatsApp, whatsappDigits } from './whatsapp.js';

const $ = selector => document.querySelector(selector);
const app = $('#app'), dialog = $('#dialog'), formContent = $('#form-content');
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const paths = {
  profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/>',
  more:'<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4.7 2.5Q12 12.5 12 14m0 3h.01"/>',
  wallet:'<path d="M20 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5m18 6h-5a3 3 0 1 0 0 6h5m-5-3h.1"/>',
  today:'<path d="M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  search:'<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  sliders:'<path d="M3 6h4m4 0h10M3 18h10m4 0h4M3 12h12m4 0h2"/><circle cx="9" cy="6" r="2"/><circle cx="17" cy="12" r="2"/><circle cx="15" cy="18" r="2"/>',
  bill:'<path d="M5 3v18l3-2 4 2 4-2 3 2V3l-3 2-4-2-4 2-3-2Zm4 6h6m-6 5h5"/>',
  repasses:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h4"/>',
  settings:'<path d="M3 7h7m4 0h7M3 17h11m4 0h3"/><circle cx="12" cy="7" r="2"/><circle cx="16" cy="17" r="2"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  edit:'<path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15z"/>',
  whatsapp:'<path d="M20.8 11.6a9 9 0 0 1-13.2 8l-5 1.4 1.4-4.8a9 9 0 1 1 16.8-4.6Z"/><path fill="currentColor" stroke="none" d="M8.4 6.6c-.7 0-1.4 1-1.4 2 0 2.4 3.6 6.8 7.4 7.3 1.4.2 2.4-.9 2.5-1.8 0-.3 0-.5-.3-.6l-2-1c-.2-.1-.4-.1-.6.2l-.8.9c-.2.2-.4.1-.6 0-1.6-.7-2.6-1.7-3.3-3-.1-.2-.1-.3.1-.5l.7-.9c.1-.2.1-.4 0-.6L9.2 7c-.1-.4-.4-.4-.8-.4Z"/>',
  home:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  users:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/>',
  link:'<path d="m10 14 4-4m-5-2 2-2a5 5 0 0 1 7 7l-2 2m-1 1-2 2a5 5 0 0 1-7-7l2-2"/>',
  plans:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M7 15h5"/>',
  ranking:'<path d="M4 20v-7h5v7m0 0V5h6v15m0 0v-10h5v10M2 20h20"/>',
  pin:'<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  check:'<path d="m4 12 5 5 11-11"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  directory:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h2m4 0h2M8 11h2m4 0h2M10 21v-5h4v5"/>',
  pulse:'<path d="M2 13h5l3-8 4 14 3-8 2 2h3"/>'
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`;
const brand = '<div class="brand"><span class="logomark" aria-hidden="true"><i></i><i></i><i></i></span>fithook</div>';
const pageNames = {home:'Hoje',calendar:'Agenda',users:'Alunos',plans:'Planos',ranking:'Ranking',repasses:'Financeiro',link:'Integrações'};
const statusNames = {confirmed:'Confirmado',registration:'Aguardando cadastro',presence:'Aguardando presença',paused:'Integração pausada',student_paused:'Aluno pausado',student_deleted:'Cadastro excluído',expired:'Expirado',pending:'Pendente',reversed:'Estornado',sending:'Enviando à operadora',review:'Conferir no portal'};
const storedUnit = localStorage.getItem('pista.unit');
const unitPref = Number(storedUnit) || null;
const token = new URLSearchParams(location.search).get('convite');
const btn = (action,label,style='',symbol='') => `<button type="button" data-action="${action}" class="btn ${style}">${symbol ? icon(symbol) : ''}${label}</button>`;
const providerTag = p => `<span class="provider ${p==='Wellhub'?'w':''}"><i></i>${esc(p)}</span>`;
const avatar = (name,id) => `<span class="avatar t${id%4}">${esc((name||'?').split(/\s+/).filter((_,i,a)=>i===0||i===a.length-1).map(w=>w[0]).join('').toUpperCase())}</span>`;
const labelDate = new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'numeric',month:'long',timeZone:'America/Sao_Paulo'});
const dayFmt = new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo'});
const timeFmt = new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'});
const pageHash={history:'#historico',home:'',calendar:'#agenda',users:'#alunos',plans:'#planos',ranking:'#ranking',link:'#integracoes',repasses:'#financeiro/repasses',directory:'#unidades',account:'#minha-conta',subscription:'#minha-conta/planos',invoices:'#minha-conta/faturas',checkout:'#checkout'};
const payoutRoutes={indicators:'#financeiro/repasses/indicadores',summary:pageHash.repasses,contracts:'#financeiro/repasses/contratos',statements:'#financeiro/repasses/demonstrativos',reconciliation:'#financeiro/repasses/conciliacao'};
const pageFromHash=()=>location.hash==='#meu-plano'?'subscription':Object.values(payoutRoutes).includes(location.hash)?'repasses':Object.keys(pageHash).find(key=>pageHash[key]===location.hash)||'home';
const hasModule=key=>state.modules.some(m=>m.key===key);
const moduleTitle=key=>esc(state.modules.find(m=>m.key===key)?.name??pageNames[key]);
let state, unit = unitPref, page=pageFromHash(), filter='all', search='', noticeTimer, version=0;
let originFilter='all';
let historyFilters={};
function sourceFilter(withPrivate=false){
  const providers=['TotalPass','Wellhub'];
  if(withPrivate)providers.push('Particular');
  return `<div class="origin-switch" role="group" aria-label="Filtrar por origem">
    ${['all',...providers].map(p=>`<button data-origin="${p}" aria-pressed="${p===originFilter}">${p==='all'?'Todas':providerTag(p)}</button>`).join('')}
  </div>`;
}
const fromOrigin=row=>originFilter==='all'||row.provider===originFilter;
const environmentName=mode=>mode==='production'?'Produção':mode==='sandbox'?'Homologação':'Ambiente não classificado';
async function api(path,body,params={}) {
  const url = new URL('/api/'+path,location.origin);
  for(const [key,value] of Object.entries(params))url.searchParams.set(key,value);
  if (path==='invite') url.searchParams.set('token',token);
  else if (unit) url.searchParams.set('unit',unit);
  const response = await fetch(url,body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {});
  const text = await response.text();
  let data;
  try {data=text?JSON.parse(text):{};}
  catch {
    const gateway=response.status===502||response.status===504;
    throw Object.assign(new Error(gateway && !['admin/invoices','admin/closing','admin/forecast'].includes(path) && !path.includes('payments/') && !path.startsWith('billing/')
      ? 'O servidor não concluiu a conexão com a TotalPass. Confira a chave do parceiro no Easypanel e tente novamente.'
      : 'Não foi possível concluir. Tente novamente em instantes.'),{status:response.status||502});
  }
  if (!response.ok) throw Object.assign(new Error(data.error || 'Não foi possível concluir.'),{status:response.status});
  return data;
}
const friendlyError = message => /Unexpected token|not valid JSON|Failed to fetch|NetworkError|Load failed/i.test(message||'')
  ? 'Não foi possível concluir a conexão. Confira a chave e tente novamente.'
  : message;
function notice(message) {
  $('#notice').textContent=message;clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>$('#notice').textContent='',4500);
}
function dayVisits() {const today=dayFmt.format(Date.now());return state.visits.filter(v=>dayFmt.format(v.at)===today);}
const isPending = v => !['confirmed','expired','reversed','student_deleted'].includes(v.status);
function visitRow(v) {
  const action=v.status==='registration' && hasModule('users') ? btn('register:'+v.id,'Vincular','small') : v.status==='presence' && hasModule('link') ? btn('presence:'+v.id,'Registrar presença','small') : reversalButton(v);
  const profile=v.student_id && v.student_status!=='deleted' && hasModule('users');
  const name=profile?`<button class="student-name" data-action="profile:${v.student_id}">${esc(v.name)}</button>`:esc(v.name||v.member);
  const deadline=v.expires && v.expires>Date.now() && ['presence','registration','student_paused'].includes(v.status);
  return `<tr><td><div class="person">${avatar(v.name,v.id)}${name}</div></td><td>${providerTag(v.provider)}${v.provider!=='Particular'?`<small class="visit-origin">${v.outcome?environmentName(v.environment):'Simulação'}</small>`:''}</td><td class="time">${timeFmt.format(v.at)}${deadline?`<small class="visit-origin">Até ${timeFmt.format(v.expires)}</small>`:''}</td><td><span class="badge ${v.status}">${icon(v.confirmed?'check':'clock')}${statusNames[v.status]}</span></td><td>${action}</td></tr>`;
}
function accessMessage(){
  const a=state.entitlement;
  if(!a)return '';
  const when=a.end?new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'medium',timeZone:'America/Sao_Paulo'}).format(a.end):'';
  const plan=page==='home'&&state.subscription?.assignment?.name;
  if(a.status==='paid')return '';
  if(a.status==='free')return plan?`<section class="access-message">${icon('plans')}<div>Plano ${esc(plan)} · Gratuito</div><a href="#minha-conta/planos">Ver plano</a></section>`:'';
  const trial=a.status==='trial';
  const title=trial?'Teste grátis · '+(a.remaining===1?'último dia':a.remaining+' dias restantes'):
    a.status==='expired'?'Teste grátis encerrado':a.status==='sandbox'?'Pagamento de teste confirmado':'Pagamento necessário';
  const text=trial?'Até '+when+' (Brasília). Sem cobrança automática.':
    a.blocked?(a.end?'O teste terminou em '+when+' (Brasília). ':'')+(state.subscription?
      state.subscription.checkout?'Conclua o pagamento para reativar os módulos.':'Entre em contato com o suporte do fithook para regularizar o plano.':
      'Procure o titular da conta para regularizar o acesso.'):'Acesso de homologação. Nenhuma cobrança real.';
  return `<section class="access-message${a.blocked?' expired':''}">${icon('clock')}<div><strong>${plan?'Plano '+esc(plan)+' · ':''}${title}</strong><p>${text}</p></div>
    ${page==='home'&&state.subscription?'<a href="#minha-conta/planos">Ver plano</a>':''}</section>`;
}
function guidePanel(guide){
  if(!guide)return '';
  const {steps,pending}=guide;
  const action=(label,key)=>!key?'':key.startsWith('#')?`<a class="btn small" href="${key}">${label}</a>`:btn(key,label,'small');
  return `<section class="home-guide panel" aria-label="Primeiros passos">
    <div class="guide-head"><h2>${guide.first?'Primeiros passos':'Conexões pendentes'}</h2>
      <button data-action="hide-guide" aria-label="Dispensar orientações desta unidade">Dispensar ${icon('close')}</button></div>
    <div class="guide-body">
      ${steps.length?`<div class="guide-steps">${steps.map(([title,description,label,key])=>`<div>
        <h3>${title}</h3><p>${description}</p>${action(label,key)}</div>`).join('')}</div>`:''}
      ${pending.length?`<div class="setup-reminder">
        <div><strong>Conectar operadoras</strong><a href="#integracoes">Ver integrações</a></div>
        ${guide.first&&!steps.length?'<p class="sub">Conecte uma operadora para receber os pedidos de check-in dos alunos.</p>':''}
        ${pending.map(c=>`<div><img class="operator-logo" src="/${c.provider.toLowerCase()}.svg" alt="${esc(c.provider)}">
          ${btn('setup:'+c.provider,c.configured?'Conectar':'Ver configuração','small')}</div>`).join('')}
        </div>`:''}
    </div></section>`;
}
function dashboard() {
  if(state.entitlement?.blocked)return accessMessage();
  const guide=firstAccess(state);
  const welcome=guide?.first?`Boas-vindas, ${esc(state.account.name.trim().split(/\s+/)[0])}!`:'Painel de hoje';
  const visits=dayVisits().filter(fromOrigin), open=visits.filter(isPending);
  const rows=filter==='pending'?open:visits;
  const confirmed=visits.filter(v=>v.confirmed).length;
  const percent=visits.length?Math.round(100*confirmed/visits.length):0;
  const date=labelDate.format(new Date());
  const pilot=state.subscription?.homeGuide!=null;
  const canRegister=hasModule('plans')||hasModule('link');
  const showArrival=canRegister&&!guide?.steps.some(step=>step[3]==='court');
  const empty=filter==='pending'?'Nenhuma pendência hoje.':originFilter!=='all'?'Nenhuma entrada desta origem hoje.':
    pilot&&hasModule('link')&&state.connections.some(c=>c.ready)?'Os pedidos de check-in aparecem aqui quando o aluno solicita a entrada pelo aplicativo.':
    pilot&&hasModule('plans')?'As presenças da unidade aparecerão aqui assim que você registrar uma chegada.':'Nenhuma entrada hoje.';
  return `<div class="heading home-title"><div><p class="date">${icon('calendar')}${esc(date[0].toUpperCase()+date.slice(1))}</p><h1>${welcome}</h1></div><div class="actions">${pilot?'':btn('pilot-shift','Roteiro do turno','small')}${showArrival?btn('court','Registrar chegada','primary','plus'):''}</div></div>
  ${accessMessage()}${guidePanel(guide)}
  ${hasModule('link')?sourceFilter(hasModule('plans')):''}
  <section class="metrics" aria-label="Resumo do dia">
  <div class="metric hero"><div class="track"></div><div class="metric-label">${icon('check')}Check-ins confirmados</div><div><strong class="number">${confirmed}</strong><small>de ${visits.length} entradas hoje${pilot&&visits.some(v=>v.confirmed&&!realVisit(v))?' · inclui testes ou eventos sem classificação':''}</small></div>
    <div class="day-ring" aria-hidden="true"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="43"/><circle cx="50" cy="50" r="43" pathLength="100" stroke-dasharray="${percent} 100"/></svg><b>${percent}%</b></div></div>
  <div class="metric"><div class="metric-label">${icon('clock')}Pendências</div><div><strong class="number">${open.length}</strong><small>Aguardando resolução</small></div></div>
  ${pilot&&!canRegister&&!hasModule('users')?`<div class="metric"><div class="metric-label">${icon('plans')}Módulos ativos</div><div><strong class="number">${state.modules.length}</strong><small>Nesta unidade</small></div></div>`:
    pilot&&!hasModule('link')?`<div class="metric"><div class="metric-label">${icon('users')}Alunos ativos</div><div><strong class="number">${state.students.filter(s=>s.status==='active').length}</strong><small>Nesta unidade</small></div></div>`:
    `<div class="metric"><div class="metric-label">${icon('link')}Conexões de produção</div><div><strong class="number">${state.connections.filter(c=>c.ready && c.environment==='production').length}<span style="font-size:1.1rem;color:#637267"> / 2</span></strong><small>Operadoras da unidade</small></div></div>`}</section>
  <section class="panel"><div class="panel-head"><div class="box-title"><h2>Entradas de hoje</h2><span class="count">${rows.length}</span></div>${hasModule('link')?btn('history','Histórico','small','clock'):''}<div class="tabs" aria-label="Filtrar entradas">${[['all','Todas'],['pending','Pendências']].map(([f,l])=>`<button data-filter="${f}" aria-pressed="${f===filter}" class="${f===filter?'active':''}">${l}</button>`).join('')}</div></div>
  ${rows.length?`<div class="table-wrap"><table class="visits"><thead><tr><th>Aluno</th><th>Origem</th><th>Horário</th><th>Situação</th><th aria-label="Ações"></th></tr></thead><tbody>${rows.map(visitRow).join('')}</tbody></table></div>`:`<p class="empty">${empty}</p>`}</section>`;
}
const shiftTasks=[
  ['plans','Professor · Planos e Pix','Crie um mensal e uma aula avulsa. Vincule cada plano a uma ficha fictícia e registre o Pix simulado.'],
  ['arrivals','Recepção · Chegada à quadra','Registre as duas presenças particulares. Simule uma primeira visita e um retorno por operadora e localize a ficha em cada chegada.'],
  ['closing','Equipe · Fechamento','Confira o saldo da aula avulsa e identifique as presenças particulares que entraram no ranking mensal.']
];
const shiftResults={alone:'Concluído sem ajuda',assisted:'Concluído com ajuda',blocked:'Não foi possível concluir'};
async function openShift() {
  const selectedUnit=unit;
  const report=await api('pilot-shift');
  if(unit!==selectedUnit)return;
  function show(data) {
    const count=data.observations.length;
    const rows=shiftTasks.map(([id,title,description])=>{
      const saved=data.observations.find(row=>row.task===id);
      return `<li><strong>${title}</strong><p>${description}</p><small>${saved?shiftResults[saved.result]:'Aguardando observação'}</small>
        ${saved?.note?`<p>${esc(saved.note)}</p>`:''}${data.day===data.today?`<button class="btn small" type="button" data-task="${id}">${saved?'Editar resultado':'Registrar resultado'}</button>`:''}</li>`;
    }).join('');
    const datePicker=data.days.length>1?`<label>Consultar turno<select id="shift-day">${data.days.map(day=>`<option ${day===data.day?'selected':''} value="${day}">${shortDate(day)}</option>`).join('')}</select></label>`:'';
    modal('Roteiro do turno',`<p class="sub">${esc(state.unit.name)} · ${shortDate(data.day)} · ${count} de 3 atividades avaliadas</p>${datePicker}<ol class="shift-tasks">${rows}</ol>`);
    const picker=dialog.querySelector('#shift-day');
    if(picker)picker.onchange=async()=>{
      picker.disabled=true;
      try {const report=await api('pilot-shift',null,{day:picker.value});if(picker.isConnected && dialog.open)show(report);}
      catch(err){picker.value=data.day;picker.disabled=false;notice(err.message);}
    };
    dialog.querySelectorAll('[data-task]').forEach(b=>{b.onclick=()=>{
      const [id,title]=shiftTasks.find(([id])=>id===b.dataset.task);
      const saved=data.observations.find(row=>row.task===id);
      modal(title,form(`<fieldset class="roster"><legend>Como a equipe realizou a atividade?</legend>${Object.entries(shiftResults).map(([value,label])=>`<label class="check"><input type="radio" required name="result" value="${value}" ${saved?.result===value?'checked':''}>${label}</label>`).join('')}</fieldset>
        <label>Observação da equipe (opcional)<textarea name="note" maxlength="500" rows="3" placeholder="Em qual passo surgiu uma dúvida?">${esc(saved?.note||'')}</textarea></label>`,'Salvar resultado'));
      dialog.querySelector('form').onsubmit=submit(async fields=>{
        const updated=await api('pilot-shift',{...fields,day:data.day,task:id,revision:saved?.revision??0});
        show(updated);notice('Resultado do turno salvo.');
      });
    };});
  }
  show(report);
}
function studentOrigins(s) {
  const origins=s.links.map(link=>link.provider);
  if (s.plan || !origins.length) origins.push('Particular');
  return origins;
}
function matchesStudent(s,query) {
  return searchKey([s.name,...s.links.map(link=>link.member)].join(' ')).includes(searchKey(query));
}
function planSummary(s) {
  if (!s.plan) return 'Sem plano particular';
  if (s.kind==='monthly') return `${s.plan_name} · ${s.plan_active?'Renovação em':'Vencido em'} ${shortDate(s.ends)}`;
  if (s.lessons===1) return `${s.plan_name} · ${s.remaining?'1 aula disponível':'Aula utilizada'}`;
  return `${s.plan_name} · ${s.remaining} de ${s.lessons} aulas disponíveis`;
}
function studentRows() {
  const rows=state.students.filter(s=>matchesStudent(s,search));
  if (!rows.length) return '<p class="empty">Nenhum aluno encontrado.</p>';
  return `<table class="student-table"><thead><tr><th>Aluno</th><th>Formas de acesso</th><th>Plano particular</th><th class="contact-col">WhatsApp</th></tr></thead><tbody>${rows.map(s=>`<tr>
    <td><button type="button" data-action="profile:${s.id}" class="person student-name" aria-label="Abrir ficha de ${esc(s.name)}">${avatar(s.name,s.id)}<span>${esc(s.name)}</span></button>${s.status==='paused'?'<small class="badge paused">Pausado</small>':''}</td>
    <td><div class="profile-tags">${studentOrigins(s).map(providerTag).join('')}</div></td>
      <td ${s.plan?'':'class="no-plan"'}>${s.plan?esc(planSummary(s)):'—'}</td><td class="contact-col">${s.whatsapp?whatsappLink(s,icon('whatsapp'),'student-contact'):`<span class="student-contact unavailable" role="img" aria-label="WhatsApp não informado" title="Adicione o WhatsApp na ficha do aluno">${icon('whatsapp')}</span>`}</td></tr>`).join('')}</tbody></table>`;
}
const rankMonthFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit'});
let rankMonth=rankMonthFormat.format(Date.now());
function rankingPage() {
  const rows=state.ranking[rankMonth]||[];
  const total=rows.reduce((sum,row)=>sum+row.count,0);
  const monthTitle=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(rankMonth+'-01T12:00:00Z'));
  return `<div class="heading rank-heading"><div><h1>${moduleTitle('ranking')}</h1><p class="sub">Frequência nas aulas particulares de ${esc(state.unit.name)}.</p></div>
    <label>Mês de referência<input id="rank-month" type="month" value="${esc(rankMonth)}" max="${rankMonthFormat.format(Date.now())}"></label></div>
    <section class="panel"><div class="panel-head"><h2 class="month-title">${esc(monthTitle)}</h2><span class="sub">${total} ${total===1?'presença confirmada':'presenças confirmadas'}</span></div>
    ${rows.length?`<table class="ranking-table"><thead><tr><th>Posição</th><th>Aluno</th><th>Presenças</th></tr></thead><tbody>${rows.map(r=>`<tr>
      <td><span class="rank-place${r.position===1?' leader':''}">${r.position}º</span></td>
      <td><button type="button" data-action="rank-detail:${r.student}" class="person student-name">${avatar(r.name,r.student)}<span>${esc(r.name)}</span></button></td>
      <td>${r.count}</td></tr>`).join('')}</tbody></table>`:'<p class="empty">Nenhuma presença particular confirmada neste mês.</p>'}</section>`;
}
function reversalButton(visit) {
  return hasModule('plans') && visit.provider==='Particular' && visit.status==='confirmed' ? btn('reverse:'+visit.id,'Estornar','small') : '';
}
function rankDetail(id) {
  const s=state.students.find(student=>student.id===id);
  const visits=state.visits.filter(v=>v.student_id===id && v.provider==='Particular' &&
    v.status==='confirmed' && rankMonthFormat.format(v.at)===rankMonth);
  modal(esc(s?.name||visits[0]?.name||'Aluno excluído'),`<section class="student-profile"><div><h3>Presenças particulares do mês</h3><ul class="visit-history">${visits.map(v=>
    `<li><span>${dayFmt.format(v.at)} · ${timeFmt.format(v.at)}</span>${reversalButton(v)}</li>`).join('')}</ul></div>${s && hasModule('users')?btn('profile:'+id,'Abrir ficha do aluno','small'):''}</section>`);
}
function reverseDialog(id) {
  const v=state.visits.find(visit=>visit.id===id);
  modal('Estornar presença',form(`<p><strong>${esc(v.name)}</strong> · ${dayFmt.format(v.at)} às ${timeFmt.format(v.at)}</p>
    <p class="sub">A visita sairá do ranking. Em pacotes por aula, o crédito volta ao pacote usado na entrada.</p>
    <label>Motivo do estorno<input name="reason" required maxlength="200" placeholder="Ex. Presença lançada em duplicidade"></label>`,'Confirmar estorno'));
  dialog.querySelector('form').onsubmit=submit(async data=>{
    await mutate('reverse-presence',{id,reason:data.reason});
    dialog.close();notice('Presença estornada.');
  });
}
function displayPhone(number) {
  if(!number)return '';
  return ('+'+number).replace(/^\+55(\d{2})(\d{4,5})(\d{4})$/,'+55 ($1) $2-$3');
}
const whatsappLink=(s,label,style)=>`<a class="${style}" href="https://wa.me/${esc(s.whatsapp)}" aria-label="Conversar com ${esc(s.name)} no WhatsApp" target="_blank" rel="noopener noreferrer">${label}</a>`;
const contactFields=(s={})=>`<label>Nome do aluno<input name="name" required maxlength="80" autocomplete="name" value="${esc(s.name||'')}"></label>
  <label>WhatsApp (obrigatório)<input type="tel" inputmode="tel" name="whatsapp" autocomplete="tel" required maxlength="40" placeholder="(11) 99999-0000" value="${esc(displayPhone(s.whatsapp))}"></label>`;
function studentProfile(s) {
  const visits=state.visits.filter(v=>v.student_id===s.id);
  const links=s.links.map(k=>`<li>${providerTag(k.provider)}<span>${esc(k.member)}</span></li>`).join('');
  const history=visits.map(v=>`<li><span>${dayFmt.format(v.at)} · ${timeFmt.format(v.at)}<small>${esc(v.provider)}</small>${v.reversal_reason?`<small>Motivo: ${esc(v.reversal_reason)}</small>`:''}</span><span class="badge ${v.status}">${statusNames[v.status]}</span>${reversalButton(v)}</li>`).join('');
  modal(esc(s.name),`<div class="student-profile"><section><h3>Contato</h3><p>${s.whatsapp?esc(displayPhone(s.whatsapp)):'WhatsApp não informado'}</p>
    <div class="auth-links">${s.whatsapp?whatsappLink(s,'Conversar no WhatsApp','btn small primary'):''}${btn('edit-student:'+s.id,'Editar cadastro','small')}</div></section>
    <section><h3>Plano particular</h3><p>${esc(planSummary(s))}</p>
    ${s.status==='active' && !s.plan_active && state.role!=='desk' && state.plans.length?btn('student-plan:'+s.id,'Vincular plano','small','plans'):''}</section>
    <section><h3>Operadoras vinculadas</h3>${links?`<ul>${links}</ul>`:'<p>Nenhuma operadora vinculada.</p>'}
    ${s.status==='active' && s.links.length<2?btn('addlink:'+s.id,'Vincular operadora','small','link'):''}</section>
    <section><h3>Histórico de entradas <span class="count">${visits.length}</span></h3>${history?`<ul class="visit-history">${history}</ul>`:'<p>Nenhuma entrada registrada.</p>'}</section>
    <section><h3>Cadastro ${s.status==='paused'?'pausado':'ativo'}</h3>${state.role!=='desk'?`<div class="auth-links">${btn('pause-student:'+s.id,s.status==='paused'?'Reativar cadastro':'Pausar cadastro','small')}${btn('delete-student:'+s.id,'Excluir aluno','small danger')}</div>`:''}</section></div>`);
}
function studentAction(s,action) {
  const removing=action==='delete-student',editing=action==='edit-student',paused=s.status==='paused';
  const title=editing?'Editar cadastro':removing?'Excluir aluno':paused?'Reativar cadastro':'Pausar cadastro';
  const explanation=removing?'O nome, o WhatsApp e os vínculos serão removidos. O histórico de aulas e pagamentos será preservado como “Aluno excluído”. Essa ação é definitiva.':
    paused?'O aluno poderá voltar a registrar presenças.':'Novas presenças e vinculações de planos ficarão bloqueadas até a reativação. O saldo será preservado e a mensalidade seguirá sua validade.';
  modal(title,form(editing?contactFields(s):`<p><strong>${esc(s.name)}</strong></p><p class="sub">${explanation}</p>`,editing?'Salvar alterações':title)+btn('profile:'+s.id,'Cancelar','court-secondary'));
  dialog.querySelector('form').onsubmit=submit(async data=>{
    const path=editing?'student-edit':removing?'student-delete':'student-pause';
    let result;
    try {result=await mutate(path,{...data,id:s.id,revision:s.revision,paused:!paused});}
    catch(err){if(err.status===409 || err.status===404){await refresh(true);dialog.close();notice(err.message);return;}throw err;}
    if(removing)dialog.close();else studentProfile(result.students.find(row=>row.id===s.id));
    notice(editing?'Cadastro atualizado.':removing?'Aluno excluído.':paused?'Cadastro reativado.':'Cadastro pausado.');
  });
}
function addOperator(s) {
  const options=['TotalPass','Wellhub'].filter(provider=>!s.links.some(k=>k.provider===provider));
  modal('Vincular operadora',form(`<p class="sub">Ficha de ${esc(s.name)} · Nº ${s.id}</p><label>Operadora<select name="provider">${options.map(p=>`<option>${p}</option>`).join('')}</select></label>
    <label>Identificador na operadora<input name="member" required maxlength="80" autocomplete="off"></label>`,'Salvar vínculo'));
  dialog.querySelector('form').onsubmit=submit(async data=>{
    const result=await mutate('student-link',{...data,student:s.id});
    studentProfile(result.students.find(student=>student.id===s.id));
    notice('Operadora vinculada à ficha.');
  });
}
function resolveRegistration(v) {
  const eligible=state.students.filter(s=>s.status==='active' && !s.links.some(k=>k.provider===v.provider));
  modal('Identificar aluno',`<p class="sub pending-key">${esc(v.provider)} · ${esc(v.member)}</p>`+
    (eligible.length?form(`<label>Ficha existente<select name="student" required><option value="">Selecione o aluno</option>${eligible.map(s=>`<option value="${s.id}">${esc(s.name)} · Ficha ${s.id}${s.whatsapp?' · WhatsApp final '+esc(s.whatsapp.slice(-4)):''}</option>`).join('')}</select></label><p class="sub">Confirme a ficha com o aluno antes de vincular o identificador.</p>`,'Vincular a esta ficha'):'<p class="sub">Nenhuma ficha disponível para este vínculo.</p>')+
    (state.unit.enrollment?btn('newvisit:'+v.id,'Cadastrar novo aluno','court-secondary'):'<p class="sub">O cadastro de novos alunos está pausado.</p>'));
  const f=dialog.querySelector('form');
  if (f) f.onsubmit=submit(async data=>{
    const result=await mutate('student-link',{student:Number(data.student),provider:v.provider,member:v.member});
    const visit=result.visits.find(row=>row.id===v.id);
    dialog.close();notice(`Ficha vinculada. Entrada: ${statusNames[visit.status]}.`);
  });
}
function students() {
  return `<div class="heading"><div><h1>${moduleTitle('users')}</h1><p class="sub">${state.students.length} cadastros na unidade</p></div><div class="actions">${state.unit.enrollment?btn('new','Cadastrar aluno','primary','plus'):''}</div></div>
  <section class="panel"><div class="panel-head"><h2>Alunos cadastrados</h2>${icon('search')}<input class="search" id="search" aria-label="Buscar aluno" placeholder="Nome ou identificador" value="${esc(search)}"></div><div class="table-wrap" id="student-rows">${studentRows()}</div><div class="enroll"><strong>Novos cadastros ${state.unit.enrollment?'abertos':'pausados'}</strong>${state.unit.enrollment?btn('invite','Link de convite','small','link'):''}${canAdmin()?btn('enrollment',state.unit.enrollment?'Pausar novos cadastros':'Abrir novos cadastros','small'):''}</div></section>`;
}
function connections() {
  const today=dayVisits();
  return `<div class="heading"><div><h1>${moduleTitle('link')}</h1><p class="sub">Acompanhe as conexões e os check-ins de ${esc(state.unit.name)}.</p></div>${btn('history','Histórico','small','clock')}</div>
    <div class="cards">${state.connections.map(c=>`<article class="card integration-card">
    <img class="operator-logo" alt="${c.provider}" src="/${c.provider.toLowerCase()}.svg">
    <h2>${c.ready?(c.sandbox?'Conectada em homologação':'Conexão configurada'):c.configured?'Pronta para configurar':c.provider==='TotalPass' && state.role==='admin'?'Configuração do servidor pendente':'Aguardando credenciamento'}</h2>
    <p class="sub">${c.ready?environmentName(c.environment):c.provider==='TotalPass'?'Conecte a unidade com a chave gerada no portal TotalPass.':'Vincule a academia pelo Gym ID liberado pelo Wellhub.'}</p>
    <dl class="operator-stats">
      <div><dt>Último evento de check-in</dt><dd>${c.lastReceived?dayFmt.format(c.lastReceived)+' · '+timeFmt.format(c.lastReceived):'Sem registro'}</dd></div>
      <div><dt>Pendências de hoje</dt><dd>${today.filter(v=>v.provider===c.provider && isPending(v)).length}</dd></div>
    </dl>
    <div class="actions">${btn('setup:'+c.provider,c.ready?'Detalhes da conexão':'Conectar','primary')}${btn('open-visits:'+c.provider,'Ver check-ins','small')}</div>
    ${!c.ready?`<div class="plan-foot"><small>Simulação ${c.enabled?'ativa':'pausada'}</small>${canAdmin()?btn('connection:'+c.provider,c.enabled?'Pausar simulação':'Ativar simulação','small'):''}</div>`:''}</article>`).join('')}</div>`;
}
function setupDialog(provider) {
  const c=state.connections.find(item=>item.provider===provider),tp=provider==='TotalPass';
  const steps=tp?[
    'Abra o portal TotalPass da sua unidade.',
    'Copie a chave da unidade.',
    'Cole a chave abaixo e toque em Conectar.'
  ]:[
    'Peça a liberação da integração Wellhub.',
    'A equipe técnica configura o Gym ID da unidade.',
    'Confirme a conexão e acompanhe uma visita de teste.'
  ];
  const guide=tp?'https://ajuda.totalpass.com.br/hc/pt-br/articles/48920022036635':'https://wellhub.com/pt-br/partners/integrate-with-wellhub/';
  const stepsBlock=`<p class="setup-lead">${tp?'Em 3 passos você liga a TotalPass ao fithook.':'Em 3 passos você liga o Wellhub ao fithook.'}</p>
    <ol class="setup-steps">${steps.map((s,i)=>`<li><span class="setup-num" aria-hidden="true">${i+1}</span><span>${s}</span></li>`).join('')}</ol>
    <a class="setup-guide" href="${guide}" target="_blank" rel="noopener noreferrer">Ver guia oficial ↗</a>`;
  let content=stepsBlock;
  if (c.ready) content=`<div class="connect-ready">${icon('check')}<div><strong>Unidade conectada</strong><p class="sub">${environmentName(c.environment)}. Acompanhe as entradas em Hoje e registre a presença na unidade.</p></div></div>`;
  else if (state.role==='admin' && tp) {
    const keyField=`<label class="connect-key"><span class="connect-key-label">Chave da unidade</span><span class="connect-key-hint">Cole aqui a chave copiada no portal TotalPass</span><input type="password" name="placeKey" autocomplete="off" maxlength="256" required placeholder="Cole a chave da unidade" ${c.configured?'':'disabled'}></label>`;
    if (c.configured) content+=form(keyField,'Conectar');
    else {
      const help={
        PISTA_WEBHOOK_ORIGIN:'informe o domínio HTTPS público sem barra final',
        PISTA_TOTALPASS_PARTNER_KEY:'informe a chave de integrador do fithook',
        PISTA_WEBHOOK_SECRET:'informe um segredo estável com pelo menos 32 caracteres'
      };
      const settings=(c.pendingSettings||[]).filter(name=>Object.hasOwn(help,name));
      content+=`<div class="activation-pending">${keyField}<p>O campo ainda está bloqueado. Peça ao responsável técnico para concluir a configuração do servidor e atualize esta página.</p>
        ${settings.length?`<ul>${settings.map(name=>`<li><code>${esc(name)}</code> — ${help[name]}</li>`).join('')}</ul>`:''}</div>`;
    }
  }
  else if (state.role==='admin' && c.configured) content+=form(`<p class="setup-env">Ambiente de ${c.sandbox?'homologação':'produção'}.</p>`,'Conectar');
  else content+=`<p class="alert">${state.role==='demo'?'Na demonstração, use um identificador fictício para testar a chegada de um aluno.':state.role==='admin'?'Aguardando credenciais e configuração técnica para esta unidade.':'Peça ao administrador da unidade para colar a chave e concluir a conexão.'}</p>`;
  if (state.role==='demo' && c.enabled) content+=btn('trial:'+provider,'Simular chegada','primary');
  modal((c.ready?'Conexão':'Conectar')+' · '+provider,content);
  const f=dialog.querySelector('form');
  if (f) f.onsubmit=async e=>{
    e.preventDefault();
    const button=f.querySelector('[type=submit]'),err=f.querySelector('.error'),original=button.innerHTML;
    const data=Object.fromEntries(new FormData(f));
    button.disabled=true;err.textContent='';
    button.classList.add('is-loading');
    button.innerHTML=`<span class="btn-spinner" aria-hidden="true"></span>Conectando…`;
    try {
      await mutate('connect-operator',{provider,...data});
      button.classList.remove('is-loading');
      button.classList.add('is-success');
      button.innerHTML=`${icon('check')}Conectado`;
      await new Promise(resolve=>setTimeout(resolve,900));
      dialog.close();
      notice('Unidade conectada com sucesso.');
    } catch(ex) {
      err.textContent=friendlyError(ex.message);
      button.classList.remove('is-loading','is-success');
      button.innerHTML=original;
      button.disabled=false;
    }
  };
}
const roleNames={demo:'Demonstração',admin:'Administrador',teacher:'Professor',desk:'Recepção'};
const canAdmin=()=>['demo','admin'].includes(state.role);
const money=cents=>(cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const shortDate=iso=>iso.split('-').reverse().join('/');
function plansPage() {
  const manage=state.role!=='desk';
  const cards=state.plans.map(p=>{
    const monthly=p.kind==='monthly';
    const subscribers=state.students.filter(s=>s.status==='active' && s.plan===p.id && s.plan_active).length;
    return `<article class="card plan-card"><span class="plan-type">${icon(monthly?'calendar':'plans')}${monthly?'Mensal':'Por aula'}</span>
      <h2>${esc(p.name)}</h2><p class="plan-price">${money(p.price_cents)}</p><p class="sub">${monthly?'Um mês de acesso':p.lessons===1?'Uma aula':p.lessons+' aulas por pacote'}</p>
      <div class="plan-foot"><small>${subscribers} ${subscribers===1?'aluno ativo':'alunos ativos'}</small>${manage?btn('assign:'+p.id,'Vincular aluno','small'):''}</div></article>`;
  }).join('');
  return `<div class="heading"><div><h1>${moduleTitle('plans')}</h1><p class="sub">Planos particulares de ${esc(state.unit.name)}.</p></div>${manage?btn('createplan','Criar plano','primary','plus'):''}</div>
    ${cards?`<section class="cards plan-grid" aria-label="Planos da unidade">${cards}</section>`:'<div class="panel empty">Nenhum plano cadastrado nesta unidade.</div>'}`;
}
function planDialog() {
  modal('Criar plano',form(`<label>Nome do plano<input name="name" required maxlength="80" placeholder="Ex. Futevôlei mensal"></label>
    <label>Tipo de plano<select name="kind"><option value="monthly">Mensal</option><option value="classes">Por aula</option></select></label>
    <label>Valor total (R$)<input name="price" inputmode="decimal" placeholder="Ex. 150,00" required></label>
    <label class="lesson-field" hidden>Quantidade de aulas<input name="lessons" type="number" min="1" max="999" value="1"></label>
    <p class="sub" id="plan-rule">Um mês de acesso a partir da vinculação.</p>`,'Salvar plano'));
  const f=dialog.querySelector('form');
  f.elements.kind.onchange=()=>{
    const monthly=f.elements.kind.value==='monthly';
    f.querySelector('.lesson-field').hidden=monthly;
    f.elements.lessons.disabled=monthly;
    f.elements.lessons.required=!monthly;
    f.querySelector('#plan-rule').textContent=monthly?'Um mês de acesso a partir da vinculação.':'Cada presença particular consome uma aula do saldo.';
  };
  f.onsubmit=submit(async data=>{
    const price=data.price.trim().replace(',','.');
    if (!/^\d+(?:\.\d{1,2})?$/.test(price)) throw new Error('Informe o valor em reais, por exemplo 150,00.');
    await mutate('plans',{name:data.name,kind:data.kind,price_cents:Math.round(Number(price)*100),lessons:Number(data.lessons)});
    dialog.close();notice('Plano criado.');
  });
}
function assignDialog(id,studentId) {
  const plan=state.plans.find(p=>p.id===Number(id));
  const student=state.students.find(s=>s.id===studentId);
  const eligible=state.students.filter(s=>s.status==='active' && !s.plan_active);
  if (!eligible.length) {
    modal('Vincular aluno',`<p class="sub">Cadastre um aluno ou aguarde o término do plano atual para uma nova vinculação.</p>${state.unit.enrollment?btn('new','Cadastrar aluno','court-secondary'):''}`);return;
  }
  const event=crypto.randomUUID();
  const fields=student?`<p><strong>${esc(student.name)}</strong></p>
    <label>Plano particular<select name="plan" required><option value="">Selecione o plano</option>${state.plans.map(p=>`<option value="${p.id}">${esc(p.name)} · ${money(p.price_cents)}</option>`).join('')}</select></label>`:
    `<p><strong>${esc(plan.name)}</strong> · ${money(plan.price_cents)}</p>
    <label>Aluno<select name="student" required><option value="">Selecione o aluno</option>${eligible.map(s=>`<option value="${s.id}">${esc(s.name)} · ${studentOrigins(s).map(esc).join(' / ')}</option>`).join('')}</select></label>
    `;
  modal(student?'Vincular plano':'Vincular aluno',form(fields+'<label class="check"><input type="checkbox" name="paid" required>Confirmo o recebimento manual via Pix</label>','Ativar plano'));
  dialog.querySelector('form').onsubmit=submit(async data=>{
    const result=await mutate('assign-plan',{plan:plan?.id??data.plan,student:student?.id??data.student,paid:data.paid==='on',event});
    if (student) studentProfile(result.students.find(s=>s.id===student.id));
    else dialog.close();
    notice('Plano vinculado e Pix registrado.');
  });
}
const signupFlow=signupScreens({app,brand,esc,icon,money,submit,api,refresh,environmentName,
  create:async data=>finishAuth(await api('auth/signup',data),true)});
async function beginSignup(){
  const hash=location.hash;
  if(['#cadastro/plano','#cadastro/totalpass','#cadastro/wellhub'].includes(hash)){
    history.replaceState(null,'','/');
    authDialog('login');
    return;
  }
  const [,offer,cycle]=hash.split('/');
  const ticket=++version;
  const {plans,onboarding,paused}=await api('public/plans');
  if(hash!==location.hash||ticket!==version)return;
  if(paused){
    history.replaceState(null,'','/');
    modal('Novas contratações pausadas','<p class="sub">Já tem uma conta? Entre para acompanhar seu plano e seus pagamentos.</p>'+btn('login','Entrar','primary'));
    return;
  }
  if(!onboarding){
    history.replaceState(null,'','/');
    authDialog('signup');
    return;
  }
  signupFlow.signup(plans,offer,cycle);
}
async function finishAuth(result,reset){
  unit=result.unit;localStorage.setItem('pista.unit',unit);search='';filter='all';
  if(reset)history.replaceState(null,'','/');
  page=pageFromHash();window.scrollTo(0,0);
  if(dialog.open)dialog.close();
  if(result.recovery)modal('Guarde seu código de recuperação',`<p class="sub">Use este código para criar uma nova senha se perder o acesso à conta.</p><label class="recovery">Código de recuperação<input readonly value="${esc(result.recovery)}"></label>${btn('close',result.unit&&app.querySelector('.join-flow')?'Continuar para os planos':'Concluir','primary')}`);
  else notice('Login realizado.');
  try{await refresh(true);}catch{
    app.innerHTML='<p class="loading" role="alert">Sua sessão foi iniciada. <a href="/">Retomar acesso</a></p>';
  }
}
function authDialog(mode,inviteCode='') {
  const signup=mode==='signup', recover=mode==='recover',title=signup?'Criar conta':recover?'Recuperar acesso':'Entrar';
  modal(title,form(`${signup?'<label>Seu nome<input name="name" required maxlength="80" autocomplete="name"></label>':''}
    ${signup&&!inviteCode?'<label>Nome da conta cliente<input name="customerName" required maxlength="80" placeholder="Nome do negócio"></label><label>Nome da primeira unidade<input name="unitName" required maxlength="80"></label>':''}
    <label>E-mail<input type="email" name="email" required maxlength="254" autocomplete="email"></label>
    ${recover?'<label>Código de recuperação<input name="code" required></label>':''}
    <label>${recover?'Nova senha':'Senha'}<input name="password" type="password" required ${mode==='login'?'autocomplete="current-password"':'minlength="10" autocomplete="new-password" placeholder="Pelo menos 10 caracteres"'} maxlength="128"></label>`,
    title)+`<div class="auth-links">${mode!=='login'?btn('login','Entrar','small'):''}${!signup?btn('signup','Criar conta','small'):''}${mode==='login'?btn('recover','Recuperar acesso','small'):''}</div>`);
  dialog.querySelector('form').onsubmit=submit(async data=>{
    if(inviteCode&&!recover)data.code=inviteCode;
    const result=await api('auth/'+mode,data);
    await finishAuth(result,(inviteCode&&!recover)||app.querySelector('.join-flow')||app.querySelector('.landing')&&page==='home');
  });
}
function addUnitDialog(){
  const requestId=crypto.randomUUID();
  modal('Adicionar unidade',form(`<p class="sub">A unidade será adicionada à conta <strong>${esc(state.account.customerName)}</strong>, sem cobrança.</p><label>Nome da unidade<input name="name" required maxlength="80" placeholder="Ex. JV Futevôlei Centro" autofocus></label>`,'Adicionar unidade'));
  dialog.querySelector('form').onsubmit=submit(async data=>{
    const result=await api('units',{name:data.name,requestId});
    ++version;state=result;unit=result.unit.id;localStorage.setItem('pista.unit',unit);
    page='home';filter='all';search='';history.replaceState(null,'',location.pathname+location.search);
    dialog.close();render();notice('Unidade adicionada à sua conta.');
  });
}
let activeCustomer=null;
const platformCycles={monthly:'Mensal',annual:'Anual'};
let platformCatalog=[], platformModules=[];
const moduleIcons={calendar:'Calendário',users:'Pessoas',plans:'Cartão',repasses:'Repasses',ranking:'Gráfico',link:'Conexão',directory:'Unidade',pulse:'Atividade',clock:'Relógio',pin:'Local',check:'Confirmação'};
function reaisToCents(value){
  const text=value.trim().replace(',','.');
  if(!text)return null;
  if(!/^\d+(?:\.\d{1,2})?$/.test(text))throw new Error('Informe o valor em reais, por exemplo 19,90.');
  return Math.round(Number(text)*100);
}
function platformTrial(days){return days===0?'Sem teste grátis':days+(days===1?' dia':' dias')+' de teste grátis';}
async function loadPlatformPlans(target){
  try{
    const {plans,modules}=await api('admin/plans');
    if(!target.isConnected)return;
    platformCatalog=plans;platformModules=modules;
    target.innerHTML=`<div class="heading"><h1>Planos da plataforma</h1>${btn('new-platform-plan','Criar plano','primary','plus')}</div>
      ${plans.length?`<section class="cards plan-grid">${plans.map(p=>`<article class="card plan-card"><h2>${esc(p.name)}</h2>
      ${Object.entries(platformCycles).filter(([cycle])=>p[cycle+'_cents']!==null).map(([cycle,label])=>`<p>${label} · <strong>${money(p[cycle+'_cents'])}</strong></p>`).join('')}
      <p class="sub">${p.modules.length?modules.filter(m=>p.modules.includes(m.key)).map(m=>esc(m.name)).join(' · '):'Nenhum módulo incluído'}</p>
      <div class="plan-foot plan-catalog-foot"><small>${platformTrial(p.trial_days)}</small><div class="actions">${btn('edit-platform-plan:'+p.id,'Editar plano','small')}${btn('delete-platform-plan:'+p.id,'Excluir','small danger')}</div></div></article>`).join('')}</section>`
      :'<div class="panel empty">Nenhum plano cadastrado.</div>'}
      <a class="settings-back" href="#configuracoes/modulos">Gerenciar módulos</a>`;
  }catch(err){if(target.isConnected)target.innerHTML=`<p class="empty" role="alert">${esc(err.message)} ${btn('reload-directory','Tentar novamente','small')}</p>`;}
}
function moduleDialog(key){
  const m=platformModules.find(item=>item.key===key);
  if(!m)return;
  modal('Editar módulo',form(`<label>Nome<input required maxlength="80" name="name" value="${esc(m.name)}"></label>
    <label>Ícone<select name="icon" aria-label="Ícone">${Object.entries(moduleIcons).map(([key,label])=>`<option value="${key}" ${key===m.icon?'selected':''}>${label}</option>`).join('')}</select></label>
    <label>Valor adicional mensal (R$)<input required name="price" inputmode="decimal" value="${(m.price_cents/100).toFixed(2).replace('.',',')}"></label>`,'Salvar módulo'));
  dialog.querySelector('form').onsubmit=submit(async data=>{
    await api('admin/modules/'+key,{name:data.name,icon:data.icon,price_cents:reaisToCents(data.price)});
    dialog.close();render();notice('Módulo atualizado.');
  });
}
function platformPlanDialog(id){
  const plan=id?platformCatalog.find(p=>p.id===Number(id)):null;
  if(id && !plan)return;
  const prices=Object.entries(platformCycles).map(([key,label])=>{
    const cents=plan?.[key+'_cents'];
    return `<label>${label} (R$)<input name="${key}" inputmode="decimal" placeholder="0,00" value="${cents==null?'':(cents/100).toFixed(2).replace('.',',')}"></label>`;
  }).join('');
  modal(plan?'Editar plano da plataforma':'Criar plano da plataforma',form(`<label>Nome do plano<input name="name" required maxlength="80" value="${esc(plan?.name??'')}"></label>
    <p class="sub">Informe o valor total de cada período oferecido. Deixe em branco o período que deseja omitir.</p>${prices}
    <label>Dias de teste grátis<input name="days" type="number" min="0" max="9999" step="1" value="${plan?.trial_days??0}"></label>
    <fieldset class="roster module-choices"><legend>Módulos incluídos no preço</legend>${platformModules.map(m=>`<label class="check"><input type="checkbox" name="modules" value="${m.key}" ${plan?.modules.includes(m.key)?'checked':''}>${icon(m.icon)}${esc(m.name)}${m.enabled?'':' (desativado)'}</label>`).join('')}</fieldset>
    <p class="sub">Os módulos ativos que ficarem de fora poderão ser contratados separadamente.</p>
    ${plan?'<p class="sub">Alterações de preço e teste valem para novos vínculos.</p>':''}`,'Salvar plano'));
  dialog.querySelector('form').onsubmit=submit(async data=>{
    const modules=new FormData(dialog.querySelector('form')).getAll('modules');
    await api('admin/plans'+(plan?'/'+plan.id:''),{name:data.name,monthly_cents:reaisToCents(data.monthly),annual_cents:reaisToCents(data.annual),trial_days:Number(data.days),modules});
    dialog.close();render();notice('Plano salvo.');
  });
}
function deletePlatformPlanDialog(id){
  const plan=platformCatalog.find(p=>p.id===Number(id));
  if(!plan)return;
  modal('Excluir plano?',`<form><p>Você quer excluir <strong>${esc(plan.name)}</strong> do catálogo? Essa ação é definitiva.</p>
    <p class="error" role="alert"></p><div class="actions">${btn('close','Cancelar')}<button type="submit" class="btn danger">Excluir plano</button></div></form>`);
  dialog.querySelector('form').onsubmit=submit(async()=>{
    await api('admin/plans/'+plan.id+'/delete',{name:plan.name});
    dialog.close();render();notice('Plano excluído.');
  });
}
function accountPlanSection(assignment){
  let detail='Nenhum plano vinculado.';
  if(assignment){
    const end=assignment.trial_ends;
    detail=`<strong>${esc(assignment.name)}</strong> · ${platformCycles[assignment.cycle]} · ${money(assignment.price_cents)}`;
    if(end)detail+=`<br>${Date.now()<end?'Teste grátis até':'Teste encerrado em'} ${dayFmt.format(end)} às ${timeFmt.format(end)}`;
  }
  return `<section class="panel account-plan"><div class="panel-head"><div><h2>Plano da conta</h2><p class="sub">${detail}</p></div>
    ${btn('assign-platform-plan',assignment?'Alterar plano':'Vincular plano','small')}</div></section>`;
}
async function assignPlatformPlan(){
  const current=activeCustomer;
  if(!current)return;
  const {plans}=await api('admin/plans');
  if(current!==activeCustomer || !$('#platform-content') || dialog.open)return;
  if(!plans.length){
    modal('Vincular plano',`<p class="sub">Cadastre o primeiro plano da plataforma para vinculá-lo à conta.</p>${btn('go-platform-plans','Abrir planos','primary')}`);return;
  }
  const options=plans.flatMap(p=>Object.entries(platformCycles).filter(([cycle])=>p[cycle+'_cents']!==null).map(([cycle,label])=>{
    const selected=current.assignment?.plan===p.id && current.assignment.cycle===cycle;
    return `<option value="${p.id}:${cycle}" ${selected?'selected':''}>${esc(p.name)} · ${label} · ${money(selected?current.assignment.price_cents:p[cycle+'_cents'])}${selected?' (atual)':''}</option>`;
  })).join('');
  modal('Plano de '+esc(current.customer.name),form(`<label>Plano e periodicidade<select name="choice" required>${options}</select></label><p class="sub" id="trial-preview"></p>`,'Salvar vínculo'));
  const f=dialog.querySelector('form');
  function preview(){
    const p=plans.find(p=>p.id===Number(f.elements.choice.value.split(':')[0]));
    $('#trial-preview').textContent=current.assignment?'Alterar o vínculo preserva o prazo de teste original da conta.':platformTrial(p.trial_days)+'.';
  }
  f.elements.choice.onchange=preview;preview();
  f.onsubmit=submit(async data=>{
    const [id,cycle]=data.choice.split(':');
    await api('admin/accounts/'+current.customer.id+'/plan',{plan:Number(id),cycle});
    dialog.close();render();notice('Plano da conta atualizado.');
  });
}
async function loadDirectory(target,customerId){
  activeCustomer=null;
  try {
    if(customerId){
      const data=await api('admin/accounts/'+customerId);
      if(!target.isConnected)return;
      activeCustomer=data;
      const {customer,units}=data;
      target.innerHTML=`<a href="#contas">← Contas clientes</a>
        <div class="heading platform-heading"><div><h1>${esc(customer.name)}</h1><p class="sub">${esc(customer.contact)} · ${esc(customer.email)}</p></div>
        <div class="actions">${btn('edit-customer','Editar cadastro','small')}${customer.editableLogin?btn('customer-password','Alterar senha','small'):''}</div></div>
        ${accountPlanSection(data.assignment)}
        <section class="panel"><div class="panel-head"><h2>Unidades <span class="count">${units.length}</span></h2>${btn('customer-add-unit','Adicionar unidade','primary','plus')}</div>
        ${units.map(u=>`<article class="platform-unit"><div><h3>${esc(u.name)}</h3><small>ID ${u.id}</small></div>
          ${btn('customer-edit-unit:'+u.id,'Editar unidade','small')}
          <div class="unit-integrations">${u.integrations.map(i=>unitConnectionControls(u,i)).join('')}</div></article>`).join('')||'<p class="empty">Esta conta ainda não tem unidades.</p>'}</section>`;
      return;
    }
    const {customers}=await api('admin/accounts');
    if(!target.isConnected)return;
    target.innerHTML=`<div class="heading"><h1>Contas clientes</h1></div><section class="panel"><div class="panel-head">
      <h2>Contas <span class="count" id="directory-count"></span></h2>${icon('search')}<input class="search" type="search" id="directory-search" aria-label="Buscar contas" placeholder="Conta, responsável ou e-mail"></div>
      <div class="table-wrap" id="directory-rows" aria-live="polite"></div></section>`;
    const input=$('#directory-search');
    function show(){
      const term=searchKey(input.value);
      const rows=customers.filter(c=>[c.name,c.contact,c.email].some(v=>searchKey(v).includes(term)));
      $('#directory-count').textContent=rows.length;
      $('#directory-rows').innerHTML=rows.length?`<table class="directory-table"><thead><tr><th>Conta</th><th>Responsável</th><th>Unidades</th></tr></thead><tbody>${rows.map(c=>
        `<tr><td><a href="#contas/${c.id}">${esc(c.name)}</a></td><td>${esc(c.contact)}<small>${esc(c.email)}</small></td><td>${c.unit_count}</td></tr>`
      ).join('')}</tbody></table>`:'<p class="empty">Nenhuma conta encontrada.</p>';
    }
    input.oninput=show;show();
  } catch(err){
    if(target.isConnected)target.innerHTML=`<p class="empty" role="alert">${esc(err.message)} ${btn('reload-directory','Tentar novamente','small')}</p>`;
  }
}
function manageCustomer(action,unitId){
  if(!activeCustomer)return;
  const {customer,units}=activeCustomer, adding=action==='customer-add-unit', editingUnit=action==='customer-edit-unit';
  const selected=editingUnit?units.find(u=>u.id===Number(unitId)):customer;
  if(!selected)return;
  const title=adding?'Adicionar unidade':editingUnit?'Editar unidade':'Editar conta';
  const requestId=crypto.randomUUID();
  const loginFields=action==='edit-customer'?`<label>Nome do responsável<input name="contact" required maxlength="80" value="${esc(customer.contact)}" ${customer.editableLogin?'':'readonly'}></label>
    <label>E-mail de login<input type="email" name="email" required maxlength="254" value="${esc(customer.email)}" ${customer.editableLogin?'':'readonly'}></label>`:'';
  modal(title,form(`<p class="sub">Conta · ${esc(customer.name)}</p><label>${adding||editingUnit?'Nome da unidade':'Nome da conta'}<input name="name" required maxlength="80" value="${adding?'':esc(selected.name)}"></label>${loginFields}`,adding?title:'Salvar'));
  dialog.querySelector('form').onsubmit=submit(async data=>{
    const suffix=adding?'/units':editingUnit?'/units/'+selected.id:'';
    await api('admin/accounts/'+customer.id+suffix,{...data,requestId});
    dialog.close();render();notice(adding?'Unidade adicionada à conta.':'Alteração salva.');
  });
}
function customerPassword(){
  const c=activeCustomer?.customer;
  if(!c?.editableLogin)return;
  modal('Alterar senha do titular',form(`<p class="sub">${esc(c.email)} · As sessões abertas serão encerradas.</p>
    <label>Nova senha<input name="password" type="password" required minlength="10" maxlength="128" autocomplete="new-password"></label>
    <label>Confirmar nova senha<input name="confirm" type="password" required autocomplete="new-password"></label>`,'Salvar nova senha'));
  dialog.querySelector('form').onsubmit=submit(async data=>{
    if(data.password!==data.confirm)throw new Error('As senhas precisam coincidir.');
    const result=await api('admin/accounts/'+c.id+'/password',{password:data.password});
    modal('Senha atualizada',`<p class="sub">Entregue ao titular o novo código de recuperação.</p><label class="recovery">Código de recuperação<input readonly value="${esc(result.recovery)}"></label>${btn('close','Concluir','primary')}`);
  });
}
function unitConnectionControls(unit,item){
  const channels=[['checkin','Check-in'],['booking','Agenda']];
  return `<section class="platform-provider">${providerTag(item.provider)}${item.sandbox?' <small>Homologação</small>':''}
    ${channels.map(([channel,label])=>{
      const args=unit.id+','+item.provider+','+channel;
      const bound=item[channel+'Bound'], ready=item[channel], configured=item[channel+'Configured'];
      return `<div class="platform-channel"><div><strong>${label}</strong><small>${ready?'Vinculado':bound?'Vínculo pendente':configured?'Disponível':'Configuração pendente'}</small></div>
      <div class="actions">${!ready?btn('platform-connect:'+args,configured?'Vincular':'Ver configuração','small'):''}${bound?btn('platform-disconnect:'+args,'Desvincular','small'):''}</div></div>`;
    }).join('')}
    ${item.provider==='Wellhub'?btn('platform-gym:'+unit.id,unit.gym?'Gym ID · '+esc(unit.gym):'Configurar Gym ID','small'):''}</section>`;
}
function platformConnection(action,args){
  if(!activeCustomer)return;
  const [id,provider,channel]=args.split(',');
  const unit=activeCustomer.units.find(u=>u.id===Number(id));
  if(!unit)return;
  const path='admin/accounts/'+activeCustomer.customer.id+'/units/'+id;
  if(action==='platform-gym'){
    modal('Gym ID Wellhub',form(`<p class="sub">${esc(unit.name)}</p><label>Gym ID da unidade<input name="gym" inputmode="numeric" pattern="[1-9][0-9]{0,15}" required value="${esc(unit.gym)}"></label>`,'Salvar Gym ID'));
    dialog.querySelector('form').onsubmit=submit(async data=>{await api(path+'/gym',data);dialog.close();render();});return;
  }
  const item=unit.integrations.find(i=>i.provider===provider);
  if(!item)return;
  const removing=action==='platform-disconnect', verb=removing?'Desvincular':'Vincular';
  const title=verb+' '+(channel==='checkin'?'check-in':'agenda')+' · '+provider;
  if(!removing && !item[channel+'Configured']){
    const hint=provider==='TotalPass'?'Confira a chave do parceiro, o segredo de webhook e a origem HTTPS no backend.':
      'Confira o Gym ID desta unidade, o token, a chave de assinatura e a origem HTTPS no backend.';
    modal(title,`<p class="sub">${esc(unit.name)} · ${hint}</p>${btn('close','Fechar')}`);return;
  }
  const note=removing?'O recebimento deste canal será interrompido. O histórico ficará disponível.':
    provider==='Wellhub'?'Habilite o recebimento dos eventos desta unidade.':'Use a chave da unidade no portal TotalPass.';
  const address=provider==='Wellhub' && item.webhook ? (channel==='booking'?item.webhook:item.webhook.replace('/hooks/bookings/','/hooks/')):'';
  modal(title,form(`<p class="sub"><strong>${esc(unit.name)}</strong> · ${note}</p>
    ${address?`<label>Endereço de recebimento<input readonly value="${esc(address)}"></label><p class="sub">${removing?'Se necessário, solicite ao Wellhub a atualização do encaminhamento.':'Combine o encaminhamento deste canal com o Wellhub.'}</p>`:''}
    ${provider==='TotalPass'?'<label>Chave da unidade<input type="password" name="placeKey" required maxlength="256" autocomplete="off"></label>':''}`,verb));
  dialog.querySelector('form').onsubmit=submit(async data=>{
    await api(path+'/connections',{...data,provider,channel,action:removing?'disconnect':'connect'});
    dialog.close();render();notice(removing?'Vínculo removido.':'Vínculo ativado.');
  });
}
async function loadBillingSettings(target,env){
  target.innerHTML='<p>Carregando configuração…</p>';
  try{
    const [s,{customers}]=await Promise.all([api('admin/payments/'+env),api('admin/accounts')]);
    if(!target.isConnected)return;
    const proxyMode={direct:'Conexão direta',fixed:'IP fixo',dns:'Automático via DNS'}[s.proxyMode];
    const proxyIssue={
      missing:'Configure FITHOOK_BILLING_PROXY_HOST no backend.',
      invalid:'Use o nome interno do frontend, sem protocolo nem porta.',
      unresolved:'O DNS não localizou o frontend na rede privada. Confira FITHOOK_BILLING_PROXY_HOST.',
      mismatch:'A conexão não veio do frontend esperado. Confira a rede e o destino FITHOOK_BACKEND.',
      header:'O proxy precisa encaminhar o IP do visitante em X-Real-IP.'
    }[s.proxyIssue];
    target.innerHTML=`<label>Ambiente<select id="billing-env"><option value="sandbox">Sandbox</option><option value="production">Produção</option></select></label>
      <form><label>Chave de API<input type="password" name="key" autocomplete="new-password" maxlength="2048" ${s.configured?'':'required'} placeholder="${s.configured?'•••••••• · Preencha para substituir':'Cole a chave deste ambiente'}"></label>
      <label>E-mail de alertas<input type="email" required name="email" value="${esc(s.email)}"></label>
      ${env==='sandbox'?`<label>Conta piloto<select name="pilot"><option value="">Checkout desativado</option>${customers.map(c=>`<option value="${c.id}" ${s.pilot===c.id?'selected':''}>${esc(c.name)} · ${esc(c.email)}</option>`).join('')}</select></label>`:`<label class="check"><input type="checkbox" name="live" ${s.live?'checked':''} ${s.secure?'':'disabled'}>Liberar novas assinaturas com cobranças reais</label>
      <p class="sub">${s.secure?'Confira o IP do proxy para cartão e a elegibilidade ao Pix Automático antes de liberar. Desmarcar preserva as assinaturas existentes.':'Configure a origem pública HTTPS para liberar pagamentos reais.'}</p>`}
      <div class="billing-details"><p>Credencial · ${s.configured?'Validada':'Pendente'}</p><p>Webhook · ${s.ready?'Configurado':'Pendente'}</p>
      <p>IP para cartão · ${s.cardReady?'Recebido':'Indisponível'}${proxyMode?' · '+proxyMode:''}</p>
      ${proxyIssue?`<small>${proxyIssue}</small>`:''}
      <p>Último evento · ${s.lastEvent?esc(new Date(s.lastEvent).toLocaleString('pt-BR')):'Aguardando'}</p>
      ${s.url?`<small>Webhook · ${esc(s.url)}</small>`:'<p>O webhook usará o endereço atual do servidor ao salvar. Em produção, configure PISTA_PUBLIC_ORIGIN.</p>'}
      <p>Chave de cifragem · ${s.keyReady?(s.keyManaged?'Definida no ambiente':'Gerada automaticamente'):'Pendente'}</p>
      ${s.keyReady && !s.keyManaged?'<button type="button" class="btn small" data-rotate-key>Regenerar chave</button>':''}
      ${s.error?`<p>${esc(s.error)}</p>`:''}</div>
      <p class="error" role="alert"></p><button class="btn primary" type="submit">${s.configured?'Salvar e sincronizar webhook':'Salvar e testar conexão'}</button></form>`;
    const picker=target.querySelector('#billing-env');
    picker.value=env;picker.onchange=()=>loadBillingSettings(target,picker.value);
    const rotate=target.querySelector('[data-rotate-key]');
    if(rotate)rotate.onclick=()=>{
      modal('Regenerar chave de cifragem',form(`<p class="sub">Uma nova chave será gerada. As credenciais salvas serão apagadas e será preciso informar a chave de API do Asaas novamente.</p>`,'Regenerar chave'));
      dialog.querySelector('form').onsubmit=submit(async()=>{
        await api('admin/payments/master',{});
        dialog.close();
        if(target.isConnected)await loadBillingSettings(target,env);
        notice('Chave regenerada. Informe a chave de API e salve novamente.');
      });
    };
    target.querySelector('form').onsubmit=submit(async data=>{
      picker.disabled=true;
      try{
        await api('admin/payments/'+env,{key:data.key.trim(),email:data.email,live:data.live==='on',pilot:data.pilot?Number(data.pilot):null});
        if(target.isConnected){await loadBillingSettings(target,env);notice('Conexão e webhook configurados.');}
      }finally{picker.disabled=false;}
    });
  }catch(err){if(target.isConnected)target.innerHTML=`<p role="alert">${esc(err.message)}</p>${btn('reload-directory','Tentar novamente')}`;}
}
let pixTimer;
function showPix(target,qr){
  clearTimeout(pixTimer);
  const area=target.querySelector('.billing-pix');
  const raw=typeof qr.expires==='string'?qr.expires.trim():'';
  // Only a timestamp with an explicit offset identifies an exact cutoff.
  const deadline=/(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)?Date.parse(raw):NaN;
  const validity=Number.isFinite(deadline)?dayFmt.format(deadline)+' às '+timeFmt.format(deadline)+' (Brasília)':
    /^\d{4}-\d\d-\d\d$/.test(raw)?shortDate(raw):raw;
  const expired=()=>Date.now()>=deadline;
  function check(){
    if(!area.isConnected)return;
    if(expired()){
      area.innerHTML='<p role="status">Este código Pix venceu. Use <strong>Atualizar situação</strong> para consultar o mesmo pedido.</p>';
    }else if(Number.isFinite(deadline)){
      pixTimer=setTimeout(check,Math.min(86400000,Math.max(1,deadline-Date.now())));
    }
  }
  area.innerHTML=`${qr.image?`<img width="180" height="180" alt="QR Code Pix" src="data:image/png;base64,${esc(qr.image)}">`:''}
    <div><h3>Pagamento via Pix</h3>
    ${validity?`<small>Válido até ${esc(validity)}</small>`:''}
    ${qr.code?`<label>Pix copia e cola<input readonly value="${esc(qr.code)}"></label><button class="btn primary" data-copy-pix>Copiar código Pix</button>`:''}</div>`;
  const copy=area.querySelector('[data-copy-pix]');
  if(copy)copy.onclick=async()=>{
    if(expired()){check();return;}
    try{await navigator.clipboard.writeText(qr.code);notice('Código copiado.');}
    catch{area.querySelector('input')?.select();notice('Selecione e copie o código.');}
  };
  check();
}
function cancelDialog(order){
  modal('Cancelar renovação?',form(`<p>${esc(order.name)} · ${money(order.cents)} por ${order.cycle==='monthly'?'mês':'ano'}.</p><p>As cobranças em aberto serão canceladas. O período já pago permanece disponível até o fim.</p>`,'Confirmar cancelamento'));
  dialog.querySelector('form').onsubmit=submit(async()=>{await api('billing/cancel',{id:order.id});dialog.close();render();});
}
function activateDialog(q){
  const days=q.cents?q.trial_days:0;
  const requiresPayment=q.cents&&!days;
  const terms=requiresPayment?'Escolha a forma de pagamento na próxima etapa.':days?`O teste de ${days} ${days===1?'dia':'dias'} começa ao confirmar. Ao final, o acesso depende de pagamento. Não há cobrança automática.`:'Este plano é gratuito.';
  modal('Confirmar plano',form(`<p><strong>${esc(q.name)} · ${platformCycles[q.cycle]}</strong></p>
    <p>${money(q.cents)} por ${q.cycle==='monthly'?'mês':'ano'} para toda a conta.</p><p class="sub">${terms}</p>`,requiresPayment?'Continuar para pagamento':days?'Iniciar teste grátis':'Ativar plano'));
  dialog.querySelector('form').onsubmit=submit(async()=>{
    try{await api('account-plan',{offer:q.id,cycle:q.cycle,revision:q.revision,accepted:true});}
    catch(err){
      if(err.status!==409)throw err;
      dialog.close();await refresh(true);notice(err.message);return;
    }
    dialog.close();await refresh(true);if(!requiresPayment)notice(days?'Teste grátis iniciado.':'Plano ativado.');
  });
}
function checkoutDialog(q){
  const test=q.environment==='sandbox',per=q.cycle==='annual'?'ano':'mês';
  let attempt=crypto.randomUUID();
  modal('Pagamento',form(`<div class="checkout-review"><strong>${esc(q.name)} · ${platformCycles[q.cycle]}</strong>
    <b>${money(q.cents)} <small>/ ${per}</small></b><span>Primeiro vencimento em ${esc(shortDate(q.due))}</span></div>
    ${test?'<p class="sub">Simulação sem cobrança real. Use somente os dados de teste.</p>':''}
    <div class="payment-tabs" role="group" aria-label="Meio de pagamento">
      <label><input type="radio" name="method" value="PIX" checked>Pix</label>
      <label><input type="radio" name="method" value="CREDIT_CARD" ${q.cardReady===false?'disabled':''}>Cartão de crédito</label>
    </div>
    ${q.cardReady===false?'<small>Cartão temporariamente indisponível. Você pode pagar com Pix.</small>':''}
    <div class="renewal" data-pix>
      <label class="pix-switch"><input name="automatic" type="checkbox" role="switch">Pix Automático</label>
      <p aria-live="polite"></p>
    </div>
    ${test?'':`<label>Nome do titular<input name="name" required autocomplete="name" value="${esc(state.account.name)}" minlength="3" maxlength="100"></label>
      <div class="billing-pair"><label>CPF ou CNPJ<input name="cpfCnpj" inputmode="numeric" required maxlength="18" autocomplete="off"></label>
      <label>Telefone com DDD<input name="phone" inputmode="tel" required maxlength="15" autocomplete="tel-national"></label></div>`}
    <fieldset hidden disabled data-card>
      <label>Número do cartão<input name="number" required inputmode="numeric" autocomplete="off" maxlength="23" placeholder="0000 0000 0000 0000" value="${test?'4444 4444 4444 4444':''}"></label>
      <div class="billing-card-fields"><label>Mês<input name="month" required inputmode="numeric" maxlength="2" placeholder="MM" value="${test?'12':''}"></label>
      <label>Ano<input name="year" required inputmode="numeric" maxlength="4" placeholder="AAAA" value="${test?new Date().getFullYear()+2:''}"></label>
      <label>CVV<input name="ccv" type="password" required inputmode="numeric" maxlength="4" autocomplete="off" placeholder="•••" value="${test?'123':''}"></label></div>
      ${test?'<small>Use o cartão preenchido para aprovar. Para testar recusa, use 5184 0197 4037 3151.</small>':
        '<div class="billing-pair"><label>CEP de cobrança<input name="postalCode" required autocomplete="postal-code" inputmode="numeric" maxlength="9"></label><label>Número<input name="addressNumber" required maxlength="20"></label></div>'}
    </fieldset>
    <label class="check"><input name="consent" type="checkbox" required><span data-terms></span></label>`,'Gerar QR Code'));
  const f=dialog.querySelector('form'),fields=f.querySelector('[data-card]'),pix=f.querySelector('[data-pix]');
  f.classList.add('checkout-form');
  function update(){
    const card=f.elements.method.value==='CREDIT_CARD',auto=!card&&f.elements.automatic.checked;
    fields.hidden=fields.disabled=!card;
    pix.hidden=card;
    pix.querySelector('p').textContent=auto?'Pague o primeiro Pix e autorize os próximos débitos no aplicativo do banco.':'Você paga cada vencimento com um novo QR Code.';
    f.elements.consent.checked=false;
    f.querySelector('[data-terms]').textContent=test?'Confirmo a simulação desta assinatura.':
      card?`Autorizo a cobrança de ${money(q.cents)} por ${per} no cartão até o cancelamento.`:
      `Confirmo a assinatura de ${money(q.cents)} por ${per} via Pix${auto?' com opção de débito automático no banco':''}.`;
    f.querySelector('[type=submit]').textContent=test?'Confirmar teste':card?'Assinar com cartão':auto?'Gerar QR do Pix Automático':'Gerar QR Code';
  }
  for(const option of f.querySelectorAll('[name=method],[name=automatic]'))option.onchange=update;
  update();
  const wipe=()=>{for(const input of fields.querySelectorAll('input'))input.value='';};
  dialog.addEventListener('close',wipe,{once:true});
  f.onsubmit=submit(async data=>{
    const card=data.method==='CREDIT_CARD'?{number:data.number,month:data.month,year:data.year,ccv:data.ccv}:undefined;
    const payer=test?undefined:{name:data.name,cpfCnpj:data.cpfCnpj,phone:data.phone,postalCode:data.postalCode,addressNumber:data.addressNumber};
    const automatic=!card&&data.automatic==='on';
    f.inert=true;
    try{
      await api('billing/checkout',{attempt,plan:q.plan,cycle:q.cycle,cents:q.cents,due:q.due,revision:q.revision,
        method:data.method,automatic,environment:q.environment,payer,card,accepted:data.consent==='on'});
    }catch(err){
      if(err.status===422){
        attempt=crypto.randomUUID();
        throw Error(automatic?err.message:'Operação recusada. Confira os dados ou escolha outro meio de pagamento.');
      }
      if(!err.status||err.status>=500||err.status===409){
        dialog.close();render();
        notice('Confira a situação da contratação antes de tentar novamente.');
        return;
      }
      throw err;
    }finally{f.inert=false;}
    dialog.close();await refresh(true);
  });
}

function pilotPanel(p){
  if(!p)return '';
  const items=[['Contas criadas',p.started],['Planos confirmados',p.confirmed],['Primeiro acesso',p.opened],
    ['Testes grátis',p.trial],['Planos gratuitos',p.free],['Ativações no sandbox',p.sandbox]];
  return `<section class="panel signup-pilot"><div class="panel-head"><h2>Cadastro e contratação</h2>
    <span class="sub">${p.paused?'Contratações pausadas':'Cadastros abertos'}</span></div>
    <dl>${items.map(([label,value])=>`<div><dt>${label}</dt><dd>${Number(value)}</dd></div>`).join('')}</dl>
    <p>Contas com fatura de teste em aberto <strong>${Number(p.pending)}</strong></p>
    <h3>Escolhas no cadastro</h3>
    ${[['TotalPass',p.tpConnected,p.tpLater],['Wellhub',p.wellConnected,p.wellLater]].map(([provider,connected,later])=>
      `<p><strong>${provider}</strong><span>Conectada · ${Number(connected)}</span><span>Adiada · ${Number(later)}</span></p>`).join('')}
    <small>Totais desde a criação das contas. O primeiro acesso conta uma vez por titular ao abrir Hoje. Pagamentos simulados ficam fora da receita real.</small>
  </section>`;
}
async function settingsPage(target,section){
  const detail=location.hash==='#configuracoes/integracoes/pagamentos/asaas';
  const titles={geral:'Geral',integracoes:detail?'Asaas':'Integrações',modulos:'Módulos'};
  target.innerHTML=`<div class="heading settings-heading"><div><small>Configurações</small><h1>${titles[section]}</h1></div></div><div class="settings-body"></div>`;
  const body=target.querySelector('.settings-body');
  try{
    if(section==='geral'){
      const {plans,modules,pilot}=await api('admin/plans',null,{pilot:1});
      if(!body.isConnected)return;
      body.innerHTML=`<section class="panel"><div class="panel-head"><h2>Plataforma</h2></div>
        <a class="settings-row" href="#planos-saas"><span class="module-icon">${icon('plans')}</span><span><strong>Planos da plataforma</strong><small>${plans.length} ${plans.length===1?'plano':'planos'} no catálogo</small></span><span aria-hidden="true">›</span></a>
        <a class="settings-row" href="#configuracoes/modulos"><span class="module-icon">${icon('layers')}</span><span><strong>Módulos disponíveis</strong><small>${modules.filter(m=>m.enabled).length} de ${modules.length} ativos</small></span><span aria-hidden="true">›</span></a></section>${pilotPanel(pilot)}`;
      return;
    }
    if(section==='integracoes'){
      if(detail){
        body.innerHTML='<a class="settings-back" href="#configuracoes/integracoes">← Voltar para integrações</a><section class="card" id="billing-settings"></section>';
        await loadBillingSettings(body.querySelector('#billing-settings'),'sandbox');
      }else{
        body.innerHTML=`<section class="panel"><div class="panel-head"><h2>Pagamentos</h2></div>
          <a class="settings-row" href="#configuracoes/integracoes/pagamentos/asaas"><span class="module-icon">${icon('plans')}</span><span><strong>Asaas</strong><small>Credenciais, conta piloto e webhook</small></span><span aria-hidden="true">›</span></a></section>`;
      }
      return;
    }
    const {modules}=await api('admin/modules');
    if(!body.isConnected)return;
    platformModules=modules;
    body.innerHTML=`<section class="panel"><div class="panel-head"><div><h2>Disponibilidade dos módulos</h2><p class="sub">A desativação suspende o recurso em todas as contas.</p></div></div>
      <ul class="module-list settings-modules">${modules.map(m=>`<li><span class="module-icon">${icon(m.icon)}</span><div class="module-name"><strong>${esc(m.name)}</strong><small>${money(m.price_cents)} / mês adicional</small></div>
      <button type="button" class="module-switch" role="switch" aria-checked="${!!m.enabled}" aria-label="Disponibilidade de ${esc(m.name)}" data-module-switch="${m.key}"><span>${m.enabled?'Ativo':'Inativo'}</span><i aria-hidden="true"></i></button>
      <button type="button" class="btn small" data-action="edit-module:${m.key}" aria-label="Editar módulo ${esc(m.name)}">${icon('edit')}</button></li>`).join('')}</ul></section>`;
    for(const toggle of body.querySelectorAll('[data-module-switch]'))toggle.onclick=async()=>{
      toggle.disabled=true;
      const enabled=toggle.getAttribute('aria-checked')!=='true';
      try{
        await api('admin/modules/'+toggle.dataset.moduleSwitch+'/enabled',{enabled});
        toggle.setAttribute('aria-checked',String(enabled));
        toggle.querySelector('span').textContent=enabled?'Ativo':'Inativo';
        notice(enabled?'Módulo ativado.':'Módulo desativado.');
      }catch(err){notice(err.message);}finally{toggle.disabled=false;}
    };
  }catch(err){if(body.isConnected)body.innerHTML=`<p role="alert">${esc(err.message)} ${btn('reload-directory','Tentar novamente','small')}</p>`;}
}
// Keep the phone shortcuts in sync with the same per-unit permissions as the sidebar.
function phoneLink(href,label,symbol,current){
  return `<a href="${href}" ${current?'aria-current="page"':''}><span>${icon(symbol)}</span><b>${esc(label)}</b></a>`;
}
function phoneSections(){
  const destinations=[['home','Hoje','today'],...state.modules.map(m=>[
    m.key,m.key==='repasses'?'Financeiro':m.name,m.key==='repasses'&&m.icon==='plans'?'wallet':m.icon
  ])];
  if(hasModule('link'))destinations.push(['history','Histórico','clock']);
  if(state.account)destinations.push(['account','Minha conta','profile']);
  if(state.subscription)destinations.push(['invoices','Faturas','bill']);
  const tabs=['home','calendar','users'].filter(key=>destinations.some(([k])=>k===key));
  const arrival=!state.entitlement?.blocked&&(hasModule('plans')||hasModule('link'));
  const rest=destinations.filter(([k])=>!tabs.includes(k));
  const active=k=>page===k||(k==='account'&&page==='subscription');
  const link=([key,label,symbol])=>phoneLink(key==='repasses'?payoutRoutes.indicators:pageHash[key]||'#',label,symbol,active(key));
  const items=tabs.map(key=>link(destinations.find(([k])=>k===key)));
  if(arrival)items.splice(Math.ceil(items.length/2),0,`<button type="button" data-action="court" class="arrival" aria-label="Registrar chegada"><span>${icon('plus')}</span><b>Chegada</b></button>`);
  const shift=state.subscription?.homeGuide==null;
  if(rest.length||shift)items.push(`<button type="button" data-action="mobile-menu" aria-haspopup="dialog" ${rest.some(([k])=>active(k))?'aria-current="location"':''}><span>${icon('more')}</span><b>Mais</b></button>`);
  return {bar:`<nav class="mobile-nav" aria-label="Atalhos da unidade">${items.join('')}</nav>`,
    menu:`<nav class="mobile-menu" aria-label="Mais opções">${rest.map(link).join('')}${shift?`<button data-action="pilot-shift"><span>${icon('pulse')}</span><b>Roteiro do turno</b></button>`:''}</nav>`};
}
function adminMenu(){
  const settings=[['geral','Geral','settings'],['integracoes','Integrações','link'],['modulos','Módulos','layers'],['integracoes/pagamentos/asaas','Pagamentos','plans']];
  return `<nav class="mobile-menu" aria-label="Configurações">${settings.map(([k,l,symbol])=>{
    const href='#configuracoes/'+k;
    return phoneLink(href,l,symbol,location.hash===href||k==='geral'&&location.hash==='#configuracoes');
  }).join('')}</nav>${btn('logout','Sair da conta','danger')}`;
}
function platformPanel(){
  page='directory';
  activeCustomer=null;
  const catalog=location.hash==='#planos-saas',closing=location.hash==='#financeiro/fechamento',projection=location.hash==='#financeiro/projecoes',finance=closing || projection || location.hash==='#financeiro';
  const sections={'#configuracoes':'geral','#configuracoes/geral':'geral','#configuracoes/modulos':'modulos',
    '#configuracoes/integracoes':'integracoes','#configuracoes/integracoes/pagamentos':'integracoes',
    '#configuracoes/integracoes/pagamentos/asaas':'integracoes'};
  const section=sections[location.hash];
  const match=location.hash.match(/^#contas\/(\d+)$/);
  if(!finance && !catalog && !section && !match && location.hash!=='#contas')history.replaceState(null,'',location.pathname+location.search+'#contas');
  app.innerHTML=`<div class="layout"><aside class="rail">${brand}<nav class="nav platform-nav" aria-label="Administração"><a class="platform-link" href="#contas" ${catalog || finance || section?'':'aria-current="page"'}>${icon('directory')}Contas clientes</a>
    <a class="platform-link" href="#planos-saas" ${catalog?'aria-current="page"':''}>${icon('plans')}Planos</a><a class="platform-link" href="#financeiro" ${finance?'aria-current="page"':''}>${icon('ranking')}Financeiro</a><a class="platform-link" href="#configuracoes" ${section?'aria-current="page"':''}>${icon('settings')}Configurações</a>
    ${section?`<div class="settings-nav" role="group" aria-label="Seções de configurações">${[['geral','Geral','home'],['integracoes','Integrações','link'],['modulos','Módulos','layers']].map(([key,label,symbol])=>`<a href="#configuracoes/${key}" ${section===key?'aria-current="page"':''}>${icon(symbol)}${label}</a>`).join('')}</div>`:''}</nav></aside>
    <nav class="mobile-nav" aria-label="Atalhos de administração">
      ${phoneLink('#contas','Contas','directory',!catalog&&!finance&&!section)}
      ${phoneLink('#planos-saas','Planos','plans',catalog)}
      ${phoneLink('#financeiro','Financeiro','ranking',finance)}
      <button type="button" data-action="mobile-menu" aria-haspopup="dialog" ${section?'aria-current="location"':''}><span>${icon('more')}</span><b>Mais</b></button>
    </nav>
    <main class="main"><header class="top">${brand}<strong>Superadmin</strong>${btn('logout','Sair da conta','small')}</header>
    <div class="content" id="platform-content"><p class="empty">Carregando…</p></div></main></div>`;
  if(finance){
    const target=$('#platform-content');
    target.innerHTML=`<div class="heading"><h1>Financeiro</h1></div><nav class="account-tabs" aria-label="Financeiro">
      <a href="#financeiro" ${closing || projection?'':'aria-current="page"'}>Faturas</a>
      <a href="#financeiro/fechamento" ${closing?'aria-current="page"':''}>Fechamento mensal</a><a href="#financeiro/projecoes" ${projection?'aria-current="page"':''}>Projeções</a></nav>${projection?'<div id="projection"></div>':closing?'<div id="closing"></div>':'<div id="invoices-list"></div>'}`;
    if(projection)showForecast($('#projection'),{api,esc,money,shortDate});
    else if(closing)showClosing($('#closing'),{api,esc,money,shortDate});
    else openInvoiceList(true);
  }else if(section)settingsPage($('#platform-content'),section);
  else if(catalog)loadPlatformPlans($('#platform-content'));
  else loadDirectory($('#platform-content'),match?.[1]);
}
window.addEventListener('hashchange',()=>{
  if(!state&&!token&&!new URLSearchParams(location.search).has('equipe')){
    if(location.hash.split('/')[0]==='#cadastro')beginSignup().catch(()=>notice('Não foi possível consultar os planos. Tente novamente.'));
    else if(app.querySelector('.join-flow'))landing();
    return;
  }
  if(!state)return;
  if(dialog.open&&dialog.querySelector('.mobile-menu'))dialog.close();
  if(app.querySelector('.mobile-nav')?.offsetWidth)window.scrollTo(0,0);
  if(state.account?.superadmin){platformPanel();return;}
  page=pageFromHash();render();
});
function teamDialog() {
  modal('Convidar equipe',form('<label>Perfil<select name="role"><option value="teacher">Professor</option><option value="desk">Recepção</option></select></label>','Gerar convite'));
  dialog.querySelector('form').onsubmit=submit(async data=>{
    const result=await api('team-invite',data);
    const url=new URL('/',location.origin);url.searchParams.set('equipe',result.code);
    modal('Convite de equipe',`<p class="sub">Convite individual válido por 48 horas. ${location.protocol==='https:'?'Compartilhe com a pessoa convidada.':'Abra o link neste computador.'}</p><label class="recovery">Link de convite<input readonly value="${esc(url.href)}"></label>${btn('copy','Copiar link')}`);
  });
}
let agendaFrom=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(Date.now());
let agendaVersion=0, agendaSources=[], agendaRows=[];
const bookingLabels=new Map(Object.entries({active:'Ativa',confirmed:'Confirmada',requested:'Solicitada',pending:'Pendente',cancelled:'Cancelada',late_cancelled:'Cancelada fora do prazo',expired:'Expirada',rejected:'Recusada'}));
function agendaPage(){
  agendaSources=[];agendaRows=[];
  return `<div class="heading"><div><h1>${moduleTitle('calendar')}</h1><p class="sub">Reservas dos aplicativos parceiros, no horário de São Paulo.</p></div></div>
    ${sourceFilter()}
    <section class="panel"><div class="panel-head"><h2>Reservas da semana</h2><div class="actions">
    <label class="agenda-date">A partir de <input id="agenda-from" type="date" value="${esc(agendaFrom)}"></label>${btn('agenda-refresh','Atualizar','small')}</div></div>
    <div id="agenda-rows" aria-live="polite"><p class="empty">Buscando reservas…</p></div></section>
    <section class="agenda-connections" aria-label="Conexões da agenda" id="agenda-sources"></section>`;
}
function bookingRows(all){
  const rows=all.filter(fromOrigin);
  if(!rows.length)return '<p class="empty">Nenhuma reserva recebida para estes sete dias.</p>';
  return '<ul class="booking-list">'+rows.map(r=>{
    const time=r.starts==null?'Horário a confirmar':dayFmt.format(r.starts)+' · '+timeFmt.format(r.starts);
    const badge=['cancelled','late_cancelled','expired','rejected'].includes(r.status)?'expired':['active','confirmed'].includes(r.status)?'confirmed':'';
    const canLink=hasModule('link') && state.account && (r.visit || (r.environment && r.starts && ['active','confirmed','requested','pending'].includes(r.status)));
    const action=canLink?btn('booking-visit:'+all.indexOf(r),r.visit?'Ver vínculo':'Vincular check-in','small'):'';
    return `<li><div><strong>${esc(r.person||'Nome não informado')}</strong><span>${esc(r.class_name||'Aula a identificar')} · ${esc(time)}</span>
      ${r.visit?`<span>${badge==='expired'?'Revisar vínculo':'Check-in vinculado'} · #${r.visit}</span>`:''}</div><div>${providerTag(r.provider)}<span class="badge ${badge}">${esc(bookingLabels.get(r.status)||r.status)}</span>${action}</div></li>`;
  }).join('')+'</ul>';
}
function bookingVisitDialog(row){
  const selected=unit;
  const info=`<p class="sub">${esc(row.person||'Nome não informado')} · ${esc(row.provider)} · ${dayFmt.format(row.starts)} às ${timeFmt.format(row.starts)} · ${environmentName(row.environment)}</p>`;
  const choices=state.visits.filter(v=>v.provider===row.provider && v.environment===row.environment &&
    v.outcome==='confirmed' && v.student_id && v.student_status!=='deleted' && dayFmt.format(v.at)===dayFmt.format(row.starts) &&
    !agendaRows.some(r=>r.visit===v.id));
  const linked=state.visits.find(v=>v.id===row.visit);
  if(!row.visit && !choices.length){
    modal('Vincular check-in',info+'<p class="alert">Nenhum check-in confirmado disponível neste dia para a mesma operadora e ambiente.</p>');
    return;
  }
  const fields=row.visit?`<p>Check-in #${row.visit} · ${esc(linked?.name||'Ficha indisponível')}</p><p class="sub">Remover este vínculo preserva o check-in e a reserva.</p>`:
    `<label>Check-in confirmado<select name="visit" required><option value="">Selecione a visita</option>
    ${choices.map(v=>`<option value="${v.id}">${timeFmt.format(v.at)} · ${esc(v.name)} · Ficha ${v.student_id} · ID final ${esc(v.member.slice(-4))}</option>`).join('')}</select></label>
    <label class="check"><input type="checkbox" required>Conferi que a reserva e o check-in são da mesma pessoa.</label>`;
  modal(row.visit?'Check-in vinculado':'Vincular check-in',form(info+fields,row.visit?'Remover vínculo':'Vincular à reserva'));
  dialog.querySelector('form').onsubmit=submit(async data=>{
    if(selected!==unit)throw new Error('A unidade mudou. Reabra a agenda.');
    await api('booking-visit',{provider:row.provider,reference:row.reference,updated:row.updated,previous:row.visit||0,visit:Number(data.visit||0)});
    dialog.close();await loadAgenda();notice(row.visit?'Vínculo removido.':'Check-in vinculado à reserva.');
  });
}
function bookingSources(sources){
  if(!sources.length)return '<p class="sub">Entre na conta da unidade para conectar as agendas.</p>';
  return sources.map(s=>{
    const well=s.provider==='Wellhub';
    const status=s.ready?(well?'Recebimento habilitado':'Conectada'):s.configured?'Pronta para conectar':'Configuração pendente';
    const action=s.ready && well?'Ver endereço':s.ready?'':s.configured?'Conectar':'Ver configuração';
    return `<div class="card"><div>${providerTag(s.provider)}<p class="sub">${status}${s.ready?' · '+environmentName(s.environment):''}</p></div>${state.role==='admin'&&action?btn('agenda-connect:'+s.provider,action,'small'):''}</div>`;
  }).join('');
}
async function loadAgenda(){
  const rows=$('#agenda-rows'), sources=$('#agenda-sources'), ticket=++agendaVersion, selected=unit;
  if(!rows)return;
  try {
    const data=await api('bookings',null,{from:agendaFrom});
    if(ticket!==agendaVersion || unit!==selected || !rows.isConnected)return;
    agendaSources=data.sources;
    agendaRows=data.rows;
    for(const [el,html] of [[rows,bookingRows(data.rows)],[sources,bookingSources(data.sources.filter(fromOrigin))]]){
      if(el.lastMarkup!==html){el.innerHTML=html;el.lastMarkup=html;}
    }
  }catch(err){
    if(ticket===agendaVersion && unit===selected && rows.isConnected){
      rows.lastMarkup=null; rows.innerHTML=`<p class="empty" role="alert">${esc(err.message)}</p>`;
      if(err.status===401 || err.status===403){sources.replaceChildren();sources.lastMarkup=null;agendaSources=[];}
    }
  }
}
function bookingDialog(provider){
  const source=agendaSources.find(item=>item.provider===provider);
  if(!source || state.role!=='admin')return;
  const well=provider==='Wellhub', title='Agenda · '+provider;
  if(!source.configured){
    modal(title,`<p class="setup-lead">${well?'Configure o Gym ID desta unidade, o token com acesso a Booking e a chave de assinatura no servidor.':'Configure a origem pública, a chave do parceiro TotalPass e o segredo de webhook no servidor.'}</p>${btn('close','Entendi')}`);return;
  }
  if(well && source.ready){
    modal(title,`<p class="setup-lead">Combine com o Wellhub o envio de solicitações e cancelamentos para este endereço. Mantenha a confirmação de vagas no integrador responsável para evitar que as solicitações expirem.</p><label class="recovery">Endereço de recebimento<input readonly value="${esc(source.webhook)}"></label>${btn('copy','Copiar endereço')}`);return;
  }
  const fields=well?'<p class="setup-lead">Habilite a agenda desta unidade para obter o endereço de recebimento do Wellhub.</p>':
    '<p class="setup-lead">Use a chave da unidade com Booking habilitado. As reservas dos próximos sete dias serão importadas.</p><label>Chave da unidade<input type="password" name="placeKey" required maxlength="256" autocomplete="off"></label>';
  modal(title,form(fields,well?'Habilitar recebimento':'Conectar agenda'));
  dialog.querySelector('form').onsubmit=submit(async data=>{
    await api('booking-connect',{provider,...data});dialog.close();await loadAgenda();
    if(well && agendaSources.find(s=>s.provider===provider)?.ready)bookingDialog(provider);
    else notice(well?'Recebimento habilitado.':'Agenda TotalPass conectada.');
  });
}
function phoneFilters(target){
  const form=target.querySelector('.invoice-filters');
  const toggle=document.createElement('button');
  toggle.type='button';
  toggle.className='phone-filters';
  form.id=target.id+'-filters';
  toggle.setAttribute('aria-controls',form.id);
  toggle.setAttribute('aria-expanded','false');
  form.before(toggle);
  function summary(){
    const {env,group}=form.elements;
    const description=env?[env,group].map(field=>field.selectedOptions[0]?.textContent).join(' · '):
      Object.entries(historyFilters).some(([key,value])=>key!=='page'&&value)?'Filtros aplicados':'Todos os check-ins';
    toggle.innerHTML=`${icon('sliders')}Filtros<small>${esc(description)}</small>`;
  }
  toggle.onclick=()=>toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true'));
  form.addEventListener('change',summary);
  for(const event of ['submit','reset'])form.addEventListener(event,()=>{
    if(toggle.offsetWidth){
      toggle.setAttribute('aria-expanded','false');
      toggle.focus();
    }
    summary();
  });
  summary();
}
function openInvoiceList(platform){
  showInvoices($('#invoices-list'),{api,esc,money,shortDate,modal,platform,pilot:!platform && state.subscription?.billingEnvironment==='sandbox'});
  phoneFilters($('#invoices-list'));
}
function accountPage(){
  const owner=!!state.subscription,name=owner?state.account.customerName:state.account.name;
  const tabs=owner?`<nav class="account-tabs" aria-label="Minha conta">${[['account','Resumo'],['subscription','Planos'],['invoices','Faturas']].map(([key,label])=>`<a href="${pageHash[key]}" ${key===page?'aria-current="page"':''}>${label}</a>`).join('')}</nav>`:'';
  const summary=`<section class="panel"><div class="panel-head"><h2>Resumo da conta</h2></div>
    <dl class="invoice-detail"><div><dt>${owner?'Titular':'Usuário'}</dt><dd>${esc(state.account.name)}</dd></div><div><dt>Unidade selecionada</dt><dd>${esc(state.unit.name)}</dd></div>
    </dl>
    <div class="account-actions">${state.role==='admin'&&!state.entitlement?.blocked?btn('team','Convidar equipe','small'):''}
      ${state.subscription?.homeGuide===false?btn('show-guide','Mostrar orientações em Hoje','small'):''}
      ${state.subscription?.homeGuide!=null?btn('pilot-shift','Roteiro do turno','small'):''}
      ${btn('logout','Sair da conta','small')}</div></section>`;
  const plan=owner&&page!=='invoices'?'<div id="account-plan"></div>':'';
  return `<div class="heading"><div><h1>Minha conta</h1><p class="sub">${esc(name)}</p></div></div>${tabs}${plan}${page==='subscription'?subscriptionPage():page==='invoices'?'<div id="invoices-list"></div>':summary}`;
}
function subscriptionPage(){
  const {assignment,catalog}=state.subscription;
  if(!assignment)return '';
  if(state.entitlement?.blocked)return accessMessage();
  const included=catalog.filter(m=>m.enabled && m.included), extras=catalog.filter(m=>m.extra_cents!==null);
  const offers=catalog.filter(m=>m.enabled && !m.included && m.extra_cents===null);
  function section(title,items,kind,empty){
    return `<section class="panel module-section"><div class="panel-head"><h2>${title}</h2></div>${items.length?`<ul class="module-list">${items.map(m=>`<li><span class="module-icon">${icon(m.icon)}</span><div class="module-name"><strong>${esc(m.name)}</strong>
      ${kind==='included'?'':`<small>${m.enabled?money(m.extra_cents??m.price_cents)+' / mês':'Suspenso na plataforma'}</small>`}</div>
      ${kind==='offer'?btn('subscribe-module:'+m.key,'Contratar','small primary'):kind==='extra'?btn('cancel-module:'+m.key,'Cancelar','small'):''}</li>`).join('')}</ul>`:`<p class="sub module-empty">${empty}</p>`}</section>`;
  }
  return `
    ${section('Incluídos no plano',included,'included','Nenhum módulo ativo incluído.')}
    ${extras.length?section('Adicionais contratados',extras,'extra',''):''}
    ${section('Módulos disponíveis para contratar',offers,'offer','Todos os módulos disponíveis já fazem parte da sua conta.')}`;
}
function extraDialog(key,cancel){
  const m=state.subscription?.catalog.find(item=>item.key===key);
  if(!m)return;
  const selectedUnit=unit;
  modal(cancel?'Cancelar adicional':'Contratar adicional',form(`<p><strong>${esc(m.name)}</strong> · ${money(m.extra_cents??m.price_cents)} por mês</p>
    <p class="sub">${cancel?'O acesso será removido de todas as unidades da conta. Os dados serão preservados.':'O módulo ficará disponível em todas as unidades desta conta assim que você confirmar. A contratação é registrada sem débito automático.'}</p>`,cancel?'Confirmar cancelamento':'Confirmar contratação'));
  dialog.querySelector('form').onsubmit=submit(async()=>{
    if(unit!==selectedUnit)throw new Error('A unidade mudou. Abra o módulo novamente.');
    await mutate('module-extra',{module:key,action:cancel?'cancel':'subscribe',price_cents:m.price_cents});
    dialog.close();notice(cancel?'Adicional cancelado.':'Módulo disponível para a conta.');
  });
}
let payoutMonth=agendaFrom.slice(0,7);
const payoutView={
  filters:{span:'6',provider:'all'},
  openMonth(month,tab){payoutMonth=month;this.tab=tab;render();},
  get tab(){return Object.keys(payoutRoutes).find(key=>payoutRoutes[key]===location.hash)||'summary';},
  set tab(key){history.replaceState(null,'',location.pathname+location.search+payoutRoutes[key]);}
};
function payoutsPage(){
  return `<div class="heading"><div><p class="date">Financeiro · ${esc(state.unit.name)}</p><h1>${moduleTitle('repasses')}</h1></div>
    <label class="agenda-date"><span id="payout-date-label">${payoutView.tab==='indicators'?'Mês final':'Competência'}</span> <input type="month" min="2000-01" max="2099-12" id="payout-month" value="${payoutMonth}"></label></div>
    <div id="payout-rows" aria-live="polite"><p class="empty">Consultando repasses…</p></div>`;
}
async function loadPayouts(){
  const panel=$('#payout-rows');
  try{
    const {showPayouts}=await import('./payouts.js');
    if(panel.isConnected)await showPayouts(panel,{api,unit:state.unit,month:payoutMonth,esc,money,shortDate,modal,dialog,submit,notice,reaisToCents,providerTag,view:payoutView});
  }catch(err){if(panel.isConnected)panel.innerHTML='<p class="empty" role="alert">Não foi possível abrir os repasses. Atualize a página.</p>';}
}
let accessTimer;
function render() {
  clearTimeout(pixTimer);
  clearTimeout(accessTimer);
  if(state.account?.superadmin){platformPanel();return;}
  const access=state.entitlement;
  if(access?.status==='trial'){
    const delay=Math.min(86400000,Math.max(500,access.end-Date.now()+100));
    accessTimer=setTimeout(()=>refresh(true).catch(()=>notice('Atualize o painel para conferir o acesso.')),delay);
  }
  const progress=state.subscription?.onboarding;
  if(progress&&(!progress.checkout_at||location.hash==='#cadastro/plano')&&!new URLSearchParams(location.search).has('equipe')){
    history.replaceState(null,'','/#cadastro/plano');
    signupFlow.selection(progress,state.account.customerName,state.subscription.checkout);
    return;
  }
  if(state.subscription&&(page==='checkout'||(progress?.checkout_at&&page==='home'))){
    page='account';history.replaceState(null,'',pageHash.account);
  }
  const setup=state.subscription?.setup;
  if(setup?.provider&&!new URLSearchParams(location.search).has('equipe')){
    page='home';
    history.replaceState(null,'','/#cadastro/'+setup.provider.toLowerCase());
    signupFlow.connection(state,setup);
    return;
  }
  if(['#cadastro/totalpass','#cadastro/wellhub'].includes(location.hash))history.replaceState(null,'','/');
  if(access?.blocked&&state.subscription&&!['account','subscription','invoices','checkout'].includes(page))page='subscription';
  if(progress?.checkout_at||access?.blocked)history.replaceState(null,'','/'+pageHash[page]);
  if((originFilter==='Particular' && (page==='calendar'||!hasModule('plans'))) || (page==='home' && !hasModule('link')))originFilter='all';
  const pages={home:pageNames.home};
  for(const key of Object.keys(pageNames)){
    const m=state.modules.find(item=>item.key===key);
    if(m)pages[key]=key==='repasses'?'Financeiro':m.name;
  }
  const accountSection=(page==='account' && state.account) || (state.subscription && ['subscription','invoices'].includes(page));
  if(!Object.hasOwn(pages,page) && !accountSection && !(page==='history' && hasModule('link'))){page='home';history.replaceState(null,'',location.pathname+location.search);}
  const unitOptions=state.units.map(u=>`<option value="${u.id}" ${u.id===unit?'selected':''}>${esc(u.name)}</option>`).join('');
  app.innerHTML=`<div class="layout"><aside class="rail">${brand}<nav class="nav" aria-label="Navegação principal">${Object.entries(pages).map(([key,label])=>`<button data-page="${key}" class="${(page===key || (key==='home' && page==='history'))?'active':''}" ${page===key?'aria-current="page"':''}>${icon(state.modules.find(m=>m.key===key)?.icon??(key==='subscription'?'plans':key))}${esc(label)}</button>`).join('')}</nav>${state.account?`<a class="railfoot account-entry" href="#minha-conta" ${accountSection?'aria-current="location"':''}><span class="avatar">${icon('users')}</span><span><strong>${esc(state.subscription?state.account.customerName:state.account.name)}</strong><small>Minha conta</small></span></a>`:`<div class="railfoot"><span class="avatar">${icon('users')}</span><div>Recepção<small>${roleNames[state.role]}</small></div></div>`}</aside>
  ${phoneSections().bar}
  <main class="main" data-screen="${page}"><header class="top">${brand}<label class="unit">${icon('pin')}<select id="unit" aria-label="Selecionar unidade">${unitOptions}${state.account?.customer&&!access?.blocked?'<option value="add">＋ Adicionar unidade</option>':''}</select></label><div class="tools">${state.account?btn('account','Minha conta','small')+`<a href="#minha-conta" class="mobile-profile" aria-label="Minha conta">${avatar(state.account.name,state.account.id)}</a>`:'<span class="demo"><i></i>Demonstração</span>'+btn('login','Entrar','small')}</div></header><div class="content">${page==='history'?'<div id="checkin-history"></div>':page==='home'?dashboard():page==='calendar'?agendaPage():page==='users'?students():page==='plans'?plansPage():page==='ranking'?rankingPage():page==='repasses'?payoutsPage():accountSection?accountPage():connections()}</div></main></div>`;
  if(page==='home'&&state.subscription?.firstHomePending){
    const subscription=state.subscription;
    api('first-home',{unit}).then(()=>{subscription.firstHomePending=undefined;}).catch(()=>{ /* retry on next refresh */ });
  }
  if(page==='calendar')loadAgenda();
  if(page==='history'){
    showHistory($('#checkin-history'),{unit:state.unit,role:state.role,api,esc,providerTag,modal,dialog,notice,filters:historyFilters});
    phoneFilters($('#checkin-history'));
  }
  if(page==='repasses')loadPayouts();
  if(page==='invoices')openInvoiceList(false);
  const plan=$('#account-plan');
  if(plan)accountPlan(plan,{subscription:state.subscription,access,esc,money,shortDate,icon,api,refresh,showPix,checkoutDialog,activateDialog,cancelDialog,modulesTab:page==='subscription'});
}
const selectProvider = (value,privateOption=false) => `<label>Operadora<select name="provider">${(privateOption?['Particular','TotalPass','Wellhub']:['TotalPass','Wellhub']).map(p=>`<option ${p===value?'selected':''}>${p}</option>`).join('')}</select></label>`;
const studentFields = (v={}) => `${contactFields()}${selectProvider(v.provider||'Particular',true)}<label class="member-field" ${!v.provider?'hidden':''}>Identificador na operadora<input name="member" maxlength="80" ${!v.provider?'disabled':'required'} value="${esc(v.member||'')}" placeholder="Ex. DEMO-107"></label>`;
function modal(title,content) {
  formContent.innerHTML=`<div class="dialog-head"><h2 id="dlg-title">${title}</h2><button type="button" data-action="close" aria-label="Fechar" class="close">${icon('close')}</button></div>${content}`;
  if (dialog.open) dialog.close();
  dialog.setAttribute('aria-labelledby','dlg-title');dialog.showModal();
}
function form(inner,submit) {return `<form>${inner}<p class="error" role="alert"></p><button class="btn primary" type="submit">${submit}</button></form>`;}
function landing(signedIn=false) {
  clearTimeout(accessTimer);
  state=null;
  showLanding(app,{brand,icon,avatar,esc,money,signedIn,phoneLink});
  if(!signedIn&&location.hash.split('/')[0]==='#cadastro')
    beginSignup().catch(()=>notice('Não foi possível consultar os planos. Tente novamente.'));
}
async function refresh(force=false,landingVisible=false) {
  const ticket=++version;
  let data;
  try {data=await api('state',null,{scope:'platform'});} catch(err) {
    // A consulta inicial não deve fechar um login ou cadastro já aberto pelo visitante.
    if(landingVisible)return;
    if(err.status!==401) throw err;
    if(ticket!==version)return;
    state=null;unit=null;localStorage.removeItem('pista.unit');
    if(dialog.open)dialog.close();
    landing();
    return;
  }
  if(ticket!==version)return;
  if(landingVisible&&!data.account)return;
  if(state?.unit?.id!==data.unit?.id){originFilter='all';historyFilters={};}
  const params=new URLSearchParams(location.search);
  if(!params.has('equipe') && (params.has('inicio') || (!data.account && !params.has('demo') && page==='home' && location.hash!=='#turno'))){
    landing(Boolean(data.account));
    return;
  }
  if(data.entitlement?.blocked&&!state?.entitlement?.blocked&&dialog.open)dialog.close();
  if(['paid','sandbox'].includes(data.entitlement?.status)&&(state?.subscription?.onboarding?.checkout_at||state?.entitlement?.blocked)){
    notice(data.entitlement.status==='paid'?'Pagamento confirmado. Acesso liberado.':'Pagamento de teste confirmado. Acesso liberado.');
  }
  const changed=JSON.stringify(state)!==JSON.stringify(data);
  state=data;unit=data.unit?.id ?? null;if(force||changed)render();
}
async function mutate(path,body) {
  const ticket=++version,data=await api(path,body);
  if(ticket===version){state=data;render();}
  return data;
}
const searchKey = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
function openCourt() {
  const autofocus=app.querySelector('.mobile-nav')?.offsetWidth?'':'autofocus';
  modal('Registrar chegada',form(`<label>Buscar aluno<input type="search" name="query" placeholder="Digite o nome" autocomplete="off" ${autofocus}></label>
    <fieldset class="roster"><legend>Alunos da unidade</legend><div class="roster-options"></div></fieldset>
    <label class="source-field" hidden>Registrar por<select name="source"></select></label>
    <p class="court-detail" aria-live="polite"></p>`, 'Confirmar presença') + (hasModule('link')?btn('first-visit','Simular primeira visita','court-secondary'):''));
  const f = dialog.querySelector('form'), options = f.querySelector('.roster-options');
  const event = crypto.randomUUID();
  const selected = () => state.students.find(s => s.id === Number(options.querySelector(':checked')?.value));
  const source=f.elements.source;
  const channel=()=>state.connections.find(c=>c.provider===source.value);
  const pendingVisit=s=>state.visits.find(v=>v.student_id===s.id && v.provider===source.value && v.status==='presence' && (!channel()?.ready || v.outcome));
  const usePrivate=()=>source.value==='Particular';
  function selectSource(){
    const s=selected(), origins=s?studentOrigins(s).filter(p=>hasModule(p==='Particular'?'plans':'link')):[];
    source.innerHTML=origins.map(p=>`<option>${p}</option>`).join('');
    f.querySelector('.source-field').hidden=origins.length<2;
    detail();
  }
  function detail() {
    const s = selected();
    const active = s && source.value && (usePrivate() ? s.plan_active : channel()?.ready ? !!pendingVisit(s) : channel()?.enabled);
    f.querySelector('button[type=submit]').disabled = !active;
    let message = 'Escolha um aluno para registrar a chegada.';
    if (!options.childElementCount) message = hasModule('link')?'Nenhum aluno encontrado. Você pode simular uma primeira visita.':'Nenhum aluno ativo encontrado.';
    if (s && usePrivate() && !s.plan) message='Vincule um plano particular na aba Planos.';
    else if (s && usePrivate() && s.kind==='monthly') message=`${s.plan_name} · ${s.plan_active?'Mensal ativo':'Mensal vencido'}. Renovação em ${shortDate(s.ends)}.`;
    else if (s && usePrivate()) {
      const price = (s.price_cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
      message = `${s.plan_name} · ${price} via Pix${state.role==='demo'?' (simulado)':''}. Saldo: ${s.remaining}.`;
      if (active) message += ` Após confirmar: ${s.remaining-1}.`;
    } else if (s) {
      if (channel()?.ready) message=active?'Check-in recebido da operadora. Registre a presença para enviar a validação.':'Aguardando o check-in do aluno no aplicativo da operadora.';
      else message = !active ? 'A simulação desta operadora está pausada em Integrações.' : pendingVisit(s) ? 'O check-in simulado já chegou. Confirme a presença na quadra.' : 'Será criado um check-in de demonstração com presença na quadra.';
    }
    f.querySelector('.court-detail').textContent = message;
  }
  function choices() {
    const query = searchKey(f.elements.query.value);
    const matches = state.students.filter(s=>s.status==='active' && matchesStudent(s,query));
    options.innerHTML = matches.map(s => `<label class="roster-person">${avatar(s.name,s.id)}
      <span>${esc(s.name)}<small>${studentOrigins(s).map(esc).join(' · ')}</small></span><input type="radio" name="student" value="${s.id}" required ${matches.length===1?'checked':''}></label>`).join('');
    selectSource();
  }
  source.onchange=detail; f.elements.query.oninput=choices; options.onchange=selectSource; choices();
  f.onsubmit = submit(async () => {
    const s = selected();
    if (!s) return;
    const pending = !usePrivate() && pendingVisit(s);
    let result;
    if (usePrivate()) result = await mutate('private-presence',{student:s.id,event});
    else if (pending) result = await mutate('presence',{id:pending.id});
    else {
      const link=s.links.find(k=>k.provider===source.value);
      result=await mutate('simulate',{...link,presence:true,event});
    }
    const visit = result.visits.find(v => pending ? v.id===pending.id : v.event===event);
    const balance = result.students.find(student=>student.id===s.id)?.remaining;
    dialog.close();
    notice(visit?.confirmed ? `Presença de ${s.name} confirmada.${usePrivate() && s.lessons ? ' Saldo: '+balance+' aula(s).' : ''}` : `Situação: ${statusNames[visit?.status]||'pendente'}.`);
  });
}
dialog.addEventListener('click',e=>{
  if(e.target===dialog&&dialog.querySelector('.mobile-menu')&&e.clientY<dialog.getBoundingClientRect().top)dialog.close();
});
document.addEventListener('click',async e=>{
  if(e.target.closest('.mobile-menu a'))dialog.close();
  if(state&&e.target.closest('.mobile-nav a,.mobile-menu a')){search='';window.scrollTo(0,0);}
  const b=e.target.closest('button'); if (!b)return;
  if (b.dataset.page){
    page=b.dataset.page;search='';
    history.replaceState(null,'',location.pathname+location.search+(page==='repasses'?payoutRoutes.indicators:pageHash[page]));render();return;
  }
  if (b.dataset.origin){
    originFilter=b.dataset.origin;render();
    if(e.detail===0)app.querySelector('.origin-switch [aria-pressed=true]')?.focus({preventScroll:true});
    return;
  }
  if (b.dataset.filter){filter=b.dataset.filter;render();return;}
  const [action,arg]=(b.dataset.action||'').split(':');
  if(!action)return;
  try{
    if(action==='signup'&&!state&&!token&&!new URLSearchParams(location.search).has('equipe')){
      if(dialog.open)dialog.close();
      const cycle=b.closest('article')?.querySelector('[data-cycle][aria-pressed=true]')?.dataset.cycle;
      const hash=b.dataset.offer&&cycle?'#cadastro/'+b.dataset.offer+'/'+cycle:'#cadastro';
      if(location.hash===hash)await beginSignup();
      else location.hash=hash;
      return;
    }
    if(['login','signup','recover'].includes(action)){authDialog(action,new URLSearchParams(location.search).get('equipe')||'');return;}
    if(action==='account'){location.hash=pageHash.account;return;}
    if(action==='hide-guide'||action==='show-guide'){
      const selected=unit,show=action==='show-guide';
      b.disabled=true;
      await mutate('home-guide',{unit:selected,show});
      if(selected!==unit)return;
      if(show){page='home';history.replaceState(null,'','/');render();window.scrollTo(0,0);}
      notice(show?'Orientações reativadas.':'Você pode reativar as orientações em Minha conta.');
      return;
    }
    if(action==='reload-directory'){render();return;}
    if(action==='go-platform-plans'){dialog.close();location.hash='planos-saas';return;}
    if(action==='new-platform-plan' || action==='edit-platform-plan'){platformPlanDialog(arg);return;}
    if(action==='delete-platform-plan'){deletePlatformPlanDialog(arg);return;}
    if(action==='edit-module'){moduleDialog(arg);return;}
    if(action==='subscribe-module' || action==='cancel-module'){extraDialog(arg,action==='cancel-module');return;}
    if(action==='assign-platform-plan'){await assignPlatformPlan();return;}
    if(action==='customer-password'){customerPassword();return;}
    if(['platform-connect','platform-disconnect','platform-gym'].includes(action)){platformConnection(action,arg);return;}
    if(['edit-customer','customer-add-unit','customer-edit-unit'].includes(action)){manageCustomer(action,arg);return;}
    if(action==='team'){teamDialog();return;}
    if(action==='setup'){setupDialog(arg);return;}
    if(action==='history'){
      historyFilters=['TotalPass','Wellhub'].includes(originFilter) && page==='home'?{provider:originFilter}:{};
      location.hash=pageHash.history;return;
    }
    if(action==='open-visits'){originFilter=arg;filter='all';page='home';history.replaceState(null,'',location.pathname+location.search);render();return;}
    if(action==='booking-visit'){bookingVisitDialog(agendaRows[Number(arg)]);return;}
    if(action==='agenda-refresh'){
      b.disabled=true;
      b.setAttribute('aria-busy','true');
      try{await loadAgenda();}
      finally{b.disabled=false;b.removeAttribute('aria-busy');}
      return;
    }
    if(action==='agenda-connect'){bookingDialog(arg);return;}
    if(action==='acceptteam'){
      const result=await api('auth/join',{code:new URLSearchParams(location.search).get('equipe')});
      unit=result.unit;localStorage.setItem('pista.unit',unit);history.replaceState(null,'','/');await refresh(true);dialog.close();return;
    }
    if(action==='logout'){
      await api('auth/logout',{});
      unit=null;localStorage.removeItem('pista.unit');page='home';
      history.replaceState(null,'','/');
      await refresh(true);
      window.scrollTo({top:0,behavior:'instant'});
      dialog.close();return;
    }
    if(action==='createplan'){planDialog();return;}
    if(action==='assign'){assignDialog(arg);return;}
    if(action==='student-plan'){assignDialog(null,Number(arg));return;}
    if(action==='close'){dialog.close();return;}
    if(action==='rank-detail'){rankDetail(Number(arg));return;}
    if(action==='reverse'){reverseDialog(Number(arg));return;}
    if(action==='profile'){studentProfile(state.students.find(s=>s.id===Number(arg)));return;}
    if(['edit-student','pause-student','delete-student'].includes(action)){studentAction(state.students.find(s=>s.id===Number(arg)),action);return;}
    if(action==='addlink'){addOperator(state.students.find(s=>s.id===Number(arg)));return;}
    if(action==='register'){resolveRegistration(state.visits.find(v=>v.id===Number(arg)));return;}
    if(action==='mobile-menu'){modal('Mais opções',state.account?.superadmin?adminMenu():phoneSections().menu);return;}
    if(action==='public-menu'){
      modal('Mais opções',`<nav class="mobile-menu" aria-label="Sobre o fithook">
        ${phoneLink('#conexoes','Na prática','link')}${phoneLink('#duvidas','Dúvidas','help')}
        ${phoneLink('#precos','Planos','plans')}</nav>`);
      return;
    }
    if(action==='court'){openCourt();return;}
    if(action==='pilot-shift'){await openShift();return;}
    if(action==='first-visit'){dialog.close();}
    if(action==='invite'){
      const url=new URL('/',location.origin);url.searchParams.set('convite',state.unit.invite);
      modal('Convite da unidade',`<form><p class="sub">${location.protocol==='https:'?'Envie este link para o aluno se cadastrar em':'Abra este link neste computador para testar o cadastro de'} ${esc(state.unit.name)}.</p><label>Link de cadastro<input readonly value="${esc(url.href)}"></label>${btn('copy','Copiar link','primary')}</form>`);return;
    }
    if(action==='copy'){const input=dialog.querySelector('input');input.select();await navigator.clipboard.writeText(input.value);notice('Link copiado.');return;}
    if(action==='simulate'||action==='first-visit'||action==='trial'){
      const eventId=crypto.randomUUID();
      modal('Simular entrada',form(`${selectProvider('TotalPass')}<label>Identificador na operadora<input name="member" maxlength="80" required list="members" placeholder="Selecione ou digite um novo ID"></label><datalist id="members"></datalist><label class="check"><input type="checkbox" name="presence" checked>Presença registrada na unidade</label>`,'Simular check-in'));
      const f=dialog.querySelector('form');
      const activeStudents=state.students.filter(s=>s.status==='active');
      const members=()=>{f.querySelector('datalist').innerHTML=activeStudents.flatMap(s=>s.links.filter(link=>link.provider===f.provider.value).map(link=>`<option value="${esc(link.member)}">${esc(s.name)}</option>`)).join('');};
      for (const option of [...f.provider.options]) if (state.connections.find(c=>c.provider===option.value)?.ready) option.remove();
      if (!f.provider.options.length){dialog.close();notice('As duas operadoras estão conectadas. Aguarde o check-in no aplicativo.');return;}
      if (action==='trial'){
        f.provider.value=arg;f.presence.checked=false;
        f.member.value=activeStudents.flatMap(s=>s.links).find(link=>link.provider===arg)?.member || 'PILOTO-001';
      }
      f.provider.onchange=()=>{f.member.value='';members();};members();
      f.onsubmit=submit(async data=>{await mutate('simulate',{...data,event:eventId,presence:f.presence.checked});dialog.close();if(action==='trial'){page='home';history.replaceState(null,'',location.pathname+location.search);render();}notice('Entrada simulada registrada.');});return;
    }
    if(action==='new'||action==='newvisit'){
      const v=state.visits.find(v=>v.id===Number(arg));
      modal('Cadastrar aluno',form(studentFields(v),'Salvar cadastro'));
      const f=dialog.querySelector('form'); if(v){f.provider.disabled=true;f.member.readOnly=true;}
      f.onsubmit=submit(async data=>{await mutate('students',{...data,provider:f.provider.value});dialog.close();notice('Aluno cadastrado.');});return;
    }
    b.disabled=true;
    if(action==='presence'){const result=await mutate('presence',{id:Number(arg)});const visit=result.visits.find(v=>v.id===Number(arg));notice(visit?.outcome?'Operadora · '+statusNames[visit.status]:'Presença simulada registrada.');}
    if(action==='enrollment')await mutate('enrollment',{enabled:!state.unit.enrollment});
    if(action==='connection')await mutate('connection',{provider:arg,enabled:!state.connections.find(c=>c.provider===arg).enabled});
  }catch(err){b.disabled=false;notice(err.message);}
});
function submit(callback){
  return async e=>{
    e.preventDefault();const f=e.currentTarget,button=f.querySelector('[type=submit]'),err=f.querySelector('.error');
    button.disabled=true;err.textContent='';
    try{await callback(Object.fromEntries(new FormData(f)));}catch(ex){err.textContent=friendlyError(ex.message);}finally{button.disabled=false;}
  };
}
document.addEventListener('beforeinput',e=>{
  const input=e.target;
  if(input.name!=='whatsapp' || input.selectionStart!==input.selectionEnd)return;
  const cursor=input.selectionStart, value=input.value;
  if(e.inputType==='deleteContentForward'){
    let end=cursor;
    while(end<value.length && /[() -]/.test(value[end]))end++;
    if(end>cursor)input.setSelectionRange(cursor,Math.min(end+1,value.length));
  } else if(e.inputType==='deleteContentBackward'){
    let start=cursor;
    while(start>0 && /[() -]/.test(value[start-1]))start--;
    if(start<cursor)input.setSelectionRange(Math.max(start-1,0),cursor);
  }
});
document.addEventListener('input',e=>{
  const input=e.target;
  if(input.id==='search'){search=input.value;$('#student-rows').innerHTML=studentRows();return;}
  if(input.name!=='whatsapp')return;
  const raw=input.value, formatted=maskWhatsApp(raw), cursor=input.selectionStart??raw.length;
  if(formatted!==raw){
    const digitsBefore=raw.slice(0,cursor).replace(/\D/g,'').length;
    input.value=formatted;
    let pos=0,seen=0;
    while(pos<formatted.length && seen<digitsBefore)if(/\d/.test(formatted[pos++]))seen++;
    if(cursor===raw.length)pos=formatted.length;
    input.setSelectionRange(pos,pos);
  }
  input.setCustomValidity(input.value && !whatsappDigits(input.value)?'Informe o número com DDD ou use + e o código do país.':'');
});
document.addEventListener('change',async e=>{if(e.target.name==='provider' && e.target.form?.querySelector('.member-field')){
    const label=e.target.form.querySelector('.member-field'), input=label.querySelector('input');
    label.hidden=e.target.value==='Particular';input.disabled=label.hidden;input.required=!label.hidden;
  }
  if(e.target.id==='payout-month'){
    if(/^20\d{2}-(0[1-9]|1[0-2])$/.test(e.target.value)){payoutMonth=e.target.value;render();}
    else e.target.value=payoutMonth;
    return;
  }
  if(e.target.id==='rank-month'){
    if(e.target.value && e.target.validity.valid){rankMonth=e.target.value;render();}
    return;
  }
  if(e.target.id==='agenda-from'){
    if(e.target.value && e.target.validity.valid){agendaFrom=e.target.value;await loadAgenda();}
    else e.target.value=agendaFrom;
    return;
  }
  if(e.target.id==='unit'){
  if(e.target.value==='add'){e.target.value=String(unit);addUnitDialog();return;}
  const previous=unit;unit=Number(e.target.value);filter='all';search='';
  app.inert=true;
  try{await refresh(true);localStorage.setItem('pista.unit',unit);}catch(err){unit=previous;render();notice(err.message);}finally{app.inert=false;}
}});
async function init(){
  if(token){
    const info=await api('invite');
    app.innerHTML=`<main class="invite-page">${brand}<div class="card"><p class="date">Cadastro de aluno</p><h2>${esc(info.name)}</h2>${info.enrollment?form(studentFields(),'Concluir cadastro'):'<p>O cadastro está pausado nesta unidade.</p>'}</div></main>`;
    if(info.enrollment)app.querySelector('form').onsubmit=submit(async data=>{await api('invite',data);app.querySelector('form').outerHTML='<p>Cadastro concluído. A equipe já pode localizar sua ficha.</p>';});return;
  }
  const params=new URLSearchParams(location.search);
  const invitation=params.get('equipe');
  // O login salva a preferência mesmo para contas sem unidade. A API continua validando a sessão.
  const publicEntry=storedUnit===null&&!params.has('equipe')&&!params.has('demo')&&
    ['','#inicio','#recursos','#conexoes','#precos','#duvidas'].includes(location.hash);
  if(publicEntry)landing();
  try{await refresh(true,publicEntry);}catch(err){if(!unit)throw err;unit=null;await refresh(true);}
  if(state && location.hash==='#turno' && !invitation)await openShift();
  if(invitation){
    if(state?.account) modal('Participar da unidade',btn('acceptteam','Aceitar convite','primary'));
    else authDialog('signup',invitation);
  }
  setInterval(()=>{
    if(!state || document.hidden || dialog.open || app.inert || app.querySelector('.join-flow'))return;
    if(page==='calendar')loadAgenda();
    if(!state.account?.superadmin && !app.contains(document.activeElement))refresh(page==='home' || page==='ranking').catch(()=>notice('Sem conexão com o painel.'));
  },15000);
}
init().catch(err=>{app.innerHTML=`<p class="loading" role="alert">${esc(err.message)} <a href="/">Voltar ao painel</a></p>`;});
