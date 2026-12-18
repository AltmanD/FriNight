import { resolveTimezone, parseTimestamp } from '../time.js';
import { resolveRange } from './period.js';
import { buildMetrics } from '../metrics/index.js';
import { previousWeek, yearHighlights } from '../metrics/periods.js';
import { buildView } from './view.js';
import { buildShare, projectNameHashes } from './share.js';
import { validateReport } from './schema.js';
/** Build a complete report without modifying the reusable, memory-only scan. */
export function buildReport(args) {
    return buildReportBundle(args).report;
}

// 落盘时复用统计结果，只额外生成一份无标题、无项目原名的视图。
export function buildReportBundle({ scan, timezone, now = Date.now(), options = {} } = {}, archiveWeek = false) {
    if (!scan || !Array.isArray(scan.events) || !Array.isArray(scan.sessions)) {
        throw new TypeError('scan.sessions 和 scan.events 必须是数组');
    }
    const targetTimezone = resolveTimezone(timezone);
    const anchor = now instanceof Date ? now.getTime() : typeof now === 'string' ? Date.parse(now) : now;
    if (!Number.isFinite(anchor))
        throw new TypeError('报告锚点时间无效');
    if (options.summary !== undefined && !['facts', 'titles'].includes(options.summary)) {
        throw new TypeError('报告摘要档位必须是 facts 或 titles');
    }
    const effectiveOptions = { ...options, summary: options.redact ? 'facts' : (options.summary || 'titles') };
    const range = resolveRange({ timezone: targetTimezone, now: anchor,
        kind: options.period ?? (options.year != null ? 'year' : 'last7'), year: options.year });
    const warnings = { ...scan.warnings, messages: [...(scan.warnings?.messages || [])], timezoneFallbacks: 0 };
    // 指标计算只读事件。仅在需要重新解释本地时间时复制数组和对应记录。
    let events = scan.events;
    for (let i = 0; i < events.length; i++) {
        const event = events[i];
        if (!event.tzFallback) continue;
        if (events === scan.events) events = scan.events.slice();
        warnings.timezoneFallbacks++;
        const raw = event.wallTime ?? event.localTime ?? event.rawTimestamp ?? event.timestamp;
        const parsed = parseTimestamp(raw, event.sourceTimezone, targetTimezone);
        events[i] = { ...event, ...parsed, tzFallback: true };
    }
    const sessions = effectiveOptions.summary === 'facts'
        ? scan.sessions.map(({ title, ...session }) => session) : scan.sessions;
    const resolvedScan = { ...scan, warnings, events, sessions };
    const { metrics, context } = buildMetrics({ scan: resolvedScan, range, timezone: targetTimezone, options: effectiveOptions });
    if (range.kind === 'year') metrics.year = yearHighlights(metrics.rhythm.daily);
    else metrics.comparison = previousWeek(events, range, options.pricing);
    const view = { context, range, timezone: targetTimezone, now: anchor };
    const { meta, scenes } = buildView({ ...view, metrics, options: effectiveOptions });
    const titleNote = '活动摘要来自会话标题，只在本地页面显示。';
    const usedTitles = metrics.summary?.latestActivity === 'titles' || metrics.summary?.latestDetail === 'titles' || metrics.summary?.pie?.includes('titles');
    if (usedTitles && !metrics.notes?.includes(titleNote)) {
        metrics.notes ||= [];
        const inference = metrics.notes.indexOf('任务类型与情绪为规则推断。');
        metrics.notes.splice(inference < 0 ? metrics.notes.length : inference + 1, 0, titleNote);
    }
    const names = context.projectNames || context.projects?.map((project) => project.name) || [];
    const report = {
        schemaVersion: 3,
        meta,
        scenes,
        share: buildShare({ metrics, meta, scenes }),
        privacy: { projectNameHashes: projectNameHashes(names) },
        metrics,
    };
    validateReport(report);
    if (!archiveWeek || meta.demo || meta.empty || range.kind !== 'last7') return { report };
    // 只保留聚合字段。定价备注可能含原始模型名，不能随归档落盘。
    const { sources, scale, usage, rhythm, tasks, collaboration, sentiment, projects,
        longestSession, persona, quality, warnings: counts, comparison } = metrics;
    const { usd, pricedTokenShare, confidence, partial, displayable } = metrics.cost;
    const saved = { sources, scale, usage, rhythm, tasks, collaboration, sentiment, projects,
        longestSession, persona, quality, warnings: counts, comparison,
        cost: { usd, pricedTokenShare, confidence, partial, displayable, notes: [] },
        notes: metrics.notes.filter(note => note !== titleNote) };
    const safe = buildView({ ...view, metrics: saved, options: { redact: true, version: options.version } });
    const archive = validateReport({ schemaVersion: 3, ...safe, metrics: saved, privacy: report.privacy,
        share: buildShare({ ...safe, metrics: saved }) });
    return { report, archive };
}
