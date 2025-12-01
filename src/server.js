import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import cookieSession from 'cookie-session';
import { all, get, run } from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieSession({ name: 'qrhunt', keys: ['secret1','secret2'], maxAge: 24*60*60*1000 }));
app.use('/public', express.static(path.join(__dirname, 'public')));
app.use('/admin', express.static(path.join(__dirname, 'admin')));

function requireUser(req, res, next) {
  if (!req.session.user) return res.redirect('/');
  next();
}

// Landing + Registro
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'views', 'index.html')));
app.post('/register', async (req, res) => {
  const { name, email } = req.body;
  if (!name || !email) return res.status(400).send('Faltan datos');
  let user = await get('SELECT * FROM users WHERE email = ?', [email]);
  if (!user) {
    const r = await run('INSERT INTO users (name, email) VALUES (?,?)', [name, email]);
    user = { id: r.lastID, name, email, has_prize: 0 };
  }
  req.session.user = { id: user.id, name: user.name, email: user.email };
  res.redirect('/play');
});

// Modo Búsqueda
app.get('/play', requireUser, (req, res) => res.sendFile(path.join(__dirname, 'views', 'play.html')));

// Endpoint de escaneo: /q/<token>
app.get('/q/:token', async (req, res) => {
  const token = req.params.token;
  const userId = req.session?.user?.id;
  if (!userId) return res.redirect('/');

  const user = await get('SELECT * FROM users WHERE id = ?', [userId]);
  if (user.has_prize) return res.redirect('/blocked');

  const qr = await get('SELECT * FROM qrcodes WHERE token = ?', [token]);
  if (!qr) return res.redirect('/exhausted');

  const prize = await get('SELECT * FROM prizes WHERE id = ?', [qr.prize_id]);
  const claimed = await get('SELECT COUNT(*) as n FROM claims WHERE prize_id = ?', [prize.id]);
  const remaining = prize.stock - (claimed?.n || 0);
  if (remaining <= 0) return res.redirect('/exhausted');

  await run('INSERT INTO claims (user_id, prize_id, qr_token) VALUES (?,?,?)', [user.id, prize.id, token]);
  await run('UPDATE users SET has_prize = 1 WHERE id = ?', [user.id]);
  req.session.lastPrize = prize.name;
  res.redirect('/won');
});

app.get('/won', requireUser, (req, res) => res.sendFile(path.join(__dirname, 'views', 'won.html')));
app.get('/exhausted', requireUser, (req, res) => res.sendFile(path.join(__dirname, 'views', 'exhausted.html')));
app.get('/blocked', requireUser, (req, res) => res.sendFile(path.join(__dirname, 'views', 'blocked.html')));

// Admin API
app.get('/api/admin/summary', async (req, res) => {
  const prizes = await all('SELECT * FROM prizes');
  const claims = await all('SELECT prize_id, COUNT(*) as n FROM claims GROUP BY prize_id');
  const map = Object.fromEntries(claims.map(c => [c.prize_id, c.n]));
  const data = prizes.map(p => ({ id: p.id, name: p.name, stock: p.stock, claimed: map[p.id] || 0 }));
  res.json({ prizes: data });
});

// Lista de ganadores
app.get('/api/admin/winners', async (req, res) => {
  const rows = await all(`
    SELECT
      c.id,
      u.name  AS usuario,
      u.email AS email,
      p.name  AS premio,
      c.created_at
    FROM claims c
    JOIN users  u ON u.id = c.user_id
    JOIN prizes p ON p.id = c.prize_id
    ORDER BY c.created_at DESC
  `);
  res.json({ winners: rows });
});

// Reset de evento: borra usuarios y claims, mantiene premios y QRs
app.post('/api/admin/reset', async (req, res) => {
  try {
    await run('DELETE FROM claims');
    await run('DELETE FROM users');
    res.json({ ok: true, message: 'Reset realizado: usuarios y premios asignados borrados.' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, message: 'Error al hacer reset.' });
  }
});

// Desbloquear a un usuario por email
app.post('/api/admin/unlock', async (req, res) => {
  const { email } = req.body;
  if (!email) {
    return res.status(400).json({ ok: false, message: 'Falta email.' });
  }

  try {
    const user = await get('SELECT * FROM users WHERE email = ?', [email]);
    if (!user) {
      return res.status(404).json({ ok: false, message: 'No existe usuario con ese email.' });
    }

    await run('DELETE FROM claims WHERE user_id = ?', [user.id]);
    await run('UPDATE users SET has_prize = 0 WHERE id = ?', [user.id]);

    res.json({ ok: true, message: `Usuario ${user.name} desbloqueado.` });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, message: 'Error al desbloquear usuario.' });
  }
});


// Arranque
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`QR Hunt listo: http://localhost:${PORT}`));
