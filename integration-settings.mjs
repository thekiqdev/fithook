// TotalPass uses the same API host during accreditation. Classify each unit
// explicitly, without changing credentials or treating unclassified events as paid.
export function operatorEnvironment(env) {
  const units=JSON.parse(env.FITHOOK_TOTALPASS_ENVIRONMENTS || '{}');
  if(!units || typeof units!=='object' || Array.isArray(units) ||
    Object.entries(units).some(([id,value])=>!/^\d+$/.test(id)||!['production','sandbox'].includes(value)))
    throw new Error('Confira FITHOOK_TOTALPASS_ENVIRONMENTS.');
  return (unit,provider)=>provider==='TotalPass' ? units[unit] ?? 'operator'
    : env.PISTA_WELLHUB_ENV==='production'?'production':'sandbox';
}

export function createIntegrationSettings(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS totalpass_hook_keys(unit INTEGER PRIMARY KEY REFERENCES private_units(unit), nonce TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS wellhub_gym_settings(unit INTEGER NOT NULL REFERENCES private_units(unit), environment TEXT NOT NULL,
      gym TEXT NOT NULL, PRIMARY KEY(unit,environment), UNIQUE(environment,gym));`);
}

export function gymSettings({one,run},env) {
  const defaults=JSON.parse(env.PISTA_WELLHUB_UNITS||'{}');
  const environment=env.PISTA_WELLHUB_ENV==='production'?'production':'sandbox';
  const get=unit=>one('SELECT gym FROM wellhub_gym_settings WHERE unit=? AND environment=?',unit,environment)?.gym ?? defaults[unit];
  function set(unit,value) {
    if(typeof value!=='string' || !/^[1-9]\d{0,15}$/.test(value)) throw Object.assign(new Error('Informe um Gym ID numérico válido.'),{status:400});
    if(String(get(unit))===value)return;
    const conflict=message=>{throw Object.assign(new Error(message),{status:409});};
    if(one("SELECT 1 FROM operator_bindings WHERE unit=? AND provider='Wellhub'",unit) ||
       one("SELECT 1 FROM booking_sources WHERE unit=? AND provider='Wellhub' AND identity NOT LIKE 'unlinked:%'",unit))
      conflict('Desvincule o check-in e a agenda Wellhub desta unidade antes de trocar o Gym ID.');
    if(one('SELECT 1 FROM wellhub_gym_settings WHERE environment=? AND gym=? AND unit<>?',environment,value,unit) ||
       Object.keys(defaults).some(id=>Number(id)!==unit && String(get(Number(id)))===value))
      conflict('Este Gym ID já está configurado em outra unidade.');
    run(`INSERT INTO wellhub_gym_settings(unit,environment,gym) VALUES(?,?,?)
      ON CONFLICT(unit,environment) DO UPDATE SET gym=excluded.gym`,unit,environment,value);
  }
  return {get,set};
}
