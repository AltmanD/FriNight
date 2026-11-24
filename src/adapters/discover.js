import fs from 'node:fs/promises';
import path from 'node:path';
import { walkJsonl } from './shared.js';
// Explicit paths can be either a session file or a nested backup directory.
export async function sessionKind(file) {
    let handle;
    try {
        handle = await fs.open(file, 'r');
        const bytes = Buffer.alloc(65536);
        const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
        for (const line of bytes.subarray(0, bytesRead).toString('utf8').split('\n')) {
            try {
                const row = JSON.parse(line);
                if (row.type === 'session_meta')
                    return 'codex';
                if (row.sessionId || ['user', 'assistant', 'ai-title', 'started'].includes(row.type))
                    return 'claude';
            }
            catch { }
        }
    }
    catch { }
    finally {
        await handle?.close();
    }
    return null;
}
export async function explicitFiles(root, kind) {
    for (const sub of kind === 'claude' ? ['projects'] : ['sessions', 'archived_sessions']) {
        try {
            if ((await fs.stat(path.join(root, sub))).isDirectory())
                return [];
        }
        catch { }
    }
    if (['projects', 'sessions', 'archived_sessions'].includes(path.basename(root)))
        return [];
    let files;
    try {
        const s = await fs.stat(root);
        files = s.isFile() && root.endsWith('.jsonl') ? [path.resolve(root)] : s.isDirectory() ? await walkJsonl(root) : [];
    }
    catch {
        return [];
    }
    const result = [];
    for (const file of files)
        if (await sessionKind(file) === kind)
            result.push(file);
    return result;
}
