import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import { buildReport } from '../src/report/build.js';
import { sensitive, projectNameHashes } from '../src/report/share.js';
const now = '2026-11-20T13:03:11Z', t = Date.parse('2026-11-19T18:17:00Z');
async function appRenderer() { let code = await fs.readFile(new URL('../web/app.js', import.meta.url), 'utf8'); code = code.replace(/^import .*;\n/gm, '').replace(/\bboot\(\);\s*$/, ''); const node = { addEventListener() { }, querySelector() { return node; }, querySelectorAll() { return []; }, getAttribute() { }, classList: { add() { }, remove() { } } }; const context = vm.createContext({ document: { querySelector() { return node; }, querySelectorAll() { return []; }, addEventListener() { } }, window: { addEventListener() { } }, matchMedia: () => ({ matches: false, addEventListener() { } }), setTimeout, clearTimeout, console }); vm.runInContext(code, context); return r => { context.input = r; return vm.runInContext('report=input; redact=report.meta.redact.locked; report.scenes.map(s=>renderers[s.id](s,s.id)).join("\\n")', context); }; }
test('every supported report state renders without missing strings or fallback placeholders', async () => {
    const render = await appRenderer();
    const base = { sessions: [{ id: 's', source: 'codex', cwd: '/work/app' }], warnings: {} };
    const inputs = [[], [{ k: 'tool', cat: 'read' }], [{ k: 'approval_request' }], [{ k: 'prompt', text: '讨论' }], [{ k: 'prompt', text: '修复报错' }, { k: 'tool', cat: 'edit', ext: 'ts' }]];
    for (const events of inputs) {
        const report = buildReport({ scan: { ...base, events: events.map(e => ({ t, sid: 's', src: 'codex', ...e })) }, now });
        const html = render(report);
        assert.doesNotMatch(html, /undefined|NaN|\[object Object\]|>null<|—|暂无更多记录|这次会话暂时没有内容摘要/);
    }
});
test('browser sensitive checks exactly match generator and project hashes block edited wishes', async () => {
    const code = await fs.readFile(new URL('../web/share.js', import.meta.url), 'utf8');
    const start = code.indexOf('function sensitive('), end = code.indexOf('\nfunction fit(', start);
    const ctx = vm.createContext({ crypto: webcrypto, TextEncoder });
    vm.runInContext(code.slice(start, end), ctx);
    for (const sample of ['/', '~', '\\', '@', 'A:', '23:00', '说明：', 'www.', 'sk-', 'AKIA', 'akia', 'a'.repeat(32), '下周加油', 'task-list', 'readme', '好的', 'foo', 'gpt-5', 'user', 'home', 'nice', 'desk-top', 'https:', 'http:', 'xoxb-', 'xoxp-', 'ghp_', 'github_pat_', 'abcdef', '01234567890123456789012345678901']) {
        ctx.sample = sample;
        assert.equal(vm.runInContext('sensitive(sample)', ctx), sensitive(sample));
    }
    ctx.hashes = projectNameHashes(['Secret-Proj']);
    ctx.wish = '下周继续搞 Secret-Proj';
    assert.equal(await vm.runInContext('checkWish(wish,hashes)', ctx), null);
    ctx.wish = '下周继续加油';
    assert.equal(await vm.runInContext('checkWish(wish,hashes)', ctx), '下周继续加油');
    assert.match(code, /tokens: \['消耗了', 'Tokens'\]/);
    assert.match(code, /toolCalls: \['调用了', '次工具'\]/);
});
test('partial cost and active session scope are explicit in the report, webpage and share data', async () => {
    const render = await appRenderer();
    const report = buildReport({ scan: {
        sessions: [{ id: 's', source: 'codex' }], warnings: {},
        events: [
            { k: 'prompt', text: '讨论' },
            { k: 'usage', model: 'gpt-5', usage: { input: 200000 } },
            { k: 'usage', model: 'unknown', usage: { input: 800000 } },
        ].map(e => ({ t, sid: 's', src: 'codex', ...e })),
    }, now });
    assert.equal(report.metrics.cost.usd, .25);
    assert.equal(report.metrics.cost.pricedTokenShare, .2);
    assert.equal(report.metrics.cost.partial, true);
    assert.equal(report.share.stats.find(s => s.key === 'cost').label, '部分估算花费');
    assert.equal(report.share.stats.find(s => s.key === 'cost').display, '$0.25');
    const html = render(report);
    assert.match(html, /部分估算花费/);
    assert.match(html, /覆盖 20% Tokens/);
    assert.match(html, /本周活跃主会话/);
    assert.match(html, /Codex 1；子代理和审核线程并入主会话/);
    assert.match(report.metrics.notes.join('\n'), /仅含已计价用量/);
});
