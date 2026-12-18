import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { buildReport, buildReportBundle } from '../src/report/build.js';
import { resolveRange } from '../src/report/period.js';
import { createHistory } from '../src/report/history.js';
import { createServer, listen } from '../src/server.js';

const now = '2026-01-03T15:00:00Z';
const source = { id: 'private-id', cwd: '/workspace/Secret-Project', title: '秘密任务标题', source: 'claude' };
const event = (time, props = {}) => ({ k: 'prompt', text: '对话原文', sid: source.id, src: 'claude', t: Date.parse(time), ...props });
const scan = { sessions: [source], events: [
    event('2025-12-20T15:59:59Z'), event('2025-12-20T16:00:00Z'),
    event('2025-12-24T10:00:00Z', { isSlash: true }), event('2025-12-26T10:00:00Z', { k: 'tool', cat: 'read' }),
    event('2025-12-27T15:59:59Z', { k: 'usage', usage: { input: 100, output: 200, cacheRead: 300, cacheWrite: 400 }, model: 'priced' }),
    event('2025-12-27T16:00:00Z'), event('2026-01-01T00:00:00Z'), event('2026-01-01T01:00:00Z'),
    event('2026-01-02T00:00:00Z'), event('2026-01-02T01:00:00Z'), event('2026-01-03T00:00:00Z', {k:'usage', model:'私有模型', usage:{input:10}}),
    event('2026-01-03T16:00:00Z'),
] };
const make = options => buildReport({ now, scan, options });
const pricing = { priced: { input: 1000, output: 1000, cacheRead: 1000, cacheWrite: 1000 } };

test('相邻七天跨年、边界、斜杠命令、缓存计价和当周去重', () => {
    const report = make({ pricing });
    assert.equal(report.metrics.scale.turns, 5);
    assert.deepEqual(report.metrics.comparison, { from: '2025-12-21', through: '2025-12-27', sessions: 1, turns: 1, toolCalls: 1, tokens: 1000, usd: 1 });
    assert.equal(make().metrics.comparison.usd, null);
    assert.doesNotMatch(JSON.stringify(report.share), /comparison|2025-12-21|private-id|Secret-Project/);
});

test('纽约夏令时跳时与回拨时，上周仍从当地午夜开始', () => {
    for (const [date, start, end] of [['2026-03-15', '2026-03-02T05:00Z', '2026-03-09T04:00Z'], ['2026-11-08','2026-10-26T04:00Z','2026-11-02T05:00Z']]) {
        const events = [start, end].flatMap(time => [event(time), { ...event(time), t: Date.parse(time) - 1 }]);
        const report = buildReport({ now: date + 'T12:00Z', timezone: 'America/New_York', scan: { sessions: [source], events } });
        assert.equal(report.metrics.comparison.turns, 2);
        assert.equal(report.metrics.scale.turns, 1);
    }
});

test('自然年按目标时区取到今天，过去闰年保留全年，不能查看未来', () => {
    const at = '2025-12-31T16:30Z';
    assert.equal(resolveRange({ kind: 'year', now: at }).days, 1);
    assert.equal(resolveRange({ kind: 'year', now: at, timezone: 'America/New_York' }).days, 365);
    const leap = resolveRange({ kind:'year', year:2024, now, timezone:'America/New_York' });
    assert.equal(leap.days, 366);
    assert.equal(leap.from, '2024-01-01T05:00:00.000Z');
    assert.equal(leap.to, '2025-01-01T05:00:00.000Z');
    for (const year of [1999, 2027, 2025.5, 'abc']) assert.throws(() => make({ year }), {name:'UsageError'});
});

test('年报按原始记录累计，月合计、最长连续天数、并列峰值和配文互相隔离', () => {
    const current = make({ period:'year' }), past = make({ year:2025 });
    assert.equal(current.meta.range.days, 3);
    assert.equal(current.metrics.scale.sessions, 1);
    assert.deepEqual(current.metrics.year, {
        months:[{ month:'2026-01', turns:4, toolCalls:0, days:2 }], days:2, longest:2,
        peak:{date:'2026-01-01',turns:2}, first:'2026-01-01', last:'2026-01-02',
    });
    assert.equal(past.metrics.year.months.length, 12);
    assert.equal(past.metrics.year.months.at(-1).turns, 3);
    assert.equal(past.metrics.year.months.at(-1).toolCalls, 1);
    assert.equal(past.metrics.comparison, undefined);
    assert.match(past.scenes.at(-1).wish.storageKey, /\.year\.2025-01-01$/);
    assert.doesNotMatch(JSON.stringify(past.share), /这周|这一周|下周|months|longest|comparison|Secret-Project/);
    assert.deepEqual(Object.keys(past.share), Object.keys(make().share));
    const empty = make({ year:2024 });
    assert.equal(empty.metrics.year.peak, null);
    assert.equal(empty.share, null);
    assert.match(empty.metrics.notes.join(''), /保留/);
});

async function store(t) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'frinight-history-'));
    t.after(() => fs.rm(dir, { recursive:true, force:true }));
    const file = path.join(dir, 'report.json');
    const history = createHistory(file, {claudeDirs:[dir]});
    return {dir, file, history};
}

test('脱敏快照可跨重启读取，同日原子更新，隔离不同输出、来源和时区', async t => {
    const {dir, file, history} = await store(t);
    const {report, archive} = buildReportBundle({ now, scan }, true);
    assert.match(JSON.stringify(report.scenes), /秘密任务标题/);
    assert.match(JSON.stringify(report.scenes), /Secret-Project/);
    assert.doesNotMatch(JSON.stringify(archive), /秘密任务标题|私有模型|Secret-Project|workspace|private-id|对话原文|活动摘要来自会话标题/);
    assert.equal(archive.meta.redact.locked, true);
    assert.deepEqual(archive.share, report.share);
    await assert.rejects(history.save(report));
    const ids = await Promise.all([history.save(archive), history.save(archive)]);
    assert.equal(ids[0], ids[1]);
    const reopened = createHistory(file, {claudeDirs:[dir]});
    assert.equal((await reopened.list()).length, 1);
    assert.deepEqual(await reopened.load(ids[0]), archive);
    assert.equal(await reopened.load('../report'), null);
    assert.deepEqual(await createHistory(file, {codexHomes:[dir]}).list(), []);
    assert.deepEqual(await createHistory(file + '.other', {claudeDirs:[dir]}).list(), []);
    await history.save(buildReportBundle({ now, scan, timezone:'Asia/Tokyo' }, true).archive);
    assert.equal((await history.list()).length, 2);
    const root = path.join(dir,'.frinight-history'), [scope] = await fs.readdir(root);
    await fs.writeFile(path.join(root,scope,ids[0]+'.json'), '{broken');
    assert.equal(await reopened.load(ids[0]), null);
    assert.equal((await reopened.list()).length, 1);
});

test('空周、演示与年报不归档，目录不可用时保留已有文件', async t => {
    const {history,dir} = await store(t);
    for (const args of [{ options:{demo:true} }, { options:{year:2025} }, { scan:{events:[],sessions:[]} }])
        assert.equal(buildReportBundle({now, scan, ...args},true).archive, undefined);
    const base = path.join(dir,'.frinight-history');
    await fs.writeFile(base, 'existing');
    await assert.rejects(history.save(buildReportBundle({now,scan},true).archive));
    assert.equal(await fs.readFile(base,'utf8'),'existing');
});

test('目录只显示日期与汇总，按年份缓存，读取档案保持原时区与分享一致', async t => {
    const {history} = await store(t);
    const {report,archive} = buildReportBundle({now,scan},true);
    const id = await history.save(archive);
    let builds = 0;
    const server = createServer({report, scan, now, history, build: args => { builds++; return buildReport(args); }});
    const port = await listen(server,0);
    t.after(() => { server.close(); server.closeAllConnections(); });
    const request = q => fetch(`http://127.0.0.1:${port}/${q}`);
    const body = async q => (await request(q)).json();
    const list = await body('library.json');
    assert.equal(list.entries[0].id,id);
    assert.doesNotMatch(JSON.stringify(list), /Secret|工作|秘密|workspace|projectNameHashes/);
    for (const [query, expected] of [['?year=2025',make({year:2025})],['?period=year',make({period:'year'})],['?period=week',report],['?archive='+id+'&tz=America/New_York',archive]]) {
        assert.deepEqual(await body('report.json'+query),expected);
        assert.deepEqual(await body('share.json'+query),expected.share);
    }
    assert.equal(builds,2);
    for (const q of ['year=2027','year=2024&year=2025','period=week&year=2025','period=month','archive=..%2Ffoo','archive='+id+'&year=2025'])
        assert.equal((await request('report.json?'+q)).status,400,q);
    assert.equal((await request('share.json?archive=2001-01-01-aaaaaaaaaaaaaaaa')).status,404);
});
