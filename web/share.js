import { timezoneQuery } from './timezone.js';
const palette = { paper: '#FEFDF8', ink: '#263A35', muted: '#6E7F76', green: '#2D8267', peach: '#D98560', line: '#DEE8DD' };
const SANS = '"FriNight Sans", "PingFang SC", "Microsoft YaHei", sans-serif';
const NUM = '"Manrope", "FriNight Sans", sans-serif';
const allowed = ['v', 'brand', 'period', 'generatedDate', 'demo', 'hero', 'stats', 'topTasks', 'persona', 'wish'];

function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function sensitive(text) {
  return ['/', '~', String.fromCharCode(92), '@'].some(part => text.includes(part)) ||
    /[a-z]:|www[.]|https?:|sk-|ghp_|github_pat_|AKIA|xox[bp]-|[a-f0-9]{32,}|eyJ[A-Za-z0-9_-]+[.][A-Za-z0-9_-]+[.][A-Za-z0-9_-]+/i.test(text);
}

async function checkWish(value, hashes) {
  const text = Array.from(String(value || '').split(String.fromCharCode(10)).join(' ').split(String.fromCharCode(13)).join(' ').trim()).slice(0, 40).join('');
  if (!text || sensitive(text)) return null;
  if (!hashes.length) return text;
  if (!globalThis.crypto?.subtle) return null;
  const chars = Array.from(text.normalize('NFC').toLowerCase());
  const known = new Set(hashes);
  for (let start = 0; start < chars.length; start++) {
    for (let end = start + 1; end <= chars.length; end++) {
      const bytes = new TextEncoder().encode(chars.slice(start, end).join(''));
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
      if (known.has(hash)) return null;
    }
  }
  return text;
}

function fit(ctx, text, x, y, size, width, color = palette.ink, numeric = false, weight = 400) {
  let value = String(text);
  let fontSize = size;
  ctx.fillStyle = color;
  ctx.textBaseline = 'alphabetic';
  const setFont = () => { ctx.font = `${weight} ${fontSize}px ${numeric ? NUM : SANS}`; };
  setFont();
  while (ctx.measureText(value).width > width && fontSize > size * .8) {
    fontSize--;
    setFont();
  }
  if (ctx.measureText(value).width > width) {
    while (value && ctx.measureText(value + '…').width > width) value = Array.from(value).slice(0, -1).join('');
    value += '…';
  }
  ctx.fillText(value, x, y);
}

function sentence(ctx, parts, x, y, width, gap = 22) {
  const setFont = (part, scale) => {
    ctx.font = `${part.weight || 400} ${part.size * scale}px ${part.numeric ? NUM : SANS}`;
  };
  const active = parts.filter(part => part.text);
  const natural = active.reduce((total, part) => {
    setFont(part, 1);
    return total + ctx.measureText(part.text).width;
  }, Math.max(0, active.length - 1) * gap);
  const scale = Math.min(1, width / natural);
  ctx.textBaseline = 'alphabetic';
  for (const part of active) {
    setFont(part, scale);
    ctx.fillStyle = part.color || palette.muted;
    ctx.fillText(part.text, x, y);
    x += ctx.measureText(part.text).width + gap * scale;
  }
}

function line(ctx, y) {
  ctx.fillStyle = palette.line;
  ctx.fillRect(88, y, 904, 2);
}

function wishLines(ctx, text, y) {
  ctx.font = `400 37px ${SANS}`;
  const chars = Array.from(text);
  let first = '';
  while (chars.length && ctx.measureText(first + chars[0]).width < 890) first += chars.shift();
  fit(ctx, first, 88, y, 37, 904, palette.ink);
  if (chars.length) fit(ctx, chars.join(''), 88, y + 55, 37, 904, palette.ink);
}

async function render(data, wish) {
  await Promise.all([document.fonts.load('600 64px Manrope', '0123456789'), document.fonts.load('400 40px "FriNight Sans"', '本周共会话花费')]);
  await document.fonts.ready;
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('浏览器不支持生成图片');
  ctx.fillStyle = palette.paper;
  ctx.fillRect(0, 0, 1080, 1920);
  fit(ctx, data.brand, 88, 141, 38, 350, palette.green, true, 600);
  fit(ctx, data.period, 590, 141, 27, 402, palette.muted);
  fit(ctx, '这一周', 88, 269, 35, 904, palette.muted);
  sentence(ctx, [
    {text:data.hero.display, size:210, numeric:true, weight:600, color:palette.green},
    {text:data.hero.label, size:40},
  ], 78, 482, 914, 30);

  const phrasing = { sessions: ['本周活跃主会话', '个'], tokens: ['消耗了', 'Tokens'], autoApproveRate: ['自动放行', '的操作'], toolCalls: ['调用了', '次工具'], activeTime: ['活跃时长', ''] };
  data.stats.forEach((stat, index) => {
    const y = 688 + index * 102;
    const [prefix, suffix] = phrasing[stat.key] || [stat.label, ''];
    sentence(ctx, [
      {text:prefix, size:31},
      {text:stat.display.replace(/^约\s*/, ''), size:53, numeric:true, weight:600, color:palette.green},
      {text:suffix, size:31},
    ], 88, y, 904);
  });
  if (data.stats.some(stat => stat.key === 'cost' && stat.label === '部分估算花费'))
    fit(ctx, '仅含已计价用量', 88, 1041, 22, 904, palette.muted);

  line(ctx, 1060);
  fit(ctx, '这周在做什么', 88, 1131, 31, 904, palette.muted);
  data.topTasks.slice(0, 3).forEach((task, index) => {
    const y = 1202 + index * 70;
    ctx.beginPath();
    ctx.arc(98, y - 11, 9, 0, Math.PI * 2);
    ctx.fillStyle = [palette.green, '#9ABCA1', '#E6B78B'][index];
    ctx.fill();
    fit(ctx, task.label, 132, y, 35, 660);
    fit(ctx, task.display, 830, y, 42, 162, palette.green, true, 600);
  });

  line(ctx, 1394);
  fit(ctx, '这周的你是', 88, 1465, 30, 904, palette.muted);
  fit(ctx, data.persona.name, 88, 1558, 71, 904, palette.ink, false, 600);
  wishLines(ctx, '「' + wish + '」', 1640);
  fit(ctx, data.demo ? 'FriNight · 演示数据' : 'FriNight', 88, 1812, 25, 620, palette.muted);
  fit(ctx, data.generatedDate, 775, 1812, 25, 217, palette.muted, true);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('图片生成失败')), 'image/png'));
}

export async function openShare({ wish, projectNameHashes = [] } = {}) {
  if (document.querySelector('.share-dialog[open]')) return;
  const trigger = document.activeElement;
  const dialog = el('dialog', 'dialog-shell share-dialog');
  const heading = el('h2', 'dialog-heading', '留住这一周');
  heading.id = 'share-heading';
  heading.tabIndex = -1;
  dialog.setAttribute('aria-labelledby', heading.id);
  const close = el('button', 'dialog-close', '×');
  close.type = 'button';
  close.setAttribute('aria-label', '关闭分享窗口');
  const layout = el('div', 'share-layout');
  const preview = el('div', 'share-preview');
  const loading = el('p', 'muted', '正在生成…');
  const options = el('div', 'share-options');
  const status = el('p', 'status-message');
  const actions = el('div', 'share-actions');
  const download = el('a', 'button button-primary', '下载 PNG');
  const copy = el('button', 'button button-secondary', '复制图片');
  download.hidden = true;
  copy.hidden = true;
  copy.type = 'button';
  status.setAttribute('role', 'status');
  preview.append(loading);
  actions.append(download, copy);
  options.append(actions, status);
  layout.append(preview, options);
  dialog.append(heading, close, layout);
  document.body.append(dialog);
  let stopped = false;
  let url = null;
  let blob = null;
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    stopped = true;
    if (url) URL.revokeObjectURL(url);
    dialog.remove();
    if (trigger?.isConnected) trigger.focus();
  }, { once: true });
  dialog.showModal();
  heading.focus();

  try {
    let response = await fetch('./share.json' + timezoneQuery, {cache:'no-store'});
    if (response.status === 404) response = await fetch('./demo-share.json');
    if (!response.ok) throw Error('无法读取分享数据，请刷新后重试。');
    const data = await response.json();
    if (!data || data.v !== 1 || Object.keys(data).some(key => !allowed.includes(key)) || !Array.isArray(data.stats) || data.stats.length !== 4 || !data.hero || !data.persona || !data.wish || !Array.isArray(data.topTasks) || data.stats.some(item => !item || typeof item !== 'object') || data.topTasks.some(item => !item || typeof item !== 'object')) {
      throw Error('分享数据格式不匹配。');
    }
    const strings = [data.brand, data.period, data.generatedDate, data.hero.display, data.hero.label,
      ...data.stats.flatMap(stat => [stat.label, stat.display]), ...data.topTasks.flatMap(task => [task.label, task.display]),
      data.persona.name, data.persona.tagline, data.wish.text];
    if (strings.some(value => typeof value !== 'string' || sensitive(value))) throw Error('分享图检查未通过，已阻止生成。');
    const checked = wish ? await checkWish(wish, projectNameHashes) : null;
    const chosen = checked || data.wish.text;
    if (stopped) return;
    const output = await render(data, chosen);
    if (stopped) return;
    blob = output;
    url = URL.createObjectURL(blob);
    const img = el('img');
    img.width = 1080;
    img.height = 1920;
    img.alt = 'FriNight 本周回顾分享图预览';
    img.src = url;
    preview.append(img);
    img.hidden = actions.hidden = true;
    download.href = url;
    download.download = `frinight-${data.generatedDate}.png`;
    download.hidden = false;
    copy.hidden = !(navigator.clipboard?.write && globalThis.ClipboardItem);
    if (wish && !checked) status.textContent = '这句话含有敏感内容或项目名，已使用默认句。';
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        status.textContent = '图片已复制。';
      } catch {
        status.textContent = '浏览器未允许复制，请下载 PNG。';
      }
    });
    try {
      const { mountPlayer } = await import('./recap-player.js');
      if (!stopped) await mountPlayer(dialog, data, chosen);
    } catch {
      // 不支持动画或本地素材缺失时，保留原有的静态分享能力。
      img.hidden = actions.hidden = false;
      status.textContent += '动画暂不可用，仍可下载分享图。';
    } finally { loading.remove(); }
  } catch (error) {
    if (!stopped) {
      loading.textContent = '暂时无法生成分享图';
      status.textContent = error.message;
    }
  }
}
