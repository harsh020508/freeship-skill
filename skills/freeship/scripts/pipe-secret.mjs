#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';

const args = process.argv.slice(2);
const get = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : null; };
const has = (flag) => args.includes(flag);

const provider = get('--provider');
const key = get('--key');
const target = get('--target');
const generate = get('--generate');
const fromStdin = has('--from-stdin');

const usage = () => ({ error: 'Usage: pipe-secret.mjs --provider <cloudflare-worker|cloudflare-pages|supabase|vercel|netlify> --key <ENV_NAME> [--target <project-or-ref>] (--generate hex:32|base64:32|uuid|password:24 | --from-stdin)' });

if (!provider || !key || (!generate && !fromStdin)) {
  console.log(JSON.stringify(usage()));
  process.exit(1);
}

const makeSecret = (spec) => {
  if (spec === 'uuid') return crypto.randomUUID();
  const m = spec.match(/^(hex|base64|password):(\d+)$/);
  if (!m) throw new Error(`Unsupported generate spec: ${spec}`);
  const [, kind, nStr] = m;
  const n = Number(nStr);
  if (!Number.isFinite(n) || n <= 0 || n > 256) throw new Error('Invalid generate length');
  if (kind === 'hex') return crypto.randomBytes(n).toString('hex');
  if (kind === 'base64') return crypto.randomBytes(n).toString('base64url');
  // password: url-safe chars
  return crypto.randomBytes(n).toString('base64url').slice(0, n);
};

const readStdin = async () => {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
};

const redact = (text, secret) => {
  let out = String(text || '');
  if (secret) out = out.split(secret).join('[REDACTED]');
  return out
    .replace(/ghp_[A-Za-z0-9]+/g, '[REDACTED]')
    .replace(/github_pat_[A-Za-z0-9_]+/g, '[REDACTED]')
    .replace(/sbp_[A-Za-z0-9]+/g, '[REDACTED]')
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[REDACTED_JWT]')
    .slice(0, 1000);
};

const run = (cmd, cmdArgs, input) => {
  const isWin = process.platform === 'win32';
  const useCmd = isWin && !cmd.toLowerCase().endsWith('.exe');
  const r = spawnSync(useCmd ? (process.env.ComSpec || 'cmd.exe') : cmd, useCmd ? ['/d', '/s', '/c', cmd, ...cmdArgs] : cmdArgs, { input, encoding: 'utf8', timeout: 120000, shell: false });
  return { status: r.status, stdout: r.stdout || '', stderr: r.stderr || '', error: r.error ? String(r.error.message || r.error) : null };
};

const hasBin = (name) => {
  const which = process.platform === 'win32' ? 'where' : 'which';
  return spawnSync(which, [name], { encoding: 'utf8', timeout: 5000, shell: false }).status === 0;
};

const buildCommand = () => {
  switch (provider) {
    case 'cloudflare-worker': {
      // wrangler secret put <KEY> [--name <worker>]
      const args = ['wrangler', 'secret', 'put', key];
      if (target) args.push('--name', target);
      return hasBin('wrangler') ? { cmd: 'wrangler', args: args.slice(1) } : { cmd: 'npx', args: ['-y', ...args] };
    }
    case 'cloudflare-pages': {
      // wrangler pages secret put <KEY> --project-name <project>
      const args = ['wrangler', 'pages', 'secret', 'put', key];
      if (target) args.push('--project-name', target);
      return hasBin('wrangler') ? { cmd: 'wrangler', args: args.slice(1) } : { cmd: 'npx', args: ['-y', ...args] };
    }
    case 'supabase': {
      // Supabase CLI accepts --env-file. We write a temp file with mode 0600 and delete it immediately after.
      const args = ['supabase', 'secrets', 'set'];
      if (target) args.push('--project-ref', target);
      args.push('--env-file', '__ENVFILE__');
      return { cmd: hasBin('supabase') ? 'supabase' : 'npx', args: hasBin('supabase') ? args.slice(1) : ['-y', ...args], mode: 'envfile' };
    }
    case 'vercel': {
      // vercel env add <NAME> production < <file>  (stdin)
      const args = ['vercel', 'env', 'add', key, 'production'];
      if (target) args.push('--cwd', target);
      return { cmd: hasBin('vercel') ? 'vercel' : 'npx', args: hasBin('vercel') ? args.slice(1) : ['-y', ...args] };
    }
    case 'netlify': {
      // netlify env:set KEY --context production (reads value from stdin)
      const args = ['netlify', 'env:set', key, '--context', 'production'];
      return { cmd: hasBin('netlify') ? 'netlify' : 'npx', args: hasBin('netlify') ? args.slice(1) : ['-y', ...args] };
    }
    default:
      return null;
  }
};

const main = async () => {
  let secret;
  try {
    secret = fromStdin ? await readStdin() : makeSecret(generate);
  } catch (e) {
    console.log(JSON.stringify({ key, provider, status: 'error', error: String(e.message || e) }));
    process.exit(1);
  }
  if (!secret) {
    console.log(JSON.stringify({ key, provider, status: 'error', error: 'Empty secret' }));
    process.exit(1);
  }

  const cmdSpec = buildCommand();
  if (!cmdSpec) {
    console.log(JSON.stringify({ key, provider, status: 'error', error: `Unsupported provider: ${provider}` }));
    process.exit(1);
  }

  let cmd = cmdSpec.cmd;
  let cmdArgs = cmdSpec.args;
  let input = secret;
  let tmpFile = null;

  if (cmdSpec.mode === 'envfile') {
    const os = await import('node:os');
    const fs = await import('node:fs');
    const path = await import('node:path');
    tmpFile = path.join(os.tmpdir(), `freeship-secret-${process.pid}-${Date.now()}.env`);
    fs.writeFileSync(tmpFile, `${key}=${secret.replace(/\r?\n/g,'')}\n`, { mode: 0o600 });
    cmdArgs = cmdArgs.map((a) => a === '__ENVFILE__' ? tmpFile : a);
    input = undefined;
  }

  let r;
  try {
    r = run(cmd, cmdArgs, input);
  } finally {
    if (tmpFile) { try { (await import('node:fs')).unlinkSync(tmpFile); } catch {} }
  }
  const ok = r.status === 0;
  const out = {
    key,
    provider,
    target: target || null,
    status: ok ? 'set' : 'error',
  };
  if (!ok) out.error = redact((r.stderr || r.stdout || r.error || 'command failed').toString(), secret).slice(0, 500);
  console.log(JSON.stringify(out, null, 2));
  process.exit(ok ? 0 : 1);
};

main().catch((e) => {
  console.log(JSON.stringify({ key, provider, status: 'error', error: String(e.message || e) }));
  process.exit(1);
});
