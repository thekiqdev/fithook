import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { httpsRequest } from './integrations.mjs';
import { gymSettings, operatorEnvironment } from './integration-settings.mjs';

const total = 'https://booking-api.totalpass.com';
const failure = (status,message) => Object.assign(new Error(message),{status});
const clean = value => typeof value === 'string' ? value.trim().slice(0,200) : '';
const numberId = value => /^\d{1,16}$/.test(String(value ?? ''));
const timestamp = value => Date.parse(String(value || '').replace(/\[UTC\]$/,''));
const wellEvents = new Map([
  ['booking-requested','requested'], ['booking-canceled','cancelled'],
  ['booking-late-canceled','late_cancelled'], ['booking-late-cancelled','late_cancelled']
]);

export function createBookingLinks(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS booking_visits (
    unit INTEGER NOT NULL, provider TEXT NOT NULL, reference TEXT NOT NULL,
    visit INTEGER NOT NULL UNIQUE REFERENCES visits(id), linked_by INTEGER NOT NULL REFERENCES accounts(id),
    linked_at INTEGER NOT NULL, PRIMARY KEY(unit,provider,reference),
    FOREIGN KEY(unit,provider,reference) REFERENCES bookings(unit,provider,reference)
  )`);
  const columns=db.prepare('PRAGMA table_info(bookings)').all();
  if(columns.length && !columns.some(c=>c.name==='environment'))
    db.exec('ALTER TABLE bookings ADD COLUMN environment TEXT');
}

export function createBookingTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS booking_sources (
      unit INTEGER NOT NULL REFERENCES private_units(unit), provider TEXT NOT NULL, identity TEXT NOT NULL,
      ready INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(unit,provider), UNIQUE(provider,identity)
    );
    CREATE TABLE IF NOT EXISTS bookings (
      unit INTEGER NOT NULL, provider TEXT NOT NULL, reference TEXT NOT NULL, person TEXT NOT NULL,
      class_name TEXT NOT NULL, starts INTEGER, status TEXT NOT NULL, updated INTEGER NOT NULL,
      PRIMARY KEY(unit,provider,reference), FOREIGN KEY(unit,provider) REFERENCES booking_sources(unit,provider)
    );
    CREATE INDEX IF NOT EXISTS bookings_unit_time ON bookings(unit,starts);
    CREATE TABLE IF NOT EXISTS booking_details_queue (
      unit INTEGER NOT NULL, provider TEXT NOT NULL CHECK(provider='Wellhub'), reference TEXT NOT NULL,
      gym TEXT NOT NULL, class_id TEXT NOT NULL, slot_id TEXT NOT NULL, retry_at INTEGER NOT NULL DEFAULT 0,
      attempts INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(unit,provider,reference),
      FOREIGN KEY(unit,provider,reference) REFERENCES bookings(unit,provider,reference)
    );
  `);
  createBookingLinks(db);
}

export function setupBookings({one,query,run,transaction,requireModule}, env=process.env, request=httpsRequest) {
  const origin=env.PISTA_WEBHOOK_ORIGIN || '';
  const secret=env.PISTA_WEBHOOK_SECRET?.trim() || '';
  const partner=env.PISTA_TOTALPASS_PARTNER_KEY?.trim();
  const gyms=gymSettings({one,run},env);
  const environment=operatorEnvironment(env);
  const production=env.PISTA_WELLHUB_ENV==='production';
  const wellApi=production?'https://api.partners.gympass.com':'https://apitesting.partners.gympass.com';
  const wellKey=env.FITHOOK_WELLHUB_BOOKING_SIGNING_KEY || env.PISTA_WELLHUB_SIGNING_KEY;
  const wellToken=env.FITHOOK_WELLHUB_BOOKING_TOKEN || env.PISTA_WELLHUB_TOKEN;
  const wellIdentity=gym=>(production?'production:':'sandbox:')+gym;
  const binding=(unit,provider)=>one('SELECT * FROM booking_sources WHERE unit=? AND provider=?',unit,provider);
  const tpSecret=(unit,identity)=>createHmac('sha256',secret).update('bookings:'+unit+':'+identity).digest('hex');

  function sources(unit,admin=false) {
    return ['TotalPass','Wellhub'].map(provider=>{
      const tp=provider==='TotalPass', row=binding(unit,provider);
      const configured=Boolean(origin && (tp?partner && secret.length>=32:wellKey && wellToken && numberId(gyms.get(unit))));
      return {provider,configured,environment:environment(unit,provider),ready:configured && Boolean(row?.ready) && (tp || row.identity===wellIdentity(gyms.get(unit))),
        ...(admin?{bound:!!row && !row.identity.startsWith('unlinked:')} : {}),
        ...(tp?{}:{sandbox:!production,...(admin && origin?{webhook:origin+'/hooks/bookings/wellhub'}:{})})};
    });
  }

  async function call(url,method,body,token) {
    let response;
    try {
      response=await request(url,{method,redirect:'error',signal:AbortSignal.timeout(7000),
        headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
        body:body===undefined?undefined:JSON.stringify(body)});
    } catch {throw failure(502,'A API de agendamento não respondeu. Tente novamente.');}
    if (!response.ok) throw failure(502,'A API de agendamento retornou HTTP '+response.status+'. Confira a habilitação de Booking.');
    if (response.status===204) return null;
    const text=await response.text();
    if (!text) return null;
    try {return JSON.parse(text);} catch {throw failure(502,'Resposta inesperada da API de agendamento.');}
  }

  function claim(unit,provider,identity) {
    if(one('SELECT 1 FROM operator_bindings WHERE provider=? AND ((unit=? AND identity<>?) OR (unit<>? AND identity=?))',provider,unit,identity,unit,identity))
      throw failure(409,'A identificação diverge do vínculo de check-in.');
    run("UPDATE booking_sources SET identity=? WHERE unit=? AND provider=? AND identity LIKE 'unlinked:%' AND NOT EXISTS(SELECT 1 FROM booking_sources WHERE provider=? AND identity=?)",identity,unit,provider,provider,identity);
    const other=one('SELECT unit FROM booking_sources WHERE provider=? AND identity=?',provider,identity);
    if ((other && other.unit!==unit) || (binding(unit,provider)?.identity ?? identity)!==identity)
      throw failure(409,'Essa agenda já tem outro vínculo. Confira a unidade selecionada.');
    run('INSERT OR IGNORE INTO booking_sources(unit,provider,identity) VALUES(?,?,?)',unit,provider,identity);
  }

  function save(unit,provider,{id,person,title,starts,status,updated},initial=false) {
    if (!id || !status) throw failure(400,'Reserva sem identificador ou situação.');
    const old=one('SELECT status,updated,environment FROM bookings WHERE unit=? AND provider=? AND reference=?',unit,provider,id);
    const mode=environment(unit,provider);
    if(old?.environment && old.environment!==mode)throw failure(409,'Reserva registrada em outro ambiente.');
    if (initial && old) return;
    // A delayed initial request cannot reopen a canceled booking. A new reservation has a new ID.
    const terminal=['cancelled','late_cancelled','rejected','expired'];
    const keep=old && (old.updated>updated || (terminal.includes(old.status) && !terminal.includes(status)) ||
      (provider==='Wellhub' && status==='requested' && old.status!=='requested'));
    run(` INSERT INTO bookings(unit,provider,reference,person,class_name,starts,status,updated,environment)
          VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(unit,provider,reference) DO UPDATE SET
          environment=COALESCE(bookings.environment,excluded.environment),
          person=COALESCE(NULLIF(excluded.person,''),bookings.person),
          class_name=COALESCE(NULLIF(excluded.class_name,''),bookings.class_name),
          starts=COALESCE(excluded.starts,bookings.starts),status=excluded.status,updated=excluded.updated `,
      unit,provider,id,person,title,Number.isFinite(starts)?starts:null,keep?old.status:status,keep?old.updated:updated,mode);
  }

  function totalStatus(value) {
    const status=clean(value).toLowerCase();
    if (status==='denied') return 'rejected';
    return ['canceled','cancelled','inactive'].includes(status)?'cancelled':status;
  }

  const changing=new Set();
  async function change(unit,provider,key,operation) {
    const lock=unit+provider;
    if(changing.has(lock))throw failure(409,'Já existe uma alteração da agenda em andamento.');
    changing.add(lock);
    try {await operation(unit,provider,key);} finally {changing.delete(lock);}
  }
  async function connect(unit,provider,key) {
    if (!sources(unit).find(s=>s.provider===provider)?.configured) throw failure(409,'Configure Booking no servidor para esta unidade.');
    if (provider==='Wellhub') {
      claim(unit,provider,wellIdentity(gyms.get(unit)));
    } else {
      if (typeof key!=='string' || !key.trim() || key.length>256) throw failure(400,'Informe a chave da unidade TotalPass.');
      key=key.trim();
      const identity=createHash('sha256').update(key).digest('hex');
      const access=one("SELECT identity FROM operator_bindings WHERE unit=? AND provider='TotalPass'",unit);
      if (access && access.identity!==identity) throw failure(409,'Use a chave da mesma unidade conectada ao controle de acesso.');
      const owner=one("SELECT unit FROM operator_bindings WHERE identity=? AND provider='TotalPass'",identity);
      if (owner && owner.unit!==unit) throw failure(409,'A chave informada pertence a outra unidade do fithook.');
      const auth=await call(total+'/partner/auth','POST',{partner_api_key:partner,place_api_key:key});
      if (auth?.place?.placeApiKey!==key || !clean(auth.token)) throw failure(502,'A TotalPass não autenticou esta unidade no Booking.');
      const hook=origin+'/hooks/bookings/totalpass/'+unit+'/'+tpSecret(unit,identity);
      const previous=await call(total+'/partner/webhook','GET',undefined,auth.token);
      if (!previous || !Object.hasOwn(previous,'placeWebhookUrl')) throw failure(502,'Não foi possível verificar o endereço de reservas da TotalPass.');
      if (previous.placeWebhookUrl && previous.placeWebhookUrl!==hook) throw failure(409,'A TotalPass já encaminha reservas a outro endereço. Confira o vínculo no portal.');
      claim(unit,provider,identity);
      if (previous.placeWebhookUrl!==hook) await call(total+'/partner/webhook/subscribe','POST',{webhook_url:hook},auth.token);
      const slots=await call(total+'/partner/slot','GET',undefined,auth.token);
      if (!Array.isArray(slots)) throw failure(502,'Não foi possível consultar as reservas da unidade.');
      transaction(()=>{
        for (const slot of slots) save(unit,provider,{id:clean(slot._id),person:clean(slot.user?.name),title:clean(slot.event?.title),
          starts:timestamp(slot.slotDate),status:totalStatus(slot.status),updated:Date.now()},true);
      });
    }
    run('UPDATE booking_sources SET ready=1 WHERE unit=? AND provider=?',unit,provider);
  }

  async function disconnect(unit,provider,key) {
    const row=binding(unit,provider);
    if(!row || row.identity.startsWith('unlinked:'))return;
    if(provider==='TotalPass'){
      if(typeof key!=='string' || createHash('sha256').update(key.trim()).digest('hex')!==row.identity)
        throw failure(400,'Informe a chave da unidade vinculada.');
      const auth=await call(total+'/partner/auth','POST',{partner_api_key:partner,place_api_key:key.trim()});
      if(auth?.place?.placeApiKey!==key.trim() || !auth.token) throw failure(502,'A TotalPass não autenticou a unidade.');
      const hook=await call(total+'/partner/webhook','GET',undefined,auth.token);
      if(!hook || !Object.hasOwn(hook,'placeWebhookUrl')) throw failure(502,'A TotalPass não confirmou o endereço de reservas.');
      if(hook.placeWebhookUrl===origin+'/hooks/bookings/totalpass/'+unit+'/'+tpSecret(unit,row.identity))
        await call(total+'/partner/webhook','DELETE',undefined,auth.token);
    }
    transaction(()=>{
      run('DELETE FROM booking_details_queue WHERE unit=? AND provider=?',unit,provider);
      run('UPDATE booking_sources SET ready=0,identity=? WHERE unit=? AND provider=?','unlinked:'+unit,unit,provider);
    });
  }
  async function receive(path,raw,signature) {
    let unit,provider;
    const tp=path.match(/^\/hooks\/bookings\/totalpass\/([1-9]\d*)\/([0-9a-f]{64})$/);
    if (tp) {
      unit=Number(tp[1]);provider='TotalPass';
      const row=binding(unit,provider);
      if (!row || row.identity.startsWith('unlinked:') || secret.length<32 || !timingSafeEqual(Buffer.from(tp[2]),Buffer.from(tpSecret(unit,row.identity)))) throw failure(403,'Endereço de agendamento inválido.');
    } else {
      if (!/^\/hooks\/bookings\/wellhub(?:\/booking\/(?:requested|cancelation|lateCancelation))?$/.test(path)) throw failure(404,'Endereço de agendamento desconhecido.');
      if (!wellKey || !/^[a-f0-9]{40}$/i.test(signature||'') || !timingSafeEqual(createHmac('sha1',wellKey).update(raw).digest(),Buffer.from(signature,'hex'))) throw failure(403,'Assinatura de agendamento inválida.');
      provider='Wellhub';
    }
    let data;
    try {data=JSON.parse(raw);} catch {throw failure(400,'Formato da reserva inválido.');}
    if (tp) {
      const slot=data?.slot, starts=timestamp(slot?.date);
      requireModule?.(unit,'calendar');
      if (!Number.isFinite(starts)) throw failure(400,'Data da reserva inválida.');
      save(unit,provider,{id:clean(slot.id),person:clean(data.user?.name),title:clean(data.event?.title),starts,status:totalStatus(slot.status),updated:Date.now()});
      return;
    }
    const event=data?.event_data,slot=event?.slot,status=wellEvents.get(data?.event_type);
    if (!status || !numberId(slot?.gym_id) || !numberId(slot?.class_id) || !numberId(slot?.id) ||
        !clean(slot.booking_number) || !Number.isSafeInteger(event.timestamp) || event.timestamp<=0) throw failure(400,'Evento de reserva Wellhub inválido.');
    const row=one("SELECT unit FROM booking_sources WHERE provider='Wellhub' AND identity=? AND ready=1",wellIdentity(slot.gym_id));
    if (!row || String(gyms.get(row.unit))!==String(slot.gym_id)) throw failure(403,'Agenda Wellhub sem vínculo com esta unidade.');
    unit=row.unit;
    requireModule?.(unit,'calendar');
    const entry={id:clean(slot.booking_number),person:clean(event.user?.name),title:'',starts:null,status,
      updated:event.timestamp<1e12?event.timestamp*1000:event.timestamp};
    transaction(()=>{
      save(unit,provider,entry);
      const saved=one('SELECT starts,class_name FROM bookings WHERE unit=? AND provider=? AND reference=?',unit,provider,entry.id);
      if (!saved.starts || !saved.class_name)
        run('INSERT OR IGNORE INTO booking_details_queue(unit,provider,reference,gym,class_id,slot_id) VALUES(?,?,?,?,?,?)',
          unit,provider,entry.id,String(slot.gym_id),String(slot.class_id),String(slot.id));
    });
    return data;
  }

  let fetchingDetails=false;
  async function fetchDetails() {
    if (fetchingDetails || !wellToken) return;
    fetchingDetails=true;
    try {
      const jobs=query('SELECT * FROM booking_details_queue WHERE retry_at<=? ORDER BY retry_at LIMIT 20',Date.now());
      for (const job of jobs) {
        const key=[job.unit,job.provider,job.reference];
        try {
          requireModule?.(job.unit,'calendar');
          if (String(gyms.get(job.unit))!==job.gym || binding(job.unit,'Wellhub')?.identity!==wellIdentity(job.gym))
            throw new Error('Vínculo indisponível.');
          const base=wellApi+'/booking/v1/gyms/'+job.gym+'/classes/'+job.class_id;
          const [activity,session]=await Promise.all([call(base,'GET',undefined,wellToken),call(base+'/slots/'+job.slot_id,'GET',undefined,wellToken)]);
          const starts=timestamp(session?.occur_date), title=clean(activity?.name);
          if (!title || !Number.isFinite(starts)) throw new Error('Horário indisponível.');
          transaction(()=>{
            run('UPDATE bookings SET starts=?,class_name=? WHERE unit=? AND provider=? AND reference=?',starts,title,...key);
            run('DELETE FROM booking_details_queue WHERE unit=? AND provider=? AND reference=?',...key);
          });
        } catch {
          const delay=Math.min(3600000,10000*2**Math.min(9,job.attempts));
          run('UPDATE booking_details_queue SET attempts=attempts+1,retry_at=? WHERE unit=? AND provider=? AND reference=?',Date.now()+delay,...key);
        }
      }
    } finally { fetchingDetails=false; }
  }

  function linkVisit(unit,actor,{provider,reference,visit,previous,updated}) {
    if(!['Wellhub','TotalPass'].includes(provider) || !clean(reference) ||
      !Number.isSafeInteger(updated) || !Number.isSafeInteger(visit) || visit<0 || !Number.isSafeInteger(previous))
      throw failure(400,'Confira a reserva e o check-in.');
    transaction(()=>{
      const booking=one('SELECT starts,status,updated,environment FROM bookings WHERE unit=? AND provider=? AND reference=?',unit,provider,reference);
      if(!booking)throw failure(404,'Reserva não encontrada nesta unidade.');
      const current=one('SELECT visit FROM booking_visits WHERE unit=? AND provider=? AND reference=?',unit,provider,reference);
      if(booking.updated!==updated || (current?.visit??0)!==previous)throw failure(409,'A reserva mudou. Atualize a agenda.');
      if(!visit && current){
        run('DELETE FROM booking_visits WHERE unit=? AND provider=? AND reference=?',unit,provider,reference);
        return;
      }
      if(current || !booking.starts || !['active','confirmed','requested','pending'].includes(booking.status))
        throw failure(409,'Reserva indisponível para vínculo.');
      const row=one(`SELECT v.at FROM visits v JOIN operator_events e ON e.visit=v.id
        JOIN student_links k ON k.unit=v.unit AND k.provider=v.provider AND k.member=v.member
        WHERE v.id=? AND v.unit=? AND v.provider=? AND v.confirmed=1 AND v.former_student IS NULL
          AND e.outcome='confirmed' AND e.environment=?
          AND NOT EXISTS(SELECT 1 FROM booking_visits l WHERE l.visit=v.id)`,visit,unit,provider,booking.environment);
      const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'});
      if(!row || day.format(row.at)!==day.format(booking.starts))throw failure(409,'Escolha um check-in confirmado da mesma unidade, operadora, ambiente e dia.');
      run('INSERT INTO booking_visits VALUES(?,?,?,?,?,?)',unit,provider,reference,visit,actor,Date.now());
    });
  }
  function list(unit,from,to) {
    return query(` SELECT provider,reference,person,class_name,starts,status,updated,environment,visit
      FROM bookings LEFT JOIN booking_visits USING(unit,provider,reference)
      WHERE unit=? AND ((starts>=? AND starts<?) OR starts IS NULL) ORDER BY starts IS NULL,starts,person `,unit,from,to);
  }
  return {connect:(unit,provider,key)=>change(unit,provider,key,connect),
    disconnect:(unit,provider,key)=>change(unit,provider,key,disconnect),receive,sources,list,linkVisit,fetchDetails};
}
