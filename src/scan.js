import fsp from 'node:fs/promises';
import path from 'node:path';
import { discoverClaude, parseClaudeFile, finishClaudeUsage } from './adapters/claude.js';
import { discoverCodex, parseCodexFile } from './adapters/codex.js';
export async function scanSources({ claudeDirs = [], codexHomes = [], extraPaths = [], summary = 'titles', redact = false } = {}) {
    const warnings = { parseErrors: 0, unknown: 0, messages: [] };
    const claudeRefs = await discoverClaude([...claudeDirs, ...extraPaths], warnings.messages);
    const codexFiles = await discoverCodex([...codexHomes, ...extraPaths], warnings.messages);
    const acc = { sessions: [], events: [], usage: new Map(), warnings, loadTitles: summary !== 'facts' && !redact };
    for (const ref of claudeRefs) {
        await parseClaudeFile(ref, acc);
    }
    finishClaudeUsage(acc);
    for (const file of codexFiles) {
        await parseCodexFile(file, acc);
    }
    // A child may spawn another child. Collapse the entire ancestry so nested
    // agents contribute to the original human session rather than new sessions.
    const parents = new Map(acc.sessions.filter(s => s.isSidechain && s.parentSessionId).map(s => [s.id, s.parentSessionId]));
    const rootSession = id => {
        const seen = new Set();
        while (parents.has(id) && !seen.has(id)) { seen.add(id); id = parents.get(id); }
        return id;
    };
    for (const event of acc.events) event.sid = rootSession(event.sid);
    for (const session of acc.sessions) if (session.isSidechain) session.parentSessionId = rootSession(session.parentSessionId);
    const titleRoots = new Set(codexHomes);
    if (acc.loadTitles) for (const file of codexFiles) {
        let dir = path.dirname(file);
        while (dir !== path.dirname(dir)) {
            if (['sessions', 'archived_sessions'].includes(path.basename(dir))) { titleRoots.add(path.dirname(dir)); break; }
            dir = path.dirname(dir);
        }
    }
    if (acc.loadTitles)
        for (const home of titleRoots) {
            const base = ['sessions', 'archived_sessions'].includes(path.basename(home)) ? path.dirname(home) : home;
            try {
                const titles = new Map();
                for (const line of (await fsp.readFile(path.join(base, 'session_index.jsonl'), 'utf8')).split('\n')) {
                    if (!line.trim())
                        continue;
                    try {
                        const row = JSON.parse(line);
                        if (row.id && typeof row.thread_name === 'string')
                            titles.set(row.id, row.thread_name);
                    }
                    catch {
                        warnings.parseErrors++;
                    }
                }
                for (const session of acc.sessions)
                    if (session.source === 'codex' && !session.isSidechain && titles.has(session.id))
                        session.title = titles.get(session.id);
            }
            catch (error) {
                if (error.code !== 'ENOENT')
                    warnings.parseErrors++;
            }
        }
    for (const e of acc.events)
        if (e.k === 'prompt')
            e.isSlash = /^\/[A-Za-z0-9_:-]+$/.test(e.text.trim());
    return {
        sessions: acc.sessions,
        events: acc.events,
        warnings,
        stats: {
            claudeFiles: claudeRefs.length,
            codexFiles: codexFiles.length,
        },
    };
}
