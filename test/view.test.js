import test from 'node:test';
import assert from 'node:assert/strict';
import { buildView } from '../src/report/view.js';
const range = { fromMs: Date.parse('2026-11-13T16:00:00Z'), toMs: Date.parse('2026-11-20T16:00:00Z'), localFrom: '2026-11-14', label: '11月14日 – 11月20日' };
function metrics(turns = 0, sessions = 0) { return { scale: { turns, sessions, toolCalls: 0 }, usage: { tokens: 0 }, cost: { displayable: false }, rhythm: { activeDays: 0, latest: null, peakHour: null }, tasks: { items: [], classifiedSessions: 0 }, collaboration: { D: 0, labels: { default: 0, accept: 0, modify: 0, reject: 0 }, approvalRequests: 0, interrupts: 0 }, sentiment: { praise: 0, criticism: 0 }, projects: { items: [] }, persona: { id: 'steady' }, longestSession: null }; }
function view(m, options = {}, context = {}) { return buildView({ metrics: m, context, range, timezone: 'Asia/Shanghai', now: Date.parse('2026-11-20T13:03:11Z'), options }); }
test('empty and zero-turn reports have exact scene sets', () => {
    const a = view(metrics());
    assert.deepEqual(a.scenes.map(x => x.id), ['scale', 'you']);
    assert.equal(a.scenes[0].hero.display, '0');
    assert.equal(a.scenes[1].persona.id, 'resting');
    const m = metrics(0, 1);
    m.collaboration.approvalRequests = 2;
    const b = view(m);
    assert.deepEqual(b.scenes.map(x => x.id), ['scale', 'together', 'you']);
    assert.equal(b.scenes[1].split.left, null);
    assert.equal(b.scenes[2].persona.id, 'steady');
});
test('Codex low sample collaboration and project redact', () => {
    const m = metrics(3, 1);
    m.projects.items = [{ alias: '项目 A', turns: 3, sessions: 1 }];
    const v = view(m, { redact: true }, { projects: [{ name: 'secret' }] });
    const c = v.scenes.find(x => x.id === 'together');
    assert.equal(c.ratio, null);
    assert.equal(c.split.left.sub, '共 3 个回合');
    assert.equal(v.scenes.find(x => x.id === 'work').projects[0].name, '项目 A');
    assert.equal(v.meta.redact.locked, true);
});
test('task percentages and wishes are formatted without unresolved variables', () => {
    const m = metrics(30, 3);
    m.tasks = { classifiedSessions: 3, items: [{ id: 'coding', label: '写代码', sessions: 1, turns: 10 }, { id: 'reading', label: '阅读翻译', sessions: 1, turns: 10 }, { id: 'office', label: '办公文档', sessions: 1, turns: 10 }] };
    const v = view(m);
    assert.deepEqual(v.scenes.find(s => s.id === 'tasks').pie.map(x => x.display), ['34%', '33%', '33%']);
    assert.doesNotMatch(v.scenes.at(-1).wish.text, /[{}]/);
});
test('delegator uses the team line only with a subagent signal', () => {
    const m = metrics(25, 2);
    m.persona.id = 'delegator';
    const solo = view(m).scenes.at(-1);
    assert.ok(m.wish.index < 2);
    m.scale.subagentRuns = 1;
    const team = view(m).scenes.at(-1);
    assert.equal(team.wish.text, '我定方向，它们分头做。');
    assert.notEqual(solo.wish.text, team.wish.text);
    assert.equal(solo.wish.storageKey, team.wish.storageKey);
});
