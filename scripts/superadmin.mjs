import { openDatabase, migrateDatabase } from '../database.mjs';
import { createPlatformLogin } from '../accounts.mjs';

const [action,email,...extra]=process.argv.slice(2);
if (!['conceder','interno','revogar'].includes(action) || !email?.trim() || extra.length) {
  console.error('Use npm run superadmin -- conceder|interno|revogar <email>.');
  process.exitCode=1;
} else {
  const store=openDatabase();
  try {
    migrateDatabase(store);
    store.db.exec('BEGIN IMMEDIATE');
    const address=email.trim().toLowerCase();
    let account=store.one('SELECT id FROM accounts WHERE email=?',address);
    if (!account && action==='interno') account=createPlatformLogin(store.run,address);
    if (!account) throw new Error('Conta não encontrada neste banco. Confira o e-mail cadastrado.');
    if (action==='revogar') store.run('DELETE FROM platform_admins WHERE account=?',account.id);
    else store.run('INSERT OR IGNORE INTO platform_admins(account) VALUES(?)',account.id);
    store.run('UPDATE customer_accounts SET internal=? WHERE owner=?',Number(action==='interno'),account.id);
    store.db.exec('COMMIT');
    console.log('Perfil atualizado para '+address+' ('+action+').');
    if(account.recovery) console.log('Primeiro acesso: em Recuperar acesso, use este código para definir sua senha.\n'+account.recovery);
  } catch(err) {
    console.error(err.message);
    process.exitCode=1;
  } finally { store.db.close(); }
}
