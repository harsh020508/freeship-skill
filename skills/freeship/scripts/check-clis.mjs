#!/usr/bin/env node
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const reqIdx = args.indexOf('--required');
const wantAll = args.includes('--all') || reqIdx < 0;
const required = wantAll
  ? ['wrangler', 'supabase', 'vercel', 'netlify', 'gh', 'render', 'fly', 'railway', 'koyeb']
  : (args[reqIdx + 1] || 'wrangler,supabase,gh')
      .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

const isWin = process.platform === 'win32';
const whichCmd = isWin ? 'where' : 'which';

const run = (cmd, cmdArgs, opts = {}) => {
  const useCmd = isWin && !cmd.toLowerCase().endsWith('.exe');
  const r = spawnSync(useCmd ? (process.env.ComSpec || 'cmd.exe') : cmd, useCmd ? ['/d', '/s', '/c', cmd, ...cmdArgs] : cmdArgs, {
    encoding: 'utf8',
    timeout: opts.timeout ?? 30000,
    shell: false,
    env: { ...process.env, ...(opts.env || {}) },
  });
  return { status: r.status, stdout: (r.stdout || '').trim(), stderr: (r.stderr || '').trim(), error: r.error ? String(r.error.message || r.error) : null };
};

const hasBin = (name) => run(whichCmd, [name], { timeout: 5000 }).status === 0;

const redact = (s) => String(s || '')
  .replace(/ghp_[A-Za-z0-9]+/g, '[REDACTED]')
  .replace(/github_pat_[A-Za-z0-9_]+/g, '[REDACTED]')
  .replace(/sbp_[A-Za-z0-9]+/g, '[REDACTED]')
  .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[REDACTED_JWT]')
  .replace(/(token|key|secret|password)\s*[:=]\s*\S+/ig, '$1=[REDACTED]');

const specs = {
  wrangler: {
    pkg: 'wrangler',
    login: 'npx -y wrangler login',
    check: (runner) => runner.bin === 'npx'
      ? run('npx', ['-y', 'wrangler', 'whoami'], { timeout: 60000 })
      : run('wrangler', ['whoami'], { timeout: 30000 }),
    parse: (r) => {
      const out = r.stdout + '\n' + r.stderr;
      const ok = r.status === 0 && /account|associated/i.test(out) && !/not logged in|login required/i.test(out);
      const account = (out.match(/([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/i) || [])[1] || null;
      return { authenticated: ok, accountHint: account, quotaInfo: null };
    },
  },
  supabase: {
    pkg: 'supabase',
    login: 'npx -y supabase login',
    check: (runner) => runner.bin === 'npx'
      ? run('npx', ['-y', 'supabase', 'projects', 'list', '--output', 'json'], { timeout: 60000 })
      : run('supabase', ['projects', 'list', '--output', 'json'], { timeout: 30000 }),
    parse: (r) => {
      let projects = null;
      try { projects = JSON.parse(r.stdout); } catch {
        const m = r.stdout.match(/\[[\s\S]*\]/);
        if (m) try { projects = JSON.parse(m[0]); } catch {}
      }
      const ok = r.status === 0 && Array.isArray(projects);
      const count = Array.isArray(projects) ? projects.length : null;
      const active = Array.isArray(projects) ? projects.filter((p) => String(p.status || '').toUpperCase().includes('ACTIVE')).length : null;
      return { authenticated: ok, accountHint: null, quotaInfo: ok ? { projectCount: count, activeCount: active, freeCap: 2 } : null };
    },
  },
  vercel: {
    pkg: 'vercel',
    login: 'npx -y vercel login',
    check: (runner) => runner.bin === 'npx' ? run('npx', ['-y', 'vercel', 'whoami'], { timeout: 60000 }) : run('vercel', ['whoami'], { timeout: 30000 }),
    parse: (r) => {
      const out = `${r.stdout || ''}\n${r.stderr || ''}`.trim();
      const lower = out.toLowerCase();
      const ok = r.status === 0 && out.length > 0 && !/not logged in|not authenticated|no existing credentials|error:|token is not valid/.test(lower);
      return { authenticated: ok, accountHint: ok ? out.split(/\s+/)[0] : null, quotaInfo: null };
    },
  },
  netlify: {
    pkg: 'netlify-cli',
    login: 'npx -y netlify-cli login',
    check: (runner) => runner.bin === 'npx' ? run('npx', ['-y', 'netlify-cli', 'status'], { timeout: 60000 }) : run('netlify', ['status'], { timeout: 30000 }),
    parse: (r) => {
      const out = r.stdout + '\n' + r.stderr;
      const ok = /Logged in|Current Netlify User|Email:/i.test(out) && !/Not logged in/i.test(out);
      const email = (out.match(/Email:\s*([^\s]+@[^\s]+)/i) || [])[1] || null;
      return { authenticated: ok, accountHint: email, quotaInfo: null };
    },
  },
  gh: {
    pkg: 'gh',
    login: 'gh auth login',
    check: () => run('gh', ['auth', 'status'], { timeout: 15000 }),
    parse: (r) => {
      const out = r.stdout + '\n' + r.stderr;
      const ok = r.status === 0 && /Logged in/i.test(out);
      const account = (out.match(/account\s+([^\s(]+)/i) || [])[1] || null;
      return { authenticated: ok, accountHint: account, quotaInfo: null };
    },
  },
  render: {
    pkg: null,
    login: 'Set RENDER_API_KEY (Dashboard -> Account Settings -> API Keys), or install Render CLI and run: render login',
    check: () => {
      const envKey = process.env.RENDER_API_KEY;
      if (envKey) return { status: 0, stdout: 'RENDER_API_KEY set', stderr: '' };
      return run('render', ['whoami', '-o', 'json'], { timeout: 15000 });
    },
    parse: (r) => {
      const out = (r.stdout + '\n' + r.stderr).trim();
      const ok = r.status === 0 && !/not logged in|unauthorized|error/i.test(out) && out.length > 0;
      const email = (out.match(/([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/i) || [])[1] || null;
      return { authenticated: ok, accountHint: email || (ok ? 'RENDER_API_KEY' : null), quotaInfo: null };
    },
  },
  fly: {
    pkg: null,
    login: 'flyctl auth login',
    check: () => {
      const bin = hasBin('flyctl') ? 'flyctl' : hasBin('fly') ? 'fly' : null;
      if (!bin) return { status: 1, stdout: '', stderr: 'flyctl not installed' };
      return run(bin, ['auth', 'whoami'], { timeout: 15000 });
    },
    parse: (r) => {
      const out = (r.stdout + '\n' + r.stderr).trim();
      const ok = r.status === 0 && !/not logged in|unauthorized|no access token/i.test(out.toLowerCase()) && out.length > 0 && !/not installed/i.test(out);
      return { authenticated: ok, accountHint: ok ? out.split(/\s+/)[0] : null, quotaInfo: null };
    },
  },
  railway: {
    pkg: '@railway/cli',
    login: 'npx -y @railway/cli login',
    check: (runner) => runner.bin === 'npx' ? run('npx', ['-y', '@railway/cli', 'whoami'], { timeout: 60000 }) : run('railway', ['whoami'], { timeout: 15000 }),
    parse: (r) => {
      const out = (r.stdout + '\n' + r.stderr).trim();
      const ok = r.status === 0 && !/not logged in|unauthorized|login required/i.test(out.toLowerCase()) && out.length > 0;
      return { authenticated: ok, accountHint: ok ? out.split(/\s+/)[0] : null, quotaInfo: null };
    },
  },
  koyeb: {
    pkg: null,
    login: 'Set KOYEB_TOKEN, or install Koyeb CLI and run: koyeb login',
    check: () => {
      const envKey = process.env.KOYEB_TOKEN;
      if (envKey) return { status: 0, stdout: 'KOYEB_TOKEN set', stderr: '' };
      if (!hasBin('koyeb')) return { status: 1, stdout: '', stderr: 'koyeb not installed' };
      return run('koyeb', ['organizations', 'list', '-o', 'json'], { timeout: 15000 });
    },
    parse: (r) => {
      const out = (r.stdout + '\n' + r.stderr).trim();
      const ok = r.status === 0 && !/unauthorized|not logged in|error/i.test(out.toLowerCase()) && out.length > 0 && !/not installed/i.test(out);
      return { authenticated: ok, accountHint: ok ? 'koyeb' : null, quotaInfo: null };
    },
  },
};

const resolveRunner = (name, spec) => {
  if (name === 'gh') return hasBin('gh') ? { bin: 'gh', mode: 'global' } : { bin: null, mode: 'missing' };
  if (name === 'fly') {
    if (hasBin('flyctl')) return { bin: 'flyctl', mode: 'global' };
    if (hasBin('fly')) return { bin: 'fly', mode: 'global' };
  }
  if (hasBin(name)) return { bin: name, mode: 'global' };
  if (spec.pkg && hasBin('npx')) return { bin: 'npx', mode: 'npx', pkg: spec.pkg };
  if (!spec.pkg) {
    const envKey = (name === 'render' && process.env.RENDER_API_KEY) || (name === 'koyeb' && process.env.KOYEB_TOKEN);
    if (envKey) return { bin: 'env', mode: 'env' };
    return { bin: null, mode: 'missing' };
  }
  return { bin: null, mode: 'missing' };
};

const tools = {
  node: { installed: hasBin('node'), version: run('node', ['--version'], { timeout: 5000 }).stdout || null },
  npm: { installed: hasBin('npm'), version: run('npm', ['--version'], { timeout: 5000 }).stdout || null },
  npx: { installed: hasBin('npx'), version: run('npx', ['--version'], { timeout: 5000 }).stdout || null },
  git: { installed: hasBin('git'), version: run('git', ['--version'], { timeout: 5000 }).stdout || null },
};

const result = { tools, clis: {}, summary: { ready: [], needsLogin: [], missing: [] } };
for (const name of required) {
  const spec = specs[name];
  if (!spec) {
    result.clis[name] = { installed: false, runner: null, authenticated: false, ready: false, accountHint: null, loginCommand: null, quotaInfo: null, error: 'unknown cli' };
    result.summary.missing.push(name);
    continue;
  }
  const runner = resolveRunner(name, spec);
  if (!runner.bin) {
    result.clis[name] = { installed: false, runner: null, authenticated: false, ready: false, accountHint: null, loginCommand: spec.login, quotaInfo: null };
    result.summary.missing.push(name);
    continue;
  }
  const check = spec.check(runner);
  const parsed = spec.parse(check);
  const ready = Boolean(parsed.authenticated);
  result.clis[name] = {
    installed: true,
    runner: runner.mode,
    authenticated: parsed.authenticated,
    ready,
    accountHint: parsed.accountHint,
    loginCommand: spec.login,
    quotaInfo: parsed.quotaInfo,
    error: parsed.authenticated ? null : redact((check.stderr || check.stdout || check.error || '').split(/\r?\n/).slice(-3).join(' ')).slice(0, 300) || null,
  };
  if (ready) result.summary.ready.push(name);
  else result.summary.needsLogin.push(name);
}

console.log(JSON.stringify(result, null, 2));
