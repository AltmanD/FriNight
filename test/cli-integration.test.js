import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const cli = fileURLToPath(new URL('../bin/frinight.js', import.meta.url));
async function root(t) { const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'frinight-cli-')); t.after(() => fs.rm(dir, { recursive: true, force: true })); return dir; }
function run(dir, args = []) { return spawnSync(process.execPath, [cli, 'scan', '--claude-dir', dir, '--codex-home', dir, ...args], { encoding: 'utf8', cwd: dir, env: { ...process.env, FRINIGHT_NOW: '2026-11-20T13:03:11Z' } }); }
test('CLI JSON handles empty sources without writing report', async (t) => { const dir = await root(t), p = run(dir, ['--json']); assert.equal(p.status, 0, p.stderr); const r = JSON.parse(p.stdout); assert.equal(r.meta.empty, true); assert.equal(r.meta.range.localFrom, '2026-11-14'); assert.equal(r.share, null); await assert.rejects(fs.stat(path.join(dir, 'frinight-report.json'))); });
test('CLI full scan and zero-turn diagnostics use new contract', async (t) => { const dir = await root(t); await fs.mkdir(path.join(dir, 'sessions')); const file = path.join(dir, 'sessions', 'rollout-fixture.jsonl'); const rows = [{ type: 'session_meta', payload: { id: 's', cwd: '/private/secret' } }, { type: 'event_msg', payload: { type: 'user_message', message: '/clear' } }].map(o => ({ timestamp: '2026-11-19T18:17:00Z', ...o })); await fs.writeFile(file, rows.map(JSON.stringify).join('\n')); const p = run(dir); assert.equal(p.status, 0, p.stderr); assert.match(p.stdout, /没有你和它的对话回合/); const r = JSON.parse(await fs.readFile(path.join(dir, 'frinight-report.json'))); assert.equal(r.schemaVersion, 3); assert.equal(r.share, null); assert.equal(r.metrics.scale.slashCommands, 1); });
test('CLI invalid flags exit 2', () => { for (const args of [['--period', 'year'], ['--summary', 'ai'], ['--redact', '--summary', 'ai'], ['--timezone', 'Mars/Base']]) {
    const p = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
    assert.equal(p.status, 2, p.stderr);
} });
