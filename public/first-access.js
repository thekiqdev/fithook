// Only actual confirmations count toward the first visit. Reversals, simulations
// and test environments keep the guidance available.
export const realVisit=v=>v.status==='confirmed'&&(
  v.provider==='Particular'||(v.environment==='production'&&v.outcome==='confirmed')
);

function lessonStep(state,has){
  const active=state.students.filter(s=>s.status==='active');
  if(has('users')&&!active.length){
    if(!state.unit.enrollment)return ['Cadastros pausados','Abra os cadastros da unidade para incluir seu primeiro aluno.','Ver alunos','#alunos'];
    if(state.students.length)return ['Confira seus alunos','Reative uma ficha pausada ou cadastre um aluno para começar.','Ver alunos','#alunos'];
    return ['Cadastre seu primeiro aluno',has('plans')?'Depois, vincule um plano de aula para registrar a primeira presença particular.':'Crie uma ficha para acompanhar o aluno nesta unidade.','Cadastrar aluno','new'];
  }
  if(!has('plans'))return null;
  if(active.some(s=>s.plan_active))return ['Registre a primeira presença','Selecione o aluno e confirme a chegada pela opção Particular.','Registrar chegada','court'];
  if(!state.plans.length)return ['Crie um plano de aula','Defina uma mensalidade ou um pacote de aulas particulares.','Criar plano de aula','createplan'];
  if(!active.length)return ['Vincule uma ficha','Para cadastrar um aluno, o titular precisa do módulo Alunos.','Ver meu plano','#minha-conta/planos'];
  return ['Vincule o plano ao aluno','Confira o pagamento da aula antes de ativar o plano particular.',
    state.plans.length===1?'Vincular aluno':'Escolher plano',state.plans.length===1?'assign:'+state.plans[0].id:'#planos'];
}

export function firstAccess(state){
  if(!state.subscription?.homeGuide||state.entitlement?.blocked)return null;
  const has=key=>state.modules.some(m=>m.key===key);
  const first=!state.visits.some(realVisit);
  const connections=has('link')?state.connections:[];
  const pending=connections.filter(c=>!c.ready);
  const live=connections.filter(c=>c.ready&&c.environment==='production');
  const steps=[];
  if(first){
    const lesson=lessonStep(state,has);
    if(lesson)steps.push(lesson);
    if(live.length){
      const apps=live.map(c=>c.provider).join(' ou ');
      steps.push(['Primeiro check-in pelo app',`O aluno solicita a entrada no ${apps}. Confira o pedido em Entradas de hoje, vincule a ficha se necessário e registre a presença na unidade.`]);
    }else if(connections.some(c=>c.ready)){
      steps.push(['Confira o ambiente da conexão','A unidade ainda não tem operadora identificada em produção. Verifique o ambiente antes da primeira aula.','Ver integrações','#integracoes']);
    }
  }
  return steps.length||pending.length?{first,steps,pending}:null;
}
