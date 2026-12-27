import fs from 'node:fs';
import { DB_PATH, db, initDb } from './db.js';

if (process.argv.includes('--reset')) {
  for (const file of [DB_PATH, `${DB_PATH}-wal`, `${DB_PATH}-shm`]) {
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
  console.log('Reset HIMORA database.');
}

initDb();
const count = (table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
console.log(`Database: ${DB_PATH}`);
console.log(`Products: ${count('products')} | Users: ${count('users')} | Orders: ${count('orders')} | Subscribers: ${count('newsletter_subscribers')}`);
db.close();
