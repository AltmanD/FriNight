import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { storyboard, duration } from '../web/recap.js';
import { gifWriter } from '../web/gif.js';
import { promotionHint, shareStyle } from '../web/share.js';
import { buildShare } from '../src/report/share.js';
import { matchPersonaCopy } from '../src/report/persona-copy.js';

const demo = JSON.parse(await readFile(new URL('../web/demo-share.json', import.meta.url)));

test('动画只使用可分享的汇总数据和已检查的配文，不重新取用原句或报告详情', () => {
  const data = structuredClone(demo);
  data.wish.text = '不能回流的原句';
  data.projects = [{name:'私有仓库'}];
  data.hero.value = 999;
  const story = storyboard(data, '下一周继续。');
  assert.equal(duration, 15);
  assert.equal(story.demo, true);
  assert.equal(story.wish, '下一周继续。');
  assert.deepEqual(story.scenes.map(s => s[1]), ['293','562 万','79%']);
  assert.doesNotMatch(JSON.stringify(story), /不能回流|私有仓库|999/);
});

test('个人分享默认无署名，品牌展示仅修改署名与文件名，两种样式都保留演示标记', () => {
  for (const isDemo of [false, true]) {
    const data = Object.freeze({...demo, demo: isDemo});
    const personal = shareStyle(data);
    const branded = shareStyle(data, true);
    assert.equal(personal.title, '我的 AI 编程周报');
    assert.equal(personal.footer, isDemo ? '演示数据' : '');
    assert.equal(personal.fileStem, `weekly-report-${data.generatedDate}`);
    assert.equal(branded.title, 'FriNight');
    assert.equal(branded.footer, isDemo ? 'FriNight · 演示数据' : 'FriNight');
    assert.equal(branded.fileStem, `frinight-${data.generatedDate}`);
    const wish = '写完了，再看一遍。';
    const story = storyboard(data, wish);
    assert.doesNotMatch(JSON.stringify([personal, story]), /frinight/i);
    assert.deepEqual(storyboard(data, wish, personal.brand), story);
    assert.deepEqual(storyboard(data, wish, branded.brand), {...story, brand:'FriNight'});
    assert.deepEqual(shareStyle(data), personal);
  }
});

test('配文提醒针对明显邀请和站外地址，日常技术描述不触发', () => {
  for (const line of ['私信我领取模板', '关注我，了解更多', '点击主页链接', '扫码进群', '试试 example.com', '限时优惠']) {
    assert.match(promotionHint(line), /推广/, line);
  }
  for (const line of ['', demo.wish.text, '这周完成了二维码登录', '修复了关注列表和私信通知', '给开源仓库补了测试', '关注代码质量']) {
    assert.equal(promotionHint(line), '', line);
  }
});

test('八种指标组合均沿用后端口径，没有用量、审批或任务记录时不捏造数据', () => {
  for (let mask=0; mask<8; mask++) {
    const metrics = {
      scale:{turns:5, sessions:2, toolCalls:7}, usage:{tokens:mask & 1 ? 3000 : 0},
      collaboration:{D:mask & 2 ? 10 : 0, labels:{default:6}},
      cost:{displayable:!!(mask & 4), usd:3}, rhythm:{activeMs:3600000,activeDays:2},
    };
    const data = buildShare({metrics, meta:{range:{label:demo.period},generatedDate:demo.generatedDate},
      scenes:[{id:'you', persona:demo.persona, wish:demo.wish}]});
    const {scenes} = storyboard(data, demo.wish.text);
    assert.equal(scenes[0][1], '5');
    assert.equal(scenes[1][1], mask & 1 ? '3,000' : '7');
    assert.equal(scenes[2][1], mask & 2 ? '60%' : mask === 5 ? '7' : '1 小时');
    if (mask === 5) assert.equal(scenes[2][2], '次工具');
    assert.doesNotMatch(JSON.stringify(scenes), /undefined|NaN|null|79%|293/);
    data.topTasks = [{label:'阅读翻译',display:'50%'}];
    assert.equal(storyboard(data, demo.wish.text).scenes[2][1], mask & 2 ? '60%' : '50%');
  }
});

test('不同画像沿用报告匹配的角色、名称和配文，未知扩展角色不混用演示名称', () => {
  const metrics = {scale:{subagentRuns:0,sessions:1,turns:2},collaboration:{labels:{reject:0}},rhythm:{activeDays:1},sentiment:{praise:0},tasks:{items:[]}};
  const custom = storyboard({...demo,persona:{id:'other',name:'新搭档'}},'自定义');
  assert.equal(custom.persona,'新搭档');
  for (const id of ['delegator','reviewer','craftsman','nightowl','cheerleader','deepdiver','multitasker','reader','steady','resting']) {
    const {persona,options,index} = matchPersonaCopy(id,metrics,'2026-11-14');
    const story = storyboard({...demo,persona},options[index]);
    assert.equal(story.id,id); assert.equal(story.persona,persona.name); assert.ok(story.wish);
  }
});

test('GIF89a 全局色表、循环扩展、帧延时和块长度可逐帧读取', async () => {
  const gif = gifWriter(128,96);
  const pixels = new Uint8Array(128*96*4);
  let seed = 17;
  for (let j=0;j<pixels.length;j++) { seed = Math.imul(1664525,seed)+1013904223; pixels[j]=seed>>>24; }
  gif.frame(pixels,10); gif.frame(pixels.fill(255),10);
  const blob = gif.finish(); assert.equal(blob.type,'image/gif');
  const buf = Buffer.from(await blob.arrayBuffer());
  assert.equal(buf.toString('ascii',0,6),'GIF89a');
  assert.equal(buf.readUInt16LE(6),128); assert.equal(buf.readUInt16LE(8),96);
  let pos = 13 + 256*3;
  assert.equal(buf.toString('ascii',pos+3,pos+14),'NETSCAPE2.0');
  assert.equal(buf.readUInt16LE(pos+16),0); pos+=19;
  for (let i=0;i<2;i++) {
    assert.equal(buf[pos],33); assert.equal(buf.readUInt16LE(pos+4),10); pos+=8;
    assert.equal(buf[pos],44); pos+=10;
    assert.equal(buf[pos++],8);
    while (buf[pos]) pos += 1 + buf[pos];
    pos++;
  }
  assert.equal(pos,buf.length-1); assert.equal(buf[pos],59);
});

test('三种主题和两种署名分别适用于周报和年报，不影响分享数据或手写配文', async () => {
  const { themes } = await import('../web/themes.js');
  assert.equal(themes.length, 3);
  for (const annual of [false,true]) {
    const data = Object.freeze({...demo, ...(annual ? { period:'2025 年度回顾' } : {})});
    const names = new Set();
    for (const theme of themes) for (const branded of [false,true]) {
      const style = shareStyle(data, branded, theme.id);
      const story = storyboard(data, '这周做完了年度总结。', style.brand, theme.id);
      assert.equal(story.theme, theme.id);
      assert.equal(story.wish, '这周做完了年度总结。');
      assert.equal(story.annual, annual);
      assert.equal(Boolean(story.brand), branded);
      assert.equal(style.fileStem.startsWith('frinight-'),branded);
      if (annual) {
        assert.doesNotMatch(JSON.stringify(story.scenes), /周/);
        assert.match(style.fileStem, /2025/);
      }
      names.add(style.fileStem);
    }
    assert.equal(names.size,6);
  }
});

test('GIF 每次导出独立建立主题色表，连续导出不串色', async () => {
  const { themes } = await import('../web/themes.js');
  for (const theme of [...themes, themes[0]]) {
    const writer = gifWriter(1,1,theme.id);
    const rgb = Buffer.from(theme.frame.paper.slice(1),'hex');
    writer.frame([...rgb,255],10);
    const bytes = Buffer.from(await writer.finish().arrayBuffer());
    assert.deepEqual(bytes.subarray(13,16),rgb);
    assert.equal(bytes.toString('ascii',784,795),'NETSCAPE2.0');
  }
});
