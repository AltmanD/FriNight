import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { scanSources } from '../src/scan.js';
import { toolDetails, splitExec, usageFrom } from '../src/adapters/shared.js';
test('tool command categories, office files and wrapper splitting', () => {
    assert.equal(toolDetails('exec_command', { cmd: 'cat a.js' }).cat, 'read');
    assert.equal(toolDetails('exec_command', { cmd: 'npm test 2>&1 | tail -20' }).cat, 'shell');
    assert.equal(toolDetails('exec_command', { cmd: 'cat a > b.js' }).cat, 'edit');
    assert.deepEqual(toolDetails('shell', { command: ['bash', '-lc', 'pandoc a.md -o b.docx'] }).officeExts, ['docx']);
    assert.equal(splitExec('await tools.exec_command({cmd:"rg hello"}); await tools.apply_patch("*** Add File: a.js")').length, 2);
    assert.deepEqual(usageFrom({ input_tokens: 100, cached_input_tokens: 70, output_tokens: 4 }), { input: 30, output: 4, cacheRead: 70, cacheWrite: 0 });
});
test('titles, repeated prompts across turns, and privacy switch', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'frinight-adapter-'));
    try {
        await fs.mkdir(path.join(root, 'sessions'));
        const rows = [{ type: 'session_meta', payload: { id: 'one', cwd: '/work/project' } }, { type: 'event_msg', payload: { type: 'task_started' } }, { type: 'event_msg', payload: { type: 'user_message', message: 'continue' } }, { type: 'response_item', payload: { type: 'message', role: 'user', content: [{ text: 'continue' }] } }, { type: 'event_msg', payload: { type: 'task_started' } }, { type: 'event_msg', payload: { type: 'user_message', message: 'continue' } }];
        await fs.writeFile(path.join(root, 'sessions', 'rollout-one.jsonl'), rows.map((r, i) => JSON.stringify({ timestamp: new Date(Date.UTC(2026, 10, 20, 12, 0, i)).toISOString(), ...r })).join('\n'));
        await fs.writeFile(path.join(root, 'session_index.jsonl'), JSON.stringify({ id: 'one', thread_name: 'A title' }));
        const scan = await scanSources({ codexHomes: [root] });
        assert.equal(scan.events.filter(e => e.k === 'prompt').length, 2);
        assert.equal(scan.sessions[0].title, 'A title');
        assert.equal((await scanSources({ codexHomes: [root], redact: true })).sessions[0].title, undefined);
    }
    finally {
        await fs.rm(root, { recursive: true, force: true });
    }
});
