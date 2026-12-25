#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const warmup = args.includes('--warmup');
const jsonOut = args.includes('--json');
const isWin = process.platform === 'win32';
const whichCmd = isWin ? 'where' : 'which';

const run = (cmd, cmdArgs, opts = {}) => {
  const useCmd = isWin && !cmd.toLowerCase().endsWith('.exe');
  const r = spawnSync(useCmd ? (process.env.ComSpec || 'cmd.exe') : cmd, useCmd ? ['/d', '/s', '/c', cmd, ...cmdArgs] : cmdArgs, {
    encoding: 'utf8',
    timeout: opts.timeout ?? 120000,
    shell: false,
    env: { ...process.env, ...(opts.env || {}) },
    stdio: opts.stdio || 'pipe',
  });
  return { status: r.status, stdout: (r.stdout || '').trim(), stderr: (r.stderr || '').trim(), error: r.error ? String(r.error.message || r.error) : null };
};
const hasBin = (name) => run(whichCmd, [name], { timeout: 5000 }).status === 0;

const here = path.dirname(fileURLToPath(import.meta.url));
const checkScript = path.join(here, 'check-clis.mjs');

const prereqs = {
  node: hasBin('node') ? run('node', ['--version'], { timeout: 5000 }).stdout : null,
  npm: hasBin('npm') ? run('npm', ['--version'], { timeout: 5000 }).stdout : null,
  npx: hasBin('npx') ? run('npx', ['--version'], { timeout: 5000 }).stdout : null,
  git: hasBin('git') ? run('git', ['--version'], { timeout: 5000 }).stdout : null,
};

const check = run('node', [checkScript, '--all'], { timeout: 180000 });
let readiness = null;
try { readiness = JSON.parse(check.stdout); } catch {
  readiness = { error: 'check-clis failed', stdout: check.stdout.slice(0, 500), stderr: check.stderr.slice(0, 500) };
}

const npxPkgs = ['wrangler', 'supabase', 'vercel', 'netlify-cli', '@railway/cli'];
const warmed = [];
if (warmup && prereqs.npx) {
  for (const pkg of npxPkgs) {
    process.stderr.write(`warming up ${pkg}...\n`);
    const r = run('npx', ['-y', pkg, '--version'], { timeout: 180000 });
    warmed.push({ pkg, ok: r.status === 0, version: (r.stdout || r.stderr).split(/\r?\n/)[0].slice(0, 120) });
  }
}

const result = { prereqs, readiness, warmup: warmup ? warmed : undefined };

if (jsonOut) {
  console.log(JSON.stringify(result, null, 2));
  process.exit(0);
}

const lines = [];
lines.push('freeship setup');
lines.push('');
lines.push('Prereqs:');
for (const [k, v] of Object.entries(prereqs)) lines.push(`- ${k}: ${v || 'MISSING'}`);
lines.push('');

const clis = (readiness && readiness.clis) || {};
const ready = [];
const needsLogin = [];
const missing = [];
for (const [name, info] of Object.entries(clis)) {
  const status = info.ready ? 'ready' : info.installed ? 'installed (login needed)' : info.runner === 'npx' ? 'available via npx (login needed)' : 'not installed';
  const who = info.accountHint ? ` (${info.accountHint})` : '';
  lines.push(`- ${name}: ${status}${who}`);
  if (info.ready) ready.push(name);
  else if (info.installed || info.runner === 'npx') needsLogin.push({ name, cmd: info.loginCommand });
  else missing.push({ name, cmd: info.loginCommand });
}

lines.push('');
lines.push(`Ready to deploy now: ${ready.length ? ready.join(', ') : 'none yet'}`);

if (needsLogin.length) {
  lines.push('');
  lines.push('Log in to the providers you want to use (run only what you need):');
  for (const p of needsLogin) lines.push(`  ${p.cmd}`);
}

if (missing.length) {
  lines.push('');
  lines.push('Not installed (optional; npx can run most CLIs without global install):');
  for (const p of missing) lines.push(`  ${p.name}: ${p.cmd}`);
}

if (!warmup) {
  lines.push('');
  lines.push('Optional: pre-download common CLIs so deploys are faster:');
  lines.push(`  node "${path.relative(process.cwd(), path.join(here, 'setup.mjs')) || path.join(here, 'setup.mjs')}" --warmup`);
}

lines.push('');
lines.push('After login, run the readiness check again:');
lines.push(`  node "${path.relative(process.cwd(), checkScript) || checkScript}" --all`);
lines.push('');
lines.push('Then deploy: tell the agent "Use the freeship skill to deploy this project."');

console.log(lines.join('\n'));
