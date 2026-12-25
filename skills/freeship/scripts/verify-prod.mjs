#!/usr/bin/env node
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const get = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : null; };
const has = (flag) => args.includes(flag);
// MSYS/Git Bash on Windows rewrites /foo as C:/Program Files/Git/foo; undo for URL-path args.
const urlPath = (v) => {
  if (!v) return v;
  const m = String(v).match(/^[A-Za-z]:\/(?:Program Files\/Git|msys64|mingw64)(\/.*)$/i);
  return m ? m[1] : v;
};
const baseUrl = get('--url');
const apiUrl = get('--api-url') || baseUrl;
const protectedPath = urlPath(get('--protected-path')) || '/api/protected';
const registerPath = urlPath(get('--register-path')) || '/api/auth/register';
const loginPath = urlPath(get('--login-path')) || '/api/auth/login';
const crudPath = urlPath(get('--crud-path')) || '/api/items';
const cleanupCmd = get('--cleanup-cmd');
const healthPath = urlPath(get('--health-path'));
const timeoutMs = Number(get('--timeout-ms') || 15000);
const skipAuth = has('--skip-auth');
const skipCrud = has('--skip-crud');

if (!baseUrl) {
  console.log(JSON.stringify({ error: 'Usage: verify-prod.mjs --url <base-url> [--api-url <url>] [--health-path /api/hello] [--protected-path /api/protected] [--register-path /api/auth/register] [--login-path /api/auth/login] [--crud-path /api/items] [--cleanup-cmd "..." ] [--timeout-ms 15000] [--skip-auth] [--skip-crud]' }));
  process.exit(1);
}

const authHeader = process.env.FREESHIP_VERIFY_AUTH_HEADER || null; // optional pre-provisioned bearer
const adminToken = process.env.FREESHIP_VERIFY_ADMIN_TOKEN || null; // optional cleanup/admin
const runId = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
const email = `freeship-verify-${runId}@example.invalid`;
const password = `Fs!${Math.random().toString(36).slice(2)}${Date.now().toString(36)}Aa1`;

const checks = [];
const now = () => Date.now();
const redact = (s) => String(s || '').replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[REDACTED_JWT]').replace(/(password|token|secret|key)\s*[:=]\s*\S+/ig, '$1=[REDACTED]').slice(0, 500);

const fetchJson = async (url, opts = {}) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const t0 = now();
  try {
    const res = await fetch(url, { ...opts, signal: controller.signal, redirect: 'manual' });
    const text = await res.text();
    let body = null;
    try { body = JSON.parse(text); } catch { body = text; }
    return { ok: true, status: res.status, headers: Object.fromEntries(res.headers.entries()), body, text, ms: now() - t0 };
  } catch (e) {
    return { ok: false, status: 0, headers: {}, body: null, text: '', error: String(e.message || e), ms: now() - t0 };
  } finally {
    clearTimeout(timer);
  }
};

const record = (name, pass, detail, extra = {}) => checks.push({ name, pass: !!pass, ...extra, detail: redact(detail) });
const u = (base, p) => new URL(p, base).toString();

let cookie = '';
let bearer = authHeader;
let createdUserId = null;
let createdRecordId = null;

const cookieHeader = () => cookie ? { cookie } : {};
const authHeaders = () => bearer ? { authorization: bearer.startsWith('Bearer ') ? bearer : `Bearer ${bearer}`, ...cookieHeader() } : { ...cookieHeader() };
const captureCookie = (res) => {
  const set = res.headers['set-cookie'];
  if (!set) return;
  // fetch folds set-cookie; best effort: keep first cookie pair
  const pair = String(set).split(';')[0];
  if (pair) cookie = cookie ? `${cookie}; ${pair}` : pair;
};

const runCleanup = async () => {
  let cleaned = true;
  const notes = [];
  try {
    if (createdRecordId) {
      const r = await fetchJson(u(apiUrl, `${crudPath.replace(/\/$/, '')}/${encodeURIComponent(createdRecordId)}`), { method: 'DELETE', headers: { ...authHeaders(), ...(adminToken ? { 'x-admin-token': adminToken } : {}) } });
      notes.push(`delete record: ${r.status}`);
      if (!(r.status >= 200 && r.status < 300) && r.status !== 404) cleaned = false;
    }
  } catch (e) { cleaned = false; notes.push(`record cleanup error: ${e.message || e}`); }
  try {
    if (cleanupCmd) {
      const r = spawnSync(process.platform === 'win32' ? 'cmd.exe' : 'sh', process.platform === 'win32' ? ['/d', '/s', '/c', cleanupCmd] : ['-c', cleanupCmd], { encoding: 'utf8', timeout: 30000, env: { ...process.env, FREESHIP_VERIFY_EMAIL: email, FREESHIP_VERIFY_USER_ID: createdUserId || '' } });
      notes.push(`cleanup cmd exit ${r.status}`);
      if (r.status !== 0) cleaned = false;
    }
  } catch (e) { cleaned = false; notes.push(`cleanup cmd error: ${e.message || e}`); }
  return { cleaned, notes: notes.map(redact) };
};

(async () => {
  // 1. app load
  const home = await fetchJson(u(baseUrl, '/'));
  const homeBody = typeof home.body === 'string' ? home.body : JSON.stringify(home.body || '');
  const homeOk = home.status === 200 && homeBody.length > 0 && !/application error|internal server error|__next_error__|traceback/i.test(homeBody.slice(0, 5000));
  record('app_load', homeOk, `status=${home.status} bytes=${homeBody.length}`, { status: home.status, ms: home.ms });

  // 1b. optional health path
  if (healthPath) {
    const health = await fetchJson(u(apiUrl, healthPath), { headers: { accept: 'application/json' } });
    const healthOk = health.status >= 200 && health.status < 300;
    record('health', healthOk, `status=${health.status} path=${healthPath}`, { status: health.status, ms: health.ms });
  }

  // 2. unauth blocked
  if (skipAuth) {
    record('unauth_blocked', true, 'skipped (--skip-auth)');
  } else {
    const unauth = await fetchJson(u(apiUrl, protectedPath), { headers: { accept: 'application/json' } });
    const location = String(unauth.headers['location'] || '');
    const redirectedToAuth = [301, 302, 303, 307, 308].includes(unauth.status) && /login|signin|sign-in|auth/i.test(location);
    const unauthBlocked = [401, 403].includes(unauth.status) || redirectedToAuth;
    record('unauth_blocked', unauthBlocked, `status=${unauth.status}${location ? ` location=${location}` : ''} (expected 401/403 or redirect to auth)`, { status: unauth.status, ms: unauth.ms });
  }

  // 3. register + login
  let authOk = false;
  if (skipAuth) {
    record('auth_register_login', true, 'skipped (--skip-auth)');
  } else {
    let registerStatus = 0;
    let loginStatus = 0;
    try {
      const reg = await fetchJson(u(apiUrl, registerPath), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password, name: 'Freeship Verify' }) });
      registerStatus = reg.status;
      captureCookie(reg);
      if (reg.body && typeof reg.body === 'object') {
        createdUserId = reg.body.id || reg.body.user?.id || reg.body.userId || null;
        if (reg.body.token) bearer = reg.body.token;
        if (reg.body.access_token) bearer = reg.body.access_token;
        if (reg.body.session?.access_token) bearer = reg.body.session.access_token;
      }
      const login = await fetchJson(u(apiUrl, loginPath), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) });
      loginStatus = login.status;
      captureCookie(login);
      if (login.body && typeof login.body === 'object') {
        createdUserId = createdUserId || login.body.id || login.body.user?.id || login.body.userId || null;
        if (login.body.token) bearer = login.body.token;
        if (login.body.access_token) bearer = login.body.access_token;
        if (login.body.session?.access_token) bearer = login.body.session.access_token;
      }
      const registerOk = (registerStatus >= 200 && registerStatus < 400) || registerStatus === 409;
      const loginOk = loginStatus >= 200 && loginStatus < 400;
      authOk = registerOk && loginOk;
      record('auth_register_login', authOk, `register=${registerStatus} login=${loginStatus}`, { status: loginStatus, ms: (reg.ms || 0) + (login.ms || 0) });
    } catch (e) {
      record('auth_register_login', false, `error=${e.message || e}`, { status: 0 });
    }
  }

  // 4. protected route with auth
  if (skipAuth) {
    record('protected_route_auth', true, 'skipped (--skip-auth)');
  } else {
    const authed = await fetchJson(u(apiUrl, protectedPath), { headers: { accept: 'application/json', ...authHeaders() } });
    const authedOk = authed.status >= 200 && authed.status < 300;
    record('protected_route_auth', authedOk, `status=${authed.status} (expected 2xx)`, { status: authed.status, ms: authed.ms });
  }

  // 5. db persistence
  let persistOk = false;
  if (skipCrud) {
    record('db_persistence', true, 'skipped (--skip-crud)');
  } else {
    let writeStatus = 0;
    let readStatus = 0;
    try {
      const marker = `freeship-verify-${runId}`;
      const write = await fetchJson(u(apiUrl, crudPath), { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() }, body: JSON.stringify({ title: marker, name: marker, content: marker, value: marker }) });
      writeStatus = write.status;
      if (write.body && typeof write.body === 'object') createdRecordId = write.body.id || write.body._id || write.body.data?.id || null;
      const read = await fetchJson(u(apiUrl, createdRecordId ? `${crudPath.replace(/\/$/, '')}/${encodeURIComponent(createdRecordId)}` : crudPath), { headers: { accept: 'application/json', ...authHeaders() } });
      readStatus = read.status;
      const readText = typeof read.body === 'string' ? read.body : JSON.stringify(read.body || '');
      persistOk = (writeStatus >= 200 && writeStatus < 300) && (readStatus >= 200 && readStatus < 300) && readText.includes(marker);
      record('db_persistence', persistOk, `write=${writeStatus} read=${readStatus} markerFound=${readText.includes(marker)}`, { status: readStatus, ms: (write.ms || 0) + (read.ms || 0) });
    } catch (e) {
      record('db_persistence', false, `error=${e.message || e}`, { status: 0 });
    }
  }

  // 6. cleanup
  const cleanup = await runCleanup();
  record('cleanup', cleanup.cleaned, cleanup.notes.join('; ') || 'no cleanup actions');

  const pass = checks.every((c) => c.pass);
  const out = { url: baseUrl, apiUrl, runId, pass, checks, cleanedUp: cleanup.cleaned, summary: { total: checks.length, passed: checks.filter((c) => c.pass).length, failed: checks.filter((c) => !c.pass).length } };
  console.log(JSON.stringify(out, null, 2));
  process.exitCode = pass ? 0 : 1;
  // allow stdout flush; undici keep-alive sockets may keep loop alive on some Node builds
  try { globalThis.dispatcher?.close?.(); } catch {}
  setTimeout(() => process.exit(process.exitCode || 0), 200);
})().catch((e) => {
  console.log(JSON.stringify({ url: baseUrl, pass: false, error: redact(String(e.message || e)), checks }));
  process.exit(1);
});
