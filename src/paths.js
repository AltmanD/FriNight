export function normalizeProjectPath(v) { const raw = String(v || '').normalize('NFC'); if (!raw)
    return ''; const windows = /^[A-Za-z]:/.test(raw) || raw.includes(String.fromCharCode(92)); let key = raw.split(String.fromCharCode(92)).join('/'); while (key.length > 1 && key.endsWith('/'))
    key = key.slice(0, -1); if (windows || key.startsWith('/Users/') || key.startsWith('/Volumes/'))
    key = key.toLowerCase(); return key; }
export const projectKey = normalizeProjectPath;
export function projectName(v) { const parts = String(v || '').split(String.fromCharCode(92)).join('/').split('/').filter(Boolean); return parts.at(-1) || '未知项目'; }
export function normalizeProject(v) { return { key: normalizeProjectPath(v), name: projectName(v) }; }
