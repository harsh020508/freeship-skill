import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const script = path.join(root, 'skills/freeship/scripts/pipe-secret.mjs');

test('pipe-secret rejects missing args', () => {
  const r = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  const j = JSON.parse(r.stdout);
  assert.match(j.error, /Usage/);
});

test('pipe-secret rejects unsupported provider', () => {
  const r = spawnSync(process.execPath, [script, '--provider', 'nope', '--key', 'X', '--generate', 'hex:16'], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  const j = JSON.parse(r.stdout);
  assert.equal(j.status, 'error');
  assert.match(j.error, /Unsupported provider/);
});
