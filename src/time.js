export const DEFAULT_TIMEZONE = 'Asia/Shanghai';
const formatters = new Map();
const zones = new Map();
export function normalizeTimezone(value) {
    if (typeof value !== 'string' || value.length > 64 || !/^[A-Za-z0-9_+/-]+$/.test(value))
        return null;
    if (zones.has(value)) return zones.get(value);
    try {
        // 同一周报会反复使用同一时区，避免为每条记录重新构造 Intl 格式器。
        const canonical = new Intl.DateTimeFormat('en-US', { timeZone: value }).resolvedOptions().timeZone;
        if (zones.size >= 128) zones.delete(zones.keys().next().value);
        zones.set(value, canonical);
        return canonical;
    }
    catch {
        return null;
    }
}
export function resolveTimezone(value) { return normalizeTimezone(value) || DEFAULT_TIMEZONE; }
export function zonedParts(t, timezone = DEFAULT_TIMEZONE) {
    const tz = resolveTimezone(timezone);
    if (!formatters.has(tz))
        formatters.set(tz, new Intl.DateTimeFormat('en-US', {
            timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
            hour: '2-digit', minute: '2-digit', second: '2-digit',
        }));
    const parts = {};
    for (const { type, value } of formatters.get(tz).formatToParts(new Date(t))) {
        if (type !== 'literal') parts[type] = Number(value);
    }
    const { year, month, day, hour, minute, second } = parts;
    return { year, month, day, hour, minute, second, y: year, m: month, d: day, h: hour, mi: minute, s: second };
}
function serial(p) {
    const date = new Date(0);
    date.setUTCFullYear(p.y ?? p.year, (p.m ?? p.month) - 1, p.d ?? p.day);
    date.setUTCHours(p.h ?? p.hour ?? 0, p.mi ?? p.minute ?? 0, p.s ?? p.second ?? 0, p.ms ?? 0);
    return date.getTime();
}
export function zonedToUtc(parts, timezone = DEFAULT_TIMEZONE) {
    const wall = serial(parts), offsets = new Set();
    // Sample both sides of transitions, then verify every possible offset. This
    // detects overlaps as well as gaps instead of silently picking one offset.
    for (const hours of [-48, -24, -12, 0, 12, 24, 48]) {
        const t = wall + hours * 3600000;
        offsets.add(serial(zonedParts(t, timezone)) - Math.floor(t / 1000) * 1000);
    }
    const candidates = [...offsets].map(offset => wall - offset).sort((a, b) => a - b);
    const exact = candidates.filter(t => serial(zonedParts(t, timezone)) === wall - (parts.ms || 0));
    if (exact.length)
        return { t: exact[0], ambiguous: exact.length > 1, nonexistent: false };
    return { t: candidates.find(t => serial(zonedParts(t, timezone)) > wall) ?? candidates.at(-1), ambiguous: false, nonexistent: true };
}
export function startOfZonedDay(parts, timezone) {
    const p = { y: parts.y, m: parts.m, d: parts.d }, result = zonedToUtc(p, timezone);
    if (!result.nonexistent)
        return result.t;
    // Rare midnight transitions: locate the first instant of the calendar date.
    const target = serial(p);
    let lo = result.t - 2 * 86400000, hi = result.t;
    while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        if (serial(zonedParts(mid, timezone)) >= target)
            hi = mid;
        else
            lo = mid;
    }
    return hi;
}
export function parseTimestamp(value, sourceTimezone, targetTimezone) {
    if (typeof value === 'number' && Number.isFinite(value))
        return { t: Math.abs(value) < 1e11 ? value * 1000 : value, tzFallback: false };
    if (typeof value !== 'string')
        return { t: NaN };
    if (/(?:Z|[+-][0-9]{2}:?[0-9]{2})$/i.test(value))
        return { t: Date.parse(value), tzFallback: false, rawTimestamp: value };
    const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})[T ]([0-9]{2}):([0-9]{2})(?::([0-9]{2})(?:[.]([0-9]+))?)?$/.exec(value);
    if (!match)
        return { t: NaN };
    const [, y, m, d, h, mi, s = '0', fraction = '0'] = match;
    const p = { y: +y, m: +m, d: +d, h: +h, mi: +mi, s: +s, ms: +fraction.padEnd(3, '0').slice(0, 3) };
    const date = new Date(serial(p));
    if (date.getUTCFullYear() !== p.y || date.getUTCMonth() + 1 !== p.m || date.getUTCDate() !== p.d || p.h > 23 || p.mi > 59 || p.s > 59)
        return { t: NaN };
    const source = normalizeTimezone(sourceTimezone);
    if (!source && !targetTimezone)
        return { t: null, tzFallback: true, wallTime: value, rawTimestamp: value };
    return { ...zonedToUtc(p, source || resolveTimezone(targetTimezone)), tzFallback: !source, wallTime: value, rawTimestamp: value, sourceTimezone: source };
}
export function dateKey(t, timezone) {
    const p = typeof t === 'object' ? t : zonedParts(t, timezone);
    return p.y + '-' + String(p.m).padStart(2, '0') + '-' + String(p.d).padStart(2, '0');
}
export const zonedDateKey = dateKey;
export function clock(t, timezone) {
    const p = zonedParts(t, timezone);
    return String(p.h).padStart(2, '0') + ':' + String(p.mi).padStart(2, '0');
}
export function addCalendarDays(p, days) {
    const date = new Date(serial({ y: p.y, m: p.m, d: p.d + days }));
    return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() };
}
export function workday(t, timezone) {
    const p = t?.y !== undefined ? t : zonedParts(t, timezone);
    return dateKey(p.h < 5 ? addCalendarDays(p, -1) : p);
}
export const workdayKey = workday;
export function timePeriod(h) {
    return h < 5 ? '凌晨' : h < 8 ? '清晨' : h < 12 ? '上午' : h < 14 ? '中午' : h < 18 ? '下午' : h < 20 ? '傍晚' : h < 23 ? '晚上' : '深夜';
}
