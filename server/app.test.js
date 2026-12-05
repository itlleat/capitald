import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from './app.js';
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('upgrades an existing debt database without losing balances', () => {
  const dir = mkdtempSync(join(tmpdir(), 'clearpath-test-'));
  const file = join(dir, 'legacy.sqlite');
  const old = new Database(file);
  old.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, password_hash TEXT NOT NULL);
    CREATE TABLE debts (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, starting_cents INTEGER NOT NULL);
    CREATE TABLE balance_entries (id INTEGER PRIMARY KEY, debt_id INTEGER NOT NULL REFERENCES debts(id) ON DELETE CASCADE, balance_cents INTEGER NOT NULL, recorded_at TEXT NOT NULL);
    INSERT INTO users VALUES (1, 'old@example.com', 'salt', 'hash');
    INSERT INTO debts VALUES (1, 1, 'Old debt', 10000);
    INSERT INTO balance_entries VALUES (1, 1, 8000, '2026-01-01T00:00:00.000Z');
  `);
  old.close();
  try {
    const { db } = createApp({ databasePath: file });
    assert.deepEqual(db.prepare('SELECT starting_cents, apr_basis_points, minimum_cents FROM debts').get(), { starting_cents: 10000, apr_basis_points: null, minimum_cents: null });
    assert.equal(db.prepare('SELECT balance_cents FROM balance_entries').get().balance_cents, 8000);
    db.close();
  } finally {
    for (const suffix of ['', '-wal', '-shm']) rmSync(`${file}${suffix}`, { force: true });
    rmdirSync(dir);
  }
});

test('production requires an explicit HTTPS origin and rejects cross-origin writes', async () => {
  assert.throws(() => createApp({ databasePath: ':memory:', production: true }), /APP_ORIGIN/);
  assert.throws(() => createApp({ databasePath: ':memory:', production: true, allowedOrigin: 'http://example.com' }), /APP_ORIGIN/);
  const { app, db } = createApp({ databasePath: ':memory:', production: true, allowedOrigin: 'https://example.com' });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/logout`, {
      method: 'POST',
      headers: { Origin: 'https://attacker.example', 'X-Requested-With': 'XMLHttpRequest' },
    });
    assert.equal(response.status, 403);
  } finally {
    await new Promise(resolve => server.close(resolve));
    db.close();
  }
});

test('accounts isolate debts and retain balance history across sessions', async () => {
  const { app, db } = createApp({ databasePath: ':memory:' });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  async function call(path, { method = 'GET', body, cookie, csrf = true } = {}) {
    const headers = {};
    if (csrf) {
      headers.Origin = origin;
      headers['X-Requested-With'] = 'XMLHttpRequest';
    }
    if (cookie) headers.Cookie = cookie;
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${origin}/api${path}`, { method, headers, body: body && JSON.stringify(body) });
    const json = response.status === 204 ? null : await response.json();
    return { status: response.status, json, cookie: response.headers.get('set-cookie')?.split(';')[0] };
  }
  try {
    assert.equal((await call('/debts')).status, 401);
    assert.equal((await call('/register', { method: 'POST', body: { email: 'a@example.com', password: 'a long password' }, csrf: false })).status, 403);
    const a = await call('/register', { method: 'POST', body: { email: 'a@example.com', password: 'a long password' } });
    const b = await call('/register', { method: 'POST', body: { email: 'b@example.com', password: 'another password' } });
    assert.equal(a.status, 201);
    assert.equal(b.status, 201);
    assert.equal((await call('/debts', { method: 'POST', cookie: a.cookie, body: { name: 'Card', balance: '-10' } })).status, 400);
    assert.equal((await call('/debts', { method: 'POST', cookie: a.cookie, body: { name: 'Card', balance: '1000.50' } })).status, 201);
    const debts = (await call('/debts', { cookie: a.cookie })).json;
    assert.equal(debts[0].startingCents, 100050);
    const id = debts[0].id;
    assert.equal((await call(`/debts/${id}/balances`, { method: 'POST', cookie: b.cookie, body: { balance: '0' } })).status, 404);
    assert.equal((await call(`/debts/${id}`, { method: 'DELETE', cookie: b.cookie })).status, 404);
    assert.equal((await call(`/debts/${id}/terms`, { method: 'PUT', cookie: b.cookie, body: { apr: '18', minimum: '50' } })).status, 404);
    assert.equal((await call(`/debts/${id}/terms`, { method: 'PUT', cookie: a.cookie, body: { apr: '18.50', minimum: '50.25' } })).status, 200);
    assert.deepEqual(((await call('/debts', { cookie: a.cookie })).json).map(debt => [debt.aprBasisPoints, debt.minimumCents]), [[1850, 5025]]);
    assert.equal((await call(`/debts/${id}/terms`, { method: 'PUT', cookie: a.cookie, body: { apr: '1000.01', minimum: '50' } })).status, 400);
    assert.equal((await call('/checklist/list-debts', { method: 'PUT', cookie: a.cookie, body: { completed: true } })).status, 200);
    assert.equal((await call('/checklist/other', { method: 'PUT', cookie: a.cookie, body: { completed: true } })).status, 400);
    assert.equal((await call('/weekly-plan', { method: 'PUT', cookie: a.cookie, body: { action: 'Call creditor', dueDate: '2026-02-30', completed: false } })).status, 400);
    assert.equal((await call('/weekly-plan', { method: 'PUT', cookie: a.cookie, body: { action: 'Call creditor', dueDate: '2026-12-10', completed: false } })).status, 200);
    assert.deepEqual((await call('/checklist', { cookie: a.cookie })).json, { completed: ['list-debts'], plan: { action: 'Call creditor', dueDate: '2026-12-10', completed: false } });
    assert.deepEqual((await call('/checklist', { cookie: b.cookie })).json, { completed: [], plan: null });
    assert.deepEqual((await call('/debts', { cookie: b.cookie })).json, []);
    assert.equal((await call(`/debts/${id}/balances`, { method: 'POST', cookie: a.cookie, body: { balance: '800.25' } })).status, 201);
    const history = (await call('/debts', { cookie: a.cookie })).json[0].history;
    assert.deepEqual(history.map(entry => entry.balanceCents), [80025, 100050]);
    assert.equal((await call('/logout', { method: 'POST', cookie: a.cookie })).status, 204);
    assert.equal((await call('/session', { cookie: a.cookie })).status, 401);
    assert.equal((await call('/login', { method: 'POST', body: { email: 'a@example.com', password: 'incorrect password' } })).status, 401);
    const login = await call('/login', { method: 'POST', body: { email: 'A@example.com', password: 'a long password' } });
    assert.equal(login.status, 200);
    assert.equal((await call('/debts', { cookie: login.cookie })).json[0].history.length, 2);
    assert.equal((await call('/delete-account', { method: 'POST', cookie: login.cookie, body: { password: 'incorrect password' } })).status, 401);
    assert.equal((await call('/delete-account', { method: 'POST', cookie: login.cookie, body: { password: 'a long password' } })).status, 204);
    assert.equal((await call('/session', { cookie: login.cookie })).status, 401);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM debts').get().count, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM balance_entries').get().count, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM checklist').get().count, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM weekly_plan').get().count, 0);
  } finally {
    await new Promise(resolve => server.close(resolve));
    db.close();
  }
});

test('password recovery uses expiring single-use tokens and revokes existing sessions', async () => {
  const sent = [];
  const { app, db } = createApp({ databasePath: ':memory:', sendRecoveryEmail: async (email, token) => sent.push({ email, token }) });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  async function post(path, body, cookie) {
    const response = await fetch(`${origin}/api${path}`, {
      method: 'POST',
      headers: { Origin: origin, 'X-Requested-With': 'XMLHttpRequest', 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      body: JSON.stringify(body),
    });
    return { status: response.status, json: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
  }
  try {
    const registration = await post('/register', { email: 'reset@example.com', password: 'original password' });
    assert.equal(registration.status, 201);
    const known = await post('/forgot-password', { email: 'reset@example.com' });
    const unknown = await post('/forgot-password', { email: 'missing@example.com' });
    assert.equal(known.status, 200);
    assert.deepEqual(known.json, unknown.json);
    assert.ok(sent[0].token);
    assert.equal(sent[1].token, undefined);
    assert.notEqual(db.prepare('SELECT token_hash FROM password_resets').get().token_hash, sent[0].token);
    assert.equal((await post('/reset-password', { token: sent[0].token, password: 'replacement password' })).status, 200);
    assert.equal((await fetch(`${origin}/api/session`, { headers: { Cookie: registration.cookie } })).status, 401);
    assert.equal((await post('/reset-password', { token: sent[0].token, password: 'replacement password' })).status, 400);
    assert.equal((await post('/login', { email: 'reset@example.com', password: 'original password' })).status, 401);
    assert.equal((await post('/login', { email: 'reset@example.com', password: 'replacement password' })).status, 200);
    await post('/forgot-password', { email: 'reset@example.com' });
    db.prepare('UPDATE password_resets SET expires_at = 0').run();
    assert.equal((await post('/reset-password', { token: sent[2].token, password: 'replacement password' })).status, 400);
  } finally {
    await new Promise(resolve => server.close(resolve));
    db.close();
  }
});
