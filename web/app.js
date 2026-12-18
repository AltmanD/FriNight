import { timezoneQuery, periodSelected, periodUrl, archiveId } from './timezone.js';
import { openShare, promotionHint } from './share.js';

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
let staticDemo = false;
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

const annual = () => report.meta.range.kind === 'year';
const count = n => Number.isSafeInteger(n) ? n.toLocaleString('zh-CN') : '未记录';
function dayLabel(day) {
  if (day.month) {
    const month = Number(day.month.slice(-2));
    if (!day.turns && !day.toolCalls) return `${month} 月 · 未找到对话或工具记录`;
    return `${month} 月 · ${count(day.turns)} 回合 · ${count(day.toolCalls)} 次工具调用`;
  }
  return `${day.date.slice(5).replace('-', '/')} · ${day.turns} 回合 · 调用工具 ${day.toolCalls} 次`;
}
function dailyChart(days) {
  // 旧版周报只记录总量，不能据此推算每天的分布。
  const year = annual() && report.metrics?.year;
  if (!Array.isArray(days) || (year ? days.length < 1 || days.length > 12 : days.length !== 7) || !days.every(day =>
    (year ? /^\d{4}-(0[1-9]|1[0-2])$/.test(day?.month) : typeof day?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day.date) && Number.isFinite(Date.parse(day.date))) &&
    Number.isSafeInteger(day.turns) && day.turns >= 0 && Number.isSafeInteger(day.toolCalls) && day.toolCalls >= 0)) return '';
  const peak = Math.max(...days.map(day => day.turns));
  if (!peak) return '';
  const selected = days.find(day => day.turns === peak);
  const title = year ? '每月' : '每日';
  const active = year ? year.days : days.filter(day => day.turns).length;
  return `<div class="daily-chart${year ? ' monthly' : ''}" role="group" aria-label="${title}对话回合">
    <div class="daily-header"><strong>${title}回合</strong><span>${count(active)} 天有对话</span><button type="button" id="daily-details" aria-haspopup="dialog">${year ? '年度明细' : '查看明细'}</button></div>
    <div class="day-bars" style="--columns:${days.length}">${days.map(day => {
      const label = year ? Number(day.month.slice(-2)) : '周' + '日一二三四五六'[new Date(day.date).getUTCDay()];
      const value = day.turns < 10000 ? day.turns : day.turns.toLocaleString('zh-CN', { notation: 'compact', maximumSignificantDigits: 2 });
      return `<button type="button" class="day" aria-pressed="${day === selected}" aria-label="${year ? '' : label + '，'}${dayLabel(day)}">
        <span class="day-track"><span class="day-bar" style="height:${day.turns / peak * 100}%"><span class="day-value num">${value}</span></span></span>
        <span>${label}</span></button>`;
    }).join('')}</div>
    <p class="day-readout" aria-live="polite">${dayLabel(selected)}</p>
  </div>`;
}
function comparisonButton() {
  const previous = report.metrics?.comparison;
  if (annual() || !previous) return '';
  const change = report.metrics.scale.turns - previous.turns;
  const text = !previous.sessions ? '上周未找到记录' : report.meta.empty ? '查看上周记录' : change === 0 ? '回合数与上周持平' : `比上周${change > 0 ? '多' : '少'} ${count(Math.abs(change))} 回合`;
  return `<button type="button" id="compare" aria-haspopup="dialog">${text}<span aria-hidden="true"> ›</span></button>`;
}
function showComparison() {
  const { comparison: before, scale, usage, cost } = report.metrics;
  const { range, generatedDate } = report.meta;
  const dates = `<p class="scope-note">本周　${esc(range.localFrom)} 至 ${esc(generatedDate)}<br>上周　${esc(before.from)} 至 ${esc(before.through)}</p>`;
  const rows = [['对话回合', scale.turns, before.turns], ['主会话', scale.sessions, before.sessions],
    ['工具调用', scale.toolCalls, before.toolCalls], ['Tokens', usage.tokens || null, before.tokens],
    ['估算花费', cost.displayable && !cost.partial ? cost.usd : null, before.usd, true]];
  const table = rows.map(([label, current, past, money]) => {
    if (!before.sessions) past = null;
    if (!scale.sessions) current = null;
    const format = n => n == null ? '无数据' : money ? n < .01 ? '&lt;$0.01' : '$' + n.toFixed(2) : count(n);
    const delta = current == null || past == null ? '不比较' : current === past ? '持平' : !past ? '新增' :
      `${current > past ? '+' : '−'}${(Math.abs(current - past) / past * 100).toLocaleString('zh-CN', {maximumFractionDigits: 1})}%`;
    return `<tr><th scope="row">${label}</th><td>${format(past)}</td><td>${format(current)}</td><td>${delta}</td></tr>`;
  }).join('');
  dialog('和上周比一比', `${dates}<table class="daily-table comparison-table"><thead><tr><th>指标</th><th>上周</th><th>本周</th><th>变化</th></tr></thead><tbody>${table}</tbody></table>
    <p class="scale-note">按 ${esc(range.timezone)} 统计相邻的两个七天。${!before.sessions ? '未找到上周会话，可能已经清理。' : ''}用量缺失或花费仅部分计价时，跳过对应比较。</p>`);
}
async function openLibrary() {
  const modal = dialog('周报与年度回顾', '<div class="library" aria-live="polite">正在读取本机档案…</div>');
  const mount = $('.library', modal);
  try {
    const response = await fetch('./library.json' + timezoneQuery, {cache:'no-store'});
    if (!response.ok) throw Error();
    const { year, timezone, canBuild, kind, history, entries, error } = await response.json();
    if (!modal.open) return;
    const link = (params, text, current = false) => `<a href="${esc(periodUrl(params))}" ${current ? 'aria-current="page"' : ''}>${text}<span aria-hidden="true">${current ? '✓' : '›'}</span></a>`;
    const selected = annual() ? Number(report.meta.range.localFrom.slice(0, 4)) : null;
    const earlier = Array.from({length:Math.max(0, year - 2000)}, (_, i) => year - i - 1);
    mount.innerHTML = `<div class="period-links">${canBuild ? `${link({period:'week'}, '最近 7 天', !archiveId && !annual())}
      ${link({year}, `${year} 年至今`, selected === year)}` : link({}, kind === 'year' ? '打开原年报' : '打开原周报', !archiveId)}</div>
      ${canBuild && earlier.length ? `<div class="year-picker"><label for="year-choice">往年回顾</label><select id="year-choice">${earlier.map(y => `<option ${y === selected ? 'selected' : ''} value="${y}">${y} 年</option>`).join('')}</select><a id="go-year" href="${esc(periodUrl({year:earlier.includes(selected) ? selected : earlier[0]}))}">查看</a></div>` : ''}
      <p class="scale-note">${esc(timezone)} · 仅统计本机仍保留的会话</p>
      <h3>周报档案</h3><p class="scale-note">${esc(error || (!history ? '本次未启用档案。' : report.meta.demo ? '以下是合成数据，仅供预览。' : '仅存本机，已隐藏项目名和会话标题。'))}</p>
      ${history && !error && !entries.length ? '<p class="empty-archive">生成有记录的周报后，会在这里留一份。</p>' : ''}
      ${entries.map(item => link({archive:item.id}, `<span>${esc(item.from)} 至 ${esc(item.through)}<small>${esc(item.timezone)} · ${count(item.turns)} 回合</small></span>`, item.id === archiveId)).join('')}`;
    $('#year-choice', modal)?.addEventListener('change', event => {
      $('#go-year', modal).href = periodUrl({ year: event.target.value });
    });
  } catch { mount.textContent = '无法读取本机档案。请从 FriNight 本地服务打开报告。'; }
}
function bindDaily() {
  const bars = $$('.day');
  if (!bars.length) return;
  const year = annual() && report.metrics.year;
  const days = year ? year.months : report.metrics.rhythm.daily;
  const readout = $('.day-readout');
  bars.forEach((bar, index) => {
    function show() {
      if (bar.getAttribute('aria-pressed') === 'true') return;
      bars.forEach(item => item.setAttribute('aria-pressed', String(item === bar)));
      readout.textContent = dayLabel(days[index]);
    }
    bar.addEventListener('pointerenter', show);
    bar.addEventListener('focus', show);
    bar.addEventListener('click', show);
    bar.addEventListener('keydown', event => {
      if (!['ArrowRight', 'ArrowLeft'].includes(event.key)) return;
      event.preventDefault();
      const next = index + (event.key === 'ArrowRight' ? 1 : -1);
      bars[(next + bars.length) % bars.length].focus();
    });
  });
  $('#daily-details').addEventListener('click', () => {
    const { sources, usage } = report.metrics;
    const highlights = year ? `<p class="year-summary">首次对话 ${esc(year.first)} · 最后对话 ${esc(year.last)}<br>最长连续 ${count(year.longest)} 天 · ${esc(year.peak?.date)} 最多，${count(year.peak?.turns)} 回合</p>` : '';
    const sourceTable = Array.isArray(sources) && sources.length ? `<table class="daily-table sources">
      <caption>${year ? '年度' : '本周'}各工具的用量</caption>
      <thead><tr><th scope="col">来源</th><th scope="col">主会话</th><th scope="col">回合</th><th scope="col">Tokens</th></tr></thead>
      <tbody>${sources.map(s => `<tr><th scope="row">${esc(s.label)}</th><td>${count(s.sessions)}</td><td>${count(s.turns)}</td><td>${s.tokens ? count(s.tokens) : '未记录'}</td></tr>`).join('')}</tbody>
    </table>` : '';
    const cacheNote = usage?.cacheRead > 0 ? `<p class="scale-note">总用量包含 ${count(usage.cacheRead)} 个缓存读取 Tokens。</p>` : '';
    dialog(year ? '年度明细' : '本周明细', `${highlights}<table class="daily-table"><caption>按 ${esc(report.meta.range.timezone)} ${year ? '自然月统计，仅含本机保留记录' : '自然日统计'}</caption>
      <thead><tr><th scope="col">${year ? '月份' : '日期'}</th>${year ? '<th>对话天数</th>' : ''}<th scope="col">对话回合</th><th scope="col">工具调用</th></tr></thead>
      <tbody>${days.map(day => `<tr><th scope="row">${esc(day.month || day.date)}</th>${year ? `<td>${count(day.days)}</td>` : ''}<td>${count(day.turns)}</td><td>${count(day.toolCalls)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><th scope="row">合计</th>${year ? `<td>${count(year.days)}</td>` : ''}<td>${count(days.reduce((sum, day) => sum + day.turns, 0))}</td><td>${count(days.reduce((sum, day) => sum + day.toolCalls, 0))}</td></tr></tfoot></table>
      ${sourceTable}${cacheNote}`);
  });
}
function scale(scene, id) {
  const stats = Object.fromEntries((scene.stats || []).map(stat => [stat.key, stat]));
  const year = annual() && report.metrics?.year;
  const label = report.meta.range.label.replace(/^(\d{4}) 年度回顾$/, '$1 年 · 1 月至 12 月');
  const heading = `<h2 class="scene-title" id="${id}">${annual() ? '年度回顾' : report.archived ? '往期周报' : '这一周'} <span class="date-range">${report.archived ? esc(report.meta.range.localFrom.slice(0, 4)) + ' · ' : ''}${esc(label)}</span></h2>`;
  if (report.meta.empty) return `${heading}<div class="empty-week">
    <h3>${annual() ? '这一年没找到会话' : '最近 7 天没找到会话'}</h3>
    <p>${annual() ? '年度回顾只统计仍保留的记录。若用过' : '如果这周用过'} Claude Code 或 Codex，可以在项目目录运行下面的命令，检查会话目录和读取权限。</p>
    <code>node bin/frinight.js doctor</code>
    <p>确认有记录后，重新运行 <code>node bin/frinight.js${year ? ' --year ' + esc(report.meta.range.localFrom.slice(0, 4)) : ''}</code> 生成报告。</p>${comparisonButton()}</div>`;
  const hero = scene.hero?.display || '0';
  const line = (stat, label, suffix = '') => stat
    ? `<div class="stat"><dt>${esc(label)}</dt><dd>${number(stat.display.replace(/^约\s*/, ''))}${esc(stat.unit || '')}${suffix}</dd></div>` : '';
  return `${heading}
    <div class="overview-hero"><div class="hero-line"><strong class="hero-number num" style="--digits:${hero.length}">${esc(hero)}</strong><span class="hero-unit">${esc(scene.hero?.unit || '个回合')}</span></div>
      ${year?.peak ? `<p class="year-peak">最长连续 ${count(year.longest)} 天 <span>${esc(year.peak.date.slice(5).replace('-', '/'))} 最多 ${count(year.peak.turns)} 回合</span></p>` : comparisonButton()}</div>
    ${report.share === null ? '<p class="no-turns">有会话记录，但没有对话回合。单独的斜杠命令和工具调用不计入回合，有对话后即可分享。</p>' : dailyChart(annual() ? year?.months : report.metrics?.rhythm?.daily)}
    <div class="weekly-stats"><dl>
      ${line(stats.sessions, annual() ? '年度活跃主会话' : '本周活跃主会话', '个')}
      ${line(stats.toolCalls, '工具调用', '次')}
      ${line(stats.tokens, 'Token 用量')}
      ${line(stats.cost, stats.cost?.label || '估算花费')}
    </dl>
    ${stats.cost?.detail ? `<p class="scale-note">${esc(stats.cost.detail)}</p>` : ''}
    ${annual() ? '<p class="scale-note coverage">仅统计本机保留的记录，已清理的会话无法计入。</p>' : ''}
    ${scene.sessionNote ? `<p class="scale-note">${esc(scene.sessionNote)}</p>` : ''}</div>`;
}

function rhythm(scene, id) {
  const latest = scene.latest;
  return `<h2 class="scene-title" id="${id}">${annual() ? '年度' : '本周'}最晚收工</h2>
    <div class="latest-moment"><div class="time-dial">
      <svg viewBox="0 0 320 320" class="dial-ring" aria-hidden="true">
        <circle cx="160" cy="160" r="151"/>
        ${Array.from({length:12}, (_, i) => `<path d="M160 15v${i % 3 === 0 ? 12 : 5}" transform="rotate(${i * 30} 160 160)"/>`).join('')}
      </svg>
      <div class="time-value"><span class="time-period">${esc(latest.period || '')}</span><strong class="num">${esc(latest.display || '—')}</strong></div>
    </div><div class="latest-context">
      ${annual() ? `<p>${esc(latest.localDate)}</p>` : ''}
      ${latest.activity ? `<h3>你当时正在${esc(latest.activity)}</h3>${latest.detail ? `<p>${esc(latest.detail)}</p>` : ''}` : '<p>这次会话暂时没有内容摘要。</p>'}
    </div></div>`;
}

function taskItems(scene) {
  const categories = ['coding', 'reading', 'office', 'discussion', 'writing', 'other'];
  return scene.pie.map(item => ({...item, value: Math.max(0, Number(item.value) || 0),
    color: Math.max(0, categories.indexOf(item.id))}));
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
      ? `<circle cx="160" cy="160" r="145" class="pie-slice slice-${item.color}"/>`
      : `<path d="M160 160L${a.join(' ')}A145 145 0 ${sweep > Math.PI ? 1 : 0} 1 ${b.join(' ')}Z" class="pie-slice slice-${item.color}"/>`;
    angle = end;
    return `<g class="pie-sector ${index === 0 ? 'selected' : ''}" data-task-index="${index}" role="button" tabindex="0" aria-label="${esc(item.label)} ${esc(item.display)}，查看详情" aria-pressed="${index === 0}">${shape}</g>`;
  }).join('');
  return `<svg class="task-pie" viewBox="0 0 320 320" role="group" aria-labelledby="${id}-pie"><title id="${id}-pie">任务占比，选择扇区查看详情</title>${paths}
    <g aria-hidden="true"><circle cx="160" cy="160" r="100" fill="var(--scene-wash)"/>
    <text x="160" y="146" class="pie-value">${esc(items[0].display)}</text>
    <text x="160" y="198" class="pie-name">${esc(items[0].label)}</text></g></svg>`;
}
function taskDetail(item) {
  return `${item.sessionDisplay ? `<span class="task-session">${esc(item.sessionDisplay)}</span>` : ''}<span>${esc(item.detail || '暂无更多记录')}</span>`;
}
function tasks(scene, id) {
  const items = taskItems(scene);
  return `<h2 class="scene-title" id="${id}">${annual() ? '这一年' : '这周'}都在做什么</h2>
    ${pieChart(items, id)}
    <div class="task-breakdown"><ol class="task-ranking">${items.map((item, index) => `<li>
      <button type="button" class="task-rank-button" data-task-index="${index}" aria-pressed="${index === 0}" aria-controls="task-detail">
        <span class="legend-dot slice-${item.color}" aria-hidden="true"></span><span>${esc(item.label)}</span>${number(item.display)}</button>
      </li>`).join('')}</ol>
      <div class="task-row-detail" id="task-detail" aria-live="polite">${taskDetail(items[0])}</div>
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
      element.setAttribute('aria-pressed', String(active));
    });
    $('.pie-value', mount).textContent = item.display;
    $('.pie-name', mount).textContent = item.label;
    $('#task-detail', mount).innerHTML = taskDetail(item);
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
      ${report.metrics?.collaboration?.D ? `<p class="scope-note">Claude Code · ${esc(report.metrics.collaboration.D)} 次有明确结果的授权</p>` : ''}
      ${right ? `<p class="metric-sentence"><span>${esc(right.label)}</span>${number(right.display)}<span>次</span></p>` : ''}
      ${left ? `<p class="approval-line"><span>${esc(left.label)}</span>${number(left.display)}<span>次</span><span class="approval-detail">· ${emphasize(left.sub)}</span></p>` : ''}
      ${counts ? `<p class="sentiment-line"><span>表扬</span>${number(counts.praise)}<span>次</span><span class="line-separator">·</span><span>批评</span>${number(counts.criticism)}<span>次</span></p>` : ''}
    </div>`;
}

function work(scene, id) {
  const projects = scene.projects || [];
  const longest = scene.highlights?.find(item => item.id === 'longest');
  return `<h2 class="scene-title" id="${id}">${annual() ? '这一年' : '这一周'}的项目</h2>
    <table class="project-table"><caption class="sr-only">各项目的对话回合及占比</caption><thead><tr><th scope="col">项目</th><th scope="col">对话回合</th><th scope="col">占比</th></tr></thead><tbody>
    ${projects.map((project, index) => {
      const name = redact ? project.alias : project.name;
      const label = !redact && typeof name === 'string' && [...name].length > 16
        ? `<button class="project-name" type="button" aria-haspopup="dialog">${esc(name)}</button>` : esc(name);
      return `<tr class="${index === 0 ? 'primary-project' : ''}"><th scope="row">${label}</th><td>${number(project.turnsDisplay)}</td><td>${number(project.display || '—')}</td></tr>`;
    }).join('')}</tbody></table>
    ${longest ? `<p class="longest-line"><span>最长一次会话</span><span>${emphasize(longest.display)}</span></p>` : ''}
    <label class="redact-toggle"><input type="checkbox" id="redact-toggle" ${redact ? 'checked' : ''} ${report.meta.redact?.locked ? 'disabled' : ''}>隐藏项目名</label>`;
}

function persona(scene, id) {
  const p = scene.persona || {id:'steady', name:'稳健搭子'};
  const glyph = ['delegator','reviewer','craftsman','nightowl','cheerleader','deepdiver','multitasker','reader','steady','resting'].includes(p.id) ? p.id : 'steady';
  return `<div class="persona-block"><svg class="persona-glyph" viewBox="0 0 80 80" aria-hidden="true"><use href="./glyphs.svg#glyph-${glyph}"></use></svg>
      <p class="persona-kicker">${annual() ? '年度协作画像' : '这周的你是'}</p><h2 class="persona-name" id="${id}">${esc(p.name)}</h2>
      ${p.taglineShort ? `<p class="persona-tagline">${esc(p.taglineShort)}</p>` : ''}</div>
    <div class="wish-block"><button type="button" id="wish-edit" class="wish-text" aria-label="编辑一句话" aria-describedby="wish-value"><span id="wish-value">${esc(wish)}</span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 13 9-9 3 3-9 9H4Zm7-7 3 3"/></svg></button><button type="button" id="wish-reset" class="text-button" ${wish === scene.wish?.text ? 'hidden' : ''}>恢复默认</button></div>
    <button type="button" class="button button-primary share-trigger" id="share-button" ${report.share === null ? 'disabled' : ''}>生成我的动画${annual() ? '年报' : '周报'}<span aria-hidden="true">↗</span></button>`;
}

const renderers = {scale, rhythm, tasks, together, work, you:persona};
function render() {
  const you = report.scenes.find(scene => scene.id === 'you' || scene.id === 'persona');
  wish = normalizeWish(saved('localStorage', you?.wish?.storageKey) || you?.wish?.text || (annual() ? '来年见。' : '下周见。'));
  redact = report.meta.redact?.locked === true || saved('sessionStorage', REDACT_KEY) === 'true';
  const title = `FriNight · ${report.meta.range.label}`;
  document.title = title;
  $('#report-title').textContent = title;
  rail.innerHTML = `<ol>${report.scenes.map((scene, index) => `<li><a href="#scene-${index + 1}">${esc(scene.title)}</a></li>`).join('')}</ol>`;
  const quickShare = report.share ? `<button id="quick-share" type="button" aria-haspopup="dialog">
    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 12V2m-4 4 4-4 4 4M3 10v7h14v-7"/></svg>分享${annual() ? '年报' : '周报'}</button>` : '';
  const library = staticDemo ? '' : '<button id="library" type="button" aria-haspopup="dialog">往期与年报</button>';
  story.innerHTML = report.scenes.map((scene, index) => `<section class="scene scene-${esc(scene.id)}" id="scene-${index + 1}" aria-labelledby="scene-${index + 1}-title">
    <header class="scene-header"><span class="wordmark"><span class="brand-mark" aria-hidden="true">✳</span> FriNight</span>${report.meta.demo ? '<span class="demo-label">演示数据</span>' : ''}${index === 0 ? library + quickShare : ''}</header>
    <div class="scene-content">${(renderers[scene.id] || (() => '<p>暂无内容</p>'))(scene, `scene-${index + 1}-title`)}</div>
    </section>`).join('');
  sections = $$('.scene', story);
  observeScenes();
  $('#library')?.addEventListener('click', openLibrary);
  $('#compare')?.addEventListener('click', showComparison);
  bindDaily();
  bindTasks();
  bindRedact();
  $('#wish-edit')?.addEventListener('click', editWish);
  $('#wish-reset')?.addEventListener('click', resetWish);
  if (report.share) {
    const share = () => openShare({wish, staticDemo, expected: report.share, projectNameHashes: report.privacy?.projectNameHashes || []});
    $('#quick-share')?.addEventListener('click', share);
    $('#share-button')?.addEventListener('click', share);
  }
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
    section.inert = i !== index;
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
  $$('.project-name').forEach(button => button.addEventListener('click', () => {
    if (!redact) dialog('项目全名', `<p class="full-name">${esc(button.textContent)}</p>`);
  }));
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
  const element = dialog(annual() ? '留给来年的一句话' : '留给下周的一句话', `<form id="wish-form">
    <label class="sr-only" for="wish-input">你的一句话</label>
    <textarea id="wish-input" rows="3" aria-describedby="wish-count wish-hint">${esc(wish)}</textarea>
    <p id="wish-count" class="character-count"></p>
    <p id="wish-hint" class="share-notice" role="status"></p>
    <button type="submit" class="button button-primary">保存</button>
  </form>`);
  const input = $('#wish-input', element);
  function updateHint() {
    const length = [...input.value].length;
    $('#wish-count', element).textContent = `${length} / 40`;
    input.setCustomValidity(length > 40 ? '最多写 40 个字。' : '');
    $('#wish-hint', element).textContent = promotionHint(normalizeWish(input.value));
  }
  updateHint();
  input.focus();
  input.addEventListener('input', updateHint);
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
    staticDemo = response.status === 404 && !periodSelected;
    if (staticDemo) response = await fetch('./demo-report.json', {cache:'no-store'});
    if (!response.ok) throw new Error('无法读取报告，请刷新后重试。');
    report = await response.json();
    if (report.schemaVersion !== 3) throw new Error('报告版本不匹配，请重新生成报告。');
    if (!report.meta || !Array.isArray(report.scenes) || !report.scenes.length) throw new Error('这份报告缺少场景内容。');
    if (archiveId) {
      report.archived = true;
      const you = report.scenes.find(s => s.id === 'you');
      if (you?.wish) you.wish.storageKey += '.archive.' + archiveId;
    }
    render();
  } catch (error) {
    story.innerHTML = `<div class="loading-state error-state"><h2>暂时无法打开报告</h2><p>${esc(error.message)}</p><button class="button button-secondary" id="retry">重试</button>${periodSelected ? `<a href="${esc(periodUrl({}))}">返回原报告</a>` : ''}</div>`;
    $('#retry').addEventListener('click', boot);
  }
}
boot();
