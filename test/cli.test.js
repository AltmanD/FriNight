import test from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs, requireSources, summarize } from '../src/cli.js';
test('CLI rejects removed periods and unsupported summaries', () => { for (const flag of ['period', 'date', 'from', 'to'])
    assert.throws(() => parseArgs(['--' + flag, 'x']), { name: 'UsageError', message: '当前版本只统计最近 7 天，不支持 --' + flag }); assert.throws(() => parseArgs(['--summary', 'ai']), /尚未提供/); assert.throws(() => parseArgs(['--summary', 'other']), /只支持/); });
test('CLI timezone, ports, privacy and source options', () => { assert.throws(() => parseArgs(['--timezone', 'Mars/Base']), /时区无效/); assert.throws(() => parseArgs(['--port', '65536']), /整数/); const o = parseArgs(['scan', '--port', '0', '--redact', '--summary', 'titles', '--timezone', 'Asia/Tokyo', '--path', '.', '--path', 'test']); assert.equal(o.port, 0); assert.equal(o.summary, 'facts'); assert.equal(o.timezone, 'Asia/Tokyo'); assert.equal(o.extraPaths.length, 2); });
test('missing sources is a runtime failure', async () => { await assert.rejects(requireSources({ claudeDirs: ['/definitely-missing-frinight'], codexHomes: [], extraPaths: [] }), /没有在这台电脑上找到会话目录/); });
test('summary emits cost explanations and target timezone without paths', () => { const text = summarize({ meta: { range: { label: '测试范围', timezone: 'Asia/Shanghai' } }, metrics: { scale: { sessions: 1, turns: 2, toolCalls: 3 }, cost: { notes: ['模型未计价'] }, notes: ['规则推断'] } }); assert.match(text, /模型未计价/); assert.ok(text.trim().endsWith('按 Asia/Shanghai 统计：测试范围')); });
