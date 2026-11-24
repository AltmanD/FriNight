import { resolveTimezone, zonedParts, startOfZonedDay, dateKey, addCalendarDays } from '../time.js';
export function resolveRange({ kind = 'last7', timezone, now, anchor } = {}) {
    if (!['last7', 'week'].includes(kind))
        throw Object.assign(new Error('当前版本只支持最近 7 天'), { name: 'UsageError' });
    const tz = resolveTimezone(timezone), today = zonedParts(new Date(now ?? anchor ?? Date.now()).getTime(), tz);
    const first = addCalendarDays(today, -6), tomorrow = addCalendarDays(today, 1);
    const fromMs = startOfZonedDay(first, tz), toMs = startOfZonedDay(tomorrow, tz);
    return { kind: 'last7', fromMs, toMs, from: new Date(fromMs).toISOString(), to: new Date(toMs).toISOString(),
        localFrom: dateKey(first), localTo: dateKey(tomorrow), days: 7, timezone: tz,
        label: first.m + '月' + first.d + '日 – ' + today.m + '月' + today.d + '日' };
}
