import { addCalendarDays, dateKey, startOfZonedDay, zonedParts } from '../time.js';
import { buildCost } from './pricing.js';

// 使用相邻七个自然日的原始事件。相邻两次生成的快照可能有六天重叠。
export function previousWeek(events, range, pricing) {
    const first = zonedParts(range.fromMs, range.timezone);
    const start = addCalendarDays(first, -7);
    const from = startOfZonedDay(start, range.timezone);
    const previous = events.filter(e => Number.isFinite(e.t) && e.t >= from && e.t < range.fromMs);
    const sessions = new Set();
    let turns = 0, toolCalls = 0, tokens = 0;
    for (const event of previous) {
        sessions.add(event.sid);
        if (event.k === 'prompt' && !event.isSlash) turns++;
        if (event.k === 'tool') toolCalls++;
        if (event.usage) for (const key of ['input', 'cacheRead', 'cacheWrite', 'output'])
            tokens += Math.max(0, Number(event.usage[key]) || 0);
    }
    const cost = buildCost(previous, pricing);
    return { from: dateKey(start), through: dateKey(addCalendarDays(first, -1)),
        sessions: sessions.size, turns, toolCalls, tokens: tokens || null,
        usd: cost.displayable && !cost.partial ? cost.usd : null };
}

export function yearHighlights(daily) {
    const months = [];
    let days = 0, run = 0, longest = 0, peak = null, first = null, last = null;
    for (const day of daily) {
        const month = day.date.slice(0, 7);
        if (months.at(-1)?.month !== month) months.push({ month, turns: 0, toolCalls: 0, days: 0 });
        const row = months.at(-1);
        row.turns += day.turns;
        row.toolCalls += day.toolCalls;
        if (!day.turns) { run = 0; continue; }
        row.days++;
        days++;
        longest = Math.max(longest, ++run);
        first ??= day.date;
        last = day.date;
        if (!peak || day.turns > peak.turns) peak = { date: day.date, turns: day.turns };
    }
    return { months, days, longest, peak, first, last };
}
