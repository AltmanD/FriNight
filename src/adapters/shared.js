import fsp from 'node:fs/promises';
import path from 'node:path';
export function categoryOf(name) {
    const n = String(name || '').toLowerCase();
    if (n.startsWith('mcp__'))
        return 'mcp';
    if (['bash', 'shell', 'exec_command', 'local_shell', 'local_shell_call', 'write_stdin'].includes(n))
        return 'shell';
    if (['edit', 'write', 'multiedit', 'apply_patch', 'notebookedit', 'str_replace_editor'].includes(n))
        return 'edit';
    if (['read', 'view_image', 'notebook_read'].includes(n))
        return 'read';
    if (['grep', 'glob', 'search', 'codebase_search'].includes(n))
        return 'search';
    if (['webfetch', 'websearch', 'web_search', 'web_search_call', 'fetch'].includes(n))
        return 'web';
    if (['task', 'agent', 'workflow', 'spawn_agent', 'dispatch'].includes(n))
        return 'agent';
    if (['todowrite', 'todoread', 'exitplanmode', 'enterplanmode', 'update_plan', 'plan'].includes(n))
        return 'plan';
    return 'other';
}
const WRAPPERS = new Set(['sudo', 'env', 'time', 'nohup', 'command']);
export function commandFamily(cmd) {
    let s = String(cmd || '').trim();
    if (!s)
        return '';
    const words = s.split(/\s+/);
    let token = words[0] || '';
    if (WRAPPERS.has(token) && words[1])
        token = words[1];
    token = token.replace(/^["']|["']$/g, '');
    token = token.split(/[\\/]/).pop() || token;
    return token.slice(0, 48);
}
export function commandFromArgs(args) {
    if (!args || typeof args !== 'object')
        return '';
    const c = args.command ?? args.cmd ?? args.argv ?? args.command_line;
    if (Array.isArray(c))
        return commandFamily(c.join(' '));
    if (typeof c === 'string')
        return commandFamily(c);
    return '';
}
export function extOf(p) {
    const m = /\.([A-Za-z0-9]{1,8})$/.exec(String(p || ''));
    return m ? m[1].toLowerCase() : '';
}
export function extFromArgs(args) {
    if (!args || typeof args !== 'object')
        return '';
    const p = args.file_path || args.path || args.notebook_path || args.target_file || '';
    return extOf(p);
}
export function flattenContent(content) {
    if (typeof content === 'string')
        return content;
    if (Array.isArray(content)) {
        return content
            .map((c) => {
            if (typeof c === 'string')
                return c;
            if (c && typeof c.text === 'string')
                return c.text;
            if (c && typeof c.content === 'string')
                return c.content;
            return '';
        })
            .join('\n');
    }
    if (content && typeof content === 'object')
        return JSON.stringify(content);
    return '';
}
const INJECTED_PREFIXES = [
    '<environment_context',
    '<user_instructions',
    '<INSTRUCTIONS',
    '<permissions instructions',
    '# AGENTS.md',
    'AGENTS.md instructions',
    '<collaboration_mode',
    '<task-notification',
    '<local-command',
    '<command-',
    'Caveat: The messages below were generated',
];
export function isInjectedUserText(text) {
    const t = String(text || '').trimStart();
    return INJECTED_PREFIXES.some((p) => t.startsWith(p));
}
export function normalizeKey(text) {
    return String(text || '').trim().replace(/\s+/g, ' ');
}
export async function walkJsonl(dir) {
    const out = [];
    async function walk(d, depth) {
        if (depth > 8)
            return;
        let entries;
        try {
            entries = await fsp.readdir(d, { withFileTypes: true });
        }
        catch {
            return;
        }
        entries.sort((a, b) => a.name.localeCompare(b.name));
        for (const e of entries) {
            if (e.isSymbolicLink())
                continue;
            const p = path.join(d, e.name);
            if (e.isDirectory())
                await walk(p, depth + 1);
            else if (e.isFile() && e.name.endsWith('.jsonl'))
                out.push(p);
        }
    }
    await walk(dir, 0);
    return out;
}
export async function existsDir(p) {
    try {
        return (await fsp.stat(p)).isDirectory();
    }
    catch {
        return false;
    }
}
export function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
}
export function usageFrom(total) {
    return {
        input: Math.max(0, num(total?.input_tokens) - num(total?.cached_input_tokens)),
        output: num(total?.output_tokens),
        cacheRead: num(total?.cached_input_tokens ?? total?.cache_read_input_tokens),
        cacheWrite: num(total?.cache_write_input_tokens ?? total?.cache_creation_input_tokens),
    };
}
export function diffUsage(cur, prev) {
    const d = {
        input: cur.input - prev.input,
        output: cur.output - prev.output,
        cacheRead: cur.cacheRead - prev.cacheRead,
        cacheWrite: cur.cacheWrite - prev.cacheWrite,
    };
    if (d.input < 0 || d.output < 0 || d.cacheRead < 0 || d.cacheWrite < 0)
        return { ...cur };
    return d;
}
export function anyUsage(u) {
    return !!(u && (u.input || u.output || u.cacheRead || u.cacheWrite));
}
export function commandText(value) {
    let s = Array.isArray(value) ? value.join(' ') : String(value || '');
    s = s.trim().replace(/^(?:(?:sudo|env|time|nohup|command)\s+|[A-Za-z_][\w]*=\S+\s+)*/i, '');
    const m = /^(?:[\w:/\\.-]*\/)?(?:bash|sh|zsh|pwsh(?:\.exe)?|powershell(?:\.exe)?|cmd(?:\.exe)?)\s+(?:-lc|-c|-Command|\/c)\s+([\s\S]*)$/i.exec(s);
    if (m) {
        s = m[1];
        if ((s[0] === '"' || s[0] === "'") && s.at(-1) === s[0])
            s = s.slice(1, -1);
    }
    return s;
}
export function toolDetails(name, args = {}) {
    let cat = categoryOf(name), cmd = '', ext = extFromArgs(args);
    const office = new Set(), paths = [];
    const command = commandText(args.cmd ?? args.command ?? args.argv);
    const patch = args.patch ?? args.input ?? '';
    if (typeof patch === 'string')
        for (const m of patch.matchAll(/\*\*\* (?:Update|Add|Delete) File: (.+)/g))
            paths.push(m[1].trim());
    if (paths.length) {
        cat = 'edit';
        ext = extOf(paths[0]);
    }
    const target = args.file_path || args.path || args.notebook_path;
    if (target)
        paths.push(target);
    if (cat === 'shell') {
        cmd = commandFamily(command);
        const unquoted = command.replace(/"(?:\\.|[^"\\])*"|'[^']*'/g, '');
        const redirect = /(?:^|[^>])>{1,2}\s*([^\s;&|]+)/.exec(unquoted);
        const tee = /\|\s*tee\s+(?:-a\s+)?([^\s;&|]+)/.exec(unquoted);
        const dest = redirect?.[1] || tee?.[1];
        if (cmd === 'apply_patch' || (cmd === 'sed' && /\s-i(?:\S*)?(?:\s|$)/.test(command)) || (dest && !/^(?:&\d|\/dev\/null|NUL|\$null)$/i.test(dest))) {
            cat = 'edit';
            ext = ext || extOf(dest || command.split(/\s+/).at(-1));
            if (dest)
                paths.push(dest);
        }
        else if (['cat', 'sed', 'head', 'tail', 'less', 'more', 'nl', 'wc', 'jq'].includes(cmd))
            cat = 'read';
        else if (['rg', 'grep', 'find', 'fd', 'ls', 'tree'].includes(cmd) || /^git\s+grep\b/.test(command))
            cat = 'search';
    }
    for (const p of paths) {
        const e = extOf(p);
        if (/^(docx?|pptx?|xlsx?|odt)$/.test(e))
            office.add(e);
    }
    for (const m of command.matchAll(/[^\s"'=<>|;()]+\.(docx|doc|pptx|ppt|xlsx|xls|odt)(?=$|[\s"'|;)&>,])/gi))
        office.add(m[1].toLowerCase());
    return { cat, cmd, ext, officeExts: [...office] };
}
// Read literal call arguments without evaluating session-provided JavaScript.
const QUOTES = ['"', "'", String.fromCharCode(96)];
function skipString(text, start) {
    const quote = text[start];
    let i = start + 1;
    while (i < text.length) {
        if (text[i] === '\\') {
            i += 2;
            continue;
        }
        if (text[i++] === quote)
            return i;
    }
    return i;
}
function decodeLiteral(raw) {
    if (raw[0] === '"') {
        try {
            return JSON.parse(raw);
        }
        catch {
            return null;
        }
    }
    if (raw.charCodeAt(0) === 96 && raw.includes('$' + '{'))
        return null;
    return raw.slice(1, -1).replace(/\\(?:u([a-fA-F0-9]{4})|x([a-fA-F0-9]{2})|([\s\S]))/g, (_, unicode, hex, ch) => unicode ? String.fromCharCode(parseInt(unicode, 16)) : hex ? String.fromCharCode(parseInt(hex, 16)) : ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', '0': '\0', '\n': '' }[ch] ?? ch));
}
export function splitExec(input) {
    const text = String(input || ''), out = [];
    for (let i = 0; i < text.length;) {
        if (QUOTES.includes(text[i])) {
            i = skipString(text, i);
            continue;
        }
        if (text.slice(i, i + 2) === '//') {
            const end = text.indexOf('\n', i);
            i = end < 0 ? text.length : end + 1;
            continue;
        }
        if (text.slice(i, i + 2) === '/*') {
            const end = text.indexOf('*/', i + 2);
            i = end < 0 ? text.length : end + 2;
            continue;
        }
        const match = /^tools\.([A-Za-z0-9_]+)\s*\(/.exec(text.slice(i));
        if (!match || (i > 0 && /[A-Za-z0-9_$]/.test(text[i - 1]))) {
            i++;
            continue;
        }
        let at = i + match[0].length, depth = 1, end = at;
        for (; end < text.length; end++) {
            if (QUOTES.includes(text[end])) {
                end = skipString(text, end) - 1;
                continue;
            }
            if (text[end] === '(')
                depth++;
            if (text[end] === ')' && !--depth)
                break;
        }
        const body = text.slice(at, end), args = {};
        const literal = /\b(cmd|command)\s*:\s*("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\x60(?:\\.|[^\x60\\])*\x60)\s*(?=[,}])/.exec(body);
        if (literal)
            args.cmd = decodeLiteral(literal[2]);
        if (match[1] === 'apply_patch') {
            const direct = body.trim();
            if (QUOTES.includes(direct[0]))
                args.patch = decodeLiteral(direct.slice(0, skipString(direct, 0)));
        }
        out.push({ name: match[1], ...toolDetails(match[1], args) });
        i = end + 1;
    }
    return out.length ? out : [{ name: 'exec', cat: 'other', cmd: '', ext: '', officeExts: [] }];
}
