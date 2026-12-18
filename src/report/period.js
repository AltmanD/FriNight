import { resolveTimezone, zonedParts, startOfZonedDay, dateKey, addCalendarDays } from '../time.js';

export function resolveRange({ kind = 'last7', timezone, now, anchor, year } = {}) {
    const tz = resolveTimezone(timezone), today = zonedParts(new Date(now ?? anchor ?? Date.now()).getTime(), tz);
    let first, end = addCalendarDays(today, 1), days = 7, label;
    if (kind === 'year') {
        const y = year === 'current' || year == null ? today.y : Number(year);
        if (!Number.isInteger(y) || y < 2000 || y > today.y)
            throw Object.assign(new Error(`年份应在 2000 至 ${today.y} 之间`), { name: 'UsageError' });
        first = { y, m: 1, d: 1 };
        if (y < today.y) end = { y: y + 1, m: 1, d: 1 };
        // 日历天数独立于夏令时，不能用当地起止时间戳之差除以 24 小时。
        days = (Date.UTC(end.y, end.m - 1, end.d) - Date.UTC(y, 0, 1)) / 86400000;
        label = end.y === y ? `${y} 年 · 截至 ${today.m} 月 ${today.d} 日` : `${y} 年度回顾`;
    } else if (kind === 'last7' || kind === 'week') {
        kind = 'last7';
        first = addCalendarDays(today, -6);
        label = first.m + '月' + first.d + '日 – ' + today.m + '月' + today.d + '日';
    } else throw Object.assign(new Error('只支持最近 7 天或年度回顾'), { name: 'UsageError' });
    const fromMs = startOfZonedDay(first, tz), toMs = startOfZonedDay(end, tz);
    return { kind, fromMs, toMs, from: new Date(fromMs).toISOString(), to: new Date(toMs).toISOString(),
        localFrom: dateKey(first), localTo: dateKey(end), days, timezone: tz, label };
}
