export function buildPersona(x) {
    if (x.empty)
        return { id: 'resting', basis: [x.annual ? '这一年未找到会话记录' : '最近 7 天没有会话记录'], candidates: [] };
    const candidates = [];
    if (x.turns >= 5) {
        if (x.D >= 10 && x.autoApproveRate >= 70 && x.rejectRate < 10)
            candidates.push({ id: 'delegator', score: x.autoApproveRate, basis: ['自动放行 ' + Math.round(x.autoApproveRate) + '%', x.labels.default + ' 次操作没打扰你', ...(x.subagentRuns ? ['召唤子代理 ' + x.subagentRuns + ' 次'] : [])] });
        if (x.turns >= 10 && (x.criticismRate >= 10 || x.D >= 10 && x.rejectRate >= 15))
            candidates.push({ id: 'reviewer', score: x.criticismRate * 2 + (x.rejectRate || 0), basis: ['批评占 ' + Math.round(x.criticismRate) + '%', ...(x.D ? ['拒绝 ' + x.labels.reject + ' 次'] : []), '每百回合打断 ' + x.interruptRatePer100 + ' 次'] });
        if (x.editResults >= 5 && x.modifyRate >= 15 || x.turns >= 20 && x.interruptRatePer100 >= 8)
            candidates.push({ id: 'craftsman', score: Math.max(x.modifyRate || 0, (x.interruptRatePer100 || 0) * 2), basis: [...(x.D ? ['亲手调整 ' + x.labels.modify + ' 次', '调整率 ' + Math.round(x.modifyRate || 0) + '%'] : []), '每百回合打断 ' + x.interruptRatePer100 + ' 次'] });
        if (x.nightShare >= 30 && x.activeDays >= 2)
            candidates.push({ id: 'nightowl', score: x.nightShare, basis: ['夜间活跃 ' + Math.round(x.nightShare) + '%', ...(x.latest ? ['最晚收工 ' + x.latest.display] : []), x.activeDays + ' 个活跃日'] });
        if (x.turns >= 10 && x.praiseRate >= 12 && x.praise > x.criticism)
            candidates.push({ id: 'cheerleader', score: x.praiseRate * 2, basis: ['表扬 ' + x.praise + ' 次', '表扬占 ' + Math.round(x.praiseRate) + '%', '批评只有 ' + x.criticism + ' 次'] });
        if (x.maxSessionTurns >= 20 && x.maxSessionTurns >= x.turns * .5)
            candidates.push({ id: 'deepdiver', score: 100 * x.maxSessionTurns / x.turns, basis: [`一次聊了 ${x.maxSessionTurns} 回合`] });
        if (x.turns >= 15 && x.majorProjects >= 3)
            candidates.push({ id: 'multitasker', score: 20 * x.majorProjects, basis: [`${x.majorProjects} 个项目各占两成以上`] });
        if (x.turns >= 10 && x.readingSessions >= 3 && x.readingSessions >= x.promptSessions * .6)
            candidates.push({ id: 'reader', score: 100 * x.readingSessions / x.promptSessions, basis: [`${x.readingSessions} 个阅读翻译会话`] });
    }
    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];
    const basis = (best?.basis || (x.turns < 5 ? [(x.annual ? '这年只聊了 ' : '这周只聊了 ') + x.turns + ' 个回合'] : [x.turns + ' 个回合', x.sessions + ' 个会话', x.activeDays + ' 个活跃日'])).filter(s => Array.from(s).length <= 16);
    for (const s of [x.turns + ' 个回合', x.sessions + ' 个会话'])
        if (basis.length < 2 && !basis.includes(s))
            basis.push(s);
    return { id: best?.id || 'steady', basis: basis.slice(0, 3), candidates: candidates.map(({ id, score }) => ({ id, score })) };
}
