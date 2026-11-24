import { validateShare } from './share.js';
export function validateReport(r) {
    const assert = (ok, path) => { if (!ok)
        throw new TypeError('report.' + path + ': invalid or missing required field'); };
    const str = (v, p) => assert(typeof v === 'string', p);
    assert(r?.schemaVersion === 3, 'schemaVersion');
    assert(r.meta && typeof r.meta === 'object', 'meta');
    str(r.meta.range?.label, 'meta.range.label');
    assert(typeof r.meta.demo === 'boolean', 'meta.demo');
    assert(typeof r.meta.redact?.locked === 'boolean', 'meta.redact.locked');
    assert(Array.isArray(r.privacy?.projectNameHashes), 'privacy.projectNameHashes');
    assert(r.privacy.projectNameHashes.every(h => typeof h === 'string' && /^[a-f0-9]{64}$/.test(h)), 'privacy.projectNameHashes');
    assert(Object.hasOwn(r, 'share'), 'share');
    assert(Array.isArray(r.scenes) && r.scenes.length > 0, 'scenes');
    const ids = new Set();
    for (const s of r.scenes) {
        assert(s && ['scale', 'rhythm', 'tasks', 'together', 'work', 'you'].includes(s.id) && !ids.has(s.id), 'scenes.id');
        ids.add(s.id);
        str(s.title, s.id + '.title');
        if (s.id === 'scale') {
            str(s.hero?.display, 'scale.hero.display');
            assert(s.hero?.unit === '个回合', 'scale.hero.unit');
            assert(Array.isArray(s.stats), 'scale.stats');
            for (const t of s.stats) {
                str(t.key, 'scale.stats.key');
                str(t.display, 'scale.stats.display');
            }
        }
        if (s.id === 'rhythm') {
            for (const k of ['display', 'period', 'activity'])
                str(s.latest?.[k], 'rhythm.latest.' + k);
            assert(/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(s.latest.display), 'rhythm.latest.display');
        }
        if (s.id === 'tasks') {
            assert(Array.isArray(s.pie) && s.pie.length >= 1 && s.pie.length <= 6, 'tasks.pie');
            for (const t of s.pie) {
                for (const k of ['label', 'display', 'sessionDisplay'])
                    str(t[k], 'tasks.pie.' + k);
                assert(Number.isFinite(t.value) && t.value >= 0, 'tasks.pie.value');
            }
        }
        if (s.id === 'work') {
            assert(Array.isArray(s.projects) && s.projects.length >= 1 && s.projects.length <= 4, 'work.projects');
            for (const p of s.projects)
                for (const k of ['name', 'alias', 'turnsDisplay', 'display'])
                    str(p[k], 'work.projects.' + k);
        }
        if (s.id === 'you') {
            for (const k of ['id', 'name'])
                str(s.persona?.[k], 'you.persona.' + k);
            for (const k of ['text', 'storageKey'])
                str(s.wish?.[k], 'you.wish.' + k);
        }
    }
    assert(ids.has('scale') && ids.has('you'), 'scenes');
    if (r.share !== null)
        validateShare(r.share);
    return r;
}
