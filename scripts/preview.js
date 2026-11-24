import { fileURLToPath } from 'node:url';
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
const reportPath = fileURLToPath(new URL('../web/demo-report.json', import.meta.url));
try {
    const { server, url } = await startViewer({ reportPath, port, open: false, preview: true });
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
