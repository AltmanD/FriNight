import { resolveTimezone, parseTimestamp } from '../time.js';
import { resolveRange } from './period.js';
import { buildMetrics } from '../metrics/index.js';
import { buildView } from './view.js';
import { buildShare, projectNameHashes } from './share.js';
import { validateReport } from './schema.js';
/** Build a complete report without modifying the reusable, memory-only scan. */
export function buildReport({ scan, timezone, now = Date.now(), options = {} } = {}) {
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
    const range = resolveRange({ timezone: targetTimezone, now: anchor, anchor: new Date(anchor) });
    const warnings = { ...scan.warnings, messages: [...(scan.warnings?.messages || [])], timezoneFallbacks: 0 };
    const events = scan.events.map((event) => {
        if (!event.tzFallback)
            return { ...event };
        warnings.timezoneFallbacks++;
        const raw = event.wallTime ?? event.localTime ?? event.rawTimestamp ?? event.timestamp;
        const parsed = parseTimestamp(raw, event.sourceTimezone, targetTimezone);
        return { ...event, ...parsed, tzFallback: true };
    });
    const resolvedScan = {
        ...scan,
        warnings,
        events,
        sessions: scan.sessions.map((session) => {
            const copy = { ...session };
            if (effectiveOptions.redact || effectiveOptions.summary === 'facts')
                delete copy.title;
            return copy;
        }),
    };
    const { metrics, context } = buildMetrics({ scan: resolvedScan, range, timezone: targetTimezone, options: effectiveOptions });
    const { meta, scenes } = buildView({ metrics, context, range, timezone: targetTimezone, now: anchor, options: effectiveOptions });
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
    return report;
}
