import { explicitFiles } from './discover.js';
import fs from 'node:fs';
import { toolDetails } from './shared.js';
import { parseTimestamp } from '../time.js';
import fsp from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { categoryOf, isInjectedUserText, commandFamily, existsDir, extOf, flattenContent, num, walkJsonl, } from './shared.js';
export async function discoverClaude(roots, warnings) {
    const files = [];
    const seen = new Set();
    for (const root of roots) {
        if (!root)
            continue;
        const projectsDir = await resolveProjectsDir(root);
        if (!projectsDir)
            continue;
        let dirs;
        try {
            dirs = await fsp.readdir(projectsDir, { withFileTypes: true });
        }
        catch {
            continue;
        }
        dirs.sort((a, b) => a.name.localeCompare(b.name));
        for (const d of dirs) {
            if (!d.isDirectory())
                continue;
            const projectDir = path.join(projectsDir, d.name);
            let entries;
            try {
                entries = await fsp.readdir(projectDir, { withFileTypes: true });
            }
            catch {
                continue;
            }
            entries.sort((a, b) => a.name.localeCompare(b.name));
            for (const e of entries) {
                if (e.isFile() && e.name.endsWith('.jsonl')) {
                    const file = path.join(projectDir, e.name);
                    if (!seen.has(file)) {
                        seen.add(file);
                        files.push({ file, sidechain: false, parentSessionId: null });
                    }
                }
                else if (e.isDirectory()) {
                    const subRoot = path.join(projectDir, e.name, 'subagents');
                    if (!(await existsDir(subRoot)))
                        continue;
                    for (const file of await walkJsonl(subRoot)) {
                        if (!seen.has(file)) {
                            seen.add(file);
                            files.push({ file, sidechain: true, parentSessionId: e.name });
                        }
                    }
                }
            }
        }
    }
    for (const root of roots)
        for (const file of await explicitFiles(root, 'claude'))
            if (!seen.has(file)) {
                const parts = file.split(path.sep), index = parts.lastIndexOf('subagents');
                seen.add(file);
                files.push({ file, sidechain: index >= 0, parentSessionId: index >= 0 ? parts[index - 1] : null });
            }
    if (files.length === 0)
        warnings.push('未找到 Claude Code 会话文件');
    return files;
}
async function resolveProjectsDir(root) {
    const abs = path.resolve(root);
    const direct = path.basename(abs) === 'projects' ? abs : path.join(abs, 'projects');
    if (await existsDir(direct))
        return direct;
    if (await existsDir(abs))
        return abs;
    return null;
}
export async function parseClaudeFile(ref, acc) {
    const { file, sidechain, parentSessionId } = ref;
    let sid = sidechain ? parentSessionId : null;
    let title;
    const eventStart = acc.events.length, stamps = new Map();
    let cwd = '';
    let cliVersion = null;
    let startedAt = Infinity;
    let endedAt = -Infinity;
    const models = new Set();
    const toolNames = new Map();
    const seenToolIds = new Set();
    let lineNo = 0;
    let stream;
    try {
        stream = fs.createReadStream(file, { encoding: 'utf8' });
    }
    catch (err) {
        acc.warnings.messages.push('无法读取 Claude 会话: ' + file + ' (' + err.message + ')');
        return;
    }
    const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
    try {
        for await (let line of rl) {
            lineNo++;
            line = line.trim();
            if (!line)
                continue;
            let o;
            try {
                o = JSON.parse(line);
            }
            catch {
                acc.warnings.parseErrors++;
                continue;
            }
            if (o.type === 'ai-title') {
                if (!sidechain && acc.loadTitles && typeof o.aiTitle === 'string')
                    title = o.aiTitle;
                continue;
            }
            const stamp = parseTimestamp(o.timestamp);
            if (!Number.isFinite(stamp.t) && !stamp.tzFallback)
                continue;
            const ts = stamp.t ?? Date.parse(stamp.wallTime + 'Z');
            stamps.set(ts, stamp);
            if (!sid && o.sessionId)
                sid = o.sessionId;
            if (o.cwd && !cwd)
                cwd = o.cwd;
            if (o.version)
                cliVersion = o.version;
            if (ts < startedAt)
                startedAt = ts;
            if (ts > endedAt)
                endedAt = ts;
            const sidNow = sidechain ? (parentSessionId || o.sessionId || sid) : (o.sessionId || sid);
            if (!sidNow)
                continue;
            sid = sidNow;
            if (o.type === 'assistant') {
                const msg = o.message || {};
                const model = msg.model || null;
                if (model)
                    models.add(model);
                addClaudeUsage(acc, sidNow, msg.id || 'line-' + lineNo, ts, model, msg.usage || {});
                if (Array.isArray(msg.content)) {
                    for (const b of msg.content) {
                        if (!b || b.type !== 'tool_use' || !b.id || seenToolIds.has(b.id))
                            continue;
                        seenToolIds.add(b.id);
                        const name = String(b.name || 'unknown');
                        toolNames.set(b.id, name);
                        const input = b.input && typeof b.input === 'object' ? b.input : {};
                        const cat = categoryOf(name);
                        const fp = input.file_path || input.path || input.notebook_path || '';
                        acc.events.push({
                            k: 'tool',
                            t: ts,
                            sid: sidNow,
                            src: 'claude',
                            name,
                            cat,
                            cmd: cat === 'shell' ? commandFamily(input.command) : '',
                            ext: fp ? extOf(fp) : '',
                            ...toolDetails(name, input),
                        });
                    }
                }
                continue;
            }
            if (o.type === 'user') {
                const content = o.message && o.message.content;
                if (typeof content === 'string') {
                    if (!sidechain)
                        handleUserText(acc, o, content, ts, sidNow);
                }
                else if (Array.isArray(content)) {
                    for (const b of content) {
                        if (!b)
                            continue;
                        if (b.type === 'tool_result')
                            handleToolResult(acc, o, b, ts, sidNow, toolNames);
                        else if (!sidechain && b.type === 'text' && typeof b.text === 'string')
                            handleUserText(acc, o, b.text, ts, sidNow);
                    }
                }
                continue;
            }
            if (o.type === 'system' && o.subtype === 'turn_duration') {
                acc.events.push({
                    k: 'turn',
                    t: ts,
                    sid: sidNow,
                    src: 'claude',
                    durationMs: num(o.durationMs),
                    messageCount: num(o.messageCount),
                });
                continue;
            }
            if (o.type === 'permission-mode' && o.permissionMode) {
                acc.events.push({ k: 'mode', t: ts, sid: sidNow, src: 'claude', mode: o.permissionMode });
                continue;
            }
            if (o.type === 'attachment' && o.attachment && (o.attachment.type === 'plan_mode' || o.attachment.type === 'plan_mode_exit')) {
                acc.events.push({
                    k: 'mode',
                    t: ts,
                    sid: sidNow,
                    src: 'claude',
                    mode: o.attachment.type === 'plan_mode' ? 'plan' : 'normal',
                });
                continue;
            }
            if (['summary', 'api-request', 'api-request-blob', 'api-request-shape', 'file-history-snapshot', 'mode', 'atis-latch', 'last-prompt', 'tools-used', 'queue-operation', 'ai-title', 'attachment'].includes(o.type)) {
                continue;
            }
            acc.warnings.unknown++;
        }
    }
    catch (err) {
        acc.warnings.messages.push('读取 Claude 会话中断: ' + path.basename(file) + ' (' + err.message + ')');
    }
    finally {
        rl.close();
        stream.destroy();
    }
    for (const e of acc.events.slice(eventStart)) {
        Object.assign(e, stamps.get(e.t));
        if (sidechain)
            e.subagentId = sid + '::subagent::' + path.basename(file, '.jsonl');
    }
    for (const u of acc.usage.values())
        if (u.sid === sid)
            Object.assign(u, stamps.get(u.t));
    if (!sid)
        sid = parentSessionId || path.basename(file, '.jsonl');
    if (endedAt >= startedAt) {
        acc.sessions.push({
            id: sidechain ? sid + '::subagent::' + path.basename(file, '.jsonl') : sid,
            source: 'claude',
            ...(title === undefined ? {} : { title }),
            startedAt,
            endedAt,
            cwd,
            models: Array.from(models),
            isSidechain: !!sidechain,
            parentSessionId: sidechain ? sid : null,
            cliVersion,
        });
    }
}
function handleUserText(acc, o, text, ts, sid) {
    const t = String(text || '').trim();
    if (!t)
        return;
    if (t.includes('[Request interrupted by user')) {
        acc.events.push({ k: 'interrupt', t: ts, sid, src: 'claude' });
        return;
    }
    if (o.isMeta)
        return;
    if (!isHumanPrompt(o, t))
        return;
    acc.events.push({ k: 'prompt', t: ts, sid, src: 'claude', text: t, human: true });
}
function isHumanPrompt(o, text) {
    if (o.isMeta || text.startsWith('<') || isInjectedUserText(text))
        return false;
    if (o.promptSource === 'typed')
        return true;
    if (o.origin && o.origin.kind === 'human')
        return true;
    if (o.promptSource && o.promptSource !== 'typed')
        return false;
    if (o.origin && o.origin.kind && o.origin.kind !== 'human')
        return false;
    if (o.isMeta)
        return false;
    if (text.startsWith('<'))
        return false;
    return true;
}
function handleToolResult(acc, o, b, ts, sid, toolNames) {
    const name = toolNames.get(b.tool_use_id) || null;
    const pd = o.permissionDecision || null;
    const tur = o.toolUseResult;
    const text = flattenContent(b.content);
    let rejectedBy = null;
    if (pd && pd.decision === 'reject') {
        rejectedBy = pd.source === 'config' ? 'system' : 'user';
    }
    if (!rejectedBy && /The user doesn't want to take this action|The user doesn't want to proceed|User rejected|user rejected this tool use/i.test(text)) {
        rejectedBy = 'user';
    }
    const isError = b.is_error === true || (typeof tur === 'string' && tur.startsWith('Error:'));
    const autoApproved = !!(pd && pd.decision === 'accept' && pd.source === 'config');
    const userApproved = !!(pd && pd.decision === 'accept' && String(pd.source || '').startsWith('user'));
    const modified = !!(tur && typeof tur === 'object' && tur.userModified === true);
    const interrupted = !!(tur && typeof tur === 'object' && tur.interrupted === true) ||
        /^\[Request interrupted by user/.test(text);
    acc.events.push({
        k: 'result',
        t: ts,
        sid,
        src: 'claude',
        name,
        cat: categoryOf(name),
        decision: rejectedBy === 'system' ? null : rejectedBy === 'user' ? 'reject' : modified ? 'modify' : autoApproved ? 'default' : userApproved ? 'accept' : null,
        blockedByRule: rejectedBy === 'system',
        ok: !isError && !rejectedBy,
        rejectedBy,
        auto: autoApproved,
        userApproved,
        modified,
        interrupted,
    });
}
function addClaudeUsage(acc, sid, messageId, ts, model, usage) {
    const key = sid + '::' + messageId;
    const u = {
        input: num(usage.input_tokens),
        output: num(usage.output_tokens),
        cacheRead: num(usage.cache_read_input_tokens),
        cacheWrite: num(usage.cache_creation_input_tokens),
    };
    const prev = acc.usage.get(key);
    if (!prev) {
        acc.usage.set(key, { sid, t: ts, model: model || null, usage: u });
        return;
    }
    prev.t = Math.min(prev.t, ts);
    if (!prev.model && model)
        prev.model = model;
    prev.usage.input = Math.max(prev.usage.input, u.input);
    prev.usage.output = Math.max(prev.usage.output, u.output);
    prev.usage.cacheRead = Math.max(prev.usage.cacheRead, u.cacheRead);
    prev.usage.cacheWrite = Math.max(prev.usage.cacheWrite, u.cacheWrite);
}
export function finishClaudeUsage(acc) {
    for (const entry of acc.usage.values()) {
        acc.events.push({
            k: 'assistant',
            ...entry,
            t: entry.t,
            sid: entry.sid,
            src: 'claude',
            model: entry.model,
            usage: entry.usage,
        });
    }
    acc.usage.clear();
}
