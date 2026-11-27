import { latestSummary, taskSummary } from './summary.js';
import { fnv1a32 } from '../util.js';
import { workdayKey } from '../time.js';
import { int as integer, tokens as tokenFormat, usd, pctLR } from '../format.js';
const percent = (a, b) => Math.round(b ? a / b * 100 : 0) + '%';
const personas = { delegator: ['甩手掌柜', '方向你来定，执行交给它。', '你把方向盘交出去，只在关键时刻踩一脚刹车。'], reviewer: ['严格评审官', '错的东西，过不了你这关。', '错误活不过第二轮，你就是它最怕的 reviewer。'], craftsman: ['细节控', '它写的每一行，你都要过目。', '它写的每一行，你都要亲手过一遍。'], nightowl: ['夜行动物', '夜深了，你们还在干活。', '城市安静下来，你的 agent 才开始上班。'], cheerleader: ['夸夸搭档', '夸得越多，它越起劲。', '你从不吝啬夸奖，它也越干越起劲。'], steady: ['稳健搭子', '放手与把关，刚刚好。', '该放权放权，该出手出手，节奏刚刚好。'], resting: ['休息中', '这周，把时间留给自己。', '这周你把时间留给了自己。'] };
const wishes = { delegator: ['下周继续放手，让它多跑两步。', '希望它下周也别让我踩刹车。', '权限给你了，下周别辜负我。'], reviewer: ['下周希望它一次就写对。', '少返工一次，就多一晚好觉。', '下周的标准不会降低，它最好也是。'], craftsman: ['下周希望少改几行，多信它一点。', '每一行我都看过，下周也一样。', '下周争取让它的初稿更接近定稿。'], nightowl: ['下周争取在午夜前收工。', '夜里的灵感，留一点给白天。', '希望下周的高峰不再是 {peakHour}。'], cheerleader: ['下周继续夸，它值得。', '谢谢这周的 {turns} 个回合，下周见。', '好搭档是夸出来的，下周继续。'], steady: ['下周还是这个节奏，刚刚好。', '下周多交给它一点「{topTask}」。', '稳稳的 {activeDays} 天，下周继续。'], resting: ['下周见，先好好休息。', '充完电，下周再一起干活。', '休息是为了下周跑得更远。'] };
function clock(t, tz) { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t); }
function day(t, tz) { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t); }
export function buildView({ metrics: m, context = {}, range, timezone, now = Date.now(), options = {} }) {
    const empty = m.scale.sessions === 0, turns = m.scale.turns, mode = options.redact ? 'facts' : options.summary || 'titles';
    const meta = { brand: 'FriNight', generator: { name: 'frinight', version: options.version || '0.1.0' }, generatedAt: new Date(now).toISOString(), generatedDate: day(now, timezone), platform: process.platform, demo: !!options.demo, empty, redact: { locked: !!options.redact }, range: { kind: 'last7', from: range.from || new Date(range.fromMs).toISOString(), to: range.to || new Date(range.toMs).toISOString(), localFrom: range.localFrom, days: 7, label: range.label, timezone } };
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
    const [name, taglineShort, tagline] = personas[id] || personas.steady;
    const vars = { turns: integer(turns), activeDays: String(m.rhythm.activeDays), topTask: m.tasks.items[0]?.id === 'other' ? '' : m.tasks.items[0]?.label || '', peakHour: m.rhythm.peakHour == null ? '' : String(m.rhythm.peakHour).padStart(2, '0') + ':00' };
    const choices = wishes[id] || wishes.steady;
    let index = fnv1a32(range.localFrom + '|' + id) % 3;
    for (let n = 0; n < 3; n++) {
        if (!Array.from(choices[index].matchAll(/\{(\w+)\}/g)).some(x => !vars[x[1]]))
            break;
        index = (index + 1) % 3;
    }
    const texts = choices.map(x => x.replace(/\{(\w+)\}/g, (_, k) => vars[k]));
    m.wish = { options: texts, index };
    scenes.push({ id: 'you', title: '画像', persona: { id, name, taglineShort, tagline }, wish: { text: texts[index], storageKey: 'frinight.wish.' + (options.demo ? 'demo.' : '') + range.localFrom } });
    return { meta, scenes };
}
