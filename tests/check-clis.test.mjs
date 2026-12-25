import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const script = path.join(root, 'skills/freeship/scripts/check-clis.mjs');

test('check-clis returns structured JSON for unknown? known clis', () => {
  const r = spawnSync(process.execPath, [script, '--required', 'gh,definitely-not-a-cli'], { encoding: 'utf8', timeout: 60000 });
  assert.equal(r.status, 0, r.stderr);
  const j = JSON.parse(r.stdout);
  assert.ok(j.clis.gh);
  assert.equal(typeof j.clis.gh.installed, 'boolean');
  assert.ok(j.clis['definitely-not-a-cli']);
  assert.equal(j.clis['definitely-not-a-cli'].installed, false);
  assert.equal(j.clis['definitely-not-a-cli'].error, 'unknown cli');
});
