import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createServer, listen } from "../src/server.js";
async function setup(t, options = {}) {
    const server = createServer(options);
    const port = await listen(server, 0);
    t.after(() => new Promise(resolve => server.close(resolve)));
    assert.equal(server.address().address, "127.0.0.1");
    return (path, { host = "127.0.0.1:" + port, method = "GET" } = {}) => new Promise((resolve, reject) => {
        const req = http.request({ hostname: "127.0.0.1", port, path, method, headers: { host } }, res => {
            let text = "";
            res.on("data", chunk => text += chunk);
            res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, json: () => JSON.parse(text) }));
        });
        req.on("error", reject);
        req.end();
    });
}
const report = timezone => ({ meta: { range: { timezone }, redact: { locked: false } }, metrics: { summary: { mode: "titles" } }, share: { timezone } });
test("loopback host enforcement, methods, traversal and headers", async (t) => {
    const request = await setup(t, { report: report("Asia/Shanghai") });
    for (const [path, options, status] of [["/", { host: "evil.example" }, 421], ["/", { host: "127.0.0.1:8080" }, 200], ["/", { method: "POST" }, 405], ["/..%2fpackage.json", {}, 403], ["/%5c..%5cpackage.json", {}, 403], ["/%5C..%5Cpackage.json", {}, 403]]) {
        const r = await request(path, options);
        assert.equal(r.status, status, path);
        assert.ok(r.headers["content-security-policy"]);
        assert.equal(r.headers["x-content-type-options"], "nosniff");
    }
});
test('动画资源从本机读取，脚本、图集和配乐返回正确的 MIME 类型', async t => {
    const request = await setup(t);
    for (const [url, type] of [['/recap.svg','image/svg+xml'], ['/recap.mp3','audio/mpeg'], ['/vendor/mp4-muxer.mjs','text/javascript; charset=utf-8']]) {
        const response = await request(url, {method:'HEAD'});
        assert.equal(response.status, 200);
        assert.equal(response.headers['content-type'], type);
        assert.match(response.headers['content-security-policy'], /connect-src 'self'/);
    }
});
test("timezone rebuild, invalid fallback, cache and explicit priority", async (t) => {
    let builds = 0;
    const build = ({ timezone, now }) => { builds++; assert.equal(now, 123); return report(timezone); };
    const request = await setup(t, { scan: { events: [] }, now: 123, build });
    for (const tz of ["America/Los_Angeles", "Asia/Shanghai", "America/Los_Angeles", "Mars/Base"]) {
        const r = await request("/report.json?tz=" + tz);
        assert.equal(r.status, 200);
        assert.equal(r.headers["cache-control"], "no-store");
        assert.equal(r.json().meta.range.timezone, tz === "Mars/Base" ? "Asia/Shanghai" : tz);
    }
    assert.equal(builds, 2);
    assert.equal((await request("/share.json?tz=America/Los_Angeles")).json().timezone, "America/Los_Angeles");
    assert.equal(builds, 2);
    const fixed = await setup(t, { scan: {}, timezone: "Asia/Tokyo", now: 123, build });
    assert.equal((await fixed("/report.json?tz=America/Los_Angeles")).json().meta.range.timezone, "Asia/Tokyo");
});
test('有扫描结果时仍复用同一时区的原周报，跨时区的报告与分享共用一次构建', async t => {
    const original = report('Asia/Shanghai');
    const builds = [];
    const request = await setup(t, { report: original, scan: { events: [] }, build: ({ timezone }) => {
        builds.push(timezone);
        return report(timezone);
    } });
    for (const timezone of ['Asia/Shanghai', 'Asia/Tokyo', 'Asia/Shanghai']) {
        assert.deepEqual((await request(`/report.json?tz=${timezone}`)).json(), report(timezone));
        assert.deepEqual((await request(`/share.json?tz=${timezone}`)).json(), report(timezone).share);
    }
    assert.deepEqual(builds, ['Asia/Tokyo']);
});

test('切换成隐藏项目或仅统计摘要时，即使时区相同也必须重建', async t => {
    for (const options of [{ redact: true }, { summary: 'facts' }]) {
        const request = await setup(t, { report: report('Asia/Shanghai'), scan: {}, options, build: ({ options }) => {
            assert.equal(options.summary, 'facts');
            return { share: { rebuilt: true, locked: options.redact } };
        } });
        assert.deepEqual((await request('/share.json?tz=Asia/Shanghai')).json(), { rebuilt: true, locked: !!options.redact });
    }
});

test("view rescans once and preserves locked privacy", async (t) => {
    let scans = 0;
    const original = report("Asia/Shanghai");
    original.meta.redact.locked = true;
    original.metrics.summary.mode = "facts";
    const request = await setup(t, { report: original, options: { summary: "titles" }, rescan: options => {
            scans++;
            assert.equal(options.redact, true);
            assert.equal(options.summary, "facts");
            return { events: [] };
        }, build: ({ timezone, options }) => { assert.equal(options.redact, true); assert.equal(options.summary, "facts"); return report(timezone); } });
    await request("/report.json?tz=Asia/Shanghai");
    assert.equal(scans, 0);
    await request("/report.json?tz=Asia/Tokyo");
    await request("/report.json?tz=America/New_York");
    assert.equal(scans, 1);
});
test("missing product reports and shares are 503; preview is 404", async (t) => {
    const empty = await setup(t);
    assert.equal((await empty("/report.json")).status, 503);
    const missingShare = report("Asia/Shanghai");
    missingShare.share = null;
    const request = await setup(t, { report: missingShare });
    assert.equal((await request("/share.json")).status, 503);
    const preview = await setup(t, { preview: true });
    assert.equal((await preview("/report.json")).status, 404);
});
test("LRU evicts least recently accessed after eight reports", async (t) => {
    let builds = 0;
    const request = await setup(t, { scan: {}, build: ({ timezone }) => { builds++; return report(timezone); } });
    const zones = ["Asia/Shanghai", "Asia/Tokyo", "America/New_York", "America/Los_Angeles", "Europe/London", "Europe/Paris", "Australia/Sydney", "Pacific/Auckland"];
    for (const tz of zones)
        await request("/report.json?tz=" + tz);
    await request("/report.json?tz=" + zones[0]);
    await request("/report.json?tz=Asia/Dubai");
    await request("/report.json?tz=" + zones[0]);
    assert.equal(builds, 9);
    await request("/report.json?tz=" + zones[1]);
    assert.equal(builds, 10);
});

test('年初切换浏览器时区时，本年跟随当地日期，指定年份仍然固定', async t => {
    const now = '2025-12-31T16:30:00Z';
    const scan = { sessions: [], events: [] };
    const { buildReport } = await import('../src/report/build.js');
    const options = { period: 'year', year: 'current' };
    const original = buildReport({ scan, now, options });
    const request = await setup(t, { now, scan, options, report: original });
    const east = (await request('/report.json?tz=Asia/Shanghai')).json();
    const west = (await request('/report.json?tz=America/New_York')).json();
    assert.equal(east.meta.range.localFrom, '2026-01-01');
    assert.equal(west.meta.range.localFrom, '2025-01-01');
    assert.equal((await request('/report.json?year=2026&tz=America/New_York')).status, 400);
    assert.equal((await request('/report.json?year=2024&tz=America/New_York')).json().meta.range.days, 366);
    assert.equal((await request('/report.json?period=week')).json().meta.range.kind, 'last7');
});
