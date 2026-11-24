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
test('redact forces facts on reused scans and invalid inputs fail', () => {
    const scan = { sessions: [], events: [], warnings: {}, stats: {} };
    const report = buildReport({ scan, now, options: { redact: true, summary: 'titles' } });
    assert.equal(report.metrics.summary.mode, 'facts');
    assert.equal(report.meta.redact.locked, true);
    assert.throws(() => buildReport({ scan, now: 'invalid' }), /锚点/);
    assert.throws(() => buildReport({ scan, now, options: { summary: 'prompts' } }), /摘要/);
    assert.throws(() => buildReport({}), /scan/);
});
