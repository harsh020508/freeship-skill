import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const script = path.join(root, 'skills/freeship/scripts/state.mjs');

const run = (args, env = {}) => {
  const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, json: (() => { try { return JSON.parse(r.stdout || r.stderr); } catch { return null; } })() };
};

test('state CRUD and secret-field rejection', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'freeship-state-'));
  const target = path.join(dir, 'myapp');
  fs.mkdirSync(target, { recursive: true });
  const env = { FREESHIP_STATE_DIR: path.join(dir, 'state') };

  const got0 = run(['get', target], env);
  assert.equal(got0.status, 0);
  assert.equal(got0.json.exists, false);

  const set = run(['set', target, '--json', JSON.stringify({ providerSelection: { host: 'cloudflare' }, urls: { frontend: 'https://app.example' } })], env);
  assert.equal(set.status, 0);
  assert.equal(set.json.providerSelection.host, 'cloudflare');

  const add = run(['add-resource', target, '--json', JSON.stringify({ id: 'proj1', type: 'pages', provider: 'cloudflare', name: 'myapp' })], env);
  assert.equal(add.status, 0);
  assert.equal(add.json.resources.length, 1);

  const add2 = run(['add-resource', target, '--json', JSON.stringify({ id: 'proj1', type: 'pages', provider: 'cloudflare', name: 'myapp-renamed' })], env);
  assert.equal(add2.status, 0);
  assert.equal(add2.json.resources.length, 1);
  assert.equal(add2.json.resources[0].name, 'myapp-renamed');

  const bad = run(['set', target, '--json', JSON.stringify({ secret: 'oops' })], env);
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr + bad.stdout, /secret-like field/i);

  const cleared = run(['clear', target], env);
  assert.equal(cleared.status, 0);
  const got1 = run(['get', target], env);
  assert.equal(got1.json.exists, false);
});
