// 时间轴只接收分享白名单和已通过检查的配文。预览、视频、动图共用同一帧函数。
import { getTheme, isAnnual, motif } from './themes.js';
export const duration = 15;
const ink = '#10392f', white = '#fff9e7', green = '#087b53';
const mint = '#a5e9bb', orange = '#ff683d', gold = '#ffbb58';
const tau = Math.PI * 2;
const clamp = n => Math.max(0, Math.min(1, n));
const ease = n => 1 - (1 - clamp(n)) ** 4;
const pop = n => 1 + 2.7 * (clamp(n) - 1) ** 3 + 1.7 * (clamp(n) - 1) ** 2;

export function storyboard(data, wish, brand = '', theme = 'paper') {
  const annual = isAnnual(data), period = annual ? '这一年' : '这周', span = annual ? '这一年' : '这一周';
  const title = annual ? '我的 AI 编程年报' : '我的 AI 编程周报';
  const stats = Object.fromEntries(data.stats.map(s => [s.key, s]));
  const task = data.topTasks[0];
  const sessions = stats.sessions;
  const usage = stats.tokens || stats.toolCalls || data.stats[1];
  const collaboration = stats.autoApproveRate;
  const fallback = stats.activeTime || stats.activeDays || data.stats[3];
  const focus = collaboration ? ['这些操作里', collaboration.display, '自动放行'] :
    task ? [period + '和 AI 的会话里', task.display, `用于${task.label}`] :
    fallback.key === 'toolCalls' ? ['还调用了', fallback.display, '次工具'] :
    [fallback.label, fallback.display, ''];
  return {
    theme: getTheme(theme).id, annual, title, period: data.period, demo: data.demo, persona: data.persona.name, id: data.persona.id, wish, brand,
    scenes: [
      [period + '，我和 AI 聊了', data.hero.display, data.hero.label, sessions ? `${sessions.display} 个活跃主会话` : title],
      [usage.key === 'tokens' ? span + '，用掉了' : usage.key === 'toolCalls' ? span + '，调用了' : span,
        usage.display, usage.key === 'toolCalls' ? '次工具' : usage.label,
        task ? `最常做的事：${task.label}` : title],
      [...focus, collaboration ? '和 AI 搭档的' + span : '我的' + span],
    ],
  };
}

// 3240 × 2100 矢量图集，每格 1080 × 700。预先栅格化，避免每帧反复解析路径。
export async function loadArtwork() {
  const image = new Image();
  image.src = new URL('./recap.svg', import.meta.url).href;
  await Promise.all([image.decode(), document.fonts.load('900 90px "FriNight Sans"', '甩手掌柜'),
    document.fonts.load('800 160px Manrope', '293%')]);
  const sheet = document.createElement('canvas');
  sheet.width = 3240;
  sheet.height = 2100;
  sheet.getContext('2d').drawImage(image, 0, 0);
  return sheet;
}

function text(c, str, x, y, size, width, color = ink, weight = 900) {
  c.font = `${weight} ${size}px Manrope, "FriNight Sans", sans-serif`;
  c.fillStyle = color;
  const m = c.measureText(str);
  c.fillText(str, x, y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2, width);
}
function shape(c, path, fill, stroke = ink, line = 9) {
  const p = new Path2D(path);
  if (fill) { c.fillStyle = fill; c.fill(p); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = line; c.stroke(p); }
}
function box(c, x, y, w, h, r, fill, line = 8) {
  c.beginPath(); c.roundRect(x, y, w, h, r);
  c.fillStyle = fill; c.fill();
  if (line) { c.lineWidth = line; c.strokeStyle = ink; c.stroke(); }
}
function circle(c, x, y, r, fill, line = 0) {
  box(c, x - r, y - r, 2 * r, 2 * r, r, fill, line);
}
function at(c, x, y, scale, angle, draw) {
  if (scale <= 0) return;
  c.save(); c.translate(x, y); c.scale(scale, scale); c.rotate(angle); draw(); c.restore();
}
function badge(c, str, y, scale, angle = -.025, fill = ink, label = white) {
  at(c, 540, y, scale, angle, () => {
    c.font = '800 50px Manrope, "FriNight Sans", sans-serif';
    const w = Math.min(916, c.measureText(str).width + 116);
    box(c, -w / 2, -60, w, 120, 60, fill, 0);
    text(c, str, 0, -2, 50, w - 84, label, 800);
  });
}
function spark(c, x, y, size, fill) {
  at(c, x, y, size, 0, () => shape(c, 'M0 -45Q5 -4 36 0Q4 4 0 45Q-7 3 -36 0Q-3 -6 0 -45Z', fill, ink, 6));
}
function laptop(c, x, y, scale, tilt, symbol) {
  at(c, x, y, scale, tilt, () => {
    box(c, -130, -100, 260, 181, 22, white);
    box(c, -130, -100, 260, 47, 17, mint);
    for (let j = 0; j < 3; j++) circle(c, -102 + j * 26, -76, 6, ink);
    text(c, symbol, 0, 13, 74, 202, green);
  });
}
function glass(c, x, y, size) {
  at(c, x, y, size, 0, () => {
    shape(c, 'M42 57L109 124', null, ink, 34);
    circle(c, 0, 0, 72, '#a5e9bb99', 12);
    shape(c, 'M-44 -9Q-36 -39 -15 -43', null, white, 10);
  });
}
function accessories(c, id, t) {
  const wave = Math.sin(t * tau);
  switch (id) {
    case 'reviewer':
      circle(c, 617, 239, 48, '#ffffff44', 8); circle(c, 786, 239, 48, '#ffffff44', 8);
      shape(c, 'M666 236Q699 211 738 235', null);
      glass(c, 605 + 25 * wave, 241, 1.1);
      at(c, 830, 480, .8 + .25 * Math.abs(wave), -.15, () => {
        box(c, -98, -52, 196, 104, 12, white); text(c, '复核', 0, 0, 63, 158, '#c24623');
      });
      break;
    case 'craftsman':
      shape(c, 'M500 550L634 474H855L800 550Z', white);
      at(c, 625 + wave * 75, 522, 1, wave * .09, () => {
        shape(c, 'M0 0L14 -53L130 -176L165 -143L45 -18Z', gold);
        shape(c, 'M0 0L7 -25L23 -10Z', ink);
        shape(c, 'M130 -176L158 -203L192 -172L165 -143Z', orange);
      });
      break;
    case 'nightowl':
      circle(c, 312, 133, 76, gold); circle(c, 344, 106, 74, ink);
      shape(c, 'M784 439h92v98h-92zM875 457Q934 443 914 489Q902 513 875 496', orange);
      at(c, 821, 419 - 8 * wave, 1, 0, () => shape(c, 'M0 0Q15 -18 0 -31T0 -63M25 0Q40 -18 25 -31', null, white, 7));
      break;
    case 'cheerleader':
      for (let i = 0; i < 4; i++) {
        const p = (t * .7 + i / 4) % 1;
        at(c, 146 + i * 78, 264 - p * 249, Math.sin(p * Math.PI), wave * .16,
          () => shape(c, 'M0 43C-103 -26 -28 -77 0 -33C31 -77 99 -25 0 43Z', orange));
      }
      badge(c, '干得漂亮！', 443, .7);
      break;
    case 'deepdiver':
      for (let i = 0; i < 3; i++) {
        const x = i === 1 ? 218 : 88, y = 22 + i * 78 + wave * (i + 2);
        box(c, x, y, 214, 67, 33, i === 1 ? mint : white);
        for (let j=0;j<3;j++) circle(c, x+71+j*35, y+34, 8+3*Math.sin(t*tau-j), ink);
      }
      break;
    case 'multitasker':
      ['</>', '>_', '{}'].forEach((s, i) => laptop(c, 285 + i * 244, 465 + 27 * Math.sin(t * tau + i * 2), .9, .06 * (i - 1), s));
      break;
    case 'reader':
      shape(c, 'M484 409Q597 386 698 444Q794 392 912 408L899 549Q786 530 698 566Q597 526 494 551Z', white);
      shape(c, 'M698 446V560M520 456L640 469M519 495L611 503M745 468L873 448M753 492L855 482', null, ink, 6);
      glass(c, 672 + wave * 92, 457, .91);
      break;
    case 'resting': text(c, 'Z z z', 340, 160 + wave * 20, 106, 270); break;
    default:
      at(c, 479, 320, .97 + wave * .07, -.16, () => {
        circle(c, 0, 0, 76, mint, 10); shape(c, 'M-37 0L-9 28L40 -32', null, ink, 16);
      });
  }
}

function illustrate(c, sheet, id, t) {
  const beat = Math.sin(t * tau), night = id === 'nightowl';
  function tile(n, x=0, y=0) {
    c.drawImage(sheet, (n%3)*1080, Math.floor(n/3)*700, 1080, 700, x, y, 1080, 700);
  }
  function robot() {
    tile(3, 0, 5 * beat);
    if (t % 1.8 > .105 && id !== 'resting') tile(4, 0, 5 * beat);
    else shape(c, 'M184 378l24 -3M243 371l25 -3', null, white, 7);
    tile(5); tile(6, 0, 7 * Math.sin(t * tau * 4));
  }
  if (id === 'delegator') {
    tile(0); tile(1, 0, beat * 6); tile(2); robot(); tile(7, 3 * beat, 10 * beat);
    return;
  }
  box(c, 60, 80, 960, 526, 250, night ? ink : '#ffdb87', 0);
  box(c, 78, 608, 923, 46, 23, '#a8cda8', 0);
  spark(c, 99, 252, 1 + beat * .14, white); spark(c, 979, 166, 1 - beat * .19, gold);
  if (id === 'usage') {
    for (let i=0;i<3;i++) laptop(c, 567 + i*131, 258+i*101+beat*14, 1.48, (i-1)*.13, ['{}','>_','</>'][i]);
    at(c, -18, -196, 1.31, 0, robot);
    return;
  }
  const y = beat * 5;
  tile(8, 0, y);
  at(c, 0, y, 1, 0, () => {
    for (const x of [617,786]) {
      if (id==='resting' || t%2.3<.12) box(c, x-22, 238, 44, 9, 4, ink, 0);
      else box(c, x-12, 208, 24, 58, 12, ink, 0);
    }
  });
  robot();
  if (id === 'opening') tile(7, 0, beat*9);
  else accessories(c, id, t);
}

function quote(c, wish, color) {
  const chars = Array.from('「' + wish + '」');
  const n = Math.ceil(chars.length / 16), len = Math.ceil(chars.length / n);
  for (let i=0;i<n;i++) text(c, chars.slice(i*len,(i+1)*len).join(''), 540, 1460 + (i-(n-1)/2)*69, 54, 910, color, 700);
}

export function drawFrame(c, story, sheet, t) {
  const { ink, paper, green, mint, orange, gold, panel, highlight } = getTheme(story.theme).frame;
  const i = t < 3 ? 0 : t < 6 ? 1 : t < 9 ? 2 : t < 11 ? 3 : 4;
  const u = t - [0,3,6,9,11][i];
  c.save(); c.scale(c.canvas.width/1080, c.canvas.height/1920);
  c.lineCap = 'round'; c.lineJoin = 'round'; c.textAlign = 'center';
  c.fillStyle = i === 3 ? ink : paper; c.fillRect(0, 0, 1080, 1920);
  const base = i === 3 ? panel : ink;
  if (i !== 3) {
    motif(c, story.theme, 121, 781, .62, t);
    motif(c, story.theme, 961, 781, .62, t + 1);
  }
  if (story.brand) {
    text(c, `✳ ${story.brand}`, 211, 160, 56, 295, base, 800);
    text(c, story.period, 540, 1710, 42, 840, base, 650);
  } else {
    c.textAlign = 'left';
    text(c, story.period, 90, 160, 39, 490, base, 650);
    // 个人分享用五个圆点标记当前分镜。
    for (let step = 0; step < 5; step++) {
      c.globalAlpha = step === i ? 1 : .25;
      c.beginPath();
      c.arc(540 + (step - 2) * 48, 1710, step === i ? 11 : 8, 0, tau);
      c.fill();
    }
    c.globalAlpha = 1;
  }
  c.textAlign = 'right';
  text(c, story.demo ? '演示数据' : story.title, 990, 160, 39, 395, base, 700);
  c.textAlign = 'center';
  if (i === 3) {
    text(c,story.annual ? '所以，这一年的我是……' : '所以，这周的我是……',540,415,77,912,panel);
    for (let k = 0; k < 3; k++) {
      at(c, 540+(k-1)*173, 955 + (k===1 ? 0 : 58), pop((u-k*.12)/.55), (k-1)*.27 + Math.sin(t*5)*.055, () => {
        box(c,-206,-300,412,600,40,[mint,gold,white][k]);
        text(c,'?',0,0,310,301,story.theme === 'night' ? panel : green);
      });
    }
    spark(c,166,609,1.15,gold); spark(c,891,1379,1.34,mint);
  } else {
    const final = i === 4;
    const [heading,value,unit,caption] = final ? [story.annual ? '这一年的我是' : '这周的我是',story.persona] : story.scenes[i];
    text(c, heading,540,338,76,923,ink);
    // 第一帧也可能被平台用作封面。用滚动入场代替从零计数，暂停时始终显示真实值。
    const scale = final ? pop(u/.4) : .91+.09*pop(u/.38);
    at(c, 540, 566, scale, final ? -.045 : 0, () => {
      if (final) shape(c, 'M-438 55L448 34L424 111L-424 129Z', highlight, null);
      text(c, value,0,final ? 0 : -48*(1-ease(u/.4)),final ? 180 : 215,final ? 888 : 908,final ? ink : green);
      if (!final) box(c,-237,120,Math.max(1,474*ease((u-.38)/.43)),13,6,orange,0);
    });
    if (!final) text(c,unit,540,786,67,935,ink,800);
    const id = final ? story.id : ['opening','usage','steady'][i];
    at(c, 540, final ? 1040 : 1129, (final ? .944 : .796)*(.92+.08*ease(u/.45)), 0, () => {
      c.translate(-540,-350); illustrate(c, sheet, id, t);
    });
    if (final) quote(c,story.wish,ink);
    else badge(c,caption,1510,pop((u+.04)/.41),-.025,ink,panel);
    if (story.annual) text(c,'仅含本机保留的记录',540,1610,31,650,ink,600);
  }
  for (const cut of [3,6,9,11]) {
    if (Math.abs(t-cut) < .23) {
      const x = 540 + (t-cut)*4350;
      shape(c,`M${x-440} 0h614l265 1920h-614Z`,mint,null);
      shape(c,`M${x-202} 0h376l265 1920h-376Z`,gold,null);
    }
  }
  c.restore();
}
