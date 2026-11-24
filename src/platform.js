import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
function dedupe(paths) {
    return [...new Set(paths.filter(Boolean).map((p) => path.resolve(p)))];
}
export function platformLabel() {
    if (process.platform === 'win32')
        return 'Windows';
    if (process.platform === 'darwin')
        return 'macOS';
    if (process.platform === 'linux')
        return 'Linux';
    return process.platform;
}
export function defaultClaudeDirs() {
    const out = [];
    if (process.env.CLAUDE_CONFIG_DIR)
        out.push(process.env.CLAUDE_CONFIG_DIR);
    out.push(path.join(os.homedir(), '.claude'));
    const xdg = path.join(os.homedir(), '.config', 'claude');
    if (process.platform !== 'win32' && fs.existsSync(xdg))
        out.push(xdg);
    return dedupe(out);
}
export function defaultCodexHomes() {
    const out = [];
    if (process.env.CODEX_HOME)
        out.push(process.env.CODEX_HOME);
    out.push(path.join(os.homedir(), '.codex'));
    const xdg = path.join(os.homedir(), '.config', 'codex');
    if (process.platform !== 'win32' && fs.existsSync(xdg))
        out.push(xdg);
    return dedupe(out);
}
/**
 * Cross-platform browser opener. Best-effort: the URL is always printed,
 * so a missing xdg-open on a headless Linux box is not fatal.
 */
export function openBrowser(url) {
    let cmd;
    let args;
    if (process.platform === 'win32') {
        cmd = 'cmd';
        args = ['/c', 'start', '', url];
    }
    else if (process.platform === 'darwin') {
        cmd = 'open';
        args = [url];
    }
    else {
        cmd = 'xdg-open';
        args = [url];
    }
    try {
        const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
        child.on('error', () => { });
        child.unref();
    }
    catch {
        /* ignore */
    }
}
