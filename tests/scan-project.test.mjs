import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const script = path.join(root, 'skills/freeship/scripts/scan-project.mjs');

const run = (target) => {
  const r = spawnSync(process.execPath, [script, target], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr || r.stdout);
  return JSON.parse(r.stdout);
};

test('scan-project detects static spa fixture', () => {
  const out = run(path.join(root, 'tests/fixtures/static-spa'));
  assert.equal(out.frontend, 'vite');
  assert.equal(out.packageManager, 'npm');
  assert.ok(out.envKeys.includes('VITE_API_URL'));
  assert.equal(out.backend, null);
});

test('scan-project detects fullstack auth db fixture', () => {
  const out = run(path.join(root, 'tests/fixtures/fullstack-auth-db'));
  assert.equal(out.frontend, 'nextjs');
  assert.equal(out.backend, 'nextjs');
  assert.equal(out.db.prisma, true);
  assert.equal(out.db.supabase, true);
  assert.equal(out.hasProtectedRoutes, true);
  assert.ok(out.envKeys.includes('DATABASE_URL'));
  assert.ok(out.envKeys.includes('NEXT_PUBLIC_SUPABASE_URL'));
  assert.ok(!out.envKeys.includes('NODE_ENV'));
});

test('scan-project detects broken build fixture scripts', () => {
  const out = run(path.join(root, 'tests/fixtures/broken-build'));
  assert.equal(out.scripts.build, 'node -e "process.exit(2)"');
});

test('scan-project detects bracket env keys', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'freeship-scan-'));
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'x', scripts: { build: 'echo ok' } }));
  fs.writeFileSync(path.join(dir, 'src/index.ts'), "const a = process.env['MY_SECRET_KEY']; const b = process.env[\"ANOTHER_KEY\"]; const c = import.meta.env.VITE_PUBLIC;");
  const out = run(dir);
  assert.ok(out.envKeys.includes('MY_SECRET_KEY'));
  assert.ok(out.envKeys.includes('ANOTHER_KEY'));
  assert.ok(out.envKeys.includes('VITE_PUBLIC'));
});
