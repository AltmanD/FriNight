import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { validateReport } from './schema.js';
import { buildShare } from './share.js';

const digest = value => createHash('sha256').update(value).digest('hex').slice(0, 16);
export const validArchiveId = id => /^\d{4}-\d{2}-\d{2}-[a-f0-9]{16}$/.test(id);
export function archiveEntry(report) {
    const { localFrom, timezone } = report.meta.range;
    return { id: `${localFrom}-${digest(timezone)}`, from: localFrom, through: report.meta.generatedDate,
        timezone, turns: report.metrics.scale.turns };
}

function check(report, id) {
    validateReport(report);
    const { meta, metrics, scenes } = report;
    if (meta.demo || meta.range.kind !== 'last7' || !meta.redact.locked || metrics.summary.mode !== 'facts' ||
        metrics.summary.latestActivity !== 'facts' || metrics.summary.pie.some(mode => mode !== 'facts') ||
        scenes.find(s => s.id === 'work')?.projects.some(p => p.name !== p.alias) ||
        !validArchiveId(id) || archiveEntry(report).id !== id) throw new Error('周报档案无效');
    // 从受控字段重新生成，避免损坏的档案把多余数据带入分享接口。
    return { ...report, share: buildShare(report) };
}

export function createHistory(output, sources) {
    const file = path.resolve(output);
    const roots = ['claudeDirs', 'codexHomes', 'extraPaths'].map(key =>
        (sources[key] || []).map(value => path.resolve(value)).sort());
    const base = path.join(path.dirname(file), '.frinight-history');
    const dir = path.join(base, digest(JSON.stringify([path.basename(file), roots])));
    async function directory(write = false) {
        for (const folder of [base, dir]) {
            if (write) {
                try { await fs.mkdir(folder, { mode: 0o700 }); }
                catch (err) { if (err.code !== 'EEXIST') throw err; }
            }
            const stat = await fs.lstat(folder);
            if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('周报档案目录不可用');
        }
    }
    async function read(id) {
        const target = path.join(dir, id + '.json');
        const stat = await fs.lstat(target);
        if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('周报档案不可用');
        return check(JSON.parse(await fs.readFile(target, 'utf8')), id);
    }
    return {
        async save(report) {
            const { id } = archiveEntry(report);
            const safe = check(report, id);
            await directory(true);
            const temp = path.join(dir, randomUUID() + '.tmp');
            try {
                await fs.writeFile(temp, JSON.stringify(safe), { flag: 'wx', mode: 0o600 });
                // Windows 上其他进程可能短暂占用同日快照，重试原子替换，保留旧文件直到成功。
                const target = path.join(dir, id + '.json');
                for (let attempt = 0; ; attempt++) {
                    try { await fs.rename(temp, target); break; }
                    catch (err) {
                        if (process.platform !== 'win32' || attempt >= 5 || !['EPERM', 'EBUSY', 'EACCES'].includes(err.code)) throw err;
                        await delay(10 * 2 ** attempt);
                    }
                }
            } finally { await fs.rm(temp, { force: true }); }
            return id;
        },
        async load(id) {
            if (!validArchiveId(id)) return null;
            try { await directory(); return await read(id); }
            catch { return null; }
        },
        async list() {
            try { await directory(); }
            catch (err) { if (err.code === 'ENOENT') return []; throw err; }
            const entries = [];
            for (const name of (await fs.readdir(dir)).sort().reverse()) {
                const id = name.slice(0, -5);
                if (!name.endsWith('.json') || !validArchiveId(id)) continue;
                try { entries.push(archiveEntry(await read(id))); }
                catch { /* 某份快照损坏时，其他日期仍然可读。 */ }
            }
            return entries;
        },
    };
}
