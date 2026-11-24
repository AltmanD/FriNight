import { DEFAULT_PRICES, PRICE_ALIASES } from './price-catalog.js';
export { DEFAULT_PRICES, PRICE_CATALOG, CNY_PRICE_CATALOG, PRICE_ALIASES, PRICING_CHECKED_AT } from './price-catalog.js';

export function normalizeModel(value) {
    let key = String(value || '').trim().toLowerCase();
    key = key.replace(/^arn:.*\//, '').replace(/^(?:anthropic\/|openai\/|deepseek\/|moonshot(?:ai)?\/|kimi\/|z-ai\/|zai\/|zhipu(?:ai)?\/|minimax\/|us[.]anthropic[.]|eu[.]anthropic[.]|apac[.]anthropic[.]|bedrock\/|vertex_ai\/|azure\/)/, '');
    let previous;
    do {
        previous = key;
        key = key.replace(/(?:-(?:official|latest|preview|exp|beta)|\[1m\]|[@:].*|-\d{8}|-\d{4}-\d{2}-\d{2})$/, '');
        if (key.startsWith('claude-')) key = key.replace(/-v\d+$/, '');
    } while (key !== previous);
    key = key.replaceAll('.', '-').replace(/^claude-([0-9]+(?:-[0-9]+)*)-(opus|sonnet|haiku|fable|mythos)$/, 'claude-$2-$1');
    return key;
}
function structure(key) {
    let m = /^claude-(opus|sonnet|haiku|fable|mythos)-(\d+(?:-\d+)*)(.*)$/.exec(key);
    if (m)
        return { vendor: 'claude', tier: m[1] + m[3], version: m[2].split('-').map(Number) };
    m = /^gpt-(\d+(?:-\d+)*)(-.*|)$/.exec(key);
    if (m)
        return { vendor: 'gpt', tier: m[2].slice(1) || 'base', version: m[1].split('-').map(Number) };
    m = /^o(\d+)(?:-(mini|pro))?$/.exec(key);
    return m ? { vendor: 'o', tier: m[2] || 'base', version: [+m[1]] } : null;
}
const compare = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const n = (a[i] || 0) - (b[i] || 0);
    if (n)
        return n;
} return 0; };
export function loadPricing(extra = {}) {
    const overrides = {};
    for (const [key, p] of Object.entries(extra || {})) {
        const invalidRates = rate => !rate || !Number.isFinite(rate.input) || !Number.isFinite(rate.output) || rate.input < 0 || rate.output < 0 || ['cacheRead', 'cacheWrite', 'cacheWriteLong'].some(k => rate[k] != null && (!Number.isFinite(rate[k]) || rate[k] < 0));
        if ((p?.currency != null && p.currency !== 'USD') || invalidRates(p) || (p.longContext && (invalidRates(p.longContext) || !Number.isFinite(p.longContext.aboveInputTokens) || p.longContext.aboveInputTokens < 0)))
            throw new TypeError('价格表必须使用 USD 并包含非负的 input/output 数值');
        overrides[key.toLowerCase()] = p;
        overrides[normalizeModel(key)] = p;
    }
    return { defaults: DEFAULT_PRICES, overrides };
}
export function matchPrice(raw, prices = loadPricing()) {
    const normalized = normalizeModel(raw), original = String(raw || '').trim().toLowerCase();
    const result = (matchedKey, priceMatch, price) => ({ normalized, matchedKey, priceMatch, price });
    for (const key of [original, normalized])
        if (prices.overrides[key])
            return result(key, 'override', prices.overrides[key]);
    const table = prices.defaults;
    if (table[normalized])
        return result(normalized, 'exact', table[normalized]);
    const officialAlias = PRICE_ALIASES[normalized];
    if (officialAlias && table[officialAlias])
        return result(officialAlias, 'alias', prices.overrides[officialAlias] || table[officialAlias]);
    const s = structure(normalized), entries = Object.keys(table).map(key => ({ key, s: structure(key) }));
    if (s) {
        const alias = entries.find(e => e.s && e.s.vendor === s.vendor && e.s.tier === s.tier && compare(e.s.version, s.version) === 0 && (normalized === e.key || normalized.startsWith(e.key + '-')));
        if (alias)
            return result(alias.key, 'alias', table[alias.key]);
    }
    const prefix = Object.keys(table).filter(key => normalized.startsWith(key + '-') && (!s || !structure(key) || structure(key).tier === s.tier)).sort((a, b) => b.length - a.length)[0];
    if (prefix)
        return result(prefix, 'prefix', table[prefix]);
    if (s) {
        const family = entries.filter(e => e.s && e.s.vendor === s.vendor && e.s.tier === s.tier).sort((a, b) => compare(a.s.version, b.s.version));
        const best = family.filter(e => compare(e.s.version, s.version) <= 0).at(-1) || family[0];
        if (best)
            return result(best.key, 'family-fallback', table[best.key]);
    }
    return result(null, 'unpriced', null);
}
// Evaluate each request before aggregation: context thresholds never apply to a
// whole week's token sum. Existing adapters provide request deltas, not TTLs.
function rateUsage(price, usage) {
    if (!price) return { usd: 0, pricedTokens: 0, unpricedTokens: Object.values(usage).reduce((n, v) => n + (Number(v) || 0), 0) };
    const promptTokens = (usage.input || 0) + (usage.cacheRead || 0) + (usage.cacheWrite || 0);
    const tier = price.longContext && promptTokens > price.longContext.aboveInputTokens ? { ...price, ...price.longContext } : price;
    let usd = 0, pricedTokens = 0, unpricedTokens = 0;
    for (const bucket of ['input', 'output', 'cacheRead', 'cacheWrite']) {
        const tokens = Math.max(0, Number(usage[bucket]) || 0);
        // Missing override fields retain the documented CLI legacy defaults.
        // Official entries always set explicit numbers or null.
        const rate = Object.hasOwn(tier, bucket) ? tier[bucket]
            : bucket === 'cacheRead' ? tier.input * .1
            : bucket === 'cacheWrite' ? tier.input * 1.25 : undefined;
        if (typeof rate !== 'number' || !Number.isFinite(rate)) unpricedTokens += tokens;
        else { usd += tokens * rate / 1e6; pricedTokens += tokens; }
    }
    return { usd, pricedTokens, unpricedTokens };
}
export function priceUsage(model, usage, prices = loadPricing()) {
    const price = matchPrice(model, prices).price;
    if (!price) return null;
    const rated = rateUsage(price, usage);
    return rated.unpricedTokens ? null : rated.usd;
}
export function buildCost(events, overrides) {
    const prices = loadPricing(overrides), grouped = new Map();
    for (const event of events) {
        if (!event.usage) continue;
        const raw = String(event.model || 'unknown');
        if (!grouped.has(raw)) grouped.set(raw, { match: matchPrice(raw, prices), usd: 0, pricedTokens: 0, unpricedTokens: 0, cacheWrite: 0 });
        const group = grouped.get(raw), usage = {};
        for (const bucket of ['input', 'output', 'cacheRead', 'cacheWrite']) usage[bucket] = Math.max(0, Number(event.usage[bucket]) || 0);
        const rated = rateUsage(group.match.price, usage);
        group.usd += rated.usd;
        group.pricedTokens += rated.pricedTokens;
        group.unpricedTokens += rated.unpricedTokens;
        group.cacheWrite += usage.cacheWrite;
    }
    let total = 0, priced = 0, fallback = 0, usd = 0, approx = false;
    const models = [], notes = [], unpricedModels = [];
    for (const [raw, group] of grouped) {
        const tokens = group.pricedTokens + group.unpricedTokens;
        if (!tokens) continue;
        const { normalized, matchedKey, priceMatch, price } = group.match;
        total += tokens;
        priced += group.pricedTokens;
        usd += group.usd;
        if (group.unpricedTokens) {
            unpricedModels.push(raw);
            notes.push(price ? raw + ' 部分用量桶暂无报价，未计入花费' : raw + ' 暂无报价，未计入花费');
        }
        if (priceMatch === 'family-fallback') {
            fallback += tokens;
            notes.push(raw + ' 暂无报价，按 ' + matchedKey + ' 价格估算');
        }
        if (priceMatch === 'prefix') notes.push(raw + ' 按 ' + matchedKey + ' 价格估算');
        if (price?.pricingBasis === 'peak') {
            notes.push(raw + ' ' + price.assumption);
            approx = true;
        }
        if (price?.status === 'legacy-retained') {
            notes.push(raw + ' 使用历史保留价格，当前官网已不列示');
            approx = true;
        }
        if (group.cacheWrite && price?.cacheWriteLongTtl) {
            notes.push(raw + ' 未区分缓存写入时长，按 ' + price.cacheWriteTtl + ' 价格估算');
            approx = true;
        }
        approx ||= ['prefix', 'family-fallback'].includes(priceMatch);
        models.push({ raw, normalized, matchedKey, priceMatch, tokens, usd: group.pricedTokens ? Math.round(group.usd * 1e4) / 1e4 : null });
    }
    return { usd: priced ? Math.round(usd * 1e4) / 1e4 : null, pricedTokenShare: total ? priced / total : 0, confidence: !priced ? null : fallback / total > .5 ? '低' : approx ? '中' : '高', partial: unpricedModels.length > 0, displayable: total > 0 && priced / total >= .9 && usd > 0, models, unpricedModels, notes };
}
