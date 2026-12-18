import { latestSummary, taskSummary } from './summary.js';
import { matchPersonaCopy } from './persona-copy.js';
import { workdayKey } from '../time.js';
import { version } from '../version.js';
import { int as integer, tokens as tokenFormat, usd, pctLR } from '../format.js';
const percent = (a, b) => Math.round(b ? a / b * 100 : 0) + '%';
function clock(t, tz) { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t); }
function day(t, tz) { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t); }
export function buildView({ metrics: m, context = {}, range, timezone, now = Date.now(), options = {} }) {
    const empty = m.scale.sessions === 0, turns = m.scale.turns, mode = options.redact ? 'facts' : options.summary || 'titles';
    const meta = { brand: 'FriNight', generator: { name: 'frinight', version: options.version || version }, generatedAt: new Date(now).toISOString(), generatedDate: day(now, timezone), platform: process.platform, demo: !!options.demo, empty, redact: { locked: !!options.redact }, range: { kind: range.kind, from: range.from || new Date(range.fromMs).toISOString(), to: range.to || new Date(range.toMs).toISOString(), localFrom: range.localFrom, days: range.days, label: range.label, timezone } };
    const stats = empty ? [] : [{ key: 'sessions', display: integer(m.scale.sessions) }, { key: 'toolCalls', display: integer(m.scale.toolCalls) }];
    if (!empty && m.usage.tokens > 0)
        stats.push({ key: 'tokens', ...tokenFormat(m.usage.tokens) });
    if (!empty && m.cost.displayable)
        stats.push({ key: 'cost', label: m.cost.partial ? '部分估算花费' : '估算花费', display: usd(m.cost.usd), ...(m.cost.partial ? { detail: '仅含已计价用量，覆盖 ' + Math.round(m.cost.pricedTokenShare * 100) + '% Tokens。' } : {}) });
    const sessionNote = empty ? null : [...(m.sources || []).map(s => s.label + ' ' + integer(s.sessions)), '子代理和审核线程并入主会话'].join('；') + '。';
    const scenes = [{ id: 'scale', title: '规模', hero: { display: integer(turns), unit: '个回合' }, stats, sessionNote }];
    const sessionSource = context.sessions || context.sessionStats || context.perSession || [];
    const sessions = sessionSource instanceof Map ? [...sessionSource.values()] : sessionSource;
    m.summary = { mode, latestActivity: 'facts', latestDetail: 'facts', pie: [] };
    if (turns && m.rhythm.latest) {
        const latest = m.rhythm.latest;
        const session = context.latestSession || sessions.find(s => (s.sid || s.id) === (latest.sid || context.latestSid)) || {};
        const ev = (context.latestEvents || session.events || []).filter(e => !latest.workday || workdayKey(e.t, timezone) === latest.workday);
        const prompts = ev.filter(e => e.k === 'prompt' && !e.isSlash).sort((a, b) => a.t - b.t);
        const summary = latestSummary({ taskId: latest.taskId, title: session.title, turns: latest.sessionTurns || prompts.length || 1, firstTime: prompts.length ? clock(prompts[0].t, timezone) : latest.display, lastTime: prompts.length ? clock(prompts.at(-1).t, timezone) : latest.display, events: ev, mode });
        scenes.push({ id: 'rhythm', title: '节奏', latest: { display: latest.display, period: latest.period, activity: summary.activity, detail: summary.detail, occurredAt: latest.occurredAt, localDate: latest.localDate, timezone } });
        m.summary.latestActivity = summary.activityMode;
    }
    if (turns && m.tasks.items.length) {
        const shares = pctLR(m.tasks.items.map(item => item.sessions));
        const pie = m.tasks.items.map((item, i) => { const group = sessions.filter(s => (s.taskId || s.classification?.id || s.task?.id) === item.id); const summary = taskSummary({ sessions: group, events: group.flatMap(s => s.events || []), turns: item.turns, mode }); m.summary.pie.push(summary.mode); return { id: item.id, label: item.label, value: item.sessions, display: shares[i], sessionDisplay: integer(item.sessions) + ' 个会话', detail: summary.detail }; });
        scenes.push({ id: 'tasks', title: '任务', pie });
    }
    const c = m.collaboration, l = c.labels;
    const together = { id: 'together', title: '协作', ratio: c.D >= 5 ? { rightText: percent(l.default, c.D) } : null, split: { right: null, left: null } };
    if (c.D) {
        together.split.right = { label: '它直接做', display: integer(l.default) };
        together.split.left = { label: '你过目', display: integer(l.accept + l.modify + l.reject), sub: '调整 ' + integer(l.modify) + ' · 拒绝 ' + integer(l.reject) };
    }
    else {
        if (c.approvalRequests)
            together.split.right = { label: '它请你审批', display: integer(c.approvalRequests) };
        if (turns)
            together.split.left = { label: '你打断它', display: integer(c.interrupts), sub: turns >= 10 ? '每百回合 ' + String(Number((c.interrupts / turns * 100).toFixed(1))) + ' 次' : '共 ' + integer(turns) + ' 个回合' };
    }
    if (turns)
        together.sentiment = { counts: { praise: m.sentiment.praise, criticism: m.sentiment.criticism } };
    if (together.ratio || together.split.right || together.split.left || together.sentiment)
        scenes.push(together);
    if (turns) {
        const source = context.projects || [];
        const projects = m.projects.items.map((p, i) => ({ ...p, name: source[i]?.name || source.find(x => x.alias === p.alias)?.name || '未知项目' })).filter(p => p.turns > 0).slice(0, 4).map(p => ({ name: options.redact ? p.alias : p.name, alias: p.alias, turnsDisplay: integer(p.turns), display: percent(p.turns, turns) }));
        if (projects.length)
            scenes.push({ id: 'work', title: '项目', projects, highlights: m.longestSession ? [{ id: 'longest', display: m.longestSession.display }] : [] });
    }
    const id = empty ? 'resting' : turns < 5 ? 'steady' : m.persona.id;
    const copy = matchPersonaCopy(id, m, range.localFrom, range.kind === 'year');
    m.wish = { options: copy.options, index: copy.index };
    scenes.push({ id: 'you', title: '画像', persona: copy.persona, wish: { text: copy.options[copy.index], storageKey: 'frinight.wish.' + (options.demo ? 'demo.' : '') + (range.kind === 'year' ? 'year.' : '') + range.localFrom } });
    return { meta, scenes };
}
