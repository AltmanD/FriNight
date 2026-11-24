const actions = { coding: '写代码', reading: '读资料', discussion: '和它讨论问题', office: '做文档和表格', writing: '写东西', other: '和它一起忙活' };
const cats = ['edit', 'read', 'search', 'shell', 'web', 'agent', 'plan', 'mcp', 'other'];
const phrases = ['改文件', '读文件', '搜索代码', '跑命令', '联网查资料', '调用子代理', '列计划', '调用外部工具', '调用工具'];
export function cleanTitle(value, limit = 20) {
    let text = String(value || '').trim().replace(/\s+/g, ' ');
    for (const [a, b] of [['「', '」'], ['“', '”'], ['"', '"'], ["'", "'"], ['《', '》']])
        if (text.startsWith(a) && text.endsWith(b))
            text = text.slice(1, -1).trim();
    text = text.replace(/[。．.！!？?，,；;：:、…~～]+$/u, '');
    if (/\\|~\/|[A-Za-z]:[\\/]|\S*\/\S*\/\S*|https?:\/\/|www\./i.test(text) || /sk-|ghp_|github_pat_|AKIA|xox[bp]-|[a-fA-F0-9]{32,}|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|\S+@\S+\.\S+/.test(text))
        return '';
    const points = Array.from(text);
    return points.length > limit ? points.slice(0, limit - 1).join('') + '…' : text;
}
export function toolPhrases(events = [], limit = 2) {
    const counts = new Map(cats.map(c => [c, 0]));
    for (const e of events)
        if (e.k === 'tool')
            counts.set(e.cat || 'other', (counts.get(e.cat || 'other') || 0) + 1);
    return cats.filter(c => counts.get(c) > 0).sort((a, b) => counts.get(b) - counts.get(a) || cats.indexOf(a) - cats.indexOf(b)).slice(0, limit).map(c => phrases[cats.indexOf(c)]);
}
export function latestSummary({ taskId = 'other', title = '', turns = 1, firstTime = '', lastTime = '', events = [], mode = 'titles' } = {}) {
    const clean = mode === 'titles' ? cleanTitle(title) : '';
    const tool = toolPhrases(events, 1)[0];
    let detail = turns >= 2 ? '这次会话从 ' + firstTime + ' 聊到 ' + lastTime + '，共 ' + turns + ' 个回合' : '这次会话只聊了 1 个回合';
    detail += (tool ? '，主要在' + tool : '') + '。';
    return { activity: clean ? '处理「' + clean + '」' : actions[taskId] || actions.other, detail, activityMode: clean ? 'titles' : 'facts', detailMode: 'facts' };
}
export function taskSummary({ sessions = [], turns = 0, events = [], mode = 'titles' } = {}) {
    const titles = [];
    if (mode === 'titles')
        for (const s of [...sessions].sort((a, b) => (b.turns || 0) - (a.turns || 0) || (b.lastTurn || 0) - (a.lastTurn || 0) || String(a.sid || a.id).localeCompare(String(b.sid || b.id)))) {
            const t = cleanTitle(s.title, 16);
            if (t && !titles.includes(t))
                titles.push(t);
            if (titles.length === 2)
                break;
        }
    if (titles.length) {
        const n = sessions.length;
        return { detail: titles.length === 1 ? (n < 3 ? '「' + titles[0] + '」' : '包括「' + titles[0] + '」等') : (n === 2 ? '包括「' + titles[0] + '」和「' + titles[1] + '」' : '包括「' + titles[0] + '」「' + titles[1] + '」等'), mode: 'titles' };
    }
    const p = toolPhrases(events);
    return { detail: p.length ? '共 ' + turns + ' 个回合，主要在' + p.join('和') + '。' : '以对话为主，没有动用工具。', mode: 'facts' };
}
