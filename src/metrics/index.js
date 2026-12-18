import { classifySession, TASKS } from './classify.js';
import { classifyPrompt, emptySentiment } from './sentiment.js';
import { buildCost } from './pricing.js';
import { buildPersona } from './persona.js';
import { projectKey, projectName } from '../paths.js';
import { zonedParts, dateKey, clock, workday, timePeriod, addCalendarDays } from '../time.js';
import { dur } from '../format.js';
const ACTIVITY = new Set(['prompt', 'tool', 'result', 'assistant', 'usage']);
const ratio = (a, b) => b ? Math.round(a / b * 1000) / 10 : null;
export function activeDuration(events) {
    return sortedDuration([...events].sort((a, b) => a.t - b.t));
}
function sortedDuration(events) {
    let total = 0, previous;
    for (const { k, t } of events) {
        if (!ACTIVITY.has(k)) continue;
        total += previous === undefined || t - previous > 900000 ? 60000 : t - previous;
        previous = t;
    }
    return total;
}
export function buildMetrics({ scan, range, timezone = range.timezone, options = {} }) {
    const events = scan.events.filter(e => Number.isFinite(e.t) && e.t >= range.fromMs && e.t < range.toMs).sort((a, b) => a.t - b.t);
    const meta = new Map(scan.sessions.filter(s => !s.isSidechain).map(s => [s.id, s]));
    for (const s of scan.sessions)
        if (s.isSidechain && !meta.has(s.parentSessionId))
            meta.set(s.parentSessionId, { ...s, id: s.parentSessionId });
    const bySession = new Map();
    for (const e of events) {
        if (!bySession.has(e.sid)) {
            const s = meta.get(e.sid) || {};
            bySession.set(e.sid, { sid: e.sid, title: s.title, cwd: s.cwd || '', source: s.source || e.src, events: [], turns: 0, lastTurn: 0 });
        }
        bySession.get(e.sid).events.push(e);
    }
    const sessions = [...bySession.values()];
    for (const s of sessions) {
        const p = s.events.filter(e => e.k === 'prompt' && !e.isSlash);
        s.turns = p.length;
        s.lastTurn = p.at(-1)?.t || 0;
        s.classification = p.length ? classifySession(s) : null;
        s.taskId = s.classification?.id ?? null;
        s.activeMs = sortedDuration(s.events);
    }
    const prompts = events.filter(e => e.k === 'prompt' && !e.isSlash), tools = events.filter(e => e.k === 'tool');
    const usage = { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 };
    for (const e of events)
        if (e.usage)
            for (const k of Object.keys(usage))
                usage[k] += Math.max(0, Number(e.usage[k]) || 0);
    usage.tokens = usage.input + usage.cacheRead + usage.cacheWrite + usage.output;
    usage.tokensNoCache = usage.input + usage.output;
    usage.cacheHitRate = ratio(usage.cacheRead, usage.input + usage.cacheRead);
    const labels = { default: 0, accept: 0, modify: 0, reject: 0 };
    let blockedByRule = 0, editResults = 0;
    for (const e of events)
        if (e.k === 'result' && e.src === 'claude') {
            if (e.blockedByRule || e.rejectedBy === 'system')
                blockedByRule++;
            else {
                const decision = e.decision || (e.rejectedBy === 'user' ? 'reject' : e.modified ? 'modify' : e.auto ? 'default' : e.userApproved ? 'accept' : null);
                if (Object.hasOwn(labels, decision))
                    labels[decision]++;
            }
            if (e.cat === 'edit' || ['Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'apply_patch'].includes(e.name))
                editResults++;
        }
    const D = Object.values(labels).reduce((a, b) => a + b, 0), explicit = events.filter(e => e.k === 'interrupt');
    const indirect = events.filter(e => e.src === 'claude' && e.k === 'result' && e.interrupted && !explicit.some(x => x.sid === e.sid && Math.abs(x.t - e.t) <= 3000));
    const interrupts = explicit.length + indirect.length;
    const collaboration = { available: D > 0, scope: D ? 'claude-only' : 'none', labels, D, blockedByRule, editResults, autoApproveRate: ratio(labels.default, D), approvalRate: ratio(labels.default + labels.accept + labels.modify, D), modifyRate: D ? ratio(labels.modify, editResults) : null, rejectRate: ratio(labels.reject, D), lowSample: { auto: D < 5, approval: D < 5, modify: editResults < 3, reject: D < 5 }, interrupts, interruptRatePer100: ratio(interrupts, prompts.length), approvalRequests: events.filter(e => e.k === 'approval_request' && e.src === 'codex').length };
    const sentiment = { total: prompts.length, ...emptySentiment() };
    for (const e of prompts)
        sentiment[classifyPrompt(e.text)]++;
    for (const k of ['praise', 'criticism', 'neutral'])
        sentiment[k + 'Rate'] = ratio(sentiment[k], prompts.length);
    sentiment.lowSample = prompts.length < 10;
    // 自然日用于七天趋势，凌晨五点前的收工时间仍归到前一工作日。
    const first = zonedParts(range.fromMs, timezone);
    const daily = Array.from({ length: range.days ?? 7 }, (_, i) => ({
        date: dateKey(addCalendarDays(first, i)), turns: 0, toolCalls: 0,
    }));
    const byDate = new Map(daily.map(day => [day.date, day]));
    const hours = Array(24).fill(0), activeDates = new Set(), workdays = new Map();
    let night = 0, timed = 0;
    for (const e of events) {
        if (e.k !== 'prompt' && e.k !== 'tool') continue;
        const local = zonedParts(e.t, timezone);
        const date = dateKey(local), day = byDate.get(date);
        activeDates.add(date);
        if (day && e.k === 'tool') day.toolCalls++;
        if (day && e.k === 'prompt' && !e.isSlash) day.turns++;
        if (e.ambiguous || e.nonexistent) continue;
        timed++;
        hours[local.h]++;
        if (local.h >= 22 || local.h < 4) night++;
        if (e.k === 'prompt' && !e.isSlash) {
            const minute = (local.h * 60 + local.mi - 300 + 1440) % 1440;
            workdays.set(workday(local), { event: e, minute });
        }
    }
    const rhythm = {
        activeMs: sortedDuration(events), activeDays: activeDates.size, daily,
        nightShare: ratio(night, timed), peakHour: timed ? hours.lastIndexOf(Math.max(...hours)) : null, latest: null,
    };
    const finalTurns = [...workdays.values()].sort((a, b) => b.minute - a.minute || b.event.t - a.event.t);
    const latestEvent = finalTurns[0]?.event;
    let latestSession = null, latestEvents = [];
    if (latestEvent) {
        latestSession = bySession.get(latestEvent.sid);
        const wd = workday(latestEvent.t, timezone);
        latestEvents = latestSession.events.filter(e => workday(e.t, timezone) === wd);
        rhythm.latest = { occurredAt: new Date(latestEvent.t).toISOString(), localDate: dateKey(latestEvent.t, timezone), workday: wd, display: clock(latestEvent.t, timezone), period: timePeriod(zonedParts(latestEvent.t, timezone).h), timezone, taskId: latestSession.taskId, sessionTurns: latestEvents.filter(e => e.k === 'prompt' && !e.isSlash).length };
    }
    const items = TASKS.map(task => { const group = sessions.filter(s => s.taskId === task.id); return { id: task.id, label: task.label, sessions: group.length, turns: group.reduce((n, s) => n + s.turns, 0), share: ratio(group.length, sessions.filter(s => s.turns).length), confidence: { 高: group.filter(s => s.classification.confidence === '高').length, 中: group.filter(s => s.classification.confidence === '中').length, 低: group.filter(s => s.classification.confidence === '低').length } }; }).filter(x => x.sessions).sort((a, b) => (a.id === 'other') - (b.id === 'other') || b.sessions - a.sessions || TASKS.findIndex(t => t.id === a.id) - TASKS.findIndex(t => t.id === b.id));
    const projectsByKey = new Map();
    for (const s of sessions) {
        const key = projectKey(s.cwd);
        if (!projectsByKey.has(key))
            projectsByKey.set(key, { key, names: new Map(), sessions: 0, turns: 0 });
        const p = projectsByKey.get(key);
        p.sessions++;
        p.turns += s.turns;
        const name = projectName(s.cwd);
        p.names.set(name, (p.names.get(name) || 0) + 1);
    }
    const projects = [...projectsByKey.values()].map(p => ({ ...p, name: [...p.names].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0] })).sort((a, b) => b.turns - a.turns || b.sessions - a.sessions || a.name.localeCompare(b.name)).map((p, i) => ({ name: p.name, alias: i < 26 ? '项目 ' + String.fromCharCode(65 + i) : '项目 ' + (i + 1), sessions: p.sessions, turns: p.turns, share: ratio(p.turns, prompts.length) }));
    const longest = [...sessions].filter(s => s.activeMs > 0).sort((a, b) => b.activeMs - a.activeMs || b.turns - a.turns || (b.events.at(-1)?.t || 0) - (a.events.at(-1)?.t || 0))[0];
    const referenced = new Set();
    for (const event of events) if (event.subagentId) referenced.add(event.subagentId);
    const childIds = new Set(scan.sessions.filter(s => s.isSidechain && (
        referenced.has(s.id) || referenced.has(s.file) || s.startedAt < range.toMs && s.endedAt >= range.fromMs
    )).map(s => s.id));
    const scale = { turns: prompts.length, slashCommands: events.filter(e => e.k === 'prompt' && e.isSlash).length, sessions: sessions.length, subagentRuns: childIds.size, toolCalls: tools.length, toolErrors: events.filter(e => e.k === 'result' && e.ok === false && !e.rejectedBy && !['reject'].includes(e.decision)).length };
    const sources = ['claude', 'codex'].map(id => { const ee = events.filter(e => e.src === id); return { id, label: id === 'claude' ? 'Claude Code' : 'Codex', sessions: new Set(ee.map(e => e.sid)).size, turns: ee.filter(e => e.k === 'prompt' && !e.isSlash).length, tokens: ee.reduce((n, e) => n + (e.usage ? Object.values(e.usage).reduce((a, b) => a + (Number(b) || 0), 0) : 0), 0) }; }).filter(s => s.sessions);
    const cost = buildCost(events, options.pricing), warnings = { parseErrors: scan.warnings?.parseErrors || 0, unknown: scan.warnings?.unknown || 0, timezoneFallbacks: events.filter(e => e.tzFallback).length, ambiguous: events.filter(e => e.ambiguous).length, nonexistent: events.filter(e => e.nonexistent).length };
    const annual = range.kind === 'year';
    const period = annual ? '这一年' : '最近 7 天';
    const notes = [];
    if (cost.displayable)
        notes.push('花费按公开价格估算，不是账单。');
    if (cost.displayable && cost.partial)
        notes.push('花费仅含已计价用量，覆盖 ' + Math.round(cost.pricedTokenShare * 100) + '% Tokens；未计价部分可以用 --pricing 补充价格。');
    if (usage.tokens && cost.usd === null)
        notes.push('这些模型或用量暂无报价，无法估算花费。可以用 --pricing 补充价格。');
    if (scale.sessions)
        notes.push('会话数统计' + period + '活跃的主会话；子代理和审核线程并入父会话。');
    if (scale.turns && !usage.tokens)
        notes.push('这些会话没有记录 token 用量，可能来自较旧的客户端版本。');
    if (sources.length > 1)
        notes.push('授权数据仅来自 Claude Code；Codex 不记录审批结果。');
    if (!D && sources.some(s => s.id === 'codex'))
        notes.push('Codex 不会在本地保存「同意/拒绝」的决定，协作页只统计审批请求和打断。');
    if (D > 0 && D < 5)
        notes.push('授权记录不足 5 次，协作页不显示自动放行比例。');
    notes.push('任务类型与情绪为规则推断。');
    if (!events.length)
        notes.push(period + '本地没有找到 Claude Code 或 Codex 的会话记录。');
    else if (!scale.turns)
        notes.push(period + '有会话记录，但没有你和它的对话回合，所以没有分享图。');
    if (warnings.timezoneFallbacks)
        notes.push('有 ' + warnings.timezoneFallbacks + ' 条记录没有时区信息，已按 ' + timezone + ' 解释。');
    if (warnings.parseErrors)
        notes.push('跳过 ' + warnings.parseErrors + ' 行无法解析的记录');
    if (sources.some(s => s.id === 'claude'))
        notes.push('Claude Code 默认只保留约 30 天的会话记录（cleanupPeriodDays）。');
    if (annual) notes.push('年度回顾仅统计本机仍保留的记录，已清理的会话无法计入。');
    notes.push('按 ' + timezone + ' 统计：' + range.label);
    const promptSessions = sessions.filter(s => s.turns).length;
    const persona = buildPersona({
        ...scale, ...collaboration, ...rhythm, ...sentiment, annual, empty: !events.length,
        maxSessionTurns: sessions.reduce((max, session) => Math.max(max, session.turns), 0),
        majorProjects: [...projectsByKey.values()].filter(p => p.key && p.turns >= prompts.length * .2).length,
        readingSessions: items.find(item => item.id === 'reading')?.sessions || 0,
        promptSessions,
    });
    const metrics = { sources, scale, usage, cost, rhythm, tasks: { taxonomyVersion: 'v1', classifiedSessions: promptSessions, items }, tools: { byCategory: [...new Set(tools.map(e => e.cat))].map(cat => ({ cat, count: tools.filter(e => e.cat === cat).length })).sort((a, b) => b.count - a.count) }, collaboration, sentiment, projects: { count: projects.length, items: projects.map(({ name, ...p }) => p) }, longestSession: longest ? { activeMs: longest.activeMs, display: dur(longest.activeMs), turns: longest.turns, toolCalls: longest.events.filter(e => e.k === 'tool').length } : null, persona, wish: null, summary: { mode: options.redact ? 'facts' : options.summary || 'titles', latestActivity: 'facts', latestDetail: 'facts', pie: [] }, quality: { turns: sources.some(s => s.id === 'codex') ? '近似' : '精确', tokens: sources.some(s => s.id === 'codex') ? '近似' : '精确', collaboration: '精确', activeTime: '近似', cost: '估算', tasks: '推断', sentiment: '推断' }, notes, warnings };
    return { metrics, context: { sessions, projects, projectNames: projects.map(p => p.name), latestSession, latestEvents } };
}
