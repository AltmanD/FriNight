import { getTheme } from './themes.js';
// 每份导出独立量化。全片共用一张色表，避免不同帧之间的颜色闪动。
const colors = ['10392f', 'fff6de', 'fff9e7', '087b53', 'a5e9bb', 'ff683d', 'ffbb58',
  'ffdb87', 'a8cda8', '15926c', 'ffd479', '9fc9a5', 'eb8143', 'c24623', 'ffffff', '000000'];
function palette(theme) {
  const { paper, ink, green, mint, orange, gold, panel, highlight } = getTheme(theme).frame;
  const frame = [paper, ink, green, mint, orange, gold, panel, highlight].map(hex => hex.slice(1));
  const table = [...frame, ...colors].map(hex => hex.match(/../g).map(n => parseInt(n, 16)));
  // 让主题文字、背景与原插画的描边共享剩余色位，不改变 GIF 全局表的长度。
  const edges = [];
  for (const [from, targets] of [[0,[1,2,3,4,5,7,8,15]], [1,[3,5,6,7]], [8,[9,10,11,12,13,14,15,16,19]], [9,[11,12,15]]]) {
    for (const to of targets) edges.push([table[from], table[to]]);
  }
  for (const [index, [from, to]] of edges.entries()) {
    const steps = Math.ceil((256 - table.length) / (edges.length - index));
    for (let j = 1; j <= steps; j++) table.push(to.map((v, i) => Math.round(v + (from[i] - v) * j / (steps + 1))));
  }
  return table;
}
function indexOf(r, g, b, table, lookup) {
  const key = (r>>3)<<10 | (g>>3)<<5 | (b>>3);
  if (lookup[key] !== -1) return lookup[key];
  let best = Infinity;
  for (let i = 0; i < table.length; i++) {
    const rgb = table[i];
    const d = (r-rgb[0])**2 + (g-rgb[1])**2 + (b-rgb[2])**2;
    if (d < best) { best = d; lookup[key] = i; }
  }
  return lookup[key];
}

// GIF89a LZW：256 个字面量，清表码 256，终止码 257，最大码宽 12 位。
function compress(pixels, out) {
  let bits = 0, pending = 0, width = 9, next = 258;
  const dict = new Map();
  let header = out.push(8, 0) - 1;
  function byte(n) {
    if (out[header] === 255) header = out.push(0) - 1;
    out[header]++; out.push(n & 255);
  }
  function emit(code) {
    pending |= code << bits;
    bits += width;
    while (bits >= 8) { byte(pending); pending >>>= 8; bits -= 8; }
    if (next === 1 << width && width < 12) width++;
  }
  emit(256);
  let prefix = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const symbol = pixels[i], key = prefix*256 + symbol;
    const code = dict.get(key);
    if (code !== undefined) { prefix = code; continue; }
    emit(prefix);
    if (next < 4096) dict.set(key, next++);
    else { emit(256); dict.clear(); width = 9; next = 258; }
    prefix = symbol;
  }
  emit(prefix); emit(257);
  if (bits) byte(pending);
  out.push(0);
}

export function gifWriter(width, height, theme = 'paper') {
  const table = palette(theme);
  const lookup = new Int16Array(32768).fill(-1);
  const size = [width & 255, width >> 8, height & 255, height >> 8];
  const chunks = ['GIF89a', new Uint8Array([...size, 0xf7, 0, 0, ...table.flat(), 33, 255, 11]),
    'NETSCAPE2.0', new Uint8Array([3, 1, 0, 0, 0])];
  const pixels = new Uint8Array(width * height);
  return {
    frame(rgba, delay) {
      for (let i=0, j=0; i<pixels.length; i++, j+=4) pixels[i] = indexOf(rgba[j], rgba[j+1], rgba[j+2], table, lookup);
      const out = [33, 249, 4, 4, delay, 0, 0, 0, 44, 0, 0, 0, 0, ...size, 0];
      compress(pixels, out);
      chunks.push(new Uint8Array(out));
    },
    finish() { return new Blob([...chunks, ';'], {type: 'image/gif'}); },
  };
}
