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
test('CLI invalid flags exit 2', () => { for (const args of [['--period', 'month'], ['--year', 'oops'], ['--period', 'week', '--year', '2025'], ['--summary', 'ai'], ['--redact', '--summary', 'ai'], ['--timezone', 'Mars/Base']]) {
    const p = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
    assert.equal(p.status, 2, p.stderr);
} });

test('CLI、报告生成器和静态演示使用当前包版本', async t => {
    const dir = await root(t);
    const read = async file => JSON.parse(await fs.readFile(new URL(file, import.meta.url), 'utf8'));
    const { version } = await read('../package.json');
    const demo = await read('../web/demo-report.json');
    const { generateDemo } = await import('../scripts/gen-demo.js');
    const { report } = await generateDemo({ root: dir, writeWeb: false });
    for (const flag of ['--version', '--help']) {
        const result = spawnSync(process.execPath, [cli, flag], { cwd: dir, encoding: 'utf8' });
        assert.equal(result.status, 0, result.stderr);
        if (flag === '--version') assert.equal(result.stdout.trim(), `frinight ${version}`);
        else assert.ok(result.stdout.startsWith(`FriNight ${version} ·`));
    }
    const scan = run(dir, ['--json']);
    assert.equal(scan.status, 0, scan.stderr);
    for (const r of [demo, report, JSON.parse(scan.stdout)]) assert.equal(r.meta.generator.version, version);
});

async function fixture(dir) {
    const folder = path.join(dir,'sessions');
    await fs.mkdir(folder);
    const rows = [
        { type:'session_meta', payload:{id:'private-id',cwd:'/secret/HiddenProject'} },
        { type:'event_msg', payload:{ type:'user_message',message:'隐藏的对话原文' } },
    ];
    await fs.writeFile(path.join(folder,'rollout-local.jsonl'), rows.map(row => JSON.stringify({timestamp:'2026-11-19T14:00Z',...row})).join('\n'));
}

test('CLI 年报独立落盘，view 复用原年份，未来年份报使用错误', async t => {
    const dir = await root(t);
    await fixture(dir);
    const current = run(dir,['--period','year']);
    assert.equal(current.status,0,current.stderr);
    const report = JSON.parse(await fs.readFile(path.join(dir,'frinight-year-2026.json')));
    assert.equal(report.metrics.scale.turns,1);
    assert.equal(report.meta.range.days,324);
    assert.equal(run(dir,['--year=2025']).status,0);
    const old = spawnSync(process.execPath,[cli,'view','--year','2025','--json','--claude-dir',dir,'--codex-home',dir],
        {cwd:dir,encoding:'utf8',env:{...process.env,FRINIGHT_NOW:'2026-11-20T13:03:11Z'}});
    assert.equal(old.status,0,old.stderr);
    assert.equal(JSON.parse(old.stdout).meta.range.label,'2025 年度回顾');
    assert.equal(run(dir,['--year','2027']).status,2);
    assert.deepEqual((await fs.readdir(dir)).sort(),['frinight-year-2025.json','frinight-year-2026.json','sessions']);
});

test('CLI 默认保存脱敏周报，JSON 与 no-history 隔离，档案目录不可写时保留主报告', async t => {
    const dir = await root(t);
    await fixture(dir);
    const rootPath = path.join(dir,'.frinight-history');
    for (const flag of ['--json','--no-history']) {
        const result = run(dir,[flag]);
        assert.equal(result.status,0,result.stderr);
        await assert.rejects(fs.stat(rootPath), {code:'ENOENT'});
    }
    for (let i=0;i<2;i++) assert.equal(run(dir).status,0);
    const [scope] = await fs.readdir(rootPath);
    const names = await fs.readdir(path.join(rootPath,scope));
    assert.equal(names.length,1);
    const text = await fs.readFile(path.join(rootPath,scope,names[0]),'utf8');
    assert.doesNotMatch(text,/HiddenProject|secret|隐藏的对话原文|private-id/);
    assert.equal(JSON.parse(text).metrics.scale.turns,1);
    const blocked = await root(t);
    await fixture(blocked);
    await fs.writeFile(path.join(blocked,'.frinight-history'),'occupied');
    const generated = run(blocked);
    assert.equal(generated.status,0);
    assert.match(generated.stderr,/档案保存失败/);
    assert.equal(JSON.parse(await fs.readFile(path.join(blocked,'frinight-report.json'))).metrics.scale.turns,1);
});
