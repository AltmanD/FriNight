import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scanSources } from "../src/scan.js";
import { buildReport } from "../src/report/build.js";
export const DEMO_NOW = "2026-11-20T13:03:11Z";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export async function generateDemo({ root = ROOT, writeWeb = true } = {}) {
    const claude = path.join(root, ".demo/.claude"), codex = path.join(root, ".demo/.codex");
    const dir = path.join(claude, "projects/synthetic");
    // Remove only this generator's known synthetic filenames from both sources.
    for (let n = 1; n <= 24; n++)
        for (const folder of [dir, path.join(codex, "sessions")])
            await fs.rm(path.join(folder, "demo-" + String(n).padStart(2, "0") + ".jsonl"), { force: true });
    await fs.mkdir(dir, { recursive: true });
    await fs.mkdir(path.join(codex, "sessions"), { recursive: true });
    const titles = [];
    const projects = [["frinight", [21, 21, 20, 20, 20, 20, 20, 20, 20]], ["paper-notes", [8, 8, 8, 8, 8, 8, 8, 7]], ["little-tools", [7, 7, 7, 7, 7, 7, 6]]];
    const prompts = ["修复登录报错，重构接口", "翻译这篇文档", "做一份季度汇报 PPT", "讨论下一步方案", "润色这篇周报", "继续"];
    const labels = ["修复登录接口", "翻译使用文档", "整理季度汇报", "讨论实现方案", "润色周报草稿", "继续处理任务"];
    let i = 0;
    for (const [project, counts] of projects)
        for (const turns of counts) {
            const id = "demo-" + String(i + 1).padStart(2, "0"), isCodex = i >= 18;
            const task = i < 11 ? 0 : i < 15 ? 1 : i < 19 ? 2 : i < 21 ? 3 : i < 23 ? 4 : 5;
            const start = Date.UTC(2026, 10, 14 + i % 6, 1 + i % 10);
            const stamp = n => new Date(start + n * 60000).toISOString();
            const common = { sessionId: id, cwd: "/demo/" + project };
            const rows = isCodex ? [{ timestamp: stamp(0), type: "session_meta", payload: { id, cwd: common.cwd } }, { timestamp: stamp(0), type: "turn_context", payload: { model: "gpt-5", approval_policy: "on-request" } }] : [{ ...common, timestamp: stamp(0), type: "ai-title", aiTitle: labels[task] }];
            if (isCodex)
                titles.push({ id, thread_name: labels[task] });
            for (let n = 0; n < turns; n++) {
                const t = n * 5, tool = id + "-" + n;
                if (isCodex) {
                    rows.push({ timestamp: stamp(t), type: "event_msg", payload: { type: "task_started" } }, { timestamp: stamp(t), type: "event_msg", payload: { type: "user_message", message: prompts[task] } }, { timestamp: stamp(t + 1), type: "response_item", payload: { type: "function_call", name: "exec_command", call_id: tool, arguments: JSON.stringify({ cmd: task === 2 ? "pandoc notes.md -o report.pptx" : task === 5 ? "git status" : "rg TODO src" }) } }, { timestamp: stamp(t + 2), type: "event_msg", payload: { type: "token_count", info: { last_token_usage: { input_tokens: 12000, cached_input_tokens: 9000, output_tokens: 800 } } } });
                }
                else {
                    const name = task === 0 || task === 4 ? "Edit" : task === 2 || task === 5 ? "Bash" : "Read";
                    const input = name === "Bash" ? { command: task === 2 ? "pandoc notes.md -o report.pptx" : "git status" } : { file_path: task === 0 ? "/demo/app.ts" : "/demo/notes.md", old_string: "before", new_string: "after" };
                    rows.push({ ...common, timestamp: stamp(t), type: "user", promptSource: "typed", message: { role: "user", content: prompts[task] } }, { ...common, timestamp: stamp(t + 1), type: "assistant", message: { id: tool, model: "claude-sonnet-4-5-20250929", usage: { input_tokens: 1200, output_tokens: 800, cache_read_input_tokens: 18000, cache_creation_input_tokens: 200 }, content: [{ type: "tool_use", id: tool, name, input }] } }, { ...common, timestamp: stamp(t + 2), type: "user", permissionDecision: { decision: "accept", source: n % 6 ? "config" : "user" }, message: { content: [{ type: "tool_result", tool_use_id: tool, content: "Done" }] } });
                }
            }
            await fs.writeFile(path.join(isCodex ? path.join(codex, "sessions") : dir, id + ".jsonl"), rows.map(row => JSON.stringify(row)).join("\n") + "\n");
            i++;
        }
    await fs.writeFile(path.join(codex, "session_index.jsonl"), titles.map(row => JSON.stringify(row)).join("\n") + "\n");
    const scan = await scanSources({ claudeDirs: [claude], codexHomes: [codex] });
    const timeline = demoTimeline(scan);
    const report = buildReport({ scan: timeline, timezone: "Asia/Shanghai", now: DEMO_NOW, options: { demo: true, summary: "titles" } });
    if (writeWeb) {
        await fs.mkdir(path.join(root, "web"), { recursive: true });
        await fs.writeFile(path.join(root, "web/demo-report.json"), JSON.stringify(report, null, 2) + "\n");
        await fs.writeFile(path.join(root, "web/demo-share.json"), JSON.stringify(report.share, null, 2) + "\n");
    }
    return { scan, report, timeline };
}
// 周报、往期和年报共享一条合成时间线，基准脚本仍取未扩展的单批扫描。
function demoTimeline(scan) {
    const sessions = [...scan.sessions], events = [...scan.events];
    for (let week = 1; week <= 96; week++) {
        const offset = week * 7 * 86400000;
        const count = 5 + (week * 13 + Math.floor(week / 4) * 7) % 20;
        const ids = new Map(scan.sessions.slice(-count).map(s => [s.id, `${week}-${s.id}`]));
        for (const s of scan.sessions) if (ids.has(s.id)) sessions.push({ ...s, id: ids.get(s.id),
            startedAt: s.startedAt - offset, endedAt: s.endedAt - offset });
        for (const e of scan.events) if (ids.has(e.sid)) events.push({ ...e, sid: ids.get(e.sid), t: e.t - offset });
    }
    return { ...scan, sessions, events };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    await generateDemo();
    console.log("Generated demo reports from synthetic local sessions.");
}
