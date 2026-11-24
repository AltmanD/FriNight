export function int(n) { return Math.round(Number(n) || 0).toLocaleString('en-US'); }
const round = (n, d) => Math.round((n + Number.EPSILON) * 10 ** d) / 10 ** d;
export function tokens(n) { n = Math.max(0, Number(n) || 0); if (n < 10000)
    return { display: int(n), unit: '' }; if (n < 1000000 && round(n / 10000, 1) < 100)
    return { display: String(round(n / 10000, 1)), unit: '万' }; if (n < 100000000 && Math.round(n / 10000) < 10000)
    return { display: String(Math.round(n / 10000)), unit: '万' }; return { display: String(round(n / 100000000, 2)), unit: '亿' }; }
export function usd(n) { if (n > 0 && n < 0.01)
    return '<$0.01'; const x = round(Number(n) || 0, 2); return x >= 100 ? '$' + int(x) : '$' + x.toFixed(2); }
export function pct(n) { return Math.round((Number(n) || 0) * 100) + '%'; }
export function pctLR(values) { const total = values.reduce((a, b) => a + b, 0); if (!total)
    return values.map(() => '0%'); const raw = values.map(x => x / total * 100), rounded = raw.map(Math.floor), order = raw.map((x, i) => ({ i, r: x - rounded[i] })).sort((a, b) => b.r - a.r || a.i - b.i), remaining = 100 - rounded.reduce((a, b) => a + b, 0); for (let i = 0; i < remaining; i++)
    rounded[order[i].i]++; return rounded.map(x => x + '%'); }
export function dur(ms) { const m = Math.max(1, Math.round((Number(ms) || 0) / 60000)); return m < 60 ? m + ' 分钟' : String(round(m / 60, 1)) + ' 小时'; }
export function per100(n) { return String(round(Number(n) || 0, 1)); }
export const formatInt = int, formatTokens = tokens, formatUsd = usd, formatPct = pct, formatDuration = dur;
