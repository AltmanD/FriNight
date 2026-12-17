import { timezoneQuery } from './timezone.js';
import { openShare } from './share.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const story = $('#story');
const rail = $('#progress');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));
const clamp = (value, max) => Math.min(max, Math.max(0, Number(value) || 0));
const number = value => `<strong class="num">${esc(value)}</strong>`;
const emphasize = value => esc(value).replace(/([0-9]+(?:[.,:][0-9]+)*(?:%)?)/g, '<strong class="num">$1</strong>');
const REDACT_KEY = 'frinight.redact.v2';
let report, current = 0, sections = [], redact = false, wish = '', toastTimer;

function saved(type, key) {
  try { return key ? window[type].getItem(key) : null; } catch { return null; }
}
function persist(type, key, value) {
  try {
    if (key) value == null ? window[type].removeItem(key) : window[type].setItem(key, value);
  } catch { /* The report also works when browser storage is unavailable. */ }
}
function announce(message) {
  const status = $('#status');
  status.textContent = message;
  status.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => status.classList.remove('visible'), 3000);
}

function scale(scene, id) {
  const stats = Object.fromEntries((scene.stats || []).map(stat => [stat.key, stat]));
  const line = (stat, before, after = '') => stat
    ? `<p class="metric-sentence"><span>${esc(before)}</span>${number(stat.display.replace(/^约\s*/, ''))}<span>${esc(stat.unit || '')}${after}</span></p>` : '';
  return `<h2 class="scene-title" id="${id}">这一周</h2>
    <div class="hero-line"><strong class="hero-number num">${esc(scene.hero?.display || '—')}</strong><span class="hero-unit">${esc(scene.hero?.unit || '个回合')}</span></div>
    <div class="sentence-list">
      ${line(stats.sessions, '本周活跃主会话', '个')}
      ${line(stats.toolCalls, '调用了', '次工具')}
      ${line(stats.tokens, '消耗了', ' Tokens')}
      ${line(stats.cost, stats.cost?.label || '估算花费')}
      ${stats.cost?.detail ? `<p class="scale-note">${esc(stats.cost.detail)}</p>` : ''}
      ${scene.sessionNote ? `<p class="scale-note">${esc(scene.sessionNote)}</p>` : ''}
    </div>`;
}

function rhythm(scene, id) {
  const latest = scene.latest;
  return `<h2 class="scene-title" id="${id}">本周最晚收工</h2>
    <div class="latest-moment"><div class="time-dial">
      <svg viewBox="0 0 320 320" class="dial-ring" aria-hidden="true">
        <circle cx="160" cy="160" r="151"/>
        ${Array.from({length:12}, (_, i) => `<path d="M160 15v${i % 3 === 0 ? 12 : 5}" transform="rotate(${i * 30} 160 160)"/>`).join('')}
      </svg>
      <div class="time-value"><span class="time-period">${esc(latest.period || '')}</span><strong class="num">${esc(latest.display || '—')}</strong></div>
    </div><div class="latest-context">
      ${latest.activity ? `<h3>你当时正在${esc(latest.activity)}</h3>${latest.detail ? `<p>${esc(latest.detail)}</p>` : ''}` : '<p>这次会话暂时没有内容摘要。</p>'}
    </div></div>`;
}

function taskItems(scene) {
  return scene.pie.map(item => ({...item, value: Math.max(0, Number(item.value) || 0)}));
}
function pieChart(items, id) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  if (!total) return '<p class="muted">还没有任务记录</p>';
  let angle = -Math.PI / 2;
  const point = angle => [160 + 145 * Math.cos(angle), 160 + 145 * Math.sin(angle)];
  const paths = items.map((item, index) => {
    if (!item.value) return '';
    const sweep = item.value / total * Math.PI * 2;
    const end = angle + sweep;
    const a = point(angle), b = point(end);
    const shape = sweep >= Math.PI * 2 - .00001
      ? `<circle cx="160" cy="160" r="145" class="pie-slice slice-${index % 6}"/>`
      : `<path d="M160 160L${a.join(' ')}A145 145 0 ${sweep > Math.PI ? 1 : 0} 1 ${b.join(' ')}Z" class="pie-slice slice-${index % 6}"/>`;
    let label = '';
    if (index === 0 && item.value / total > .18) {
      const middle = angle + sweep / 2;
      label = `<text x="${160 + 86 * Math.cos(middle)}" y="${160 + 86 * Math.sin(middle)}" class="pie-value">${esc(item.display)}</text>`;
    }
    angle = end;
    return `<g class="pie-sector ${index === 0 ? 'selected' : ''}" data-task-index="${index}" role="button" tabindex="-1" aria-label="${esc(item.label)} ${esc(item.display)}，查看详情" aria-pressed="${index === 0}">${shape}${label}</g>`;
  }).join('');
  return `<svg class="task-pie" viewBox="0 0 320 320" role="group" aria-labelledby="${id}-pie"><title id="${id}-pie">任务占比，选择扇区查看详情</title>${paths}</svg>`;
}
function taskDetail(item) {
  return `${item.sessionDisplay ? `<span class="task-session">${esc(item.sessionDisplay)}</span>` : ''}<span>${esc(item.detail || '暂无更多记录')}</span>`;
}
function tasks(scene, id) {
  const items = taskItems(scene);
  return `<h2 class="scene-title" id="${id}">这周都在做什么</h2>
    ${pieChart(items, id)}
    <div class="task-breakdown"><ol class="task-ranking">${items.slice(0, 3).map((item, index) => `<li class="task-rank-row ${index === 0 ? 'selected' : ''}" data-rank-index="${index}">
      <button type="button" class="task-rank-button" data-task-index="${index}" aria-expanded="${index === 0}" aria-controls="task-detail-${index}"><span class="task-rank num">${String(index + 1).padStart(2, '0')}</span><span class="legend-dot slice-${index % 6}" aria-hidden="true"></span><span>${esc(item.label)}</span>${number(item.display)}</button>
      <div class="task-row-detail" id="task-detail-${index}" ${index === 0 ? '' : 'hidden'}>${taskDetail(item)}</div></li>`).join('')}</ol>
      <div class="task-other-detail" hidden></div>
      <p class="sr-only" id="task-announcement" aria-live="polite"></p>
    </div>`;
}
function bindTasks() {
  const mount = $('.scene-tasks');
  if (!mount) return;
  const items = taskItems(report.scenes.find(scene => scene.id === 'tasks'));
  let selected = 0;
  function select(index) {
    const item = items[index];
    if (!item || index === selected) return;
    selected = index;
    $$('[data-task-index]', mount).forEach(element => {
      const active = Number(element.dataset.taskIndex) === index;
      element.classList.toggle('selected', active);
      element.setAttribute(element.tagName === 'g' ? 'aria-pressed' : 'aria-expanded', String(active));
    });
    $$('.task-rank-row', mount).forEach((row, i) => {
      row.classList.toggle('selected', i === index);
      $('.task-row-detail', row).hidden = i !== index;
    });
    const other = $('.task-other-detail', mount);
    other.hidden = index < 3;
    if (index >= 3) other.innerHTML = `<p class="task-other-heading"><span class="legend-dot slice-${index % 6}" aria-hidden="true"></span><span>${esc(item.label)}</span>${number(item.display)}</p><div class="task-row-detail">${taskDetail(item)}</div>`;
    $('#task-announcement').textContent = `${item.label} ${item.display}，${item.sessionDisplay || ''}。${item.detail || ''}`;
  }
  mount.addEventListener('pointerover', event => {
    const target = event.target.closest('[data-task-index]');
    if (target) select(Number(target.dataset.taskIndex));
  });
  mount.addEventListener('focusin', event => {
    const target = event.target.closest('[data-task-index]');
    if (target) select(Number(target.dataset.taskIndex));
  });
  mount.addEventListener('click', event => {
    const target = event.target.closest('[data-task-index]');
    if (target) select(Number(target.dataset.taskIndex));
  });
  mount.addEventListener('keydown', event => {
    const target = event.target.closest('.pie-sector');
    if (!target) return;
    let index = Number(target.dataset.taskIndex);
    if (['ArrowRight','ArrowDown'].includes(event.key)) index = (index + 1) % items.length;
    else if (['ArrowLeft','ArrowUp'].includes(event.key)) index = (index + items.length - 1) % items.length;
    else if (!['Enter',' '].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const next = $(`.pie-sector[data-task-index="${index}"]`, mount);
    if (next) { next.focus({preventScroll:true}); select(index); }
  });
}

function together(scene, id) {
  const {left, right} = scene.split || {};
  const counts = scene.sentiment?.counts;
  return `<h2 class="scene-title" id="${id}">你定方向，它来执行</h2>
    ${scene.ratio ? `<div class="hero-line"><strong class="hero-number num">${esc(scene.ratio.rightText)}</strong><span class="hero-unit">自动放行</span></div>` : ''}
    <div class="sentence-list collaboration-lines">
      ${right ? `<p class="metric-sentence"><span>${esc(right.label)}</span>${number(right.display)}<span>次</span></p>` : ''}
      ${left ? `<p class="approval-line"><span>${esc(left.label)}</span>${number(left.display)}<span>次</span><span class="approval-detail">· ${emphasize(left.sub)}</span></p>` : ''}
      ${counts ? `<p class="sentiment-line"><span>表扬</span>${number(counts.praise)}<span>次</span><span class="line-separator">·</span><span>批评</span>${number(counts.criticism)}<span>次</span></p>` : ''}
    </div>`;
}

function work(scene, id) {
  const projects = scene.projects || [];
  const longest = scene.highlights?.find(item => item.id === 'longest');
  return `<h2 class="scene-title" id="${id}">这一周的项目</h2>
    <table class="project-table"><caption class="sr-only">各项目的对话回合及占比</caption><thead><tr><th scope="col">项目</th><th scope="col">对话回合</th><th scope="col">占比</th></tr></thead><tbody>
    ${projects.map((project, index) => {
      const turns = project.turnsDisplay;
      return `<tr class="${index === 0 ? 'primary-project' : ''}"><th scope="row">${esc(redact ? project.alias : project.name)}</th><td>${number(turns)}</td><td>${number(project.display || '—')}</td></tr>`;
    }).join('')}</tbody></table>
    ${longest ? `<p class="longest-line"><span>最长一次会话</span><span>${emphasize(longest.display)}</span></p>` : ''}
    <label class="redact-toggle"><input type="checkbox" id="redact-toggle" ${redact ? 'checked' : ''} ${report.meta.redact?.locked ? 'disabled' : ''}>隐藏项目名</label>`;
}

function persona(scene, id) {
  const p = scene.persona || {id:'steady', name:'稳健搭子'};
  const glyph = ['delegator','reviewer','craftsman','nightowl','cheerleader','deepdiver','multitasker','reader','steady','resting'].includes(p.id) ? p.id : 'steady';
  return `<div class="persona-block"><svg class="persona-glyph" viewBox="0 0 80 80" aria-hidden="true"><use href="./glyphs.svg#glyph-${glyph}"></use></svg>
      <p class="persona-kicker">这周的你是</p><h2 class="persona-name" id="${id}">${esc(p.name)}</h2>
      ${p.taglineShort ? `<p class="persona-tagline">${esc(p.taglineShort)}</p>` : ''}</div>
    <div class="wish-block"><button type="button" id="wish-edit" class="wish-text" aria-label="编辑一句话" aria-describedby="wish-value"><span id="wish-value">${esc(wish)}</span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 13 9-9 3 3-9 9H4Zm7-7 3 3"/></svg></button><button type="button" id="wish-reset" class="text-button" ${wish === scene.wish?.text ? 'hidden' : ''}>恢复默认</button></div>
    <button type="button" class="button button-primary share-trigger" id="share-button" ${report.share === null ? 'disabled' : ''}>生成我的动画周报<span aria-hidden="true">↗</span></button>`;
}

const renderers = {scale, rhythm, tasks, together, work, you:persona};
function render() {
  const you = report.scenes.find(scene => scene.id === 'you' || scene.id === 'persona');
  wish = normalizeWish(saved('localStorage', you?.wish?.storageKey) || you?.wish?.text || '下周见。');
  redact = report.meta.redact?.locked === true || saved('sessionStorage', REDACT_KEY) === 'true';
  const title = `FriNight · ${report.meta.range.label}`;
  document.title = title;
  $('#report-title').textContent = title;
  rail.innerHTML = `<ol>${report.scenes.map((scene, index) => `<li><a href="#scene-${index + 1}" aria-label="${esc(scene.title)}"><span class="rail-dot" aria-hidden="true"></span></a></li>`).join('')}</ol>`;
  story.innerHTML = report.scenes.map((scene, index) => `<section class="scene scene-${esc(scene.id)}" id="scene-${index + 1}" aria-labelledby="scene-${index + 1}-title">
    <header class="scene-header"><span class="wordmark"><span class="brand-mark" aria-hidden="true">✳</span> FriNight</span>${report.meta.demo ? '<span class="demo-label">演示数据</span>' : ''}</header>
    <div class="scene-content">${(renderers[scene.id] || (() => '<p>暂无内容</p>'))(scene, `scene-${index + 1}-title`)}</div>
    ${index === 0 ? `<p class="date-range">${esc(report.meta.range.label)}</p>` : ''}
    </section>`).join('');
  sections = $$('.scene', story);
  observeScenes();
  bindTasks();
  bindRedact();
  $('#wish-edit')?.addEventListener('click', editWish);
  $('#wish-reset')?.addEventListener('click', resetWish);
  $('#share-button')?.addEventListener('click', () => openShare({wish, projectNameHashes: report.privacy?.projectNameHashes || []}));
}

function observeScenes() {
  const initial = /^#scene-(\d+)$/.exec(location.hash);
  const target = initial ? clamp(Number(initial[1]) - 1, sections.length - 1) : 0;
  if (initial) sections.slice(0, target + 1).forEach(section => section.classList.add('is-in'));
  const entrance = new IntersectionObserver(entries => entries.forEach(entry => {
    if (entry.isIntersecting) { entry.target.classList.add('is-in'); entrance.unobserve(entry.target); }
  }), {root:story, threshold:0.1});
  sections.forEach(section => entrance.observe(section));
  const position = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) setCurrent(sections.indexOf(entry.target));
  }, {root:story, rootMargin:'-45% 0px -45% 0px', threshold:0});
  sections.forEach(section => position.observe(section));
  setCurrent(target);
  if (initial) requestAnimationFrame(() => go(target, true));
}
function setCurrent(index) {
  current = index;
  sections.forEach((section, i) => {
    section.classList.toggle('is-current', i === index);
    $$('a,button,input,textarea,.pie-sector', section).forEach(element => { element.tabIndex = i === index ? 0 : -1; });
  });
  $$('#progress a').forEach((link, i) => {
    if (i === index) link.setAttribute('aria-current', 'step');
    else link.removeAttribute('aria-current');
  });
  history.replaceState(null, '', `#scene-${index + 1}`);
}
function go(index, instant = false) {
  const section = sections[clamp(index, sections.length - 1)];
  if (section) story.scrollTo({top:section.offsetTop, behavior:instant || reducedMotion.matches ? 'instant' : 'smooth'});
}
rail.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (link) { event.preventDefault(); go(Number(link.hash.slice(7)) - 1); }
});
function bindRedact() {
  $('#redact-toggle')?.addEventListener('change', event => {
    redact = report.meta.redact?.locked === true || event.target.checked;
    persist('sessionStorage', REDACT_KEY, String(redact));
    const scene = report.scenes.find(scene => scene.id === 'work');
    $('.scene-work .scene-content').innerHTML = work(scene, $('.scene-work').getAttribute('aria-labelledby'));
    bindRedact();
    $('#redact-toggle').focus({preventScroll:true});
  });
}

function dialog(title, content) {
  const element = document.createElement('dialog');
  element.className = 'dialog-shell wish-dialog';
  element.setAttribute('aria-labelledby', 'dialog-title');
  element.innerHTML = `<h2 class="dialog-heading" id="dialog-title">${esc(title)}</h2><button type="button" class="dialog-close" aria-label="关闭">×</button>${content}`;
  document.body.append(element);
  $('.dialog-close', element).addEventListener('click', () => element.close());
  element.addEventListener('close', () => element.remove(), {once:true});
  element.showModal();
  return element;
}
function normalizeWish(value) { return [...String(value || '').replace(/[\r\n]+/g, ' ').trim()].slice(0, 40).join(''); }
function updateWish(value) {
  const scene = report.scenes.find(scene => scene.id === 'you' || scene.id === 'persona');
  wish = normalizeWish(value) || scene.wish.text;
  persist('localStorage', scene.wish.storageKey, wish === scene.wish.text ? null : wish);
  $('#wish-value').textContent = wish;
  $('#wish-reset').hidden = wish === scene.wish.text;
}
function resetWish() {
  updateWish(report.scenes.find(scene => scene.id === 'you' || scene.id === 'persona').wish.text);
  $('#wish-edit').focus();
}
function editWish() {
  const element = dialog('留给下周的一句话', `<form id="wish-form"><label class="sr-only" for="wish-input">你的一句话</label><textarea id="wish-input" rows="3" aria-describedby="wish-count">${esc(wish)}</textarea><p id="wish-count" class="character-count">${[...wish].length} / 40</p><button type="submit" class="button button-primary">保存</button></form>`);
  const input = $('#wish-input', element);
  input.focus();
  input.addEventListener('input', () => {
    $('#wish-count', element).textContent = `${[...input.value].length} / 40`;
    input.setCustomValidity([...input.value].length > 40 ? '最多写 40 个字。' : '');
  });
  $('#wish-form', element).addEventListener('submit', event => {
    event.preventDefault(); updateWish(input.value); element.close(); announce('已保存');
  });
}
window.addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey || $('dialog[open]') || event.target.closest('input,textarea,select,[contenteditable="true"]')) return;
  if (!sections.length) return;
  const key = event.key.toLowerCase();
  if ((key === ' ' || key === 'enter') && event.target.closest('button,a,[role="button"]')) return;
  let next;
  if (['arrowdown','j','pagedown'].includes(key) || key === ' ' && !event.shiftKey) next = current + 1;
  if (['arrowup','k','pageup'].includes(key) || key === ' ' && event.shiftKey) next = current - 1;
  if (key === 'home') next = 0;
  if (key === 'end') next = sections.length - 1;
  if (next !== undefined) { event.preventDefault(); go(next); }
});

async function boot() {
  try {
    let response = await fetch('./report.json' + timezoneQuery, {cache:'no-store'});
    if (response.status === 404) response = await fetch('./demo-report.json', {cache:'no-store'});
    if (!response.ok) throw new Error('无法读取报告，请刷新后重试。');
    report = await response.json();
    if (report.schemaVersion !== 3) throw new Error('报告版本不匹配，请重新生成报告。');
    if (!report.meta || !Array.isArray(report.scenes) || !report.scenes.length) throw new Error('这份报告缺少场景内容。');
    render();
  } catch (error) {
    story.innerHTML = `<div class="loading-state error-state"><h2>暂时无法打开周报</h2><p>${esc(error.message)}</p><button class="button button-secondary" id="retry">重试</button></div>`;
    $('#retry').addEventListener('click', boot);
  }
}
boot();
