/**
 * Small, dependency-free helpers shared by the scanner, the report builder and tests.
 */
export function baseName(p) {
    if (!p)
        return '';
    const s = String(p).replace(/[\\/]+$/, '');
    const parts = s.split(/[\\/]/);
    return parts[parts.length - 1] || s;
}
export function pad2(n) {
    return String(n).padStart(2, '0');
}
export function formatNumber(n) {
    return new Intl.NumberFormat('zh-CN').format(Math.round(Number(n) || 0));
}
function trimDecimal(x) {
    return (Math.round(x * 10) / 10).toString();
}
/** 1234567 -> "123.5 万"; 123456789 -> "1.2 亿" */
export function formatCompact(n) {
    const v = Number(n) || 0;
    const abs = Math.abs(v);
    if (abs >= 1e8)
        return trimDecimal(v / 1e8) + ' 亿';
    if (abs >= 1e4)
        return trimDecimal(v / 1e4) + ' 万';
    return formatNumber(v);
}
export function formatUsd(n) {
    if (n == null || !Number.isFinite(n))
        return '—';
    if (n === 0)
        return '$0';
    if (n < 0.01)
        return '<$0.01';
    if (n < 10)
        return '$' + n.toFixed(2);
    if (n < 1000)
        return '$' + n.toFixed(1);
    return '$' + formatNumber(n);
}
export function pct(part, total, digits = 1) {
    if (!total)
        return 0;
    const f = 10 ** digits;
    return Math.round((part / total) * 100 * f) / f;
}
export function humanDuration(ms) {
    const s = Math.max(0, Math.round((Number(ms) || 0) / 1000));
    if (s < 60)
        return s + ' 秒';
    const m = Math.round(s / 60);
    if (m < 60)
        return m + ' 分钟';
    const h = Math.floor(s / 3600);
    const rm = Math.round((s % 3600) / 60);
    return rm ? h + ' 小时 ' + rm + ' 分' : h + ' 小时';
}
export function startOfLocalDay(d = new Date()) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
export function addDays(d, n) {
    const x = new Date(d.getTime());
    x.setDate(x.getDate() + n);
    return x;
}
export function localDateKey(ts) {
    const d = new Date(ts);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
/** Monday = 0, Sunday = 6 */
export function weekdayIndex(ts) {
    return (new Date(ts).getDay() + 6) % 7;
}
export function hourOfDay(ts) {
    return new Date(ts).getHours();
}
export function isoWeek(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    return { year: d.getUTCFullYear(), week };
}
export function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => {
        switch (c) {
            case '&': return '&amp;';
            case '<': return '&lt;';
            case '>': return '&gt;';
            case '"': return '&quot;';
            case "'": return '&#39;';
            default: return c;
        }
    });
}
export function sortRows(rows, valueKey = 'count') {
    return rows.sort((a, b) => {
        const d = (Number(b[valueKey]) || 0) - (Number(a[valueKey]) || 0);
        if (d !== 0)
            return d;
        return String(a.name || a.label || '').localeCompare(String(b.name || b.label || ''), 'zh-CN');
    });
}
export function topRows(map, n, valueKey = 'count') {
    const rows = [];
    for (const [name, v] of map) {
        if (typeof v === 'number')
            rows.push({ name, count: v });
        else
            rows.push({ name, ...v });
    }
    sortRows(rows, valueKey);
    return rows.slice(0, n);
}
export function unique(arr) {
    return Array.from(new Set(arr));
}
export function isCjk(ch) {
    return /[㐀-鿿]/.test(ch);
}
export function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
}
export function safeInt(n) {
    const v = Number(n);
    return Number.isFinite(v) ? Math.round(v) : 0;
}
export function formatLocalTime(ts) {
    const d = new Date(ts);
    return (d.getFullYear() + '年' +
        (d.getMonth() + 1) + '月' + d.getDate() + '日 ' +
        pad2(d.getHours()) + ':' + pad2(d.getMinutes()));
}
export function formatMonthDay(ts) {
    const d = new Date(ts);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
}
export function formatDotDate(ts) {
    const d = new Date(ts);
    return (d.getMonth() + 1) + '.' + d.getDate();
}
export function formatClock(ts) {
    const d = new Date(ts);
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}
const WEEKDAYS_CN = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
export function weekdayCn(ts) {
    return WEEKDAYS_CN[weekdayIndex(ts)];
}
/** FNV-1a 32-bit, used for deterministic copy selection. */
export function fnv1a32(str) {
    let h = 0x811c9dc5;
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
}
export function isSlashCommand(text) {
    return /^\/[A-Za-z0-9_:-]+$/.test(String(text || '').trim());
}
