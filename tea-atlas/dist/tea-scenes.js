// 茶类章节的循环动效小景：每卷一到两组水彩风 SVG。
// CSS（tea-scenes.css）负责摆动、开花、飘落、积雪、涟漪；SMIL animateMotion 负责沿路径飞行、盘旋与游动。
// 小景位于章节内容之下、不拦截点击；只在所在章节进入视口时播放，并跟随「静止画卷」/ 系统减少动态效果暂停。

/* ---------------- 工具 ---------------- */
const f = (n) => Math.round(n * 10) / 10;
const DEG = Math.PI / 180;
const polar = (angle, radius) => `${f(Math.cos(angle * DEG) * radius)},${f(Math.sin(angle * DEG) * radius)}`;
const xy = (angle, radius) => [f(Math.cos(angle * DEG) * radius), f(Math.sin(angle * DEG) * radius)];

// 固定种子的伪随机数，保证每次渲染的花朵、雪片位置一致。
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 三次贝塞尔链：start = [x, y]，segs = [[c1x, c1y, c2x, c2y, x, y], ...]；u ∈ [0, segs.length]。
const chainD = ([x, y], segs) => `M${x},${y}` + segs.map((s) => `C${s.join(',')}`).join('');
function chainAt(start, segs, u) {
  const i = Math.min(segs.length - 1, Math.max(0, Math.floor(u)));
  const t = Math.min(1, u - i);
  const p0 = i === 0 ? start : segs[i - 1].slice(4);
  const [a, b, c, d, e, g] = segs[i];
  const m = 1 - t;
  return {
    x: m * m * m * p0[0] + 3 * m * m * t * a + 3 * m * t * t * c + t * t * t * e,
    y: m * m * m * p0[1] + 3 * m * m * t * b + 3 * m * t * t * d + t * t * t * g,
    angle: Math.atan2(
      3 * m * m * (b - p0[1]) + 6 * m * t * (d - b) + 3 * t * t * (g - d),
      3 * m * m * (a - p0[0]) + 6 * m * t * (c - a) + 3 * t * t * (e - c),
    ) / DEG,
  };
}

// 绕 (x, y) 播放的动画组：外层平移到支点，中层承载 CSS 动画（原点 0 0），内层平移回原坐标。
const vars = (o) => Object.entries(o).map(([k, v]) => `--${k}:${v}`).join(';');
const pivot = (x, y, cls, style, body) =>
  `<g transform="translate(${f(x)},${f(y)})"><g class="${cls}" style="${style}"><g transform="translate(${f(-x)},${f(-y)})">${body}</g></g></g>`;
const sway = (x, y, amp, dur, delay, body) => pivot(x, y, 'ts-sway', vars({ amp: `${amp}deg`, dur: `${dur}s`, delay: `${delay}s` }), body);

// 飘落物：外层定位，ts-fall 负责位移与淡入淡出，ts-flutter 负责左右摇摆与翻转。
function fall({ x, y, dx, dy, dur, delay, sw = 10, spin = 30, fdur = 2.6, late = false }, body) {
  return `<g transform="translate(${f(x)},${f(y)})"><g class="${late ? 'ts-fall ts-fall-late' : 'ts-fall'}" style="${vars({ dx: `${f(dx)}px`, dy: `${f(dy)}px`, dur: `${f(dur)}s`, delay: `${f(delay)}s` })}"><g class="ts-flutter" style="${vars({ sw: `${f(sw)}px`, spin: `${f(spin)}deg`, fdur: `${f(fdur)}s`, delay: `${f(delay)}s` })}">${body}</g></g></g>`;
}

// 沿路径运动（SMIL），可选淡入淡出。
function motion({ path, dur, begin = 0, land = '', keyPoints = '0;1', keyTimes = '0;1', splines = '.4 0 .6 1', fade = '0;1;1;0', fadeTimes = '0;.1;.88;1' }, body) {
  const timing = `dur="${dur}s" begin="${begin}s" repeatCount="indefinite"`;
  return `<g opacity="0"><animate attributeName="opacity" values="${fade}" keyTimes="${fadeTimes}" ${timing}/>`
    + `<animateMotion path="${path}" ${timing} rotate="auto" calcMode="spline" keyPoints="${keyPoints}" keyTimes="${keyTimes}" keySplines="${splines}"${land ? ` data-land="${land}"` : ''}/>`
    + `${body}</g>`;
}

const svg = (viewBox, defs, body) =>
  `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg" focusable="false"><defs>${defs}</defs>${body}</svg>`;

/* ---------------- 共用图形 ---------------- */
// 燕子（俯视，朝 +x），翅膀上下扇动。
const swallow = (k) => `<g transform="scale(${k})">
  <path class="ts-flap" d="M5,-1.5 C1,-13 -8,-24 -22,-32 C-13,-21 -8,-11 -5,-1.5Z M5,1.5 C1,13 -8,24 -22,32 C-13,21 -8,11 -5,1.5Z" fill="url(#gs-wing)"/>
  <path d="M17,0 C14,-4.4 4,-5 -6,-3 L-29,-10.5 L-17,0 L-29,10.5 L-6,3 C4,5 14,4.4 17,0Z" fill="#2a3846"/>
  <circle cx="12.5" cy="0" r="3.6" fill="#1e2833"/><circle cx="15.4" cy="0" r="1.5" fill="#a3473a" opacity=".85"/>
</g>`;

// 荷叶：椭圆叶面 + 前缘缺口 + 放射叶脉 + 内圈晕染。
function lotusLeaf(cx, cy, rx, ry, grad, notch = 60) {
  const pt = (a) => `${f(cx + rx * Math.cos(a * DEG))},${f(cy + ry * Math.sin(a * DEG))}`;
  const veins = Array.from({ length: 14 }, (_, i) => i * 26 + notch + 18).filter((a) => a < notch + 350)
    .map((a) => `M${cx},${cy}L${pt(a)}`).join('');
  return `<g opacity=".92"><path d="M${cx},${cy} L${pt(notch - 6)} A${rx},${ry} 0 1,0 ${pt(notch + 6)} Z" fill="url(#${grad})" stroke="#6f9466" stroke-opacity=".45" stroke-width=".8"/>
  <ellipse cx="${cx}" cy="${cy}" rx="${f(rx * .62)}" ry="${f(ry * .62)}" fill="none" stroke="#f1f7e6" stroke-opacity=".28" stroke-width="${f(ry * .25)}"/>
  <path d="${veins}" stroke="#f1f7e6" stroke-opacity=".45" stroke-width=".8" fill="none"/>
  <ellipse cx="${cx}" cy="${cy}" rx="${f(rx * .1)}" ry="${f(ry * .1)}" fill="#e3eecf" opacity=".85"/></g>`;
}

// 银杏叶：顶点在原点、扇面朝下，中部带缺刻。
function ginkgoD(r) {
  const edge = [[152, 1], [136, 1.03], [120, 1.04], [104, 1], [90, 0.78], [76, 1], [60, 1.04], [44, 1.03], [28, 1]];
  let d = `M0,0 Q${polar(124, r * .42)} ${polar(152, r)}`;
  for (let i = 1; i < edge.length; i++) {
    const [a0] = edge[i - 1];
    const [a, k] = edge[i];
    const nearNotch = a === 90 || a0 === 90;
    d += ` Q${polar((a0 + a) / 2, r * (nearNotch ? 0.93 : 1.1))} ${polar(a, r * k)}`;
  }
  return `${d} Q${polar(56, r * .42)} 0,0Z`;
}
const ginkgoVeins = (r) => Array.from({ length: 15 }, (_, i) => 144 - i * 8).filter((a) => Math.abs(a - 90) > 4)
  .map((a) => `M0,0L${polar(a, r * .9)}`).join('');
const ginkgo = (r, grad) => `<path d="${ginkgoD(r)}" fill="url(#${grad})" stroke="#c4891f" stroke-opacity=".55" stroke-width="${r > 60 ? 1 : .6}"/>`
  + `<path d="${ginkgoVeins(r)}" fill="none" stroke="#a8741a" stroke-opacity=".3" stroke-width="${r > 60 ? .8 : .5}"/>`;

// 雪片：晶形与柔边雪团两种。
function crystal(r) {
  const arms = [0, 60, 120].map((a) => `M${polar(a, -r)}L${polar(a, r)}`).join('');
  const twigs = [0, 60, 120, 180, 240, 300].map((a) => {
    const base = polar(a, r * .55);
    return `M${base}L${polar(a + 32, r * .82)}M${base}L${polar(a - 32, r * .82)}`;
  }).join('');
  return `<path d="${arms}${twigs}" stroke="#9db3ca" stroke-width="1.1" stroke-linecap="round" fill="none"/><circle r="${f(r * .2)}" fill="#fff"/>`;
}
// 柔边雪团：白心、淡蓝灰边缘渐隐，在米色纸面上看得清，又不会像气泡。
const snowGradient = (id) => `<radialGradient id="${id}"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#f7fafd"/><stop offset=".78" stop-color="#c3d1e0" stop-opacity=".85"/><stop offset="1" stop-color="#b3c3d5" stop-opacity="0"/></radialGradient>`;
const snowDot = (r, grad) => `<circle r="${f(r)}" fill="url(#${grad})"/>`;

function snowfall(rand, { count, x0, x1, y0, y1, dx0, dx1, dy0, dy1, dur0, dur1, crystals = .3, r0 = 2, r1 = 4.5, grad }) {
  return Array.from({ length: count }, () => {
    const isCrystal = rand() < crystals;
    const dur = dur0 + rand() * (dur1 - dur0);
    return fall({
      x: x0 + rand() * (x1 - x0), y: y0 + rand() * (y1 - y0),
      dx: dx0 + rand() * (dx1 - dx0), dy: dy0 + rand() * (dy1 - dy0),
      dur, delay: -rand() * dur, sw: 8 + rand() * 10, spin: isCrystal ? 60 + rand() * 90 : 0, fdur: 2.4 + rand() * 1.8,
    }, isCrystal ? crystal(5 + rand() * 4) : snowDot((r0 + rand() * (r1 - r0)) * 1.6, grad));
  }).join('');
}

// 开花：每片花瓣绕花心固定角度排列，ts-bloom 让它从花苞（--s0 / --r0 / --o0）开到全开再合拢。
const petals = (count, offset, d, fill, style, extra = '') => Array.from({ length: count }, (_, i) => {
  const a = offset + (360 / count) * i;
  return `<g transform="rotate(${f(a)})"><g class="ts-bloom" style="${typeof style === 'function' ? style(a, i) : style}"><path d="${d}" fill="${fill}" ${extra}/></g></g>`;
}).join('');

/* ---------------- 绿茶：燕子飞回、迎春花摆动（左上） ---------------- */
// 花枝沿顶边与左侧留白垂下，燕子在标题右上方盘旋，避免压住章节标题。
function greenScene() {
  const rand = seeded(11);
  const defs = `
    <linearGradient id="gs-wing" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#46607a"/><stop offset="1" stop-color="#202d3a"/></linearGradient>
    <linearGradient id="gs-petal" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#eba52a"/><stop offset="1" stop-color="#fde98d"/></linearGradient>`;
  const flower = (x, y, k, rot) => `<g transform="translate(${f(x)},${f(y)}) rotate(${f(rot)}) scale(${f(k)})">`
    + [0, 60, 120, 180, 240, 300].map((a) => `<ellipse cx="0" cy="-5.8" rx="3.4" ry="6" transform="rotate(${a})" fill="url(#gs-petal)" stroke="#d99a26" stroke-width=".4" stroke-opacity=".6"/>`).join('')
    + '<circle r="2.1" fill="#e2951f"/></g>';
  const bud = (x, y, angle) => `<g transform="translate(${f(x)},${f(y)}) rotate(${f(angle + 90)})"><ellipse rx="2.7" ry="4.6" fill="#f5cf52" stroke="#c98a2a" stroke-width=".4"/><path d="M-2,3.4 Q0,6.5 2,3.4" fill="#9b5a2c"/></g>`;
  const stems = [
    { s: [-14, 2], segs: [[90, -4, 200, 4, 262, 26], [302, 42, 324, 64, 330, 92]], amp: 2.4, dur: 7.2, delay: -3.1 },
    { s: [-14, 8], segs: [[60, 2, 130, 12, 190, 26], [230, 36, 262, 42, 290, 40]], amp: 2.8, dur: 6.4, delay: 0 },
    { s: [-14, 18], segs: [[40, 14, 84, 32, 98, 66], [106, 92, 104, 118, 98, 142]], amp: 3.6, dur: 5.1, delay: -2.4 },
    { s: [-14, 28], segs: [[30, 34, 60, 72, 70, 132], [78, 190, 70, 250, 60, 304]], amp: 4, dur: 5.6, delay: -1.8 },
  ];
  const branches = stems.map(({ s, segs, amp, dur, delay }) => {
    let deco = '';
    for (let u = 0.28, side = 1; u <= segs.length; u += 0.13 + rand() * 0.06, side *= -1) {
      const p = chainAt(s, segs, u);
      const nx = -Math.sin(p.angle * DEG) * 5 * side;
      const ny = Math.cos(p.angle * DEG) * 5 * side;
      if (u < 0.6 && rand() < 0.5) {
        deco += `<ellipse cx="${f(p.x + nx * 1.6)}" cy="${f(p.y + ny * 1.6)}" rx="2.4" ry="7" transform="rotate(${f(p.angle + 50 * side)} ${f(p.x + nx * 1.6)} ${f(p.y + ny * 1.6)})" fill="#86ae58" opacity=".85"/>`;
      } else if (rand() < 0.74) deco += flower(p.x + nx, p.y + ny, 0.95 + rand() * 0.45, rand() * 60);
      else deco += bud(p.x + nx, p.y + ny, p.angle + 40 * side);
    }
    const tip = chainAt(s, segs, segs.length);
    deco += flower(tip.x, tip.y + 4, 1.15, 20);
    const d = chainD(s, segs);
    return sway(s[0], s[1], amp, dur, delay,
      `<path d="${d}" fill="none" stroke="#6e9a4a" stroke-width="2.3" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#b4d488" stroke-width=".8" stroke-opacity=".6" transform="translate(-.6,-.6)"/>${deco}`);
  }).join('');
  const swallows = [
    { path: 'M560,96 C480,76 430,150 392,164 C346,182 304,152 314,116 C326,78 392,90 384,134 C376,178 312,196 268,160 C236,134 222,74 160,52 C100,30 30,30 -70,24', dur: 10, begin: -2, k: 1.35 },
    { path: 'M560,190 C480,160 450,110 390,104 C330,98 300,150 250,140 C200,130 196,70 120,58 C60,48 0,60 -70,52', dur: 12.5, begin: -7, k: 1.08 },
    { path: 'M540,30 C470,44 410,20 350,46 C290,72 240,38 180,26 C120,14 40,24 -60,14', dur: 15, begin: -11, k: .78 },
  ].map((o) => motion(o, swallow(o.k))).join('');
  return svg('0 0 500 340', defs, branches + swallows);
}

/* ---------------- 红茶：大银杏叶摆动、小叶飘落（右上） ---------------- */
function redScene() {
  const rand = seeded(23);
  const defs = `
    <radialGradient id="rs-big" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="120"><stop offset="0" stop-color="#fbe58a"/><stop offset=".55" stop-color="#f1c33e"/><stop offset="1" stop-color="#d9951f"/></radialGradient>
    <radialGradient id="rs-gold" cx=".5" cy="0" r="1"><stop offset="0" stop-color="#fae07c"/><stop offset=".6" stop-color="#efbd3a"/><stop offset="1" stop-color="#d48e1e"/></radialGradient>
    <radialGradient id="rs-amber" cx=".5" cy="0" r="1"><stop offset="0" stop-color="#f8d36a"/><stop offset=".6" stop-color="#e7a23a"/><stop offset="1" stop-color="#c8742a"/></radialGradient>`;
  const leafOn = (x, y, len, r, rot, grad, amp, dur, delay) => sway(x, y, amp, dur, delay,
    `<path d="M${x},${y} C${x - 2},${y + len * .45} ${x - 4},${y + len * .75} ${x - 6},${y + len}" stroke="#b9862a" stroke-width="${r > 60 ? 2.4 : 1.5}" fill="none" stroke-linecap="round"/>`
    + `<g transform="translate(${x - 6},${y + len}) rotate(${rot})">${ginkgo(r, grad)}</g>`);
  const twig = '<path d="M430,-10 C384,10 344,30 300,40" stroke="#6e4a2e" stroke-width="4.4" stroke-linecap="round" fill="none"/>'
    + '<path d="M372,18 C366,8 362,2 356,-4" stroke="#6e4a2e" stroke-width="2.2" stroke-linecap="round" fill="none"/>';
  const tree = sway(430, -10, 1.6, 6.2, -1, twig
    + leafOn(378, 12, 30, 42, -26, 'rs-amber', 6, 3.3, -.6)
    + leafOn(350, 24, 34, 64, -12, 'rs-gold', 5, 3.8, -1.2)
    + leafOn(300, 40, 50, 122, 8, 'rs-big', 7, 4.4, 0));
  const falling = Array.from({ length: 7 }, (_, i) => {
    const dur = 10 + rand() * 4;
    const r = 22 + rand() * 12;
    return fall({
      x: 220 + rand() * 120, y: 160 + rand() * 50, dx: -(80 + rand() * 150), dy: 250 + rand() * 70,
      dur, delay: -(i * dur) / 7, sw: 14 + rand() * 12, spin: 30 + rand() * 25, fdur: 2.2 + rand() * 1.2,
    }, `<g transform="rotate(${f(rand() * 360)})">${ginkgo(r, i % 2 ? 'rs-amber' : 'rs-gold')}</g>`);
  }).join('');
  return svg('0 0 400 500', defs, tree + falling);
}

/* ---------------- 普洱：右上雪花飘落；左下蜻蜓盘旋后落在荷叶上 ---------------- */
function puerSnowScene() {
  return svg('0 0 460 440', snowGradient('ps-snow'), snowfall(seeded(37), {
    count: 34, x0: 30, x1: 470, y0: -30, y1: 70, dx0: -110, dx1: -45, dy0: 360, dy1: 430, dur0: 9, dur1: 16, grad: 'ps-snow',
  }));
}

function puerDragonflyScene() {
  const defs = `
    <radialGradient id="pd-water"><stop offset="0" stop-color="#dcece6" stop-opacity=".8"/><stop offset=".7" stop-color="#dcece6" stop-opacity=".4"/><stop offset="1" stop-color="#dcece6" stop-opacity="0"/></radialGradient>
    <radialGradient id="pd-leaf"><stop offset="0" stop-color="#c3d9a8"/><stop offset=".6" stop-color="#97bb82"/><stop offset="1" stop-color="#74a06c"/></radialGradient>
    <radialGradient id="pd-leaf2"><stop offset="0" stop-color="#cfe0bb"/><stop offset="1" stop-color="#9fc08f"/></radialGradient>
    <linearGradient id="pd-bud" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#f8e0e3"/><stop offset="1" stop-color="#e08a9b"/></linearGradient>
    <linearGradient id="pd-body" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#2f8a8e"/><stop offset="1" stop-color="#1c4b68"/></linearGradient>`;
  // 盘旋两圈后贴着叶面落下（终点切线水平），停留片刻再起飞离开。
  const land = 'M480,60 C400,40 340,110 290,140 C230,176 160,150 176,112 C192,74 268,96 246,150 C228,196 160,214 128,248 C116,262 126,272 150,272';
  const path = `${land} C190,272 236,236 270,180 C300,130 360,60 480,10`;
  const dur = 14;
  const timing = `dur="${dur}s" begin="0s" repeatCount="indefinite"`;
  const wingPair = '<path d="M3,-2 C9,-9 8,-26 -1,-31 C-6,-27 -3,-10 1,-2Z M3,2 C9,9 8,26 -1,31 C-6,27 -3,10 1,2Z"/>'
    + '<path d="M-1,-2 C2,-9 -2,-25 -11,-28 C-15,-22 -8,-9 -3,-2Z M-1,2 C2,9 -2,25 -11,28 C-15,22 -8,9 -3,2Z"/>';
  const wingStyle = 'fill="#e6f2f4" fill-opacity=".6" stroke="#6b93a3" stroke-width=".6" stroke-opacity=".8"';
  const dragonfly = `<g transform="scale(1.3)">
    <g ${wingStyle}><animate attributeName="opacity" values="1;0;1" keyTimes="0;.5;.78" calcMode="discrete" ${timing}/><g class="ts-buzz">${wingPair}</g></g>
    <g ${wingStyle} opacity="0"><animate attributeName="opacity" values="0;1;0" keyTimes="0;.5;.78" calcMode="discrete" ${timing}/><g transform="rotate(-6)">${wingPair}</g></g>
    <path d="M0,-1.7 L-34,-1 Q-37.5,0 -34,1 L0,1.7Z" fill="url(#pd-body)"/>
    <path d="M-7,-1.6v3.2M-12,-1.5v3M-17,-1.4v2.8M-22,-1.3v2.6M-27,-1.2v2.4" stroke="#0f3242" stroke-opacity=".45" stroke-width=".6"/>
    <ellipse cx="4" cy="0" rx="6.2" ry="4.2" fill="#3e7a63"/><circle cx="11" cy="0" r="3.4" fill="#2a5c66"/>
    <circle cx="12.2" cy="-2.3" r="2.3" fill="#7cc2bf" stroke="#2a5c66" stroke-width=".5"/><circle cx="12.2" cy="2.3" r="2.3" fill="#7cc2bf" stroke="#2a5c66" stroke-width=".5"/>
  </g>`;
  const fly = motion({
    path, dur, land, keyPoints: '0;.72;.72;1', keyTimes: '0;.5;.78;1', splines: '.35 0 .55 1;0 0 1 1;.45 0 .7 1',
    fade: '0;1;1;1;0', fadeTimes: '0;.06;.5;.94;1',
  }, dragonfly);
  const scene = '<ellipse cx="190" cy="296" rx="220" ry="54" fill="url(#pd-water)"/>'
    + pivot(330, 300, 'ts-bob', vars({ dur: '5.6s', delay: '-2s' }), lotusLeaf(330, 300, 74, 20, 'pd-leaf2', 110))
    + sway(262, 300, 4, 4.6, -1, '<path d="M262,300 C258,262 262,228 268,198" stroke="#7f9c62" stroke-width="2.6" fill="none" stroke-linecap="round"/>'
      + '<path d="M268,200 C257,191 253,172 268,146 C283,172 279,191 268,200Z" fill="url(#pd-bud)" stroke="#d8899a" stroke-width=".6"/>')
    + pivot(165, 282, 'ts-bob', vars({ dur: '6.2s', delay: '0s' }), lotusLeaf(165, 282, 128, 40, 'pd-leaf', 60)
      + '<circle cx="118" cy="279" r="3.2" fill="#f7fcff" opacity=".9"/>');
  return svg('0 0 460 340', defs, scene + fly);
}

/* ---------------- 乌龙：月季摆动、花苞到绽放（右上） ---------------- */
// 花枝从顶边垂入，花头在导航左侧绽放。
function oolongScene() {
  const defs = `
    <linearGradient id="os-outer" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fbe0e2"/><stop offset="1" stop-color="#f29aa8"/></linearGradient>
    <linearGradient id="os-mid" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#f7b9c2"/><stop offset="1" stop-color="#e9798d"/></linearGradient>
    <linearGradient id="os-leaf" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7aa758"/><stop offset="1" stop-color="#4c7a3b"/></linearGradient>`;
  const start = [356, -12];
  // 花头落在副标题左侧（屏幕上约在副标题左缘之外），不被副标题纸签遮住。
  const segs = [[350, 40, 300, 88, 230, 114], [180, 134, 130, 146, 104, 152]];
  const head0 = chainAt(start, segs, 2);
  const leaflet = 'M0,0 C6,-6 19,-7 28,0 C19,7 6,6 0,0Z';
  const leaf = (u, side, k = 1) => {
    const p = chainAt(start, segs, u);
    const a = p.angle + 62 * side;
    return `<g transform="translate(${f(p.x)},${f(p.y)}) rotate(${f(a)}) scale(${k})"><path d="M0,0 L32,0" stroke="#5d7a3e" stroke-width="1.2"/>`
      + `<g transform="translate(32,0)"><path d="${leaflet}" fill="url(#os-leaf)"/><path d="M0,0 L26,0" stroke="#a8c98a" stroke-width=".5"/></g>`
      + `<g transform="translate(15,0) rotate(-48)"><path d="${leaflet}" fill="url(#os-leaf)" transform="scale(.82)"/></g>`
      + `<g transform="translate(15,0) rotate(48)"><path d="${leaflet}" fill="url(#os-leaf)" transform="scale(.82)"/></g></g>`;
  };
  const thorns = [0.25, 0.55, 0.85, 1.3, 1.6].map((u) => {
    const p = chainAt(start, segs, u);
    return `<path d="M-2,0 L0,-5 L2,0Z" fill="#7b5a3a" transform="translate(${f(p.x)},${f(p.y)}) rotate(${f(p.angle - 70)})"/>`;
  }).join('');
  const petal = 'M0,2 C-11,-2 -15,-18 -9,-27 C-5,-31 5,-31 9,-27 C15,-18 11,-2 0,2Z';
  const ring = (count, offset, scale, fill, s0, o0, r0, delay) => petals(count, offset, petal, fill,
    vars({ s0, o0, r0: `${r0}deg`, dur: '10s', delay: `${delay}s` }), `transform="scale(${scale})" stroke="#de8596" stroke-width="${f(.7 / scale)}" stroke-opacity=".7"`);
  const sepals = Array.from({ length: 5 }, (_, i) => `<path d="M0,0 C4,-8 3,-20 0,-30 C-3,-20 -4,-8 0,0Z" fill="#5f8a43" transform="rotate(${36 + 72 * i})"/>`).join('');
  const hx = f(head0.x - 4);
  const hy = f(head0.y + 6);
  const head = `<g transform="translate(${hx},${hy}) rotate(-8) scale(1.32,1.16)">${sepals}`
    + ring(7, 10, 1.55, 'url(#os-outer)', .25, 0, -30, 0)
    + ring(6, 40, 1.15, 'url(#os-mid)', .38, .4, -24, -.2)
    + ring(5, 0, .8, '#e0687e', .62, 1, -18, -.4)
    + `<g class="ts-bloom" style="${vars({ s0: .85, dur: '10s', delay: '-.4s' })}"><circle r="7.5" fill="#c9465e"/><path d="M0,0 C3,-3 6,0 4,4 C1,8 -6,6 -6,0 C-6,-6 2,-9 7,-6" stroke="#f3a3b1" stroke-width="1.1" fill="none"/></g></g>`;
  // 侧枝花苞，顺着枝条方向垂下。
  const b0 = chainAt(start, segs, 0.8);
  const budEnd = [f(b0.x - 8), f(b0.y + 84)];
  const bud = sway(b0.x, b0.y, 5, 3.8, -1.3,
    `<path d="M${f(b0.x)},${f(b0.y)} C${f(b0.x + 8)},${f(b0.y + 26)} ${f(budEnd[0] + 4)},${f(budEnd[1] - 34)} ${budEnd[0]},${budEnd[1]}" stroke="#5d7a3e" stroke-width="2" fill="none"/>`
    + `<g transform="translate(${budEnd[0]},${budEnd[1]}) rotate(180) scale(1.25)"><path d="M0,0 C-6,-4 -7,-15 0,-22 C7,-15 6,-4 0,0Z" fill="url(#os-mid)"/><path d="M0,0 C-5,-3 -7,-9 -5,-13 M0,0 C5,-3 7,-9 5,-13" stroke="#5f8a43" stroke-width="2" fill="none"/></g>`);
  const branch = `<path d="${chainD(start, segs)}" stroke="#5d7a3e" stroke-width="3.4" fill="none" stroke-linecap="round"/>${thorns}${leaf(0.4, -1, 1.15)}${leaf(1.0, 1, 1.1)}${leaf(1.5, -1)}`;
  return svg('0 0 400 360', defs, sway(start[0], start[1], 2.4, 6.2, 0, branch + bud + sway(hx, hy, 4, 4.6, -1, head)));
}

/* ---------------- 白茶：荷花摆动、游鱼巡回（左下） ---------------- */
// 荷花立在左侧留白，游鱼沿卡片下方的水面巡游。
function whiteScene() {
  const defs = `
    <radialGradient id="ws-water"><stop offset="0" stop-color="#e3f0eb" stop-opacity=".92"/><stop offset=".7" stop-color="#e3f0eb" stop-opacity=".55"/><stop offset="1" stop-color="#e3f0eb" stop-opacity="0"/></radialGradient>
    <radialGradient id="ws-leaf"><stop offset="0" stop-color="#cfe0bd"/><stop offset=".65" stop-color="#a5c294"/><stop offset="1" stop-color="#82a77a"/></radialGradient>
    <linearGradient id="ws-petal" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fffaf7"/><stop offset=".6" stop-color="#f9d9df"/><stop offset="1" stop-color="#eda4b3"/></linearGradient>
    <linearGradient id="ws-back" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fffaf8"/><stop offset="1" stop-color="#f4c6cf"/></linearGradient>
    <linearGradient id="ws-koi" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fbf5ea"/><stop offset=".5" stop-color="#f6b880"/><stop offset="1" stop-color="#e8682e"/></linearGradient>
    <linearGradient id="ws-koi2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f3c056"/><stop offset="1" stop-color="#d9532f"/></linearGradient>`;
  const fish = (k, grad, patch) => `<g transform="scale(${k})" opacity=".9">
    <g transform="translate(-21,0)"><g class="ts-tail"><path d="M0,0 C-8,-8 -16,-11 -21,-9 C-15,-3 -15,3 -21,9 C-16,11 -8,8 0,0Z" fill="#f09a5c" fill-opacity=".85"/></g></g>
    <path d="M6,-6 C2,-12 -4,-12 -6,-9 M6,6 C2,12 -4,12 -6,9" stroke="#f2a068" stroke-width="3" stroke-linecap="round" fill="none" opacity=".7"/>
    <path d="M23,0 C19,-7.5 7,-9.5 -6,-6.2 C-14,-4 -19,-2 -23,0 C-19,2 -14,4 -6,6.2 C7,9.5 19,7.5 23,0Z" fill="url(#${grad})"/>
    <ellipse cx="4" cy="-.5" rx="8" ry="3.6" fill="${patch}" opacity=".85"/><circle cx="17" cy="-3" r="1" fill="#2d2a26"/><circle cx="17" cy="3" r="1" fill="#2d2a26"/>
  </g>`;
  const loop = 'M70,272 A180,30 0 1,1 430,272 A180,30 0 1,1 70,272';
  const loop2 = 'M420,284 A150,22 0 1,1 120,284 A150,22 0 1,1 420,284';
  const swim = (path, dur, begin, body) => motion({ path, dur, begin, splines: '0 0 1 1', fade: '1;1', fadeTimes: '0;1' }, body);
  const ripples = [0, -2.3, -4.6].map((d) => pivot(250, 276, 'ts-ripple', vars({ dur: '7s', delay: `${d}s` }),
    '<ellipse cx="250" cy="276" rx="110" ry="22" fill="none" stroke="#a7c7c5" stroke-opacity=".6" stroke-width="1.1"/>')).join('');
  const lotusPetal = 'M0,0 C-13,-10 -13,-38 0,-52 C13,-38 13,-10 0,0Z';
  const fan = (angles, scale, fill) => angles.map((a) => `<path d="${lotusPetal}" transform="rotate(${a}) scale(${scale})" fill="${fill}" stroke="#e5a2b1" stroke-width=".6" stroke-opacity=".7"/>`).join('');
  const flower = '<path d="M64,262 C60,210 66,150 72,104" stroke="#89a66d" stroke-width="3" fill="none" stroke-linecap="round"/>'
    + `<g transform="translate(72,102) scale(1.05)">${fan([-70, 70], .82, 'url(#ws-back)')}${fan([-48, -24, 0, 24, 48], .96, 'url(#ws-back)')}`
    + '<ellipse cx="0" cy="-9" rx="10" ry="4.4" fill="#efd27a"/><path d="M-8,-10 l-2,-7 M-3,-12 l-1,-7 M3,-12 l1,-7 M8,-10 l2,-7" stroke="#e2b54a" stroke-width="1"/>'
    + `${fan([-36, -12, 12, 36], 1.05, 'url(#ws-petal)')}</g>`;
  const bud = '<path d="M30,270 C26,236 30,206 36,176" stroke="#89a66d" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
    + '<path d="M36,178 C26,168 24,148 36,128 C48,148 46,168 36,178Z" fill="url(#ws-petal)" stroke="#e5a2b1" stroke-width=".6"/>';
  return svg('0 0 480 320', defs,
    '<ellipse cx="230" cy="280" rx="250" ry="64" fill="url(#ws-water)"/>' + ripples
    + swim(loop, 18, -2, fish(1.3, 'ws-koi', '#e9663a'))
    + swim(loop, 18, -11, fish(1.1, 'ws-koi2', '#fbe7c2'))
    + swim(loop2, 24, -5, fish(.92, 'ws-koi', '#f19a52'))
    + pivot(238, 302, 'ts-bob', vars({ dur: '4.8s', delay: '-1s' }), lotusLeaf(238, 302, 36, 10, 'ws-leaf', 70))
    + pivot(372, 294, 'ts-bob', vars({ dur: '5.6s', delay: '-3s' }), lotusLeaf(372, 294, 64, 17, 'ws-leaf', 120))
    + sway(30, 272, 4, 4.4, -1.5, bud)
    + pivot(96, 268, 'ts-bob', vars({ dur: '6s', delay: '0s' }), lotusLeaf(96, 268, 92, 26, 'ws-leaf', 50))
    + sway(64, 262, 3, 5.4, 0, flower));
}

/* ---------------- 岩茶：右下大雪落满青松；左上桂花飘落 ---------------- */
// 国画松针团画法：放射短线成扇形，积雪慢慢堆在松针团顶面，满了滑落，循环。
function rockPineScene() {
  const rand = seeded(53);
  const defs = `${snowGradient('rp-snow')}
    <linearGradient id="rp-trunk" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5b4b3f"/><stop offset=".6" stop-color="#7c6656"/><stop offset="1" stop-color="#9a8473"/></linearGradient>
    <radialGradient id="rp-cap" cx=".5" cy=".2" r=".9"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#f4f8fc"/><stop offset="1" stop-color="#d5e0eb"/></radialGradient>`;
  // 迎客松造型：主干自右下升起，三层枝条向左平展，松针团落在卡片下方的留白带，避开右侧导航。
  const trunk = '<path d="M398,382 C392,336 380,292 370,252 C362,218 356,186 356,160 C356,148 358,140 362,134 L370,136 C368,146 368,160 370,182 C374,214 386,252 396,292 C406,330 414,356 418,382Z" fill="url(#rp-trunk)"/>'
    + '<path d="M364,190 C368,202 370,214 368,228 M378,262 C382,274 384,286 382,300 M392,320 C396,332 398,344 396,356" stroke="#4a3b31" stroke-opacity=".5" stroke-width="1.6" fill="none"/>'
    + '<path d="M362,206 C320,196 260,190 190,196 C150,199 120,204 96,206 M370,262 C320,256 250,254 170,260 C120,264 80,266 48,266 M384,320 C340,318 280,318 214,322 C196,323 182,324 170,324" stroke="#6a5747" stroke-width="4.4" fill="none" stroke-linecap="round"/>';
  const bursts = [[366, 140, 26], [338, 152, 20], [120, 198, 26], [166, 190, 22], [212, 196, 24], [258, 194, 20], [302, 202, 18],
    [66, 260, 28], [114, 252, 24], [162, 258, 22], [212, 252, 20], [262, 256, 18], [190, 318, 24], [236, 312, 20], [282, 318, 18]];
  const needles = ([cx, cy, r]) => {
    let d = '';
    for (let a = 192; a <= 348; a += 9) { const [px, py] = xy(a, r); d += `M${cx},${cy}L${f(cx + px)},${f(cy + py)}`; }
    for (let a = 200; a <= 340; a += 12) { const [px, py] = xy(a, r * .7); d += `M${cx},${f(cy + 2)}L${f(cx + px)},${f(cy + 2 + py)}`; }
    return `<ellipse cx="${cx}" cy="${f(cy - r * .32)}" rx="${f(r * 1.02)}" ry="${f(r * .55)}" fill="#7c9a86" opacity=".32"/>`
      + `<path d="${d}" stroke="#43665a" stroke-width="1.35" stroke-linecap="round" opacity=".88"/>`;
  };
  const caps = bursts.map(([cx, cy, r], i) => {
    const y0 = f(cy - r * .55);
    const cap = `<path d="M${f(cx - r * 1.02)},${y0} C${f(cx - r * .7)},${f(cy - r * 1.18)} ${f(cx + r * .7)},${f(cy - r * 1.18)} ${f(cx + r * 1.02)},${y0} C${f(cx + r * .5)},${f(cy - r * .72)} ${f(cx - r * .5)},${f(cy - r * .72)} ${f(cx - r * 1.02)},${y0}Z" fill="url(#rp-cap)" stroke="#c9d6e2" stroke-width=".7"/>`;
    return pivot(cx, y0, 'ts-pile', vars({ dur: '16s', delay: `${f(-i * .45)}s` }), cap);
  }).join('');
  const ground = '<path d="M110,380 C190,346 320,338 420,346 L420,380Z" fill="#f6f9fc"/><path d="M110,380 C190,350 320,344 420,352" stroke="#d3dee8" stroke-width="1.2" fill="none"/>';
  const snow = snowfall(rand, {
    count: 38, x0: -10, x1: 430, y0: -40, y1: 40, dx0: -70, dx1: -25, dy0: 360, dy1: 410, dur0: 12, dur1: 20, crystals: .16, r0: 2.6, r1: 5.4, grad: 'rp-snow',
  });
  return svg('0 0 420 380', defs, trunk + bursts.map(needles).join('') + caps + ground + snow);
}

function rockOsmanthusScene() {
  const rand = seeded(61);
  const defs = `<linearGradient id="ro-leaf" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b98d4e"/><stop offset="1" stop-color="#e2bd7c"/></linearGradient>
    <linearGradient id="ro-leaf2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7f8a48"/><stop offset="1" stop-color="#b9b06a"/></linearGradient>`;
  const start = [60, -12];
  const segs = [[80, 30, 130, 52, 190, 62], [250, 72, 310, 64, 370, 46]];
  // 桂花：四瓣明黄小花，成簇开在叶腋。
  const floret = (x, y, k) => `<g transform="translate(${f(x)},${f(y)}) scale(${f(k)})">`
    + [45, 135, 225, 315].map((a) => { const [px, py] = xy(a, 2.6); return `<ellipse cx="${px}" cy="${py}" rx="2.5" ry="3.3" transform="rotate(${a + 90} ${px} ${py})" fill="#fbc443" stroke="#e8981f" stroke-width=".35"/>`; }).join('')
    + '<circle r="1.1" fill="#ef8a1c"/></g>';
  const clusters = [];
  let leaves = '';
  const leafAt = (p, rot, grad, k) => `<g transform="translate(${f(p.x)},${f(p.y)}) rotate(${f(rot)}) scale(${f(k)})"><path d="M0,0 C10,-7 30,-8 46,0 C30,8 10,7 0,0Z" fill="url(#${grad})"/><path d="M0,0 L42,0" stroke="#8c5f28" stroke-width=".6" stroke-opacity=".55"/></g>`;
  [0.22, 0.45, 0.7, 0.95, 1.2, 1.45, 1.7, 1.92].forEach((u, i) => {
    const p = chainAt(start, segs, u);
    const side = i % 2 ? 1 : -1;
    leaves += leafAt(p, p.angle + 55 * side, i % 3 ? 'ro-leaf' : 'ro-leaf2', 1 + rand() * .2)
      + leafAt(p, p.angle - 35 * side, 'ro-leaf', .8);
    if (i % 2 === 0 || i === 7) clusters.push({ x: p.x + 4 * side, y: p.y + 9 });
  });
  const flowers = clusters.map(({ x, y }) => Array.from({ length: 9 }, () => floret(x + (rand() - .5) * 22, y + (rand() - .5) * 14, 1.15 + rand() * .45)).join('')).join('');
  const falling = Array.from({ length: 16 }, (_, i) => {
    const c = clusters[i % clusters.length];
    const dur = 7 + rand() * 5;
    return fall({ x: c.x, y: c.y, dx: 20 + rand() * 70, dy: 170 + rand() * 90, dur, delay: -rand() * dur, sw: 6 + rand() * 6, spin: 120, fdur: 1.8 + rand() }, floret(0, 0, 1.3));
  }).join('');
  const branch = `<path d="${chainD(start, segs)}" stroke="#6b4a32" stroke-width="4.4" fill="none" stroke-linecap="round"/>`;
  return svg('0 0 380 300', defs, sway(start[0], start[1], 2.2, 6.4, 0, branch + leaves + flowers) + falling);
}

/* ---------------- 黄茶：杨柳垂帘随风飘动（左上） ---------------- */
// 每根柳条分三节，逐节滞后摆动形成鞭梢效果；标题上方的柳条较短，留出帘口。
function yellowScene() {
  const rand = seeded(71);
  const colors = ['#b9d27a', '#a3c463', '#cfe09a', '#93b65a'];
  const leaf = 'M0,0 C2.2,4 2.2,12 0,19 C-2.2,12 -2.2,4 0,0Z';
  const strand = (x, len, index) => {
    const seg = len / 3;
    const build = (level) => {
      if (level === 3) return '';
      const bend = (rand() - .5) * 12;
      let leaves = '';
      for (let y = 6, s = 1; y < seg; y += 9 + rand() * 4, s *= -1) {
        leaves += `<path d="${leaf}" transform="translate(${f(bend * Math.sin((y / seg) * Math.PI))},${f(y)}) rotate(${f(s * (18 + rand() * 18))}) scale(${f(.85 + rand() * .4)})" fill="${colors[Math.floor(rand() * colors.length)]}" opacity=".88"/>`;
      }
      const delay = -(index * .35 + level * .55);
      return `<g class="ts-sway" style="${vars({ amp: `${2.2 + level * 1.4}deg`, dur: `${f(4.6 + (index % 3) * .4)}s`, delay: `${f(delay)}s` })}">`
        + `<path d="M0,0 Q${f(bend)},${f(seg / 2)} 0,${f(seg)}" stroke="#9aa860" stroke-width=".9" fill="none"/>${leaves}`
        + `<g transform="translate(0,${f(seg)})">${build(level + 1)}</g></g>`;
    };
    return `<g transform="translate(${x},${f(6 + Math.sin(x / 60) * 4)})">${build(0)}</g>`;
  };
  const strands = [[16, 420], [44, 370], [74, 430], [104, 300], [134, 96], [166, 84], [198, 92], [232, 110], [262, 260], [296, 300], [332, 250], [370, 280], [410, 220], [448, 190]]
    .map(([x, len], i) => strand(x, len, i)).join('');
  const bough = '<path d="M-10,8 C80,2 180,18 300,10 C380,4 440,14 500,6" stroke="#857550" stroke-width="3.2" fill="none" stroke-linecap="round"/>';
  return svg('0 0 500 450', '', strands + bough);
}

/* ---------------- 黑茶：梅枝花苞到绽放、红梅花瓣飘落（右上） ---------------- */
function darkScene() {
  const rand = seeded(83);
  const defs = `<radialGradient id="dk-petal" cx=".5" cy=".85" r=".9"><stop offset="0" stop-color="#f7b3b6"/><stop offset=".55" stop-color="#e0606a"/><stop offset="1" stop-color="#c93e4b"/></radialGradient>`;
  const main = { s: [340, -12], segs: [[328, 40, 288, 80, 236, 104], [186, 128, 124, 140, 60, 172]] };
  const twigs = [
    { s: chainAt(main.s, main.segs, .55), to: [[250, 40, 228, 26, 214, 8]] },
    { s: chainAt(main.s, main.segs, 1.25), to: [[150, 160, 150, 190, 142, 222]] },
    { s: chainAt(main.s, main.segs, 1.7), to: [[90, 140, 78, 126, 70, 106]] },
  ];
  const bark = [chainD(main.s, main.segs), ...twigs.map(({ s, to }) => chainD([s.x, s.y], to))];
  const branch = `<path d="${bark[0]}" stroke="#4b3527" stroke-width="5.5" fill="none" stroke-linecap="round"/>`
    + bark.slice(1).map((d) => `<path d="${d}" stroke="#4b3527" stroke-width="2.6" fill="none" stroke-linecap="round"/>`).join('')
    + `<path d="${bark[0]}" stroke="#fff" stroke-width="2.4" fill="none" stroke-dasharray="26 16" transform="translate(0,-3)" opacity=".92"/>`;
  const spots = [0.3, 0.7, 1.0, 1.45, 1.9].map((u) => chainAt(main.s, main.segs, u))
    .concat(twigs.map(({ s, to }) => chainAt([s.x, s.y], to, 1)), twigs.map(({ s, to }) => chainAt([s.x, s.y], to, .5)));
  const petalD = 'M0,0 C-6,-3 -8.5,-11 -4.5,-14.5 C-2,-16.5 2,-16.5 4.5,-14.5 C8.5,-11 6,-3 0,0Z';
  const dur = 12;
  const blossoms = spots.map((p, i) => {
    const delay = f(i * .45 - dur);
    const k = .95 + rand() * .45;
    const style = vars({ s0: .12, o0: 0, r0: '-40deg', dur: `${dur}s`, delay: `${delay}s` });
    const tips = Array.from({ length: 9 }, (_, j) => xy(j * 40 + 10, 7.5));
    return `<g transform="translate(${f(p.x)},${f(p.y)}) rotate(${f(rand() * 70)}) scale(${f(k)})">`
      + `<circle class="ts-bud" style="${vars({ dur: `${dur}s`, delay: `${delay}s` })}" r="4.8" fill="#9e2a37"/>`
      + petals(5, 0, petalD, 'url(#dk-petal)', style, 'stroke="#b8353f" stroke-width=".5" stroke-opacity=".6"')
      + `<g class="ts-bloom" style="${style}"><path d="${tips.map(([x, y]) => `M0,0L${x},${y}`).join('')}" stroke="#f0c25a" stroke-width=".8"/>${tips.map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".9" fill="#f6d36b"/>`).join('')}</g></g>`;
  }).join('');
  const falling = Array.from({ length: 8 }, (_, i) => {
    const p = spots[i % spots.length];
    return fall({
      x: p.x, y: p.y, dx: -(40 + rand() * 90), dy: 180 + rand() * 90, dur, delay: f(i * .55 - dur), sw: 8 + rand() * 8, spin: 70 + rand() * 50, fdur: 2.2 + rand(), late: true,
    }, `<path d="${petalD}" fill="url(#dk-petal)" transform="scale(.8)"/>`);
  }).join('');
  return svg('0 0 400 360', defs, sway(340, -12, 1.8, 6.6, 0, branch + blossoms) + falling);
}

/* ---------------- 花茶：茉莉花苞到绽放（左下） ---------------- */
// 花枝贴左侧留白生长，花团落在卡片下方。
function flowerScene() {
  const rand = seeded(97);
  const defs = `
    <linearGradient id="fj-leaf" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5f8f4b"/><stop offset="1" stop-color="#9cc27a"/></linearGradient>
    <linearGradient id="fj-bud" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fffdf6"/><stop offset="1" stop-color="#f3cdd3"/></linearGradient>
    <linearGradient id="fj-petal" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#efe8c9"/><stop offset=".45" stop-color="#fffdf5"/><stop offset="1" stop-color="#ffffff"/></linearGradient>`;
  const stems = [
    // 两枝立在左侧留白（不进入第一张卡），一枝贴底向右，花团落在「茶魂长卷」纸签下方。
    { s: [30, 372], segs: [[34, 300, 40, 200, 54, 130], [62, 96, 68, 66, 72, 44]], amp: 2.6, dur: 6.2, delay: 0 },
    { s: [8, 372], segs: [[6, 320, 8, 262, 14, 222], [18, 196, 22, 172, 26, 152]], amp: 3, dur: 5.4, delay: -1.6 },
    { s: [50, 372], segs: [[70, 352, 100, 334, 122, 322], [136, 314, 146, 308, 154, 304]], amp: 2.2, dur: 6.8, delay: -3 },
  ];
  const leafD = 'M0,0 C8,-9 26,-10 40,0 C26,10 8,9 0,0Z';
  const petalD = 'M0,0 C-4.5,-4 -5.8,-14 0,-21 C5.8,-14 4.5,-4 0,0Z';
  const dur = 11;
  let order = 0;
  const jasmine = (x, y, k) => {
    const delay = f(order++ * .5 - dur);
    return `<g transform="translate(${f(x)},${f(y)}) scale(${f(k)})">`
      + petals(7, rand() * 50, petalD, 'url(#fj-petal)', (a) => vars({ s0: .5, r0: `${f(-a)}deg`, dur: `${dur}s`, delay: `${delay}s` }), 'stroke="#cbbf9c" stroke-width=".7"')
      + `<g class="ts-bloom" style="${vars({ s0: .4, o0: 0, dur: `${dur}s`, delay: `${delay}s` })}"><circle r="3" fill="#e7dc93"/><circle r="1.3" fill="#c9b85a"/></g></g>`;
  };
  const bud = (x, y, angle) => `<g transform="translate(${f(x)},${f(y)}) rotate(${f(angle)}) scale(1.25)"><ellipse cx="0" cy="-8" rx="3.3" ry="8.5" fill="url(#fj-bud)" stroke="#cbbf9c" stroke-width=".6"/><path d="M-2.4,-1 L0,2 L2.4,-1" stroke="#5f8a43" stroke-width="1.6" fill="none"/></g>`;
  const plants = stems.map(({ s, segs, amp, dur: d, delay }) => {
    let leaves = '';
    [0.5, 1.05, 1.55].forEach((u) => {
      const p = chainAt(s, segs, u);
      for (const side of [1, -1]) {
        leaves += `<g transform="translate(${f(p.x)},${f(p.y)}) rotate(${f(p.angle + 58 * side)}) scale(${f(.85 + rand() * .25)})"><path d="${leafD}" fill="url(#fj-leaf)" opacity=".92"/><path d="M2,0 L36,0" stroke="#c4e0a8" stroke-width=".7" stroke-opacity=".8"/></g>`;
      }
    });
    const tip = chainAt(s, segs, segs.length);
    const flowers = jasmine(tip.x, tip.y - 10, 2.1) + jasmine(tip.x - 30, tip.y + 22, 1.75) + jasmine(tip.x + 30, tip.y + 26, 1.65)
      + bud(tip.x - 10, tip.y + 50, -30) + bud(tip.x + 16, tip.y - 38, 18);
    return sway(s[0], s[1], amp, d, delay, `<path d="${chainD(s, segs)}" stroke="#55804a" stroke-width="2.6" fill="none" stroke-linecap="round"/>${leaves}${flowers}`);
  }).join('');
  return svg('0 0 380 360', defs, plants);
}

/* ---------------- 配置与挂载 ---------------- */
// pos：tl / tr / bl / br；w：桌面宽度；mw：手机宽度；x：距左/右边缘的偏移（避开右侧卷轴导航或已有画面）；
// blend：multiply 让颜色吃进纸纹（含白色元素的小景保持 normal）。
const SCENES = {
  'green-tea': [{ name: 'swallow', pos: 'tl', w: 'clamp(330px, 33vw, 520px)', mw: '78vw', blend: 'multiply', draw: greenScene }],
  'red-tea': [{ name: 'ginkgo', pos: 'tr', w: 'clamp(270px, 25vw, 410px)', mw: '60vw', x: 'clamp(90px, 7.5vw, 140px)', blend: 'multiply', draw: redScene }],
  'puer-tea': [
    { name: 'snow', pos: 'tr', w: 'clamp(320px, 34vw, 560px)', mw: '80vw', draw: puerSnowScene },
    { name: 'dragonfly', pos: 'bl', w: 'clamp(300px, 29vw, 470px)', mw: '72vw', draw: puerDragonflyScene },
  ],
  'oolong-tea': [{ name: 'rose', pos: 'tr', w: 'clamp(290px, 27vw, 440px)', mw: '64vw', x: 'clamp(90px, 7.5vw, 140px)', blend: 'multiply', draw: oolongScene }],
  'white-tea': [{ name: 'lotus', pos: 'bl', w: 'clamp(320px, 31vw, 500px)', mw: '80vw', draw: whiteScene }],
  'rock-tea': [
    { name: 'pine', pos: 'br', w: 'clamp(300px, 29vw, 460px)', mw: '70vw', draw: rockPineScene },
    { name: 'osmanthus', pos: 'tl', w: 'clamp(260px, 24vw, 390px)', mw: '62vw', x: 'clamp(110px, 12vw, 240px)', blend: 'multiply', draw: rockOsmanthusScene },
  ],
  'yellow-tea': [{ name: 'willow', pos: 'tl', w: 'clamp(330px, 33vw, 520px)', mw: '80vw', blend: 'multiply', draw: yellowScene }],
  'dark-tea': [{ name: 'plum', pos: 'tr', w: 'clamp(260px, 25vw, 410px)', mw: '62vw', x: 'clamp(150px, 15vw, 300px)', draw: darkScene }],
  'flower-tea': [{ name: 'jasmine', pos: 'bl', w: 'clamp(260px, 24vw, 390px)', mw: '62vw', draw: flowerScene }],
};

export const sceneNames = Object.fromEntries(Object.entries(SCENES).map(([id, list]) => [id, list.map((s) => s.name)]));

export function sceneMarkup(chapterId) {
  return (SCENES[chapterId] || []).map(({ name, pos, w, mw, x = '0px', blend = 'normal', draw }) =>
    `<div class="tea-scene tea-scene--${pos}" data-scene="${name}" aria-hidden="true" style="${vars({ w, mw, x, blend })}">${draw()}</div>`).join('');
}

// 蜻蜓「盘旋 → 落叶 → 起飞」的落点按真实路径长度换算，停留时刻严格落在荷叶上。
function calibrateLandings(root) {
  for (const anim of root.querySelectorAll('animateMotion[data-land]')) {
    const host = anim.ownerSVGElement;
    if (!host) continue;
    try {
      const probe = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      host.appendChild(probe);
      probe.setAttribute('d', anim.getAttribute('path'));
      const total = probe.getTotalLength();
      probe.setAttribute('d', anim.dataset.land);
      const part = probe.getTotalLength();
      probe.remove();
      if (total > 0 && part > 0) {
        const k = (part / total).toFixed(4);
        anim.setAttribute('keyPoints', `0;${k};${k};1`);
      }
    } catch {
      /* 测量不可用时保留预估落点 */
    }
  }
}

export function startTeaScenes(root = document) {
  const scenes = [...root.querySelectorAll('.tea-scene')];
  if (!scenes.length) return;
  calibrateLandings(root);
  const visible = new Set();
  const paused = () => document.body.classList.contains('motion-paused');
  const apply = (scene) => {
    const playing = visible.has(scene) && !paused();
    scene.classList.toggle('is-playing', playing);
    const art = scene.querySelector('svg');
    if (art && typeof art.pauseAnimations === 'function') {
      if (playing) art.unpauseAnimations();
      else art.pauseAnimations();
    }
  };
  if (typeof IntersectionObserver === 'function') {
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries || []) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
        apply(entry.target);
      }
    }, { rootMargin: '160px 0px' });
    scenes.forEach((scene) => { apply(scene); io.observe(scene); });
  } else {
    scenes.forEach((scene) => { visible.add(scene); apply(scene); });
  }
  if (typeof MutationObserver === 'function') {
    new MutationObserver(() => scenes.forEach(apply)).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }
}
