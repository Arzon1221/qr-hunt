import { all } from './db.js';
import QRCode from 'qrcode';
import fs from 'fs';
import path from 'path';

const base = 'http://192.168.1.24:3000/q/';
const outDir = 'qr_png';
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir);

const rows = await all('SELECT q.token, p.name FROM qrcodes q JOIN prizes p ON p.id = q.prize_id');
for (const r of rows) {
  const url = base + r.token;
  const file = path.join(outDir, `${r.name.replace(/[^a-z0-9]+/gi,'_')}_${r.token}.png`);
  await QRCode.toFile(file, url, { width: 512, margin: 1 });
  console.log('QR:', file);
}
console.log('Listo: QR PNG en ./qr_png');
