const dateInBrazil = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
const today = () => dateInBrazil.format(new Date());

function nextMonth(date) {
  const [year,month,day]=date.split('-').map(Number);
  const last=new Date(Date.UTC(year,month+1,0)).getUTCDate();
  return new Date(Date.UTC(year,month,Math.min(day,last))).toISOString().slice(0,10);
}

export function migratePlans({db,one,query,run}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS plans(id INTEGER PRIMARY KEY,unit INTEGER NOT NULL REFERENCES units(id),name TEXT COLLATE NOCASE NOT NULL,kind TEXT NOT NULL,price_cents INTEGER NOT NULL,lessons INTEGER,UNIQUE(unit,name));
    CREATE TABLE IF NOT EXISTS sales(id INTEGER PRIMARY KEY,student INTEGER NOT NULL REFERENCES students(id),plan INTEGER NOT NULL REFERENCES plans(id),starts TEXT NOT NULL,ends TEXT,receipt TEXT NOT NULL UNIQUE);
    CREATE INDEX IF NOT EXISTS sales_student ON sales(student,id);
    CREATE TABLE IF NOT EXISTS lesson_uses(visit INTEGER PRIMARY KEY REFERENCES visits(id),sale INTEGER NOT NULL REFERENCES sales(id));
    CREATE INDEX IF NOT EXISTS lesson_uses_sale ON lesson_uses(sale);
    CREATE TABLE IF NOT EXISTS visit_reversals(
      visit INTEGER PRIMARY KEY REFERENCES visits(id), at INTEGER NOT NULL,
      actor INTEGER REFERENCES accounts(id), reason TEXT NOT NULL
    );
  `);
  for(const s of query(`SELECT s.*,p.lessons,p.price_cents FROM packages p JOIN students s ON s.id=p.student
      WHERE NOT EXISTS(SELECT 1 FROM sales WHERE receipt='legacy-'||s.id)`)) {
    const name='Pacote de '+s.lessons+' aulas';
    run("INSERT INTO plans(unit,name,kind,price_cents,lessons) VALUES(?,?,'classes',?,?) ON CONFLICT DO NOTHING",s.unit,name,s.price_cents,s.lessons);
    const plan=one('SELECT id FROM plans WHERE unit=? AND name=?',s.unit,name);
    const sale=run('INSERT INTO sales(student,plan,starts,receipt) VALUES(?,?,?,?)',s.id,plan.id,today(),'legacy-'+s.id).lastInsertRowid;
    run("INSERT INTO lesson_uses SELECT id,? FROM visits WHERE unit=? AND provider='Particular' AND member=? AND confirmed=1",sale,s.unit,s.member);
  }
}

export function setupPlans({one,query,run,reject,field}) {
  const enrollmentSql=`SELECT a.id AS sale,a.student,p.id AS plan,p.name AS plan_name,p.kind,p.lessons,p.price_cents,a.ends,
    p.lessons-(SELECT count(*) FROM lesson_uses l JOIN visits v ON v.id=l.visit WHERE l.sale=a.id AND v.confirmed=1) AS remaining
    FROM sales a JOIN plans p ON p.id=a.plan`;
  const available = sale => sale && (sale.kind==='monthly' ? today()<sale.ends : sale.remaining>0);
  function current(student) {
    const sales=query(enrollmentSql+' WHERE a.student=? ORDER BY a.id DESC',student);
    return sales.find(available) || sales[0];
  }
  function listStudents(unit) {
    return query("SELECT id,name,provider,member,whatsapp,status,revision FROM students WHERE unit=? AND status!='deleted' ORDER BY name",unit).map(s=>{
      const sale=current(s.id);
      return {...s,...sale,plan_active:!!available(sale)};
    });
  }
  function create(unit,body) {
    const name=field(body.name), kind=body.kind, price=body.price_cents, lessons=body.lessons;
    if (!['classes','monthly'].includes(kind)) reject(400,'Escolha o tipo de plano.');
    if (!Number.isSafeInteger(price)||price<=0||price>99999999) reject(400,'Informe um valor entre R$ 0,01 e R$ 999.999,99.');
    if (kind==='classes' && (!Number.isInteger(lessons)||lessons<1||lessons>999)) reject(400,'Informe de 1 a 999 aulas.');
    if (!run('INSERT INTO plans(unit,name,kind,price_cents,lessons) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING',unit,name,kind,price,kind==='classes'?lessons:null).changes) reject(409,'Já existe um plano com esse nome na unidade.');
  }
  function assign(unit,body) {
    const student=one('SELECT id,status FROM students WHERE unit=? AND id=?',unit,Number(body.student));
    const plan=one('SELECT * FROM plans WHERE unit=? AND id=?',unit,Number(body.plan));
    if (!student || !plan) reject(404,'Aluno ou plano não encontrado nesta unidade.');
    const receipt=field(body.event);
    const previous=one('SELECT student,plan FROM sales WHERE receipt=?',receipt);
    if(previous?.student===student.id && previous.plan===plan.id) return;
    if(student.status!=='active')reject(409,'Ative o cadastro antes de vincular um plano.');
    if(previous || available(current(student.id))) reject(409,'Este aluno já tem um plano particular ativo.');
    if(body.paid!==true) reject(400,'Confirme o recebimento do Pix.');
    const starts=today();
    run('INSERT INTO sales(student,plan,starts,ends,receipt) VALUES(?,?,?,?,?)',student.id,plan.id,starts,plan.kind==='monthly'?nextMonth(starts):null,receipt);
  }
  function attend(unit,body) {
    const student=one('SELECT * FROM students WHERE unit=? AND id=?',unit,Number(body.student));
    if (!student) reject(404,'Aluno não encontrado nesta unidade.');
    const event=field(body.event);
    const prior=one("SELECT a.student FROM visits v JOIN lesson_uses l ON v.id=l.visit JOIN sales a ON a.id=l.sale WHERE v.unit=? AND v.provider='Particular' AND v.event=?",unit,event);
    if(prior) {
      if(prior.student!==student.id) reject(409,'Esta presença já foi utilizada.');
      return;
    }
    if(student.status!=='active')reject(409,'O cadastro deste aluno está inativo.');
    const sale=current(student.id);
    if (!available(sale)) reject(409,'O aluno precisa de um plano ativo com aulas disponíveis.');
    const member=student.provider==='Particular'?student.member:'PART-'+student.id;
    const visit=run("INSERT INTO visits(unit,provider,member,event,at,presence,confirmed) VALUES(?,'Particular',?,?,?,1,1)",unit,member,event,Date.now()).lastInsertRowid;
    run('INSERT INTO lesson_uses VALUES(?,?)',visit,sale.sale);
  }
  function reverse(unit, body, actor) {
    const visit=one("SELECT v.id,v.confirmed,r.visit AS reversed FROM visits v JOIN lesson_uses l ON l.visit=v.id LEFT JOIN visit_reversals r ON r.visit=v.id WHERE v.id=? AND v.unit=? AND v.provider='Particular'",Number(body.id),unit);
    if (!visit) reject(404,'Presença particular não encontrada nesta unidade.');
    if (visit.reversed) return;
    if (!visit.confirmed) reject(409,'Somente presenças confirmadas podem ser estornadas.');
    run('INSERT INTO visit_reversals(visit,at,actor,reason) VALUES(?,?,?,?)',visit.id,Date.now(),actor,field(body.reason,200));
    run('UPDATE visits SET confirmed=0 WHERE id=?',visit.id);
  }
  return {create,assign,attend,listStudents,reverse};
}
