import { openDatabase, migrateDatabase } from '../database.mjs';

const store = openDatabase();
try {
  migrateDatabase(store);
  console.log('Banco SQLite atualizado. Versão '+store.one('PRAGMA user_version').user_version+'.');
} finally {
  store.db.close();
}
