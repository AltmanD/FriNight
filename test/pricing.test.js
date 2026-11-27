import test from 'node:test';
import assert from 'node:assert/strict';
const closeTo = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, actual + ' ≈ ' + expected);
import { buildCost, normalizeModel, matchPrice, loadPricing, priceUsage, PRICE_CATALOG, CNY_PRICE_CATALOG } from '../src/metrics/pricing.js';

test('normalizes provider, snapshot and deployment names without losing model versions', () => {
    assert.equal(normalizeModel('anthropic/claude-3-5-sonnet-20241022-v1:0'), 'claude-sonnet-3-5');
    assert.equal(normalizeModel('claude-opus-4.1-latest'), 'claude-opus-4-1');
    assert.equal(normalizeModel('deepseek/deepseek-v4'), 'deepseek-v4');
    assert.equal(normalizeModel('openai/gpt-6.1-sol-azure-preview'), 'gpt-6-1-sol');
    for (const [raw, key] of [
        ['openai/gpt-6.2-astra', 'gpt-6-2-astra'], ['moonshot/kimi-k3.1-pro', 'kimi-k3-1-pro'],
        ['z-ai/GLM-5.3', 'glm-5-3'], ['MiniMax/MiniMax-M3.1-Flash', 'minimax-m3-1-flash'],
        ['deepseek/deepseek-v4-flash-vision-exp', 'deepseek-flash'],
        ['deepseek-v4-pro-0813', 'deepseek-v4-pro'], ['chat-latest', 'chat-latest'],
        ['gpt-6.1-sol-azure', 'gpt-6-1-sol'], ['gpt-6-astra-azure', 'gpt-6-astra'],
    ]) assert.equal(matchPrice(raw).matchedKey, key, raw);
    assert.equal(matchPrice('deepseek-v4-flash').priceMatch, 'alias');
});

test('named GPT tiers never fall back to cheaper base prices', () => {
    assert.equal(matchPrice('gpt-6-astra').matchedKey, 'gpt-6-astra');
    assert.equal(matchPrice('gpt-7-astra').matchedKey, 'gpt-6-2-astra');
    assert.equal(matchPrice('gpt-7-astra').priceMatch, 'family-fallback');
    assert.equal(matchPrice('gpt-7-sol').matchedKey, 'gpt-6-2-sol');
    for (const name of ['gpt-4o3x', 'my-local-llama', 'gpt-6-mystery', 'gpt-5.3-codex-spark', 'gpt-6.1-sol-mystery-azure'])
        assert.equal(matchPrice(name).priceMatch, 'unpriced', name);
    assert.equal(matchPrice('gpt-6-astra', loadPricing({ 'gpt-6-astra': { input: 1, output: 2 } })).priceMatch, 'override');
});

test('official model quotes replace the previous document fallback examples', () => {
    const a = buildCost([{ model: 'claude-opus-5-5-official', usage: { input: 120000, output: 30000, cacheRead: 2000000, cacheWrite: 100000 } }]);
    assert.equal(a.usd, 1.98);
    assert.equal(a.confidence, '中');
    assert.match(a.notes[0], /5m/);
    const b = buildCost([{ model: 'gpt-6-astra', usage: { input: 200000, output: 50000, cacheRead: 800000, cacheWrite: 0 } }]);
    assert.equal(b.usd, 9.35);
    closeTo(priceUsage('claude-fable-5.2', { cacheRead: 1000000 }), .2);
    closeTo(priceUsage('o4-mini', { cacheRead: 1000000 }), .275);
});

test('long context is rated per request and includes both cache buckets', () => {
    const short = { model: 'gpt-6-astra', usage: { input: 200000, output: 10000 } };
    assert.equal(buildCost([short, short]).usd, 5);
    assert.equal(buildCost([{ model: short.model, usage: { input: 400000, output: 20000 } }]).usd, 9.5);
    closeTo(priceUsage('gpt-6-astra', { input: 272000 }), 2.72);
    closeTo(priceUsage('gpt-6-astra', { input: 272000, cacheRead: 1 }), 5.440002);
    closeTo(priceUsage('gpt-6-astra', { input: 272000, cacheWrite: 1 }), 5.440025);
    closeTo(priceUsage('claude-haiku-5.5', { input: 100000 }), .01);
    closeTo(priceUsage('claude-haiku-5.5', { input: 100001 }), .0500005);
    closeTo(priceUsage('MiniMax-M3', { input: 512000 }), .1536);
    closeTo(priceUsage('MiniMax-M3', { input: 512001 }), .3072006);
});

test('six providers have explicit official cache prices and source provenance', () => {
    closeTo(priceUsage('DeepSeek-Flash', { input: 1000000, output: 1000000, cacheRead: 1000000 }), 1.506);
    closeTo(priceUsage('kimi-k3.1-pro-highspeed', { input: 1000000, output: 1000000, cacheRead: 1000000, cacheWrite: 1000000 }), 28.2);
    closeTo(priceUsage('GLM-5.3', { input: 1000000, output: 1000000, cacheRead: 1000000 }), 6.06);
    closeTo(priceUsage('MiniMax-M3.1-Flash', { input: 1000000, output: 1000000, cacheRead: 1000000 }), .765);
    assert.deepEqual([...new Set(Object.values(PRICE_CATALOG).map(p => p.provider))].sort(), ['anthropic', 'deepseek', 'kimi', 'minimax', 'openai', 'zai']);
    for (const p of Object.values(PRICE_CATALOG)) {
        assert.equal(p.currency, 'USD');
        assert.match(p.source, /^https:\/\//);
        assert.equal(p.unit, 'per-million-tokens');
        for (const k of ['input', 'output', 'cacheRead', 'cacheWrite']) assert.ok(Object.hasOwn(p, k));
        if (p.status !== 'legacy-retained') assert.equal(p.checkedAt, '2026-11-24');
    }
    assert.equal(PRICE_CATALOG['deepseek-flash'].offPeak.input, .15);
    assert.equal(PRICE_CATALOG['minimax-m3'].priorityMultiplier, 1.5);
    assert.equal(CNY_PRICE_CATALOG['kimi-k3'].input, 20);
    assert.equal(CNY_PRICE_CATALOG['kimi-k3'].currency, 'CNY');
    assert.equal(priceUsage('GLM-4.5-Flash', { input: 1000000, output: 1000000, cacheRead: 1000000 }), 0);
    assert.equal(matchPrice('GLM-4.5-Air').price.input, .2);
    for (const key of Object.keys(PRICE_CATALOG)) assert.ok(matchPrice(key).price, key);
});

test('unpublished buckets remain unpriced instead of silently inventing prices', () => {
    assert.equal(priceUsage('gpt-5', { cacheWrite: 100 }), null);
    assert.equal(priceUsage('unknown', {}), null);
    const cost = buildCost([{ model: 'gpt-5', usage: { input: 950, cacheWrite: 50 } }]);
    assert.equal(cost.pricedTokenShare, .95);
    assert.equal(cost.partial, true);
    assert.equal(cost.displayable, true);
    assert.match(cost.notes[0], /部分用量桶/);
    assert.equal(buildCost([{ model: 'gpt-5', usage: { cacheWrite: 100 } }]).usd, null);
    const empty = buildCost([{ model: 'unknown', usage: { input: 100 } }]);
    assert.equal(empty.confidence, null);
    assert.equal(empty.displayable, false);
});

test('custom USD overrides retain legacy optional cache behavior and accept explicit zero', () => {
    const legacy = loadPricing({ custom: { input: 2, output: 4 } });
    closeTo(priceUsage('custom', { cacheRead: 1000000, cacheWrite: 1000000 }, legacy), 2.7);
    const free = loadPricing({ custom: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } });
    closeTo(priceUsage('custom', { cacheRead: 100, cacheWrite: 100 }, free), 0);
    assert.equal(buildCost([{ model: 'custom', usage: { input: 100 } }], free.overrides).pricedTokenShare, 1);
    assert.throws(() => loadPricing({ custom: { currency: 'CNY', input: 1, output: 2 } }), /USD/);
    assert.throws(() => loadPricing({ custom: { input: 1, output: 2, cacheRead: -1 } }), /非负/);
    assert.throws(() => loadPricing({ custom: { input: 1, output: 2, longContext: { aboveInputTokens: -1, input: 2, output: 3 } } }), /非负/);
});

test('partial estimates stay available below 90% coverage without pricing unknown models', () => {
    const c = buildCost([{ model: 'gpt-5', usage: { input: 950 } }, { model: 'my-local-llama', usage: { input: 50 } }]);
    assert.equal(c.displayable, true);
    assert.equal(c.partial, true);
    assert.equal(c.confidence, '高');
    assert.equal(c.notes.length, 1);
    const d = buildCost([{ model: 'gpt-5', usage: { input: 800 } }, { model: 'my-local-llama', usage: { input: 200 } }]);
    assert.equal(d.displayable, true);
    assert.equal(d.pricedTokenShare, .8);
    assert.equal(d.usd, .001);
    assert.equal(d.partial, true);
    assert.deepEqual(d.unpricedModels, ['my-local-llama']);
    const peak = buildCost([{ model: 'deepseek-flash', usage: { input: 1000 } }]);
    assert.equal(peak.confidence, '中');
    assert.match(peak.notes[0], /高峰/);
    assert.equal(buildCost([{ model: 'gpt-7-astra', usage: { input: 1000 } }]).confidence, '低');
});

test('Azure deployment suffix uses the same model API quote and preserves exact overrides', () => {
    const usage = { input: 1000000, output: 1000000, cacheRead: 1000000, cacheWrite: 0 };
    assert.equal(priceUsage('gpt-6.1-sol-azure', usage), priceUsage('gpt-6.1-sol', usage));
    assert.equal(buildCost([{ model: 'gpt-6.1-sol-azure', usage }]).pricedTokenShare, 1);
    const prices = loadPricing({ 'gpt-6.1-sol-azure': { input: 3, output: 12, cacheRead: .3, cacheWrite: 0 } });
    assert.equal(matchPrice('gpt-6.1-sol-azure', prices).priceMatch, 'override');
    assert.equal(priceUsage('gpt-6.1-sol-azure', usage, prices), 15.3);
});
