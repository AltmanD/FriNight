import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanTitle, latestSummary, taskSummary } from '../src/report/summary.js';
test('titles normalize and reject secrets before truncation', () => {
    assert.equal(cleanTitle('  「修复登录」  '), '修复登录');
    for (const title of ['修复 /home/a/app/src', 'HTTPS://example.com', 'sk-abcdef', 'bob@example.com', '前端/后端/联调'])
        assert.equal(cleanTitle(title), '');
    assert.equal(cleanTitle('前端/后端'), '前端/后端');
    assert.equal(cleanTitle('整理 akia 笔记'), '整理 akia 笔记');
    assert.equal(Array.from(cleanTitle('长'.repeat(21))).length, 20);
});
test('summary facts covers counts and tool tie ordering', () => {
    assert.equal(latestSummary({ turns: 1 }).detail, '这次会话只聊了 1 个回合。');
    assert.equal(latestSummary({ turns: 2, firstTime: '23:41', lastTime: '02:17', events: [{ k: 'tool', cat: 'edit' }] }).detail, '这次会话从 23:41 聊到 02:17，共 2 个回合，主要在改文件。');
    assert.equal(taskSummary({ turns: 3, events: [{ k: 'tool', cat: 'read' }, { k: 'tool', cat: 'edit' }] }).detail, '共 3 个回合，主要在改文件和读文件。');
});
test('titles deduplicate and use counts for wording', () => {
    const sessions = [{ sid: 'a', turns: 2, title: '修复登录' }, { sid: 'b', turns: 2, title: '修复登录' }, { sid: 'c', turns: 1, title: '完善页面' }];
    assert.equal(taskSummary({ sessions }).detail, '包括「修复登录」「完善页面」等');
    assert.equal(taskSummary({ sessions, mode: 'facts' }).detail, '以对话为主，没有动用工具。');
});
