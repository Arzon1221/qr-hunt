import { run } from './db.js';

await run(`CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  email TEXT UNIQUE,
  has_prize INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`);

await run(`CREATE TABLE IF NOT EXISTS prizes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  stock INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`);

await run(`CREATE TABLE IF NOT EXISTS claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  prize_id INTEGER,
  qr_token TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`);

await run(`CREATE TABLE IF NOT EXISTS qrcodes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  prize_id INTEGER,
  token TEXT UNIQUE
)`);

// Limpia tablas demo
await run('DELETE FROM prizes');
await run('DELETE FROM qrcodes');

// Premios demo
const demo = [
  { name: 'Gift Card $50', stock: 20 },
  { name: 'Auriculares BT', stock: 10 },
  { name: 'Vacaciones en Punta (2 noches)', stock: 3 }
];
for (const p of demo) {
  const res = await run('INSERT INTO prizes (name, stock) VALUES (?,?)', [p.name, p.stock]);
  const prizeId = res.lastID;
  // Generamos 10 tokens por premio
  for (let i = 0; i < 10; i++) {
    const token = cryptoRandom(20);
    await run('INSERT INTO qrcodes (prize_id, token) VALUES (?,?)', [prizeId, token]);
  }
}

console.log('Seed listo.');

function cryptoRandom(len) {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let s = '';
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}
