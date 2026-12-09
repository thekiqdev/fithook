import { openDatabase, migrateDatabase } from '../database.mjs';

const [action,email,...extra]=process.argv.slice(2);
if (!['conceder','revogar'].includes(action) || !email?.trim() || extra.length) {
  console.error('Use npm run superadmin -- conceder <email> ou npm run superadmin -- revogar <email>.');
  process.exitCode=1;
} else {
  const store=openDatabase();
  try {
    migrateDatabase(store);
    const account=store.one('SELECT id,email FROM accounts WHERE email=?',email.trim().toLowerCase());
    if (!account) throw new Error('Conta não encontrada neste banco. Confira o e-mail cadastrado.');
    if (action==='conceder') store.run('INSERT OR IGNORE INTO platform_admins(account) VALUES(?)',account.id);
    else store.run('DELETE FROM platform_admins WHERE account=?',account.id);
    console.log('Acesso de superadmin '+(action==='conceder'?'concedido':'revogado')+' para '+account.email+'.');
  } catch(err) {
    console.error(err.message);
    process.exitCode=1;
  } finally { store.db.close(); }
}
