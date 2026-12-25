#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';

const args = process.argv.slice(2);
const cmd = args[0];
const targetArg = args[1];
const get = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : null; };

const usage = () => {
  console.log(JSON.stringify({ error: 'Usage: state.mjs <get|set|add-resource|remove-resource|clear> <target> [--json <json>] [--id <id>]' }));
  process.exit(1);
};

if (!cmd || !targetArg) usage();
const target = path.resolve(targetArg);

const stateDir = process.env.FREESHIP_STATE_DIR
  ? path.resolve(process.env.FREESHIP_STATE_DIR)
  : path.join(os.homedir(), '.freeship', 'deployments');
fs.mkdirSync(stateDir, { recursive: true });

const hash = crypto.createHash('sha256').update(target.toLowerCase()).digest('hex').slice(0, 16);
const statePath = path.join(stateDir, `${hash}.json`);

const forbidden = new Set(['value', 'secret', 'password', 'token', 'privatekey', 'service_role_key', 'apikey', 'api_key', 'client_secret', 'secret_value']);
const scanForbidden = (value, p = '$') => {
  if (Array.isArray(value)) { value.forEach((v, i) => scanForbidden(v, `${p}[${i}]`)); return; }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (forbidden.has(k.toLowerCase())) throw new Error(`Refusing to persist secret-like field "${k}" at ${p}.${k}`);
      scanForbidden(v, `${p}.${k}`);
    }
  }
};

const load = () => {
  try { return JSON.parse(fs.readFileSync(statePath, 'utf8')); } catch { return null; }
};
const save = (state) => {
  scanForbidden(state);
  state.updatedAt = new Date().toISOString();
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2) + '\n', 'utf8');
  return state;
};
const base = () => ({
  version: 1,
  target,
  targetHash: hash,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  providerSelection: null,
  resources: [],
  urls: {},
  envNames: [],
  verification: null,
});

const readJsonArg = () => {
  const raw = get('--json');
  if (!raw) throw new Error('--json is required');
  return JSON.parse(raw);
};

try {
  if (cmd === 'get') {
    console.log(JSON.stringify(load() ?? { exists: false, target, targetHash: hash, statePath }, null, 2));
    process.exit(0);
  }
  if (cmd === 'clear') {
    if (fs.existsSync(statePath)) fs.unlinkSync(statePath);
    console.log(JSON.stringify({ ok: true, cleared: statePath }, null, 2));
    process.exit(0);
  }
  if (cmd === 'set') {
    const patch = readJsonArg();
    const current = load() || base();
    const next = { ...current, ...patch, target, targetHash: hash, version: 1 };
    // never overwrite createdAt
    next.createdAt = current.createdAt || next.createdAt;
    save(next);
    console.log(JSON.stringify(next, null, 2));
    process.exit(0);
  }
  if (cmd === 'add-resource') {
    const resource = readJsonArg();
    if (!resource || typeof resource !== 'object' || !resource.id || !resource.type || !resource.provider) {
      throw new Error('resource must include id, type, provider');
    }
    const current = load() || base();
    const idx = current.resources.findIndex((r) => r.id === resource.id);
    const entry = { ...resource, recordedAt: new Date().toISOString() };
    if (idx >= 0) current.resources[idx] = { ...current.resources[idx], ...entry };
    else current.resources.push(entry);
    save(current);
    console.log(JSON.stringify(current, null, 2));
    process.exit(0);
  }
  if (cmd === 'remove-resource') {
    const id = get('--id');
    if (!id) throw new Error('--id is required');
    const current = load() || base();
    current.resources = (current.resources || []).filter((r) => r.id !== id);
    save(current);
    console.log(JSON.stringify(current, null, 2));
    process.exit(0);
  }
  usage();
} catch (e) {
  console.error(JSON.stringify({ error: String(e.message || e), statePath }));
  process.exit(1);
}
