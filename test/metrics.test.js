import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReport } from '../src/report/build.js';
import { classifySession } from '../src/metrics/classify.js';
import { buildPersona } from '../src/metrics/persona.js';
import { activeDuration } from '../src/metrics/index.js';
const now = '2026-11-20T13:03:11Z', t = Date.parse('2026-11-19T18:17:00Z');
const event = (k, extra = {}) => ({ k, t, sid: 's', src: 'codex', ...extra });
const scan = events => ({ sessions: [{ id: 's', source: 'codex', cwd: '/home/alice/Secret-Proj', title: '修复登录问题' }], events, warnings: {} });
test('classification covers translation priority, code ties, office and pure dialogue', () => {
    const cases = [['帮我修复登录报错', Array(3).fill({ k: 'tool', cat: 'edit', ext: 'ts' }), 'coding', '高'], ['翻译这篇文档，保存成 md', [{ k: 'tool', cat: 'edit', ext: 'md' }], 'reading', '高'], ['修复翻译文件里的报错', Array(3).fill({ k: 'tool', cat: 'edit', ext: 'json' }), 'coding', '高'], ['Translate this doc into Chinese', [], 'reading', '高'], ['Need a translation of this page', [], 'reading', '高'], ['你好', [], 'discussion', '低'], ['你好', Array(3).fill({ k: 'tool', cat: 'shell', cmd: 'git' }), 'other', '低'], ['做一份季度汇报 PPT', [{ k: 'tool', cat: 'shell', officeExts: ['pptx'] }], 'office', '高'], ['润色这篇周报', [{ k: 'tool', cat: 'edit', ext: 'md' }], 'writing', '高'], ['看看这个报错', [{ k: 'tool', cat: 'edit', ext: 'ts' }, ...Array(2).fill({ k: 'tool', cat: 'read' })], 'coding', '中']];
    for (const [text, tools, id, confidence] of cases) {
        const actual = classifySession({ events: [{ k: 'prompt', text }, ...tools] });
        assert.equal(actual.id, id, text);
        assert.equal(actual.confidence, confidence, text);
    }
});
test('activity union ignores idle gaps and does not double count parallel events', () => {
    assert.equal(activeDuration([event('prompt'), event('tool'), event('result', { t: t + 60000 }), event('usage', { t: t + 1800000 })]), 180000);
});
test('turns, slash commands, source usage and redaction build through all layers', () => {
    const events = [event('prompt', { text: '/clear', isSlash: true }), event('prompt', { text: '/review 看下 PR', isSlash: false }), event('tool', { cat: 'read' }), event('usage', { model: 'gpt-5', usage: { input: 200000, cacheRead: 800000, cacheWrite: 0, output: 50000 } })];
    const r = buildReport({ scan: scan(events), now });
    assert.equal(r.metrics.scale.turns, 1);
    assert.equal(r.metrics.scale.slashCommands, 1);
    assert.equal(r.metrics.usage.tokens, 1050000);
    assert.equal(r.metrics.cost.usd, .85);
    assert.equal(r.scenes.find(s => s.id === 'rhythm').latest.display, '02:17');
    assert.equal(r.share.stats.length, 4);
    assert.equal(r.privacy.projectNameHashes.length, 1);
    const red = buildReport({ scan: scan(events), now, options: { redact: true } });
    assert.doesNotMatch(JSON.stringify(red), /Secret-Proj|alice|登录问题/);
    assert.equal(red.metrics.summary.mode, 'facts');
    assert.deepEqual(red.privacy, r.privacy);
});
test('ambiguous wall records count but never rank in clock-dependent metrics', () => {
    const events = [event('prompt', { t: null, tzFallback: true, wallTime: '2026-11-01T01:30:00', text: '讨论' })];
    const r = buildReport({ scan: scan(events), now: '2026-11-03T12:00:00Z', timezone: 'America/New_York' });
    assert.equal(r.metrics.scale.turns, 1);
    assert.equal(r.metrics.rhythm.activeDays, 1);
    assert.equal(r.metrics.rhythm.latest, null);
    assert.equal(r.metrics.rhythm.nightShare, null);
    assert.equal(r.metrics.warnings.ambiguous, 1);
});
test('每日统计按当地午夜分界，缺少的日期补零，最晚收工仍按凌晨五点分界', () => {
    const at = (timestamp, k = 'prompt', extra = {}) => event(k, { text: '讨论', t: Date.parse(timestamp), ...extra });
    const events = [
        at('2026-11-13T15:59:59Z'), at('2026-11-13T16:00:00Z', 'tool'),
        at('2026-11-19T15:59:59Z'), at('2026-11-19T16:00:00Z'),
        at('2026-11-19T20:59:59Z'), at('2026-11-19T21:00:00Z'),
        at('2026-11-20T01:00:00Z', 'prompt', { text: '/clear', isSlash: true }),
        at('2026-11-20T15:59:59Z', 'tool'), at('2026-11-20T16:00:00Z', 'tool'),
    ];
    const { metrics: { rhythm, scale }, share } = buildReport({ scan: scan(events.reverse()), timezone: 'Asia/Shanghai', now });
    assert.deepEqual(rhythm.daily, [0, 0, 0, 0, 0, 1, 3].map((turns, i) => ({
        date: `2026-11-${14 + i}`, turns, toolCalls: i === 0 || i === 6 ? 1 : 0,
    })));
    for (const key of ['turns', 'toolCalls']) assert.equal(rhythm.daily.reduce((n, d) => n + d[key], 0), scale[key]);
    assert.equal(rhythm.latest.display, '04:59');
    assert.equal(rhythm.latest.workday, '2026-11-19');
    assert.equal(rhythm.latest.sessionTurns, 3);
    assert.doesNotMatch(JSON.stringify(share), /daily|2026-11-19/);
});

test('夏令时跳时与回拨都保留七个自然日，不确定时刻只计入日期和总量', () => {
    for (const [date, hour, warning, end] of [
        ['2026-03-08', '02', 'nonexistent', '2026-03-11'], ['2026-11-01', '01', 'ambiguous', '2026-11-04'],
    ]) {
        const events = ['prompt', 'tool'].map(k => event(k, { text: '讨论', t: null, tzFallback: true, wallTime: `${date}T${hour}:30:00` }));
        const { metrics: { rhythm, warnings } } = buildReport({ scan: scan(events), now: `${end}T12:00:00Z`, timezone: 'America/New_York' });
        assert.deepEqual(rhythm.daily.map(d => d.date), Array.from({ length: 7 }, (_, i) =>
            new Date(Date.parse(date) + (i - 3) * 86400000).toISOString().slice(0, 10)));
        assert.deepEqual(rhythm.daily[3], { date, turns: 1, toolCalls: 1 });
        assert.equal(rhythm.latest, null);
        assert.equal(rhythm.peakHour, null);
        assert.equal(warnings[warning], 2);
    }
});

test('只统计周期内执行或被本周事件引用的子代理，缺失文件名不构成引用', () => {
    const input = scan([event('prompt', { text: '讨论' }), event('tool', { subagentId: 'child.log' }), event('tool', { subagentId: 'b' })]);
    for (const child of [{ id: 'a', file: 'child.log' }, { id: 'b' }, { id: 'c', startedAt: t, endedAt: t }, { id: 'd' }]) {
        input.sessions.push({ parentSessionId: 's', isSidechain: true, startedAt: 0, endedAt: 1, ...child });
    }
    assert.equal(buildReport({ scan: input, now }).metrics.scale.subagentRuns, 3);
});

test('reviewer criticism independent of low-sample rejection', () => {
    const x = { turns: 20, D: 3, labels: { reject: 1 }, criticismRate: 12, rejectRate: 20 };
    assert.equal(buildPersona(x).id, 'reviewer');
    assert.equal(buildPersona({ ...x, criticismRate: 5 }).id, 'steady');
});
test('weekly activity selects the new personas through the report and share pipeline', () => {
    function reportFor(counts, directories, text) {
        const sessions = counts.map((_, i) => ({ id: String(i), source: 'codex', cwd: directories[i] }));
        const events = counts.flatMap((count, i) => Array.from({ length: count }, () =>
            event('prompt', { sid: sessions[i].id, text })));
        return buildReport({ scan: { sessions, events }, now });
    }
    const cases = [
        [[20], ['/a'], '讨论方案', 'deepdiver', true],
        [[19], ['/a'], '讨论方案', 'steady', false],
        [[5, 5, 5], ['/a', '/b', '/c'], '讨论方案', 'multitasker', false],
        [[5, 5, 5], ['/a', '/b', ''], '讨论方案', 'steady', false],
        [[4, 3, 3], ['/a', '/a', '/a'], '翻译这篇文档', 'reader', true],
        [[2, 2, 2], ['/a', '/a', '/a'], '翻译这篇文档', 'steady', false],
    ];
    for (const [counts, directories, text, id, contextual] of cases) {
        const report = reportFor(counts, directories, text);
        const scene = report.scenes.at(-1);
        assert.equal(report.metrics.persona.id, id);
        assert.equal(scene.persona.id, id);
        assert.equal(report.share.persona.name, scene.persona.name);
        assert.equal(report.share.wish.text, scene.wish.text);
        assert.equal(report.metrics.wish.index === 2, contextual);
        assert.equal(reportFor(counts, directories, text).share.wish.text, scene.wish.text);
    }
});
test('equal persona scores use the documented candidate order', () => {
    assert.equal(buildPersona({ turns: 20, maxSessionTurns: 20, readingSessions: 3, promptSessions: 3 }).id, 'deepdiver');
});
test('six task categories always sum to 100 and other stays last', () => {
    const sessions = [], events = [];
    const prompts = ['修复报错', '翻译', '讨论方案', '制作 PPT', '润色文档', '你好'];
    for (let i = 0; i < 6; i++) {
        sessions.push({ id: String(i), source: 'codex', cwd: '/work/p' });
        events.push(event('prompt', { sid: String(i), text: prompts[i] }));
        if (i === 5)
            for (let j = 0; j < 3; j++)
                events.push(event('tool', { sid: String(i), cat: 'shell', cmd: 'git' }));
    }
    const r = buildReport({ scan: { sessions, events, warnings: {} }, now });
    const pie = r.scenes.find(s => s.id === 'tasks').pie;
    assert.equal(pie.length, 6);
    assert.equal(pie.at(-1).id, 'other');
    assert.equal(pie.reduce((n, p) => n + parseInt(p.display), 0), 100);
});
