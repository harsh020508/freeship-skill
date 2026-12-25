#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const target = path.resolve(process.argv[2] || '.');
if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) {
  console.error(JSON.stringify({ error: `Target not found: ${target}` }));
  process.exit(1);
}

const readText = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return ''; } };
const exists = (p) => fs.existsSync(path.join(target, p));
const readJson = (p) => { try { return JSON.parse(readText(path.join(target, p))); } catch { return null; } };

const pkg = readJson('package.json') || {};
const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
const depNames = Object.keys(deps);
const hasDep = (name) => depNames.includes(name) || depNames.some((d) => d === name || d.startsWith(name + '/'));
const hasAnyDep = (...names) => names.some(hasDep);

const files = [];
const walk = (dir, depth = 0) => {
  if (depth > 4) return;
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (['node_modules', '.git', 'dist', 'build', '.next', '.svelte-kit', '.output', '__pycache__'].includes(e.name)) continue;
    const full = path.join(dir, e.name);
    const rel = path.relative(target, full).replace(/\\/g, '/');
    if (e.isDirectory()) walk(full, depth + 1);
    else if (e.isFile()) files.push(rel);
  }
};
walk(target);

const hasFile = (p) => files.includes(p) || exists(p);
const hasMatch = (re) => files.some((f) => re.test(f));
const hasDirPrefix = (prefix) => files.some((f) => f.startsWith(prefix));
const readSource = () => files
  .filter((f) => /\.(ts|tsx|js|jsx|mjs|cjs|py|go|rs|sql|toml|json|vue|svelte)$/.test(f))
  .filter((f) => !/^\.env(\.|$)/.test(path.basename(f)))
  .slice(0, 250)
  .map((f) => ({ f, t: readText(path.join(target, f)) }));

const source = readSource();
const sourceText = source.map((s) => s.t).join('\n');

const detectPackageManager = () => {
  if (exists('pnpm-lock.yaml')) return 'pnpm';
  if (exists('bun.lockb') || exists('bun.lock')) return 'bun';
  if (exists('yarn.lock')) return 'yarn';
  if (exists('package-lock.json') || exists('package.json')) return 'npm';
  if (exists('uv.lock')) return 'uv';
  if (exists('poetry.lock')) return 'poetry';
  if (exists('requirements.txt') || exists('pyproject.toml')) return 'pip';
  return 'unknown';
};

const frameworks = [];
if (hasAnyDep('next')) frameworks.push('nextjs');
if (hasAnyDep('astro')) frameworks.push('astro');
if (hasAnyDep('@sveltejs/kit')) frameworks.push('sveltekit');
if (hasAnyDep('nuxt')) frameworks.push('nuxt');
if (hasAnyDep('@remix-run/node', '@remix-run/react', 'react-router')) frameworks.push('remix-router');
if (hasAnyDep('vite')) frameworks.push('vite');
if (hasAnyDep('hono')) frameworks.push('hono');
if (hasAnyDep('express')) frameworks.push('express');
if (hasAnyDep('fastify')) frameworks.push('fastify');
if (exists('manage.py') || /django/i.test(readText(path.join(target, 'requirements.txt')) + readText(path.join(target, 'pyproject.toml')))) frameworks.push('django');
if (/fastapi/i.test(readText(path.join(target, 'requirements.txt')) + readText(path.join(target, 'pyproject.toml')))) frameworks.push('fastapi');
if (/flask/i.test(readText(path.join(target, 'requirements.txt')) + readText(path.join(target, 'pyproject.toml')))) frameworks.push('flask');
const hasPagesFunctions = hasDirPrefix('functions/');
const hasWrangler = exists('wrangler.toml') || exists('wrangler.jsonc') || exists('wrangler.json');
if (hasPagesFunctions) frameworks.push('cloudflare-pages-functions');
if (hasWrangler && !frameworks.includes('cloudflare-workers')) frameworks.push('cloudflare-workers-config');
if (frameworks.length === 0 && hasFile('index.html')) frameworks.push('static-html');

const frontend = frameworks.find((f) => ['nextjs','astro','sveltekit','nuxt','remix-router','vite','static-html'].includes(f)) || (hasFile('index.html') ? 'static-html' : null);
const backend = frameworks.find((f) => ['nextjs','astro','sveltekit','nuxt','remix-router','hono','express','fastify','fastapi','flask','django'].includes(f)) || (hasPagesFunctions ? 'cloudflare-pages-functions' : null);

const db = {
  supabase: hasAnyDep('@supabase/supabase-js', '@supabase/ssr') || sourceText.includes('supabase'),
  prisma: hasAnyDep('prisma', '@prisma/client') || hasFile('prisma/schema.prisma'),
  drizzle: hasAnyDep('drizzle-orm', 'drizzle-kit') || hasMatch(/drizzle\.config\./),
  typeorm: hasAnyDep('typeorm'),
  sqlalchemy: /sqlalchemy/i.test(readText(path.join(target, 'requirements.txt')) + readText(path.join(target, 'pyproject.toml'))),
  sqlite: hasAnyDep('better-sqlite3', 'sqlite3') || sourceText.includes('sqlite'),
  d1: /D1Database|wrangler.*d1/i.test(sourceText),
  hasSqlMigrations: hasMatch(/migrations?\/.+\.sql$/i) || exists('supabase/migrations'),
};
db.kind = db.supabase ? 'supabase' : db.d1 ? 'd1' : db.prisma ? 'prisma' : db.drizzle ? 'drizzle' : db.sqlite ? 'sqlite' : db.sqlalchemy ? 'sqlalchemy' : db.hasSqlMigrations ? 'sql' : 'none';

const auth = (() => {
  if (hasAnyDep('@supabase/ssr', '@supabase/supabase-js') && /sign(In|Up|Out)|getUser|auth\./.test(sourceText)) return 'supabase-auth';
  if (hasAnyDep('next-auth', '@auth/core')) return 'nextauth';
  if (hasAnyDep('better-auth')) return 'better-auth';
  if (hasAnyDep('lucia')) return 'lucia';
  if (/passport|jsonwebtoken|jose/.test(depNames.join(' ')) || /jwt|bearer/i.test(sourceText)) return 'custom-jwt';
  if (/mockAuth|fakeAuth|stubAuth|TODO.*auth/i.test(sourceText)) return 'stub';
  if (/login|signup|sign-in|sign-up|session/i.test(sourceText)) return 'custom-jwt';
  return 'none';
})();

const protectedRouteHints = /middleware\.(ts|js)|protected|requireAuth|authGuard|getServerSession|getUser\(|createServerClient|RLS|row level security/i.test(sourceText) || hasMatch(/middleware\.(ts|js|mjs)$/);
const userOwnedDataHints = /user_id|owner_id|account|profile|posts|todos|messages|orders/i.test(sourceText);

const envKeyRe = /process\.env\.([A-Z_][A-Z0-9_]*)|process\.env\[['"]([A-Z_][A-Z0-9_]*)['"]\]|import\.meta\.env\.([A-Z_][A-Z0-9_]*)|Bun\.env\.([A-Z_][A-Z0-9_]*)|Bun\.env\[['"]([A-Z_][A-Z0-9_]*)['"]\]|Deno\.env\.get\(\s*['"]([A-Z_][A-Z0-9_]*)['"]\)|c\.env\.([A-Z_][A-Z0-9_]*)|os\.environ(?:\.get\(|\[)\s*['"]([A-Z_][A-Z0-9_]*)['"]|os\.getenv\(\s*['"]([A-Z_][A-Z0-9_]*)['"]\)/g;
const envKeys = new Set();
for (const { t } of source) {
  for (const m of t.matchAll(envKeyRe)) {
    const key = m.slice(1).find(Boolean);
    if (key && !['NODE_ENV', 'PORT', 'HOST', 'PWD', 'HOME', 'CI'].includes(key)) envKeys.add(key);
  }
}
for (const name of ['.env.example', '.env.template', '.env.sample']) {
  const t = readText(path.join(target, name));
  for (const line of t.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=/);
    if (m) envKeys.add(m[1]);
  }
}

const scripts = pkg.scripts || {};
const risks = [];
const nativeDeps = ['sharp', 'bcrypt', 'better-sqlite3', 'sqlite3', 'puppeteer', 'canvas', 'argon2', 'node-gyp', 'playwright'];
for (const n of nativeDeps) if (hasDep(n)) risks.push({ type: 'native-dep', detail: n, note: 'May be incompatible with Cloudflare Workers runtime.' });
if (frameworks.includes('nextjs') && !hasAnyDep('@cloudflare/next-on-pages', '@opennextjs/cloudflare')) risks.push({ type: 'next-on-workers', detail: 'nextjs', note: 'Next.js on Cloudflare requires OpenNext/next-on-pages adapter; verify compatibility.' });
if (hasAnyDep('prisma', '@prisma/client') && !hasAnyDep('@prisma/adapter-d1', '@prisma/adapter-pg', '@prisma/adapter-neon')) risks.push({ type: 'prisma-edge', detail: 'prisma', note: 'Prisma on edge/workers needs a driver adapter or Accelerate.' });
if (/fs\.writeFile|fs\.mkdir|writeFileSync|createWriteStream/.test(sourceText)) risks.push({ type: 'filesystem-write', detail: 'fs write detected', note: 'Local disk writes are not durable on serverless/edge runtimes.' });
if (frameworks.includes('django') || frameworks.includes('flask') || frameworks.includes('fastapi')) risks.push({ type: 'python-runtime', detail: backend, note: 'Python backends are not deployable to Cloudflare Workers; use a Python-capable free host or refactor.' });
if (exists('wrangler.toml')) {
  const w = readText(path.join(target, 'wrangler.toml'));
  if (/main\s*=|pages_build_output_dir\s*=/.test(w)) { /* ok */ }
}

const buildOutput = exists('dist') ? 'dist' : exists('build') ? 'build' : exists('out') ? 'out' : exists('.next') ? '.next' : exists('.svelte-kit') ? '.svelte-kit' : null;

const result = {
  target,
  packageManager: detectPackageManager(),
  monorepo: exists('pnpm-workspace.yaml') || exists('turbo.json') || exists('nx.json') || Array.isArray(pkg.workspaces),
  frameworks,
  frontend,
  backend,
  db,
  auth,
  hasProtectedRoutes: protectedRouteHints,
  hasUserOwnedData: userOwnedDataHints,
  envKeys: [...envKeys].sort(),
  scripts: {
    build: scripts.build || null,
    dev: scripts.dev || null,
    start: scripts.start || null,
    test: scripts.test || null,
  },
  buildOutput,
  risks,
  fileCount: files.length,
};
console.log(JSON.stringify(result, null, 2));
