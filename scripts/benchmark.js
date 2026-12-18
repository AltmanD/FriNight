// 只使用临时目录内的合成会话，分别测量文件扫描与内存中的周报构建。
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { createHash } from 'node:crypto';
import { generateDemo, DEMO_NOW } from './gen-demo.js';
import { scanSources } from '../src/scan.js';
import { buildReportBundle } from '../src/report/build.js';

const copies = 16, runs = 5;
const includeArchive = process.argv.includes('--archive');
const root = await mkdtemp(join(tmpdir(), 'frinight-benchmark-'));
const claude = join(root, '.demo/.claude'), codex = join(root, '.demo/.codex');
const duplicate = (text, i) => text.replaceAll('demo-', `demo-${i}-`);
const median = times => Number(times.sort((a, b) => a - b)[Math.floor(times.length / 2)].toFixed(1));
try {
    await generateDemo({ root, writeWeb: false });
    for (const dir of [join(claude, 'projects/synthetic'), join(codex, 'sessions')]) {
        for (const name of await readdir(dir)) {
            const text = await readFile(join(dir, name), 'utf8');
            for (let i = 1; i < copies; i++)
                await writeFile(join(dir, duplicate(name, i)), duplicate(text, i));
        }
    }
    const index = join(codex, 'session_index.jsonl');
    const titles = await readFile(index, 'utf8');
    await writeFile(index, titles + Array.from({length: copies - 1}, (_, i) => duplicate(titles, i + 1)).join(''));
    const scans = [], builds = [], totals = [];
    let report, scan;
    for (let i = 0; i <= runs; i++) {
        const start = performance.now();
        scan = await scanSources({ claudeDirs: [claude], codexHomes: [codex] });
        const scanned = performance.now();
        const bundle = buildReportBundle({ scan, timezone: 'Asia/Shanghai', now: DEMO_NOW }, includeArchive);
        report = bundle.report;
        if (includeArchive && !bundle.archive?.meta.redact.locked) throw Error('未生成脱敏快照');
        const end = performance.now();
        if (!i) continue; // 首轮预热。
        scans.push(scanned - start);
        builds.push(end - scanned);
        totals.push(end - start);
    }
    const { sessions, turns } = report.metrics.scale;
    if (sessions !== copies * 24 || turns !== copies * 293) throw Error('合成负载不完整');
    console.log(JSON.stringify({ node: process.version, includeArchive, sessions, turns, events: scan.events.length, runs,
        medianMs: { scan: median(scans), build: median(builds), total: median(totals) },
        shareHash: createHash('sha256').update(JSON.stringify(report.share)).digest('hex') }, null, 2));
} finally {
    await rm(root, { recursive: true, force: true });
}
