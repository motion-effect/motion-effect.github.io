// Binding D1 harus bernama DB
const ITER = 50000; // muat di paket gratis; 100000 (maksimum) lebih kuat
const enc = new TextEncoder();
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const sha = async t => hex(await crypto.subtle.digest('SHA-256', enc.encode(t)));
async function pbkdf2(pass, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations }, key, 256));
}
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
};
const reply = (data, status = 200) => Response.json(data, { status, headers });

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers });
    const path = new URL(req.url).pathname;
    const db = (sql, ...v) => env.DB.prepare(sql).bind(...v);
    const session = async username => {
      const token = random();
      await db('INSERT INTO sessions VALUES (?,?,?)', await sha(token), username, Date.now() + 2592e6).run();
      return reply({ token });
    };
    const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');

    if (path === '/me') {
      const u = await db('SELECT u.username, u.name FROM sessions s JOIN users u ON u.username = s.username WHERE s.token = ? AND s.expires > ?', await sha(token), Date.now()).first();
      return u ? reply(u) : reply({ error: 'Sesi habis, masuk lagi.' }, 401);
    }
    if (req.method !== 'POST') return reply({ error: 'Tidak ditemukan' }, 404);
    if (path === '/logout') {
      await db('DELETE FROM sessions WHERE token = ?', await sha(token)).run();
      return reply({ ok: true });
    }

    const body = await req.json().catch(() => null) || {};
    const username = String(body.username || '').toLowerCase().trim();
    const password = String(body.password || '');
    if (!/^[a-z0-9_.]{3,20}$/.test(username) || password.length < 8 || password.length > 100)
      return reply({ error: 'Username 3-20 karakter, password minimal 8.' }, 400);

    if (path === '/register') {
      const salt = random();
      const name = String(body.name || username).trim().slice(0, 30);
      const hash = ITER + ':' + await pbkdf2(password, salt, ITER);
      const r = await db('INSERT OR IGNORE INTO users (username, name, salt, hash) VALUES (?,?,?,?)', username, name, salt, hash).run();
      return r.meta.changes ? session(username) : reply({ error: 'Username sudah dipakai.' }, 409);
    }
    if (path === '/login') {
      const u = await db('SELECT * FROM users WHERE username = ?', username).first();
      if (u && u.locked > Date.now()) return reply({ error: 'Terlalu banyak percobaan. Tunggu 15 menit.' }, 429);
      const [iter, saved] = u ? u.hash.split(':') : [ITER, ''];
      if (await pbkdf2(password, u ? u.salt : 'x', Number(iter)) !== saved) {
        if (u) await db('UPDATE users SET locked = CASE WHEN fails >= 4 THEN ? ELSE 0 END, fails = CASE WHEN fails >= 4 THEN 0 ELSE fails + 1 END WHERE username = ?', Date.now() + 9e5, username).run();
        return reply({ error: 'Username atau password salah.' }, 401);
      }
      await db('UPDATE users SET fails = 0 WHERE username = ?', username).run();
      return session(username);
    }
    return reply({ error: 'Tidak ditemukan' }, 404);
  }
};
