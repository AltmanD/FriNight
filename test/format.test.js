import test from 'node:test';
import assert from 'node:assert/strict';
import { tokens, usd, pct, pctLR, dur } from '../src/format.js';
test('display rounding boundaries', () => { assert.deepEqual(tokens(9999), { display: '9,999', unit: '' }); assert.deepEqual(tokens(10000), { display: '1', unit: '万' }); assert.deepEqual(tokens(999600), { display: '100', unit: '万' }); assert.deepEqual(tokens(99996000), { display: '1', unit: '亿' }); assert.equal(usd(99.995), '$100'); assert.equal(usd(.004), '<$0.01'); assert.equal(pct(.8449), '84%'); assert.equal(pct(.005), '1%'); assert.equal(dur(59.6 * 60000), '1 小时'); assert.deepEqual(pctLR([11, 4, 4, 2, 2, 1]), ['46%', '17%', '17%', '8%', '8%', '4%']); assert.deepEqual(pctLR([1, 1, 1]), ['34%', '33%', '33%']); });
