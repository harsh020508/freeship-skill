import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyCommandRisk, redactSecrets } from '../extensions/freeship-guard-core.mjs';

test('blocks paid/billing actions', () => {
  assert.equal(classifyCommandRisk('wrangler billing upgrade').level, 'block');
  assert.equal(classifyCommandRisk('supabase orgs:billing').level, 'block');
  assert.equal(classifyCommandRisk('vercel upgrade').level, 'block');
});

test('blocks secret leaks and blanket git add', () => {
  assert.equal(classifyCommandRisk('git add .env').level, 'block');
  assert.equal(classifyCommandRisk('git add -A').level, 'block');
  assert.equal(classifyCommandRisk('echo $SUPABASE_SERVICE_ROLE_KEY').level, 'block');
  assert.equal(classifyCommandRisk('printenv').level, 'block');
});

test('gates destructive actions', () => {
  assert.equal(classifyCommandRisk('supabase db reset').level, 'confirm');
  assert.equal(classifyCommandRisk('wrangler delete my-app').level, 'confirm');
  assert.equal(classifyCommandRisk('DROP TABLE users;').level, 'confirm');
  assert.equal(classifyCommandRisk('DELETE FROM users;').level, 'confirm');
});

test('allows safe commands', () => {
  assert.equal(classifyCommandRisk('npx wrangler whoami').level, 'allow');
  assert.equal(classifyCommandRisk('npx supabase projects list --output json').level, 'allow');
  assert.equal(classifyCommandRisk('git status').level, 'allow');
});

test('redacts secrets', () => {
  const input = 'token=ghp_abcdefghijklmnopqrstuvwxyz123456 and postgres://user:pass123@host/db JWT eyJaaa.bbb.cccdefghijklmnopqrstuvwxyz';
  const out = redactSecrets(input);
  assert.match(out, /\[REDACTED_BY_FREESHIP\]/);
  assert.doesNotMatch(out, /pass123/);
  assert.doesNotMatch(out, /ghp_abcdefghijklmnopqrstuvwxyz123456/);
});
