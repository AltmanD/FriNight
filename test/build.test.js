import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReport } from '../src/report/build.js';
const now = '2026-11-20T13:03:11Z';
test('builds reusable empty scans in distinct timezones', () => {
    const scan = { sessions: [], events: [], warnings: {}, stats: {} };
    const before = structuredClone(scan);
    const east = buildReport({ scan, timezone: 'Asia/Shanghai', now });
    const west = buildReport({ scan, timezone: 'America/New_York', now });
    assert.equal(east.schemaVersion, 3);
    assert.equal(east.share, null);
    assert.equal(east.meta.empty, true);
    assert.equal(east.meta.range.timezone, 'Asia/Shanghai');
    assert.equal(west.meta.range.timezone, 'America/New_York');
    assert.notEqual(east.meta.range.from, west.meta.range.from);
    assert.deepEqual(scan, before);
});
test('同一份只读扫描可跨时区和隐私模式复用，本地时间按目标时区重新解释', () => {
    const session = Object.freeze({ id: 's', source: 'codex', cwd: '/work/Secret-Proj', title: '修复登录问题' });
    const events = [
        { sid: 's', src: 'codex', k: 'prompt', t: null, tzFallback: true, wallTime: '2026-11-19T23:30:00', text: '修复' },
        { sid: 's', src: 'codex', k: 'tool', t: Date.parse('2026-11-19T18:00:00Z'), cat: 'edit' },
    ];
    const scan = Object.freeze({ sessions: Object.freeze([session]), events: Object.freeze(events.map(Object.freeze)), warnings: Object.freeze({}) });
    const east = buildReport({ scan, now, timezone: 'Asia/Shanghai' });
    const west = buildReport({ scan, now, timezone: 'America/New_York', options: { redact: true } });
    assert.deepEqual(east.metrics.rhythm.daily[5], { date: '2026-11-19', turns: 1, toolCalls: 0 });
    assert.deepEqual(west.metrics.rhythm.daily[5], { date: '2026-11-19', turns: 1, toolCalls: 1 });
    assert.notEqual(east.metrics.rhythm.latest.occurredAt, west.metrics.rhythm.latest.occurredAt);
    assert.doesNotMatch(JSON.stringify(west), /Secret-Proj|修复登录问题/);
    assert.match(JSON.stringify(east.scenes), /修复登录问题/);
    assert.deepEqual(buildReport({ scan, now, timezone: 'Asia/Shanghai' }), east);
});

test('redact forces facts on reused scans and invalid inputs fail', () => {
    const scan = { sessions: [], events: [], warnings: {}, stats: {} };
    const report = buildReport({ scan, now, options: { redact: true, summary: 'titles' } });
    assert.equal(report.metrics.summary.mode, 'facts');
    assert.equal(report.meta.redact.locked, true);
    assert.throws(() => buildReport({ scan, now: 'invalid' }), /锚点/);
    assert.throws(() => buildReport({ scan, now, options: { summary: 'prompts' } }), /摘要/);
    assert.throws(() => buildReport({}), /scan/);
});
