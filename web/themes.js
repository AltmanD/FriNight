// 海报和动画各自保留适合字号与插画的对比度，GIF 从动画色板派生。
export const themes = [
  {
    id: 'paper', name: '暖纸',
    card: { paper:'#fefdf8', ink:'#263a35', muted:'#576c62', green:'#2d8267', peach:'#d98560', line:'#dee8dd' },
    frame: { paper:'#fff6de', ink:'#10392f', green:'#087b53', mint:'#a5e9bb', orange:'#ff683d', gold:'#ffbb58', panel:'#fff9e7', highlight:'#ffbb58' },
  },
  {
    id: 'night', name: '星夜',
    card: { paper:'#151c40', ink:'#f5f4ff', muted:'#bec9ef', green:'#93ebe8', peach:'#ffcf77', line:'#414c77' },
    frame: { paper:'#151c40', ink:'#f5f4ff', green:'#93ebe8', mint:'#93ebe8', orange:'#ffcf77', gold:'#b2a4fc', panel:'#202951', highlight:'#504197' },
  },
  {
    id: 'sunset', name: '落日',
    card: { paper:'#ffebda', ink:'#502541', muted:'#815044', green:'#ae3625', peach:'#ed804c', line:'#f1c2aa' },
    frame: { paper:'#ffebda', ink:'#502541', green:'#ae3625', mint:'#ffac8b', orange:'#eb613b', gold:'#ffbb58', panel:'#fff4df', highlight:'#ffa077' },
  },
];
export const getTheme = id => themes.find(t => t.id === id) || themes[0];
export const isAnnual = data => /^\d{4} 年/.test(data.period);

// 星轨与日落用同一套矢量图元，在静态图上作题花，在动画中随时间移动。
export function motif(c, id, x, y, scale, t = 0) {
  if (id === 'paper') return;
  const { frame: p } = getTheme(id);
  c.save(); c.translate(x, y); c.scale(scale, scale);
  function disk(cx, cy, radius, fill) {
    c.fillStyle = fill; c.beginPath(); c.arc(cx, cy, radius, 0, Math.PI * 2); c.fill();
  }
  if (id === 'night') {
    disk(0, 0, 70, p.orange); disk(28, -21, 62, p.paper);
    for (const [i, [sx, sy]] of [[-104,-52],[70,53],[62,-79],[-75,81],[4,-9]].entries()) {
      const r = 12 + 4 * Math.sin(3 * t + i * 4);
      c.fillStyle = i % 2 ? p.gold : p.mint;
      c.beginPath(); c.moveTo(sx, sy-r); c.quadraticCurveTo(sx, sy, sx+r, sy);
      c.quadraticCurveTo(sx, sy, sx, sy+r); c.quadraticCurveTo(sx, sy, sx-r, sy);
      c.quadraticCurveTo(sx, sy, sx, sy-r); c.fill();
    }
  } else {
    disk(0, -10 + 6 * Math.sin(t * 2), 76, p.orange);
    c.fillStyle = p.paper; c.fillRect(-88, 6, 176, 90);
    for (let i = 0; i < 4; i++) {
      c.fillStyle = i % 2 ? p.mint : p.orange;
      const w = 194 - 40 * i;
      c.beginPath(); c.roundRect(-w / 2 + 10 * Math.sin(t * 2 + i * 3), 13 + i * 19, w, 10, 5); c.fill();
    }
  }
  c.restore();
}
