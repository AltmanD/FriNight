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
test('completed user items provide a fallback without duplicating other message representations', async t => {
    const message = { type: 'message', role: 'user', content: [{ text: '继续' }] };
    const item = { type: 'item_completed', item: { type: 'UserMessage', content: [{ type: 'text', text: '继续' }] } };
    const file = await fixture(t, [
        { type: 'session_meta', payload: { id: 's' } },
        { type: 'event_msg', payload: { type: 'task_started' } },
        { type: 'response_item', payload: message },
        { type: 'event_msg', payload: { type: 'user_message', message: '继续' } },
        { type: 'event_msg', payload: item },
        { timestamp: '2026-11-19T18:18:00Z', type: 'event_msg', payload: { type: 'task_started' } },
        { timestamp: '2026-11-19T18:18:00Z', type: 'event_msg', payload: item },
        { timestamp: '2026-11-19T18:18:00Z', type: 'response_item', payload: message },
    ]);
    const scan = await scanSources({ extraPaths: [file], summary: 'facts' });
    const prompts = scan.events.filter(e => e.k === 'prompt');
    assert.deepEqual(prompts.map(e => e.text), ['继续', '继续']);
    assert.deepEqual(prompts.map(e => new Date(e.t).toISOString()), ['2026-11-19T18:17:00.000Z', '2026-11-19T18:18:00.000Z']);
    assert.equal(buildReport({ scan, now: '2026-11-20T12:00:00Z' }).metrics.scale.turns, 2);
});
test('a main session with only a completed user item is counted and internal items are excluded', async t => {
    const file = await fixture(t, [
        { type: 'session_meta', payload: { id: 's' } },
        { type: 'event_msg', payload: { type: 'item_completed', item: { type: 'UserMessage', content: [{ type: 'text', text: '帮我检查项目' }] } } },
        { type: 'event_msg', payload: { type: 'item_completed', item: { type: 'UserMessage', content: [{ type: 'text', text: '<environment_context>injected</environment_context>' }] } } },
    ]);
    const scan = await scanSources({ extraPaths: [file], summary: 'facts' });
    const report = buildReport({ scan, now: '2026-11-20T12:00:00Z' });
    assert.equal(report.metrics.scale.sessions, 1);
    assert.equal(report.metrics.scale.turns, 1);
});
test('guardian reviews without an own-history boundary never create human turns or replay events', async t => {
    const file = await fixture(t, [
        { type: 'session_meta', payload: { id: 'review', thread_source: 'guardian_review', source: { subagent: { other: 'guardian' } }, parent_thread_id: 'parent' } },
        { type: 'event_msg', payload: { type: 'task_started' } },
        { type: 'response_item', payload: { type: 'message', role: 'user', content: [{ text: 'replayed question' }, { text: 'internal review context' }] } },
        { type: 'event_msg', payload: { type: 'item_completed', item: { type: 'UserMessage', content: [{ text: 'internal review context' }] } } },
        { type: 'response_item', payload: { type: 'function_call', name: 'exec_command', arguments: '{"cmd":"cat replay"}' } },
        { type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: { input_tokens: 100, output_tokens: 10 } } } },
    ]);
    const scan = await scanSources({ extraPaths: [file], summary: 'facts' });
    assert.deepEqual(scan.events, []);
    assert.equal(scan.sessions[0].isSidechain, true);
    assert.equal(scan.sessions[0].parentSessionId, 'parent');
    const report = buildReport({ scan, now: '2026-11-20T12:00:00Z' });
    assert.equal(report.metrics.scale.sessions, 0);
    assert.equal(report.metrics.scale.turns, 0);
    assert.equal(report.metrics.scale.subagentRuns, 1);
});
test('review subagents map top-level parents and count only events after their own-history boundary', async t => {
    const file = await fixture(t, [
        { ordinal: 0, type: 'session_meta', payload: { id: 'review', thread_source: 'guardian_review', source: { subagent: { other: 'guardian' } }, parent_thread_id: 'parent', subagent_history_start_ordinal: 10 } },
        { ordinal: 1, type: 'response_item', payload: { type: 'function_call', name: 'exec_command', arguments: '{"cmd":"cat replay"}' } },
        { ordinal: 10, type: 'event_msg', payload: { type: 'user_message', message: 'internal review task' } },
        { ordinal: 10, type: 'event_msg', payload: { type: 'item_completed', item: { type: 'UserMessage', content: [{ text: 'internal review task' }] } } },
        { ordinal: 11, type: 'response_item', payload: { type: 'function_call', name: 'exec_command', arguments: '{"cmd":"rg own"}' } },
        { ordinal: 12, type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: { input_tokens: 100, cached_input_tokens: 80, output_tokens: 10 } } } },
    ]);
    const scan = await scanSources({ extraPaths: [file], summary: 'facts' });
    assert.equal(scan.events.filter(e => e.k === 'prompt').length, 0);
    assert.deepEqual(scan.events.filter(e => e.k === 'tool').map(e => [e.sid, e.cmd]), [['parent', 'rg']]);
    assert.deepEqual(scan.events.find(e => e.k === 'usage').usage, { input: 20, output: 10, cacheRead: 80, cacheWrite: 0 });
    assert.equal(scan.sessions[0].parentSessionId, 'parent');
    const report = buildReport({ scan, now: '2026-11-20T12:00:00Z' });
    assert.equal(report.metrics.scale.sessions, 1);
    assert.equal(report.metrics.scale.toolCalls, 1);
    assert.equal(report.metrics.scale.turns, 0);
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
