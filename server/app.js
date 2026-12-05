import express from 'express';
import rateLimit from 'express-rate-limit';
import Database from 'better-sqlite3';
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { dirname } from 'node:path';
import { mkdirSync } from 'node:fs';

const scrypt = promisify(scryptCallback);
const sessionLifetime = 30 * 24 * 60 * 60 * 1000;
const passwordOptions = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function cents(value, allowZero = false) {
  if (typeof value !== 'string' || !/^\d{1,10}(\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return amount <= 100000000000 && (allowZero ? amount >= 0 : amount > 0) ? amount : null;
}

export function createApp({ databasePath, production = false, allowedOrigin, sendRecoveryEmail } = {}) {
  if (!databasePath) throw new Error('A database path is required.');
  if (production) {
    let origin;
    try { origin = new URL(allowedOrigin); } catch { throw new Error('APP_ORIGIN must be a valid HTTPS origin.'); }
    if (origin.protocol !== 'https:' || origin.origin !== allowedOrigin) throw new Error('APP_ORIGIN must be a valid HTTPS origin without a path.');
  }
  if (databasePath !== ':memory:') mkdirSync(dirname(databasePath), { recursive: true });
  const db = new Database(databasePath);
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, password_hash TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS debts (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL, starting_cents INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS balance_entries (
      id INTEGER PRIMARY KEY, debt_id INTEGER NOT NULL REFERENCES debts(id) ON DELETE CASCADE,
      balance_cents INTEGER NOT NULL, recorded_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS balance_entries_debt_id ON balance_entries(debt_id, id);
    CREATE TABLE IF NOT EXISTS checklist (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      item TEXT NOT NULL, completed INTEGER NOT NULL, PRIMARY KEY (user_id, item)
    );
    CREATE TABLE IF NOT EXISTS weekly_plan (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      action TEXT NOT NULL, due_date TEXT NOT NULL, completed INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS password_resets (
      token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
  `);
  const debtColumns = db.pragma('table_info(debts)').map(column => column.name);
  if (!debtColumns.includes('apr_basis_points')) db.exec('ALTER TABLE debts ADD COLUMN apr_basis_points INTEGER');
  if (!debtColumns.includes('minimum_cents')) db.exec('ALTER TABLE debts ADD COLUMN minimum_cents INTEGER');

  const app = express();
  app.disable('x-powered-by');
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      let sameOrigin = false;
      try {
        const origin = new URL(req.get('Origin'));
        sameOrigin = production
          ? origin.origin === allowedOrigin
          : origin.host === req.get('Host') && origin.protocol === 'http:';
      } catch {
        // Missing or malformed origins are rejected below.
      }
      if (!sameOrigin || req.get('X-Requested-With') !== 'XMLHttpRequest') {
        return res.status(403).json({ error: 'Request origin could not be verified.' });
      }
    }
    next();
  });
  app.use('/api', express.json({ limit: '8kb' }));
  const authLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many attempts. Please try again later.' },
  });

  function setSession(res, userId) {
    const token = randomBytes(32).toString('hex');
    const expires = Date.now() + sessionLifetime;
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(hashToken(token), userId, expires);
    res.cookie('clearpath_session', token, { httpOnly: true, secure: production, sameSite: 'strict', path: '/', maxAge: sessionLifetime });
  }

  function getToken(req) {
    const cookie = (req.get('Cookie') || '').split(';').map(part => part.trim()).find(part => part.startsWith('clearpath_session='));
    const token = cookie?.slice('clearpath_session='.length);
    return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
  }

  function requireUser(req, res, next) {
    const token = getToken(req);
    const user = token && db.prepare(`
      SELECT users.id, users.email FROM sessions JOIN users ON users.id = sessions.user_id
      WHERE sessions.token_hash = ? AND sessions.expires_at > ?
    `).get(hashToken(token), Date.now());
    if (!user) return res.status(401).json({ error: 'Please sign in to continue.' });
    req.user = user;
    next();
  }

  function credentials(body) {
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12 || password.length > 128) return null;
    return { email, password };
  }

  function validEmail(value) {
    const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
    return email.length <= 254 && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email) ? email : null;
  }

  app.post('/api/register', authLimit, async (req, res) => {
    const input = credentials(req.body);
    if (!input || !validEmail(input.email)) return res.status(400).json({ error: 'Enter a valid email and a password between 12 and 128 characters.' });
    const salt = randomBytes(16).toString('hex');
    const passwordHash = (await scrypt(input.password, salt, 64, passwordOptions)).toString('hex');
    let user;
    try {
      user = db.prepare('INSERT INTO users (email, salt, password_hash) VALUES (?, ?, ?)').run(input.email, salt, passwordHash);
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      throw error;
    }
    setSession(res, user.lastInsertRowid);
    res.status(201).json({ email: input.email });
  });

  app.post('/api/login', authLimit, async (req, res) => {
    const input = credentials(req.body);
    if (!input) return res.status(401).json({ error: 'Invalid email or password.' });
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(input.email);
    const salt = user?.salt || '00000000000000000000000000000000';
    const actual = await scrypt(input.password, salt, 64, passwordOptions);
    const expected = Buffer.from(user?.password_hash || '0'.repeat(128), 'hex');
    if (!timingSafeEqual(actual, expected) || !user) return res.status(401).json({ error: 'Invalid email or password.' });
    setSession(res, user.id);
    res.json({ email: user.email });
  });

  app.post('/api/forgot-password', authLimit, async (req, res) => {
    const email = validEmail(req.body?.email);
    if (!email) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (!sendRecoveryEmail) return res.status(503).json({ error: 'Password recovery is not configured. Contact the site operator.' });
    const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    let token;
    if (user) {
      token = randomBytes(32).toString('hex');
      db.prepare('DELETE FROM password_resets WHERE user_id = ? OR expires_at <= ?').run(user.id, Date.now());
      db.prepare('INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(hashToken(token), user.id, Date.now() + 30 * 60 * 1000);
    }
    try {
      await sendRecoveryEmail(email, token);
    } catch (error) {
      if (token) db.prepare('DELETE FROM password_resets WHERE token_hash = ?').run(hashToken(token));
      console.error('Recovery email delivery failed:', error.code || 'SMTP error');
      return res.status(503).json({ error: 'Recovery email could not be sent. Please try again later.' });
    }
    res.json({ message: 'If an account exists for this address, check your email for next steps.' });
  });

  const resetPassword = db.transaction((tokenHash, salt, passwordHash) => {
    const reset = db.prepare('SELECT user_id FROM password_resets WHERE token_hash = ? AND expires_at > ?').get(tokenHash, Date.now());
    if (!reset) return false;
    db.prepare('UPDATE users SET salt = ?, password_hash = ? WHERE id = ?').run(salt, passwordHash, reset.user_id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(reset.user_id);
    db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(reset.user_id);
    return true;
  });
  app.post('/api/reset-password', authLimit, async (req, res) => {
    const token = req.body?.token;
    const password = req.body?.password;
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) || typeof password !== 'string' || password.length < 12 || password.length > 128) {
      return res.status(400).json({ error: 'Enter a valid reset link and a password between 12 and 128 characters.' });
    }
    const salt = randomBytes(16).toString('hex');
    const passwordHash = (await scrypt(password, salt, 64, passwordOptions)).toString('hex');
    if (!resetPassword(hashToken(token), salt, passwordHash)) return res.status(400).json({ error: 'This reset link is invalid or expired. Request a new one.' });
    res.clearCookie('clearpath_session', { httpOnly: true, secure: production, sameSite: 'strict', path: '/' });
    res.json({ message: 'Password updated. Please sign in with your new password.' });
  });

  app.get('/api/session', requireUser, (req, res) => res.json({ email: req.user.email }));
  app.post('/api/logout', requireUser, (req, res) => {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(getToken(req)));
    res.clearCookie('clearpath_session', { httpOnly: true, secure: production, sameSite: 'strict', path: '/' });
    res.status(204).end();
  });

  app.get('/api/debts', requireUser, (req, res) => {
    const debts = db.prepare('SELECT id, name, starting_cents AS startingCents, apr_basis_points AS aprBasisPoints, minimum_cents AS minimumCents FROM debts WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
    const entries = db.prepare('SELECT balance_cents AS balanceCents, recorded_at AS recordedAt FROM balance_entries WHERE debt_id = ? ORDER BY id DESC');
    res.json(debts.map(debt => ({ ...debt, history: entries.all(debt.id) })));
  });

  const createDebt = db.transaction((userId, name, amount) => {
    const debt = db.prepare('INSERT INTO debts (user_id, name, starting_cents) VALUES (?, ?, ?)').run(userId, name, amount);
    db.prepare('INSERT INTO balance_entries (debt_id, balance_cents, recorded_at) VALUES (?, ?, ?)').run(debt.lastInsertRowid, amount, new Date().toISOString());
  });
  app.post('/api/debts', requireUser, (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const amount = cents(req.body?.balance);
    if (!name || name.length > 80 || amount === null) return res.status(400).json({ error: 'Enter a debt name (up to 80 characters) and a valid starting balance greater than zero.' });
    if (db.prepare('SELECT COUNT(*) AS count FROM debts WHERE user_id = ?').get(req.user.id).count >= 100) return res.status(400).json({ error: 'You can track up to 100 debts.' });
    createDebt(req.user.id, name, amount);
    res.status(201).json({ message: 'Debt added.' });
  });
  app.put('/api/debts/:id/terms', requireUser, (req, res) => {
    const apr = cents(req.body?.apr, true);
    const minimum = cents(req.body?.minimum, true);
    if (apr === null || apr > 100000 || minimum === null) return res.status(400).json({ error: 'Enter an APR from 0 to 1,000% and a minimum payment of zero or more.' });
    const updated = db.prepare('UPDATE debts SET apr_basis_points = ?, minimum_cents = ? WHERE id = ? AND user_id = ?').run(apr, minimum, req.params.id, req.user.id);
    if (!updated.changes) return res.status(404).json({ error: 'Debt not found.' });
    res.json({ message: 'Debt details saved.' });
  });

  const checklistItems = ['list-debts', 'check-bills', 'choose-next-step'];
  app.get('/api/checklist', requireUser, (req, res) => {
    const completed = db.prepare('SELECT item FROM checklist WHERE user_id = ? AND completed = 1').all(req.user.id).map(row => row.item);
    const plan = db.prepare('SELECT action, due_date AS dueDate, completed FROM weekly_plan WHERE user_id = ?').get(req.user.id);
    res.json({ completed, plan: plan ? { ...plan, completed: Boolean(plan.completed) } : null });
  });
  app.put('/api/checklist/:item', requireUser, (req, res) => {
    if (!checklistItems.includes(req.params.item) || typeof req.body?.completed !== 'boolean') return res.status(400).json({ error: 'Invalid checklist update.' });
    db.prepare('INSERT INTO checklist (user_id, item, completed) VALUES (?, ?, ?) ON CONFLICT(user_id, item) DO UPDATE SET completed = excluded.completed').run(req.user.id, req.params.item, Number(req.body.completed));
    res.json({ message: 'Checklist saved.' });
  });
  app.put('/api/weekly-plan', requireUser, (req, res) => {
    const { action, dueDate, completed } = req.body || {};
    const validDate = typeof dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dueDate) && !Number.isNaN(Date.parse(`${dueDate}T00:00:00Z`)) && new Date(`${dueDate}T00:00:00Z`).toISOString().slice(0, 10) === dueDate;
    if (typeof action !== 'string' || !action.trim() || action.trim().length > 160 || !validDate || typeof completed !== 'boolean') return res.status(400).json({ error: 'Enter an action (up to 160 characters) and a valid date.' });
    db.prepare('INSERT INTO weekly_plan (user_id, action, due_date, completed) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET action = excluded.action, due_date = excluded.due_date, completed = excluded.completed').run(req.user.id, action.trim(), dueDate, Number(completed));
    res.json({ message: 'Next action saved.' });
  });
  app.delete('/api/weekly-plan', requireUser, (req, res) => {
    db.prepare('DELETE FROM weekly_plan WHERE user_id = ?').run(req.user.id);
    res.status(204).end();
  });
  app.post('/api/debts/:id/balances', requireUser, (req, res) => {
    const amount = cents(req.body?.balance, true);
    if (amount === null) return res.status(400).json({ error: 'Enter a valid balance of zero or more.' });
    const debt = db.prepare('SELECT id FROM debts WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!debt) return res.status(404).json({ error: 'Debt not found.' });
    db.prepare('INSERT INTO balance_entries (debt_id, balance_cents, recorded_at) VALUES (?, ?, ?)').run(debt.id, amount, new Date().toISOString());
    res.status(201).json({ message: 'Balance saved.' });
  });
  app.delete('/api/debts/:id', requireUser, (req, res) => {
    const deleted = db.prepare('DELETE FROM debts WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
    if (!deleted.changes) return res.status(404).json({ error: 'Debt not found.' });
    res.status(204).end();
  });
  app.post('/api/delete-account', requireUser, authLimit, async (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 12 || password.length > 128) return res.status(401).json({ error: 'Incorrect password.' });
    const user = db.prepare('SELECT salt, password_hash FROM users WHERE id = ?').get(req.user.id);
    const actual = await scrypt(password, user.salt, 64, passwordOptions);
    if (!timingSafeEqual(actual, Buffer.from(user.password_hash, 'hex'))) return res.status(401).json({ error: 'Incorrect password.' });
    db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id);
    res.clearCookie('clearpath_session', { httpOnly: true, secure: production, sameSite: 'strict', path: '/' });
    res.status(204).end();
  });

  app.use('/api', (error, req, res, next) => {
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request.' });
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large.' });
    console.error('API error:', error);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  });

  return { app, db };
}
