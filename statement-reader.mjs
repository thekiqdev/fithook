import {parentPort,workerData} from 'node:worker_threads';
import {read,utils} from 'xlsx';

const norm=s=>s.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');
const invalid=message=>{throw Object.assign(new Error(message),{validation:true});};
const labels=['ID da unidade','Unidade','Visitante','ID do Wellhub','Total de check-ins','Pagamento total'];
const columns=labels.map(norm);

function cents(value,line){
  if(typeof value==='number' && Number.isFinite(value) && value>=0 && value<1e9 &&
     Math.abs(value*100-Math.round(value*100))<0.00001)return Math.round(value*100);
  if(typeof value==='string' && /^(?:R\$\s*)?(?:\d{1,9}|\d{1,3}(?:\.\d{3}){1,2})(?:,\d{1,2})?$/.test(value)){
    const [whole,part='']=value.replace(/^R\$\s*/,'').replaceAll('.','').split(',');
    return Number(whole)*100+Number(part.padEnd(2,'0'));
  }
  invalid('Pagamento inválido na linha '+line+'. Use valores em reais com até duas casas decimais.');
}
function checkMonth(text,month){
  const matches=text.matchAll(/(?:^|\D)(?:(20\d{2})[-_/. ](0[1-9]|1[012])(?:[-/. ](?:0[1-9]|[12]\d|3[01]))?|(0[1-9]|1[012])[-_/. ](20\d{2}))(?=\D|$)/g);
  for(const [,year,m,m2,year2] of matches)
    if((year||year2)+'-'+(m||m2)!==month)invalid('A competência do arquivo difere do mês selecionado.');
}
function parse({bytes,file,month,gym}){
  const buf=Buffer.from(bytes);
  const magic=buf.subarray(0,8).toString('hex');
  if(/\.xlsx$/i.test(file)?!magic.startsWith('504b0304'):magic!=='d0cf11e0a1b11ae1')
    invalid('O conteúdo não corresponde à extensão do arquivo Excel.');
  const book=read(buf,{type:'buffer',cellHTML:false,cellText:false,cellNF:true,cellDates:true,sheetRows:3002,bookVBA:true});
  if(book.vbaraw||book.SheetNames.length!==1)invalid('Envie uma única aba de pagamentos, sem macros.');
  const title=book.SheetNames[0],sheet=book.Sheets[title];
  checkMonth(file,month);checkMonth(title,month);
  if(!sheet?.['!ref'])invalid('O arquivo está vazio.');
  const range=utils.decode_range(sheet['!fullref']||sheet['!ref']);
  if(range.e.r>3000)invalid('O limite é de 3.000 visitantes por demonstrativo.');
  if(range.s.r!==0||range.s.c!==0)invalid('O cabeçalho deve começar na célula A1.');
  if(range.e.c>6)invalid('Há colunas extras. Mantenha as seis colunas do fithook e, se houver, Competência.');
  function cell(r,c){
    const x=sheet[utils.encode_cell({r,c})];
    if(!x)return '';
    if(x.f||x.F||!['s','n','z'].includes(x.t))invalid('Revise a linha '+(r+1)+'. Use apenas texto ou números, sem fórmulas.');
    if(x.t==='n'){
      const format=(x.z||'').replace(/\\/g,'').replace(/\[\$R\$(-[\da-f]+)?\]|R\$|BRL|General|\[(?:Red|Black|Blue|Green|Color\d+)\]/gi,'');
      if(/[\p{L}\p{Sc}%]/u.test(format))invalid('Confira a moeda na linha '+(r+1)+'. Use números ou reais (BRL).');
    }
    return typeof x.v==='string'?x.v.trim():x.v??'';
  }
  const headers=Array.from({length:range.e.c+1},(_,i)=>norm(String(cell(0,i))));
  const index=columns.map(c=>headers.indexOf(c)),period=headers.indexOf('competencia');
  if(index.includes(-1))
    invalid('Cabeçalho inválido. Confira as colunas ausentes ou com outro nome — '+labels.filter((_,i)=>index[i]<0).join(', ')+'.');
  if(headers.length!==(period<0?6:7))
    invalid('Cabeçalho inválido. Remova a coluna extra ou repetida. Apenas Competência é opcional.');
  const items=[],seen=new Set();
  let place;
  for(let r=1;r<=range.e.r;r++){
    const values=index.map(c=>cell(r,c)),line=r+1;
    if(values.every(v=>v==='')&&(period<0||cell(r,period)===''))continue;
    const [id,unit,name,member,count,payment]=values;
    if(String(id)!==gym)invalid('ID da unidade diferente do esperado na linha '+line+'.');
    if(typeof unit!=='string'||!unit||unit.length>150||(place&&norm(unit)!==norm(place)))invalid('Unidade inválida ou misturada na linha '+line+'.');
    place=unit;
    if(period>=0 && ![month,month.slice(5)+'/'+month.slice(0,4)].includes(cell(r,period)))invalid('Competência incorreta na linha '+line+'.');
    if(typeof name!=='string'||!name||name.length>150||!/^\d{13}$/.test(member))invalid('Confira o visitante e o ID Wellhub de 13 dígitos na linha '+line+'.');
    if(seen.has(String(member)))invalid('ID Wellhub repetido na linha '+line+'. Envie um total por visitante.');
    seen.add(String(member));
    if(!/^\d{1,5}$/.test(count))invalid('Quantidade de check-ins inválida na linha '+line+'.');
    items.push({name,member:String(member),visits:Number(count),amount:cents(payment,line)});
  }
  if(!items.length)invalid('O demonstrativo não contém visitantes.');
  return {place,hasPeriod:period>=0,items:items.sort((a,b)=>a.member.localeCompare(b.member))};
}
try{parentPort.postMessage(parse(workerData));}
catch(error){parentPort.postMessage({error:error.validation?error.message:'Não foi possível ler a planilha. Use Excel .xls ou .xlsx sem senha.'});}
