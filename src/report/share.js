import { createHash } from 'node:crypto';
import { int, tokens, usd, dur } from '../format.js';
export function sensitive(text) {
    return ['/', '~', String.fromCharCode(92), '@'].some(part => text.includes(part)) ||
        /[a-z]:|www[.]|https?:|sk-|ghp_|github_pat_|AKIA|xox[bp]-|[a-f0-9]{32,}|eyJ[A-Za-z0-9_-]+[.][A-Za-z0-9_-]+[.][A-Za-z0-9_-]+/i.test(text);
}
export function projectNameHashes(names = []) {
    return [...new Set(names.filter(n => typeof n === 'string' && n && n !== '未知项目').map(n => createHash('sha256').update(n.normalize('NFC').toLowerCase()).digest('hex')))].sort();
}
export function validateShare(s) {
    const fail = f => { throw new TypeError('share.' + f + ': 分享数据格式不匹配'); };
    if (!s || Object.keys(s).some(k => !['v', 'brand', 'period', 'generatedDate', 'demo', 'hero', 'stats', 'topTasks', 'persona', 'wish'].includes(k)))
        fail('keys');
    if (s.v !== 1)
        fail('v');
    if (!Array.isArray(s.stats) || s.stats.length !== 4)
        fail('stats');
    if (!Array.isArray(s.topTasks) || s.topTasks.length > 3)
        fail('topTasks');
    const fields = [['brand', s.brand], ['period', s.period], ['generatedDate', s.generatedDate], ['hero.display', s.hero?.display], ['hero.label', s.hero?.label], ['persona.name', s.persona?.name], ['persona.tagline', s.persona?.tagline], ['wish.text', s.wish?.text]];
    for (const [i, t] of s.stats.entries()) {
        if (typeof t.key !== 'string' || Object.keys(t).some(k => !['key', 'label', 'display'].includes(k)))
            fail('stats[' + i + ']');
        fields.push(['stats[' + i + '].label', t.label], ['stats[' + i + '].display', t.display]);
    }
    for (const [i, t] of s.topTasks.entries()) {
        if (Object.keys(t).some(k => !['label', 'display'].includes(k)))
            fail('topTasks[' + i + ']');
        fields.push(['topTasks[' + i + '].label', t.label], ['topTasks[' + i + '].display', t.display]);
    }
    for (const [field, value] of fields) {
        if (typeof value !== 'string')
            fail(field);
        if (sensitive(value))
            throw new TypeError('share.' + field + ': 分享图检查未通过，已阻止生成。');
    }
    return s;
}
export function buildShare({ metrics: m, meta, scenes }) {
    if (!m.scale.turns)
        return null;
    const you = scenes.find(s => s.id === 'you'), tasks = scenes.find(s => s.id === 'tasks');
    const stats = [{ key: 'sessions', label: '活跃主会话', display: int(m.scale.sessions) }];
    if (m.usage.tokens > 0) {
        const t = tokens(m.usage.tokens);
        stats.push({ key: 'tokens', label: 'Tokens', display: [t.display, t.unit].filter(Boolean).join(' ') });
    }
    if (m.collaboration.D >= 5)
        stats.push({ key: 'autoApproveRate', label: '自动放行', display: Math.round(m.collaboration.labels.default / m.collaboration.D * 100) + '%' });
    if (m.cost.displayable)
        stats.push({ key: 'cost', label: m.cost.partial ? '部分估算花费' : '估算花费', display: usd(m.cost.usd) });
    stats.push({ key: 'toolCalls', label: '工具调用', display: int(m.scale.toolCalls) }, { key: 'activeTime', label: '活跃时长', display: dur(m.rhythm.activeMs) }, { key: 'activeDays', label: '活跃天数', display: m.rhythm.activeDays + ' 天' });
    return validateShare({ v: 1, brand: 'FriNight', period: meta.range.label, generatedDate: meta.generatedDate, demo: !!meta.demo, hero: { value: m.scale.turns, display: int(m.scale.turns), label: '个回合' }, stats: stats.slice(0, 4), topTasks: (tasks?.pie || []).slice(0, 3).map(t => ({ label: t.label, display: t.display })), persona: { id: you?.persona.id, name: you?.persona.name, tagline: you?.persona.tagline }, wish: { text: you?.wish.text } });
}
