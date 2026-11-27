import fs from 'node:fs/promises';
import path from 'node:path';
import { scanSources } from './scan.js';
import { validateReport } from './report/schema.js';
import { normalizeTimezone } from './time.js';
import { defaultClaudeDirs, defaultCodexHomes } from './platform.js';
import { discoverClaude } from './adapters/claude.js';
import { discoverCodex } from './adapters/codex.js';
export class UsageError extends Error {
    constructor(message) { super(message); this.name = 'UsageError'; }
}
export function parseArgs(argv) {
    const o = { command: 'run', port: 4173, open: true, summary: 'titles', redact: false, claudeDirs: [], codexHomes: [], extraPaths: [] };
    let command = false;
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (['-h', '--help'].includes(a)) {
            o.help = true;
            continue;
        }
        if (['-v', '--version'].includes(a)) {
            o.version = true;
            continue;
        }
        if (a.startsWith('--')) {
            const [k, ...rest] = a.slice(2).split('=');
            if (['period', 'date', 'from', 'to'].includes(k))
                throw new UsageError('当前版本只统计最近 7 天，不支持 --' + k);
            if (['no-open', 'json', 'redact'].includes(k) && !rest.length) {
                if (k === 'no-open')
                    o.open = false;
                else
                    o[k] = true;
                continue;
            }
            if (!['out', 'port', 'pricing', 'timezone', 'summary', 'claude-dir', 'codex-home', 'path'].includes(k))
                throw new UsageError('未知参数: --' + k);
            const v = rest.length ? rest.join('=') : argv[++i];
            if (!v || v.startsWith('--'))
                throw new UsageError('参数 --' + k + ' 需要一个值');
            const list = { 'claude-dir': 'claudeDirs', 'codex-home': 'codexHomes', path: 'extraPaths' }[k];
            if (list)
                o[list].push(path.resolve(v));
            else
                o[k] = v;
        }
        else {
            if (command || a.startsWith('-'))
                throw new UsageError('未知参数: ' + a);
            o.command = a;
            command = true;
        }
    }
    if (!['run', 'scan', 'view', 'doctor', 'help'].includes(o.command))
        throw new UsageError('未知命令: ' + o.command);
    o.port = Number(o.port);
    if (!Number.isInteger(o.port) || o.port < 0 || o.port > 65535)
        throw new UsageError('--port 应为 0–65535 的整数');
    if (o.timezone) {
        o.timezone = normalizeTimezone(o.timezone);
        if (!o.timezone)
            throw new UsageError('--timezone 时区无效');
    }
    if (o.summary === 'ai')
        throw new UsageError('--summary ai 尚未提供');
    if (!['titles', 'facts'].includes(o.summary))
        throw new UsageError('--summary 只支持 titles 或 facts');
    if (o.redact)
        o.summary = 'facts';
    return o;
}
function sources(o) { return { claudeDirs: o.claudeDirs.length ? o.claudeDirs : defaultClaudeDirs(), codexHomes: o.codexHomes.length ? o.codexHomes : defaultCodexHomes(), extraPaths: o.extraPaths }; }
export async function requireSources(d) { for (const p of [...d.claudeDirs, ...d.codexHomes, ...d.extraPaths]) {
    try {
        const s = await fs.stat(p);
        if (s.isDirectory() || (d.extraPaths.includes(p) && s.isFile()))
            return;
    }
    catch { }
} throw new Error('没有在这台电脑上找到会话目录。可以用 --claude-dir / --codex-home 指定位置。'); }
export function summarize(r) { const m = r.metrics; const notes = [...(m.notes || [])]; notes.splice(notes[0] === '花费按公开价格估算，不是账单。' ? 1 : 0, 0, ...(m.cost.notes || [])); const ending = '按 ' + r.meta.range.timezone + ' 统计：' + r.meta.range.label; return ['FriNight · ' + r.meta.range.label, '会话 ' + m.scale.sessions + ' · 回合 ' + m.scale.turns + ' · 工具 ' + m.scale.toolCalls, ...notes.filter(n => n !== ending), ending].join('\n') + '\n'; }
async function doctor(o) { const d = sources(o); const lines = ['frinight doctor', 'Node ' + process.version + ' · ' + process.platform, '本机时区 ' + Intl.DateTimeFormat().resolvedOptions().timeZone, '目标时区 ' + (o.timezone || 'Asia/Shanghai')]; for (const [label, dirs, discover] of [['Claude Code', d.claudeDirs, discoverClaude], ['Codex', d.codexHomes, discoverCodex]])
    for (const dir of dirs) {
        let count = 0;
        try {
            count = (await discover([dir], [])).length;
        }
        catch { }
        lines.push(label + ' ' + dir, '  ' + count + ' 个记录文件（含历史会话、子代理及元数据）');
        if (label === 'Claude Code') {
            let days;
            try {
                const base = path.basename(dir) === 'projects' ? path.dirname(dir) : dir;
                days = JSON.parse(await fs.readFile(path.join(base, 'settings.json'), 'utf8')).cleanupPeriodDays;
            }
            catch { }
            lines.push('  cleanupPeriodDays = ' + (typeof days === 'number' ? days : '未设置（默认 30 天）'));
        }
    } for (const p of d.extraPaths)
    lines.push('额外路径 ' + p); process.stdout.write(lines.join('\n') + '\n'); }
const HELP = 'FriNight 0.1.0 · 最近 7 天的 Claude Code / Codex 周报（本地生成）\n用法: frinight [scan|view|doctor|help] [选项]\n--claude-dir <dir> / --codex-home <dir> / --path <dir|file>（可重复）\n--timezone <IANA> 默认 Asia/Shanghai\n--summary <titles|facts> 默认 titles\n--redact 项目别名与纯统计摘要\n--pricing <file.json> 自定义模型价格\n--out <file> 默认 frinight-report.json\n--port <n> 默认 4173；0 使用随机端口\n--no-open 不自动打开浏览器\n--json 仅输出 JSON，不写文件、不起服务\n-h / --help 帮助；-v / --version 版本\n';
export async function main(argv) {
    const o = parseArgs(argv);
    if (o.help || o.command === 'help') {
        process.stdout.write(HELP);
        return;
    }
    if (o.version) {
        process.stdout.write('frinight 0.1.0\n');
        return;
    }
    if (o.command === 'doctor')
        return doctor(o);
    const { buildReport } = await import('./report/build.js');
    const { startViewer } = await import('./server.js');
    const d = sources(o), file = path.resolve(o.out || 'frinight-report.json');
    let now = Date.now(), scan, report, pricing = null;
    if (o.pricing) {
        try {
            pricing = JSON.parse(await fs.readFile(o.pricing, 'utf8'));
            if (!pricing || typeof pricing !== 'object' || Array.isArray(pricing))
                throw Error();
        }
        catch {
            throw new UsageError('无法读取 --pricing 文件：需要有效的 JSON 对象');
        }
    }
    const options = { version: '0.1.0', summary: o.summary, redact: o.redact, pricing };
    const rescan = async (effective = options) => { await requireSources(d); const result = await scanSources({ ...d, ...effective }); if (!report) {
        now = process.env.FRINIGHT_NOW ? Date.parse(process.env.FRINIGHT_NOW) : Date.now();
        if (!Number.isFinite(now))
            throw new UsageError('FRINIGHT_NOW 时间无效');
    } return { scan: result, now }; };
    if (o.command === 'view') {
        try {
            report = JSON.parse(await fs.readFile(file, 'utf8'));
            validateReport(report);
        }
        catch (e) {
            if (e.code !== 'ENOENT')
                throw new Error('无法读取报告或报告结构无效');
        }
        if (report) {
            options.redact ||= Boolean(report.meta.redact?.locked);
            if (report.metrics?.summary?.mode === 'facts' || options.redact)
                options.summary = 'facts';
            now = Date.parse(report.meta.generatedAt) || now;
            if ((options.redact && !report.meta.redact?.locked) || (options.summary === 'facts' && report.metrics?.summary?.mode !== 'facts') || (o.timezone && o.timezone !== report.meta.range.timezone)) {
                ({ scan } = await rescan());
                report = buildReport({ scan, now, timezone: o.timezone || report.meta.range.timezone, options });
            }
        }
    }
    if (!report) {
        ({ scan } = await rescan());
        report = buildReport({ scan, now, timezone: o.timezone, options });
        if (!o.json) {
            await fs.mkdir(path.dirname(file), { recursive: true });
            await fs.writeFile(file, JSON.stringify(report, null, 2) + '\n');
            process.stdout.write(summarize(report));
        }
    }
    if (o.json) {
        process.stdout.write(JSON.stringify(report, null, 2) + '\n');
        return;
    }
    if (o.command === 'scan')
        return;
    const { server, url } = await startViewer({ report, reportPath: file, scan, now, options, timezone: o.timezone, rescan, port: o.port, open: o.open });
    process.stdout.write('本地报告已就绪: ' + url + '\n报告只在本机运行，数据不会上传。按 Ctrl+C 结束。\n');
    const stop = () => { server.close(); process.removeListener('SIGINT', stop); process.removeListener('SIGTERM', stop); };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
}
