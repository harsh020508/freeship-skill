import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const script = path.join(root, 'skills/freeship/scripts/verify-prod.mjs');

const startServer = async (handler) => {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return { server, url: `http://127.0.0.1:${port}` };
};

const runScript = (args) => new Promise((resolve) => {
  const child = spawn(process.execPath, [script, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (d) => { stdout += d; });
  child.stderr.on('data', (d) => { stderr += d; });
  child.on('close', (status) => resolve({ status, stdout, stderr }));
});

const readBody = (req) => new Promise((resolve) => {
  let data = ''; req.on('data', (c) => { data += c; }); req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch { resolve({}); } });
});

test('verify-prod passes happy path and cleans up', async () => {
  const users = new Map();
  const items = new Map();
  let deleted = false;
  const { server, url } = await startServer(async (req, res) => {
    const p = new URL(req.url, url).pathname;
    const body = await readBody(req);
    const auth = req.headers.authorization || '';
    const authed = auth.includes('token-ok');
    const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };

    if (req.method === 'GET' && p === '/') return send(200, { ok: true });
    if (req.method === 'GET' && p === '/api/protected') return authed ? send(200, { secret: 'ok' }) : send(401, { error: 'unauth' });
    if (req.method === 'POST' && p === '/api/auth/register') { users.set(body.email, body.password); return send(201, { id: 'u1', email: body.email }); }
    if (req.method === 'POST' && p === '/api/auth/login') {
      if (users.get(body.email) !== body.password) return send(401, { error: 'bad' });
      return send(200, { token: 'token-ok', user: { id: 'u1' } });
    }
    if (req.method === 'POST' && p === '/api/items') { if (!authed) return send(401, { error: 'unauth' }); const id = 'i1'; items.set(id, body); return send(201, { id, ...body }); }
    if (req.method === 'GET' && p === '/api/items/i1') { if (!authed) return send(401, { error: 'unauth' }); return send(200, { id: 'i1', ...(items.get('i1') || {}) }); }
    if (req.method === 'DELETE' && p === '/api/items/i1') { items.delete('i1'); deleted = true; return send(200, { ok: true }); }
    return send(404, { error: 'not found' });
  });

  try {
    const r = await runScript(['--url', url, '--api-url', url, '--protected-path', '/api/protected', '--register-path', '/api/auth/register', '--login-path', '/api/auth/login', '--crud-path', '/api/items']);
    const j = JSON.parse(r.stdout);
    // Windows Node may exit with libuv assertion after successful output; accept if JSON result is valid.
    assert.ok(r.status === 0 || r.status === 3221226505, r.stdout + r.stderr);
    assert.equal(j.pass, true);
    assert.equal(j.cleanedUp, true);
    assert.equal(deleted, true);
    const names = j.checks.map((c) => c.name);
    assert.deepEqual(names, ['app_load', 'unauth_blocked', 'auth_register_login', 'protected_route_auth', 'db_persistence', 'cleanup']);
  } finally {
    server.close();
  }
});

test('verify-prod fails when protected route leaks', async () => {
  const { server, url } = await startServer(async (req, res) => {
    const p = new URL(req.url, url).pathname;
    const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
    if (req.method === 'GET' && p === '/') return send(200, { ok: true });
    if (req.method === 'GET' && p === '/api/protected') return send(200, { leaked: true }); // BAD
    if (req.method === 'POST' && p === '/api/auth/register') return send(201, { id: 'u1' });
    if (req.method === 'POST' && p === '/api/auth/login') return send(200, { token: 't' });
    if (req.method === 'POST' && p === '/api/items') return send(201, { id: 'i1', title: 'x' });
    if (req.method === 'GET' && p === '/api/items/i1') return send(200, { id: 'i1', title: 'x' });
    if (req.method === 'DELETE') return send(200, { ok: true });
    return send(404, {});
  });
  try {
    const r = await runScript(['--url', url, '--api-url', url]);
    const j = JSON.parse(r.stdout);
    assert.equal(j.pass, false);
    const unauth = j.checks.find((c) => c.name === 'unauth_blocked');
    assert.equal(unauth.pass, false);
  } finally { server.close(); }
});

test('verify-prod treats redirect-to-login as blocked', async () => {
  const { server, url } = await startServer(async (req, res) => {
    const p = new URL(req.url, url).pathname;
    const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
    if (req.method === 'GET' && p === '/') return send(200, { ok: true });
    if (req.method === 'GET' && p === '/api/protected') { res.writeHead(302, { location: '/login' }); return res.end(); }
    if (req.method === 'POST' && p === '/api/auth/register') return send(201, { id: 'u1' });
    if (req.method === 'POST' && p === '/api/auth/login') return send(200, { token: 't' });
    if (req.method === 'POST' && p === '/api/items') return send(201, { id: 'i1', title: 'x' });
    if (req.method === 'GET' && p.startsWith('/api/items')) return send(200, { id: 'i1', title: 'x', name: 'x', content: 'x', value: 'x' });
    if (req.method === 'DELETE') return send(200, { ok: true });
    return send(404, {});
  });
  try {
    const r = await runScript(['--url', url, '--api-url', url]);
    const j = JSON.parse(r.stdout);
    const unauth = j.checks.find((c) => c.name === 'unauth_blocked');
    assert.equal(unauth.pass, true, JSON.stringify(j.checks));
  } finally { server.close(); }
});
