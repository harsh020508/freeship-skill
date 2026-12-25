import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const script = path.join(root, 'skills/freeship/scripts/check-clis.mjs');

test('check-clis does not hit ENOENT on Windows shims', { skip: process.platform !== 'win32' }, () => {
  const r = spawnSync(process.execPath, [script, '--required', 'wrangler,vercel,gh'], { encoding: 'utf8', timeout: 120000 });
  assert.equal(r.status, 0, r.stderr);
  const j = JSON.parse(r.stdout);
  for (const [name, info] of Object.entries(j.clis)) {
    const err = String(info.error || '');
    assert.doesNotMatch(err, /ENOENT|EINVAL/i, `${name} hit shell shim error: ${err}`);
  }
});
