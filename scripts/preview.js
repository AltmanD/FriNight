import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { generateDemo, DEMO_NOW } from './gen-demo.js';
import { buildReport } from '../src/report/build.js';
import { archiveEntry } from '../src/report/history.js';
import { startViewer } from '../src/server.js';
const args = process.argv.slice(2);
let port = 4173;
for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' && args[i + 1] !== undefined) {
        port = Number(args[++i]);
    }
    else {
        console.error('用法：npm run preview -- --port 4173');
        process.exit(1);
    }
}
if (!Number.isInteger(port) || port < 0 || port > 65535) {
    console.error('端口应为 0–65535 的整数。');
    process.exit(1);
}
// 独立临时目录确保演示永远不会读到用户放在其他目录的记录。
async function previewData() {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'frinight-preview-'));
    try {
        const { report, timeline: scan } = await generateDemo({ root, writeWeb: false });
        const now = Date.parse(DEMO_NOW), timezone = 'Asia/Shanghai', options = { demo: true };
        const saved = [1, 2, 3, 4].map(week => buildReport({ scan, timezone,
            now: now - week * 7 * 86400000, options: { ...options, redact: true } }));
        const demoLibrary = {
            list: () => saved.map(archiveEntry),
            load: id => saved.find(item => archiveEntry(item).id === id),
        };
        return { report, scan, now, timezone, options, demoLibrary };
    } finally { await fs.rm(root, { recursive: true, force: true }); }
}
try {
    const { server, url } = await startViewer({ ...await previewData(), port, open: false, preview: true });
    console.log('FriNight · 视觉方案预览（演示数据）');
    console.log(url + '?layout-preview');
    console.log('按 Ctrl+C 停止。');
    const stop = () => server.close(() => process.exit(0));
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
}
catch (error) {
    console.error('无法启动预览：' + error.message);
    process.exitCode = 1;
}
