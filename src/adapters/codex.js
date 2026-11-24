import { explicitFiles } from './discover.js';
import fs from 'node:fs';
import { toolDetails, splitExec } from './shared.js';
import { parseTimestamp } from '../time.js';
import fsp from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { anyUsage, categoryOf, commandFamily, commandFromArgs, diffUsage, existsDir, extFromArgs, extOf, isInjectedUserText, normalizeKey, num, usageFrom, walkJsonl, } from './shared.js';
export async function discoverCodex(roots, warnings) {
    const candidates = [];
    for (const root of roots) {
        if (!root)
            continue;
        const base = await resolveCodexHome(root);
        if (!base)
            continue;
        for (const sub of ['sessions', 'archived_sessions']) {
            const dir = path.join(base, sub);
            if (await existsDir(dir))
                candidates.push(...(await walkJsonl(dir)));
        }
    }
    for (const root of roots)
        for (const file of await explicitFiles(root, 'codex'))
            if (!candidates.includes(file))
                candidates.push(file);
    if (candidates.length === 0)
        warnings.push('未找到 Codex 会话文件');
    candidates.sort();
    const byId = new Map();
    for (const file of candidates) {
        let id = null;
        try {
            id = await readFirstSessionId(file);
        }
        catch {
            /* ignore */
        }
        let size = 0;
        try {
            size = (await fsp.stat(file)).size;
        }
        catch {
            /* ignore */
        }
        const key = id || file;
        const prev = byId.get(key);
        if (!prev) {
            byId.set(key, { file, size });
        }
        else if (size > prev.size) {
            warnings.push('Codex 会话重复，使用较大的文件: ' + path.basename(file));
            byId.set(key, { file, size });
        }
        else {
            warnings.push('Codex 会话重复，忽略: ' + path.basename(file));
        }
    }
    return Array.from(byId.values()).map((v) => v.file);
}
async function resolveCodexHome(root) {
    const abs = path.resolve(root);
    if (await existsDir(path.join(abs, 'sessions')))
        return abs;
    if (path.basename(abs) === 'sessions' || path.basename(abs) === 'archived_sessions') {
        return path.dirname(abs);
    }
    if (await existsDir(abs))
        return abs;
    return null;
}
async function readFirstSessionId(file) {
    const handle = await fsp.open(file, 'r');
    try {
        const buf = Buffer.alloc(256 * 1024);
        const { bytesRead } = await handle.read(buf, 0, buf.length, 0);
        const text = buf.subarray(0, bytesRead).toString('utf8');
        for (const line of text.split('\n')) {
            const t = line.trim();
            if (!t)
                continue;
            try {
                const o = JSON.parse(t);
                const p = o.payload || {};
                return p.id || p.session_id || null;
            }
            catch {
                return null;
            }
        }
        return null;
    }
    finally {
        await handle.close();
    }
}
export async function parseCodexFile(file, acc) {
    let sid = null;
    let cwd = '';
    let cliVersion = null;
    let model = null;
    let approvalPolicy = null;
    let sandbox = null;
    let startedAt = Infinity;
    let endedAt = -Infinity;
    const models = new Set();
    const callTools = new Map();
    const seenUser = new Map();
    let hasTurns = false, sidechain = false, parentSessionId = null, ownId = null, boundary = null, replay = false, ordinal = -1, sourceTimezone = null;
    const eventStart = acc.events.length, stamps = new Map();
    const seenAssistant = new Set();
    let prevTotal = null;
    let sawTokenCount = false;
    const usageRecords = [];
    let stream;
    try {
        stream = fs.createReadStream(file, { encoding: 'utf8' });
    }
    catch (err) {
        acc.warnings.messages.push('无法读取 Codex 会话: ' + path.basename(file) + ' (' + err.code + ')');
        return;
    }
    const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
    try {
        for await (let line of rl) {
            ordinal++;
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
            const p = o.payload && typeof o.payload === 'object' ? o.payload : {};
            if (o.type === 'world_state')
                sourceTimezone = p.state?.environments?.timezone || sourceTimezone;
            const stamp = parseTimestamp(o.timestamp ?? p.timestamp, sourceTimezone);
            if (!Number.isFinite(stamp.t) && !stamp.tzFallback)
                continue;
            const ts = stamp.t ?? Date.parse(stamp.wallTime + 'Z');
            stamps.set(ts, stamp);
            if (ts < startedAt)
                startedAt = ts;
            if (ts > endedAt)
                endedAt = ts;
            if (o.type === 'session_meta') {
                // A child transcript replays its parent's session_meta as well.
                // Only the file's first metadata record defines its identity.
                if (ownId) continue;
                ownId = p.id || p.session_id || sid;
                parentSessionId = p.source?.subagent?.thread_spawn?.parent_thread_id || p.forked_from_id || null;
                sidechain = p.thread_source === 'subagent' || !!p.source?.subagent?.thread_spawn?.parent_thread_id;
                sid = sidechain ? (parentSessionId || ownId) : ownId;
                boundary = Number.isInteger(p.subagent_history_start_ordinal) ? p.subagent_history_start_ordinal : null;
                replay = sidechain;
                cwd = p.cwd || cwd;
                cliVersion = p.cli_version || cliVersion;
                continue;
            }
            if (replay && o.type === 'turn_context' && p.model) model = p.model;
            if (replay) {
                if ((boundary !== null && (Number.isInteger(o.ordinal) ? o.ordinal : ordinal) >= boundary) || o.type === 'inter_agent_communication_metadata' || p.type === 'inter_agent_communication_metadata')
                    replay = false;
                else
                    continue;
            }
            if (o.type === 'event_msg' && p.type === 'task_started') {
                hasTurns = true;
                seenUser.clear();
            }
            if (o.type === 'turn_context') {
                if (p.model) {
                    model = p.model;
                    models.add(model);
                }
                if (p.approval_policy != null)
                    approvalPolicy = String(p.approval_policy);
                if (p.sandbox_policy != null) {
                    sandbox = typeof p.sandbox_policy === 'object'
                        ? (p.sandbox_policy.type || p.sandbox_policy.mode || JSON.stringify(p.sandbox_policy))
                        : String(p.sandbox_policy);
                }
                if (sid)
                    acc.events.push({ k: 'mode', t: ts, sid, src: 'codex', mode: 'approval:' + (approvalPolicy || 'unknown') });
                continue;
            }
            if (!sid)
                sid = path.basename(file, '.jsonl');
            if (o.type === 'response_item') {
                if (p.type === 'message') {
                    const role = String(p.role || '');
                    const texts = extractTexts(p.content);
                    if (role === 'user' && !sidechain) {
                        for (const text of texts) {
                            if (isInjectedUserText(text))
                                continue;
                            const key = normalizeKey(text);
                            if (!key || (seenUser.has(key) && (hasTurns || Math.abs(ts - seenUser.get(key)) <= 5000)))
                                continue;
                            seenUser.set(key, ts);
                            acc.events.push({ k: 'prompt', t: ts, sid, src: 'codex', text, human: true });
                        }
                    }
                    else if (role === 'assistant') {
                        const text = texts.join('\n').trim();
                        const key = normalizeKey(text);
                        if (key && !seenAssistant.has(key)) {
                            seenAssistant.add(key);
                            acc.events.push({ k: 'assistant', t: ts, sid, src: 'codex', model, usage: null });
                        }
                    }
                    continue;
                }
                if (p.type === 'function_call' || p.type === 'custom_tool_call' || p.type === 'local_shell_call' || p.type === 'web_search_call') {
                    const name = p.name || (p.type === 'local_shell_call' ? 'local_shell' : p.type === 'web_search_call' ? 'web_search' : 'unknown');
                    const cat = categoryOf(name);
                    const args = p.type === 'local_shell_call' ? { command: p.action?.command } : p.type === 'custom_tool_call' ? { patch: p.input } : parseArgs(p.arguments);
                    if (p.type === 'custom_tool_call' && /(?:^|__)exec$/.test(name)) {
                        for (const tool of splitExec(p.input))
                            acc.events.push({ k: 'tool', t: ts, sid, src: 'codex', ...tool });
                        continue;
                    }
                    const callId = p.call_id || p.id || null;
                    if (callId)
                        callTools.set(callId, { name, cat });
                    let ext = extFromArgs(args);
                    let patchFiles = 0;
                    if (typeof args.patch === 'string') {
                        for (const m of args.patch.matchAll(/\*\*\* (?:Update|Add|Delete) File: (.+)/g)) {
                            patchFiles++;
                            if (!ext)
                                ext = extOf(m[1].trim());
                        }
                    }
                    acc.events.push({
                        k: 'tool',
                        t: ts,
                        sid,
                        src: 'codex',
                        name,
                        cat,
                        cmd: cat === 'shell' ? (commandFromArgs(args) || commandFamily(typeof args.command === 'string' ? args.command : '')) : '',
                        ext,
                        files: patchFiles,
                        ...toolDetails(name, args),
                    });
                    continue;
                }
                if (p.type === 'function_call_output') {
                    const call = callTools.get(p.call_id) || { name: null };
                    const out = typeof p.output === 'string' ? p.output : JSON.stringify(p.output ?? '');
                    const exit = extractExitCode(out);
                    const rejected = /rejected|denied|declined by user|not approved|user rejected/i.test(out);
                    acc.events.push({
                        k: 'result',
                        t: ts,
                        sid,
                        src: 'codex',
                        name: call.name,
                        ok: exit == null ? !rejected : exit === 0,
                        rejectedBy: rejected ? 'user' : null,
                        auto: false,
                        userApproved: false,
                        modified: false,
                        interrupted: false,
                    });
                    continue;
                }
                continue;
            }
            if (o.type === 'event_msg') {
                if (p.type === 'token_count') {
                    sawTokenCount = true;
                    const info = p.info || {};
                    const total = info.total_token_usage;
                    if (total) {
                        const cur = usageFrom(total);
                        cur.input = num(total.input_tokens);
                        const delta = prevTotal ? diffUsage(cur, prevTotal) : { ...cur };
                        prevTotal = cur;
                        delta.input = Math.max(0, delta.input - delta.cacheRead);
                        if (anyUsage(delta)) {
                            acc.events.push({ k: 'usage', t: ts, sid, src: 'codex', model, usage: delta });
                        }
                    }
                    else if (info.last_token_usage && anyUsage(usageFrom(info.last_token_usage))) {
                        acc.events.push({ k: 'usage', t: ts, sid, src: 'codex', model, usage: usageFrom(info.last_token_usage) });
                    }
                    continue;
                }
                if (p.type === 'task_complete') {
                    acc.events.push({
                        k: 'turn',
                        t: ts,
                        sid,
                        src: 'codex',
                        durationMs: num(p.duration_ms),
                        messageCount: 0,
                    });
                    continue;
                }
                if (p.type === 'turn_aborted' && p.reason === 'interrupted') {
                    acc.events.push({ k: 'interrupt', t: ts, sid, src: 'codex' });
                    continue;
                }
                if (p.type === 'user_message' && typeof p.message === 'string' && !sidechain) {
                    const text = p.message;
                    if (!isInjectedUserText(text)) {
                        const key = normalizeKey(text);
                        if (key && !(seenUser.has(key) && (hasTurns || Math.abs(ts - seenUser.get(key)) <= 5000))) {
                            seenUser.set(key, ts);
                            acc.events.push({ k: 'prompt', t: ts, sid, src: 'codex', text, human: true });
                        }
                    }
                    continue;
                }
                if (p.type === 'agent_message' && typeof p.message === 'string') {
                    const text = p.message;
                    const key = normalizeKey(text);
                    if (key && !seenAssistant.has(key)) {
                        seenAssistant.add(key);
                        acc.events.push({ k: 'assistant', t: ts, sid, src: 'codex', model, usage: null });
                    }
                    continue;
                }
                if (p.type === 'exec_approval_request' || p.type === 'apply_patch_approval_request') {
                    acc.events.push({
                        k: 'approval_request',
                        t: ts,
                        sid,
                        src: 'codex',
                        name: p.type === 'apply_patch_approval_request' ? 'apply_patch' : 'shell',
                    });
                    continue;
                }
                if (p.type === 'exec_command_end') {
                    const exit = num(p.exit_code);
                    const call = callTools.get(p.call_id) || { name: 'shell' };
                    acc.events.push({
                        k: 'result',
                        t: ts,
                        sid,
                        src: 'codex',
                        name: call.name,
                        ok: exit === 0,
                        rejectedBy: null,
                        auto: false,
                        userApproved: false,
                        modified: false,
                        interrupted: false,
                    });
                    continue;
                }
                if (p.type === 'patch_apply_end') {
                    acc.events.push({
                        k: 'result',
                        t: ts,
                        sid,
                        src: 'codex',
                        name: 'apply_patch',
                        ok: p.success !== false,
                        rejectedBy: null,
                        auto: false,
                        userApproved: false,
                        modified: false,
                        interrupted: false,
                    });
                    continue;
                }
            }
            if (o.type === 'token_usage_record') {
                usageRecords.push({ ...p, t: ts });
                continue;
            }
        }
    }
    catch (err) {
        acc.warnings.messages.push('读取 Codex 会话中断: ' + path.basename(file) + ' (' + err.message + ')');
    }
    finally {
        rl.close();
        stream.destroy();
    }
    if (!sawTokenCount && usageRecords.length) {
        const last = usageRecords[usageRecords.length - 1];
        const u = usageFrom(last.usage || last.total_token_usage || last.thread_token_usage);
        if (anyUsage(u) && sid) {
            acc.events.push({ k: 'usage', t: last.t, sid, src: 'codex', model, usage: u });
        }
    }
    for (const e of acc.events.slice(eventStart)) {
        const stamp = stamps.get(e.t);
        Object.assign(e, stamp?.tzFallback && sourceTimezone ? parseTimestamp(stamp.rawTimestamp, sourceTimezone) : stamp);
        if (sidechain)
            e.subagentId = ownId;
    }
    if (!sid)
        sid = path.basename(file, '.jsonl');
    if (endedAt >= startedAt) {
        acc.sessions.push({
            id: sidechain ? ownId : sid,
            source: 'codex',
            startedAt,
            endedAt,
            cwd,
            models: Array.from(models),
            isSidechain: sidechain,
            parentSessionId: sidechain ? sid : null,
            cliVersion,
            approvalPolicy,
            sandbox,
        });
    }
}
function extractTexts(content) {
    if (!Array.isArray(content))
        return [];
    const out = [];
    for (const c of content) {
        if (!c || typeof c !== 'object')
            continue;
        if (typeof c.text === 'string')
            out.push(c.text);
        else if (typeof c.input_text === 'string')
            out.push(c.input_text);
        else if (typeof c.output_text === 'string')
            out.push(c.output_text);
    }
    return out;
}
function parseArgs(args) {
    if (args == null)
        return {};
    if (typeof args === 'object')
        return args;
    if (typeof args === 'string') {
        try {
            const parsed = JSON.parse(args);
            return parsed && typeof parsed === 'object' ? parsed : { command: args };
        }
        catch {
            return { command: args };
        }
    }
    return {};
}
function extractExitCode(text) {
    if (!text)
        return null;
    const s = String(text);
    const m1 = /Exit code:\s*(-?\d+)/i.exec(s);
    if (m1)
        return Number(m1[1]);
    const m2 = /Process exited with code\s*(-?\d+)/i.exec(s);
    if (m2)
        return Number(m2[1]);
    try {
        const j = JSON.parse(s);
        if (j && typeof j === 'object') {
            if (Number.isFinite(Number(j.exit_code)))
                return Number(j.exit_code);
            if (j.metadata && Number.isFinite(Number(j.metadata.exit_code)))
                return Number(j.metadata.exit_code);
        }
    }
    catch {
        /* not JSON */
    }
    return null;
}
