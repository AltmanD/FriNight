import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { scanSources } from '../src/scan.js';
import { splitExec } from '../src/adapters/shared.js';
import { buildReport } from '../src/report/build.js';
const timestamp = '2026-11-19T18:17:00Z';
async function fixture(t, rows) { const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'frinight-boundary-')); t.after(() => fs.rm(dir, { recursive: true, force: true })); const file = path.join(dir, 'rollout-test.jsonl'); await fs.writeFile(file, rows.map(r => JSON.stringify({ timestamp, ...r })).join('\n')); return file; }
test('cumulative tokens subtract cached input once, including after first sample', async (t) => {
    const file = await fixture(t, [{ type: 'session_meta', payload: { id: 's' } }, ...[{ input_tokens: 1000, cached_input_tokens: 800, output_tokens: 10 }, { input_tokens: 1500, cached_input_tokens: 1200, output_tokens: 20 }].map(u => ({ type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: u } } }))]);
    const s = await scanSources({ extraPaths: [file], summary: 'facts' });
    const rows = s.events.filter(e => e.k === 'usage');
    assert.equal(rows.length, 2);
    assert.equal(rows.reduce((n, e) => n + e.usage.input, 0), 300);
    assert.equal(rows.reduce((n, e) => n + e.usage.cacheRead, 0), 1200);
});
test('subagent record ordinals skip replay and never create human prompts', async (t) => {
    const file = await fixture(t, [{ ordinal: 0, type: 'session_meta', payload: { id: 'child', thread_source: 'subagent', forked_from_id: 'parent', subagent_history_start_ordinal: 100 } }, { ordinal: 1, type: 'session_meta', payload: {id:'parent',thread_source:'user'} }, { ordinal: 2, type: 'response_item', payload: { type: 'function_call', name: 'exec_command', arguments: '{"cmd":"cat replay"}' } }, { ordinal: 100, type: 'event_msg', payload: { type: 'user_message', message: 'agent instruction' } }, { ordinal: 101, type: 'response_item', payload: { type: 'function_call', name: 'exec_command', arguments: '{"cmd":"rg own"}' } }]);
    const s = await scanSources({ extraPaths: [file], summary: 'facts' });
    assert.equal(s.events.filter(e => e.k === 'prompt').length, 0);
    const tool = s.events.filter(e => e.k === 'tool');
    assert.equal(tool.length, 1);
    assert.equal(tool[0].cmd, 'rg');
    assert.equal(tool[0].sid, 'parent');
    const r = buildReport({ scan: s, now: '2026-11-20T12:00:00Z' });
    assert.equal(r.metrics.scale.subagentRuns, 1);
});
test('source timezone declared after a wall-clock event applies retroactively', async (t) => {
    const file = await fixture(t, [{ type: 'session_meta', payload: { id: 's' } }, { timestamp: '2026-11-19T10:17:00', type: 'event_msg', payload: { type: 'user_message', message: '讨论' } }, { type: 'world_state', payload: { state: { environments: { timezone: 'America/Los_Angeles' } } } }]);
    const s = await scanSources({ extraPaths: [file], summary: 'facts' });
    const e = s.events.find(e => e.k === 'prompt');
    assert.equal(new Date(e.t).toISOString(), '2026-11-19T18:17:00.000Z');
    assert.equal(e.tzFallback, false);
});
test('exec literals never borrow subsequent commands or count quoted source code', () => {
    const a = splitExec('tools.exec_command({cmd: c}); tools.exec_command({cmd: "rg foo"});');
    assert.equal(a[0].cmd, '');
    assert.equal(a[1].cmd, 'rg');
    const b = splitExec('const s="tools.exec_command({cmd: x})"; tools.exec_command({cmd: "cat a"})');
    assert.equal(b.length, 1);
    assert.equal(b[0].cat, 'read');
});
test('nested subagents collapse to the original human session', async t => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'frinight-nested-'));
    t.after(() => fs.rm(dir, { recursive: true, force: true }));
    const records = [
        ['root', null], ['child', 'root'], ['grandchild', 'child'],
    ];
    for (const [id, parent] of records) {
        const rows = [{ timestamp, type: 'session_meta', payload: { id, ...(parent ? { thread_source: 'subagent', forked_from_id: parent, subagent_history_start_ordinal: 1 } : {}) } },
            { timestamp, ordinal: 1, type: 'response_item', payload: { type: 'function_call', name: 'exec_command', arguments: '{"cmd":"cat own"}' } }];
        await fs.writeFile(path.join(dir, id + '.jsonl'), rows.map(JSON.stringify).join('\n'));
    }
    const scan = await scanSources({ extraPaths: [dir], summary: 'facts' });
    assert.deepEqual([...new Set(scan.events.map(e => e.sid))], ['root']);
    const report = buildReport({ scan, now: '2026-11-20T12:00:00Z' });
    assert.equal(report.metrics.scale.sessions, 1);
    assert.equal(report.metrics.scale.toolCalls, 3);
    assert.equal(report.metrics.scale.subagentRuns, 2);
});
