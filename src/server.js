import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { openBrowser } from './platform.js';
import { resolveTimezone } from './time.js';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const WEB_ROOT = path.resolve(HERE, '..', 'web');
const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.mp3': 'audio/mpeg',
    '.ico': 'image/x-icon',
    '.txt': 'text/plain; charset=utf-8',
    '.woff2': 'font/woff2',
};
const CSP = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
].join('; ');
function securityHeaders(res) {
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'DENY');
}
function sendJson(res, status, body) {
    const data = Buffer.from(JSON.stringify(body));
    securityHeaders(res);
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': data.length,
        'Cache-Control': 'no-store',
    });
    res.end(data);
}
/**
 * Local-only viewer. Binds to 127.0.0.1, serves the web/ directory and the
 * in-memory report at /report.json. Nothing is ever sent off the machine.
 */
export function createServer({ report = null, reportPath = null, webRoot = WEB_ROOT, scan = null, now = Date.now(), options = {}, timezone, rescan, preview = false, build = async (args) => (await import('./report/build.js')).buildReport(args) } = {}) {
    const root = path.resolve(webRoot);
    const cache = new Map();
    let loaded, rescanning;
    const unavailable = preview ? 404 : 503;
    async function getReport(requested) {
        if (preview)
            return report || (reportPath ? JSON.parse(await fsp.readFile(reportPath, 'utf8')) : null);
        loaded ||= Promise.resolve(report || (reportPath ? fsp.readFile(reportPath, 'utf8').then(JSON.parse) : null));
        const original = await loaded;
        if (preview)
            return original;
        const tz = resolveTimezone(timezone || requested);
        const effective = { ...options, redact: Boolean(options.redact || original?.meta?.redact?.locked), summary: options.summary === 'facts' || original?.metrics?.summary?.mode === 'facts' ? 'facts' : (options.summary || 'titles') };
        if (effective.redact)
            effective.summary = 'facts';
        const key = [tz, effective.summary, effective.redact].join(':');
        if (cache.has(key)) {
            const body = cache.get(key);
            cache.delete(key);
            cache.set(key, body);
            return body;
        }
        const unchanged = original && tz === original.meta?.range?.timezone && effective.redact === Boolean(original.meta?.redact?.locked) && effective.summary === (original.metrics?.summary?.mode || 'titles');
        if (!scan && !unchanged && rescan) {
            rescanning ||= Promise.resolve().then(() => rescan(effective));
            const result = await rescanning;
            scan = result?.scan || result;
            if (result?.now !== undefined)
                now = result.now;
        }
        const body = scan ? await build({ scan, timezone: tz, now, options: effective }) : unchanged ? original : null;
        if (body) {
            cache.set(key, body);
            if (cache.size > 8)
                cache.delete(cache.keys().next().value);
        }
        return body;
    }
    return http.createServer(async (req, res) => {
        try {
            securityHeaders(res);
            if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(req.headers.host || '')) {
                sendJson(res, 421, { error: '不接受此主机名' });
                return;
            }
            if (req.method !== 'GET' && req.method !== 'HEAD') {
                securityHeaders(res);
                res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', Allow: 'GET, HEAD' });
                res.end('Method Not Allowed');
                return;
            }
            const url = new URL(req.url || '/', 'http://127.0.0.1');
            let pathname;
            try {
                pathname = decodeURIComponent(url.pathname);
            }
            catch {
                sendJson(res, 400, { error: '无效地址' });
                return;
            }
            if (pathname.includes(String.fromCharCode(92)) || pathname.includes(String.fromCharCode(0)) || pathname.split('/').includes('..')) {
                sendJson(res, 403, { error: 'Forbidden' });
                return;
            }
            if (pathname === '/report.json' || pathname === '/share.json') {
                let body;
                try {
                    body = await getReport(url.searchParams.get('tz'));
                }
                catch {
                    sendJson(res, unavailable, { error: '无法读取报告，请刷新后重试。' });
                    return;
                }
                if (!body) {
                    sendJson(res, unavailable, { error: '还没有生成报告' });
                    return;
                }
                if (pathname === '/share.json') {
                    body = body.share ?? null;
                    if (!body) {
                        sendJson(res, unavailable, { error: '还没有可用的分享数据' });
                        return;
                    }
                }
                if (req.method === 'HEAD') {
                    securityHeaders(res);
                    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
                    res.end();
                    return;
                }
                sendJson(res, 200, body);
                return;
            }
            const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
            const target = path.resolve(root, rel);
            if (target !== root && !target.startsWith(root + path.sep)) {
                securityHeaders(res);
                res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('Forbidden');
                return;
            }
            let file = target;
            let stat;
            try {
                stat = await fsp.stat(file);
                if (stat.isDirectory()) {
                    file = path.join(file, 'index.html');
                    stat = await fsp.stat(file);
                }
            }
            catch {
                securityHeaders(res);
                res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('Not Found');
                return;
            }
            const realFile = await fsp.realpath(file);
            const realRoot = await fsp.realpath(root);
            if (!realFile.startsWith(realRoot + path.sep) || !stat.isFile()) {
                sendJson(res, 403, { error: 'Forbidden' });
                return;
            }
            const etag = '"' + stat.size.toString(16) + '-' + Math.floor(stat.mtimeMs).toString(16) + '"';
            if (req.headers['if-none-match'] === etag) {
                securityHeaders(res);
                res.writeHead(304, { ETag: etag });
                res.end();
                return;
            }
            const ext = path.extname(file).toLowerCase();
            securityHeaders(res);
            res.writeHead(200, {
                'Content-Type': MIME[ext] || 'application/octet-stream',
                'Content-Length': stat.size,
                ETag: etag,
                'Cache-Control': 'no-cache',
            });
            if (req.method === 'HEAD') {
                res.end();
                return;
            }
            fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
        }
        catch (err) {
            if (!res.headersSent) {
                securityHeaders(res);
                res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
            }
            res.end('Internal Error: ' + err.message);
        }
    });
}
export function listen(server, port, host = '127.0.0.1') {
    return new Promise((resolve, reject) => {
        function onError(err) {
            server.off('listening', onListening);
            reject(err);
        }
        function onListening() {
            server.off('error', onError);
            resolve(server.address().port);
        }
        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(port, host);
    });
}
export async function startViewer({ port = 4173, open = true, ...config } = {}) {
    const server = createServer(config);
    let actual = port;
    if (port === 0) {
        actual = await listen(server, 0);
    }
    else {
        let lastErr = null;
        for (let i = 0; i < 20 && port + i <= 65535; i++) {
            try {
                actual = await listen(server, port + i);
                lastErr = null;
                break;
            }
            catch (err) {
                lastErr = err;
                if (err.code !== 'EADDRINUSE')
                    throw err;
            }
        }
        if (lastErr)
            throw lastErr;
    }
    const url = 'http://127.0.0.1:' + actual + '/';
    if (open)
        openBrowser(url);
    return { server, url, port: actual };
}
