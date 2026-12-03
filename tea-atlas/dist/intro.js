import { english, t } from './locale.js';
/*
  开场粒子 intro.js
  气流般的发光粒子从四面八方缠绕、盘旋，汇聚成「TEA」→ 点击后被打散，迅速重组为「茶叶」
  → 再次点击，粒子缓缓消散、黑幕褪去，显出首屏茶叶地图。

  - 是否播放由 index.html <head> 中的判断决定：首页无锚点（或 #atlas / #home）时给 <html> 加
    intro-on 与 intro-lock；带 ?intro=off 或其他锚点（如从详情页返回 #green-tea）时不播放。
  - 交互：点击 / 回车 / 空格推进；Esc 直接进入消散。汇聚过程中点击会加快汇聚。
  - 系统开启“减少动态效果”时，粒子在原位淡入淡出，不做盘旋和飞散。
  - 任何异常都会立即移除开场层，保证网站本身可用。
*/

const PALETTE = ['#456642', '#8e4739', '#76513b', '#82612f', '#506044', '#894c3d', '#79612f', '#654d3b', '#815342'];

const WORDS = {
  tea: {
    text: 'TEA',
    family: '"Noto Serif SC", Georgia, "Times New Roman", serif',
    weight: 700,
    track: 0.16, // 字距（字号的倍数）
    maxW: [0.6, 0.82], // [宽屏, 窄屏] 最大占屏宽比例
    maxH: 0.34,
  },
  chaye: {
    text: english ? 'CHAYE' : '茶叶',
    family: '"Noto Serif SC", "Source Han Serif SC", "Noto Serif CJK SC", "Songti SC", STSong, SimSun, serif',
    weight: 700,
    track: 0.14,
    maxW: [0.46, 0.78],
    maxH: 0.36,
  },
};

/*
  拖尾：每帧擦除上一帧的比例。值越小拖尾越长、气体感越强；但静止粒子会反复叠加变亮发白，
  所以按“仍在运动的粒子比例”在 MOVING 与 STILL 之间过渡：飞行时拖尾长，成字后几乎无残影，保住本色。
*/
const TRAIL_MOVING = { gather: 0.2, morph: 0.26, dissolve: 0.32 };
const TRAIL_STILL = 0.86;
const LABEL = {
  gather: '开场动画：茶香粒子正在汇聚。点击可加速，按 Esc 跳过',
  tea: '开场动画：TEA。点击或按回车继续，按 Esc 跳过',
  morph: '开场动画：粒子正在重组',
  chaye: '开场动画：茶叶。点击或按回车进入网站',
  dissolve: '开场动画：正在进入网站',
};

const TAU = Math.PI * 2;
const html = document.documentElement;
const root = document.getElementById('tea-intro');

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => {
  const u = clamp01(v);
  return u * u * (3 - 2 * u);
};
const easeInOutCubic = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const easeInOutSine = (u) => -(Math.cos(Math.PI * u) - 1) / 2;
/** 近似正态分布，大致落在 [-2, 2] */
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.75;

/* 平滑的伪湍流场：结果写入 FX / FY（约 -1.6 ~ 1.6），避免每帧创建数组 */
let FX = 0;
let FY = 0;
function flow(x, y, t, s) {
  FX = Math.sin(y * 0.0062 + t * 0.9 + s) + Math.sin((x + y) * 0.0031 - t * 0.6 + s * 1.7) * 0.6;
  FY = Math.cos(x * 0.0057 - t * 0.8 + s * 1.3) + Math.cos((x - y) * 0.0035 + t * 0.5 + s) * 0.6;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** 预渲染发光粒子贴图：亮芯 + 本色光晕，绘制时用 lighter 叠加产生辉光 */
function makeSprite(hex) {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const [r, gr, b] = hexToRgb(hex);
  const lift = (k) => `${Math.round(r + (255 - r) * k)},${Math.round(gr + (255 - gr) * k)},${Math.round(b + (255 - b) * k)}`;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, `rgba(${lift(0.42)},1)`);
  grad.addColorStop(0.1, `rgba(${lift(0.16)},0.95)`);
  grad.addColorStop(0.26, `rgba(${r},${gr},${b},0.66)`);
  grad.addColorStop(0.55, `rgba(${r},${gr},${b},0.18)`);
  grad.addColorStop(1, `rgba(${r},${gr},${b},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

/* ---------------------------------------------------------------- 页面锁定与收尾 */
const inerted = [];
function setPageInert(on) {
  if (on) {
    for (const el of document.body.children) {
      if (el === root || el.tagName === 'SCRIPT' || el.inert) continue;
      el.inert = true;
      inerted.push(el);
    }
  } else {
    while (inerted.length) inerted.pop().inert = false;
  }
}

const api = {
  phase: 'idle',
  count: 0,
  next() {},
  skip() {},
};
window.__teaIntro = api;

/** 首屏入场（地图墨晕、卷轴展开）由 html.scene-in 触发，见 scenery.css */
function sceneIn() {
  html.classList.add('scene-in');
}

function teardown() {
  setPageInert(false);
  sceneIn();
  html.classList.remove('intro-on', 'intro-lock');
  root?.remove();
  api.phase = 'done';
  api.next = api.skip = () => {};
  window.dispatchEvent(new CustomEvent('tea-intro:done'));
}

/* ---------------------------------------------------------------- 主流程 */
function run(canvas, ctx) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hint = root.querySelector('.tea-intro__hint');
  const hintText = hint?.querySelector('span');
  const sprites = PALETTE.map(makeSprite);

  let W = 0;
  let H = 0;
  let DPR = 1;
  let cx = 0;
  let cy = 0;
  let rmax = 0;
  let scale = 1;
  let squash = 1;

  function measure() {
    const rect = root.getBoundingClientRect();
    W = Math.max(1, rect.width || innerWidth);
    H = Math.max(1, rect.height || innerHeight);
    DPR = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    cx = W / 2;
    cy = H / 2;
    rmax = Math.hypot(W, H) / 2;
    scale = Math.min(1.4, Math.max(0.45, Math.min(W, H) / 900));
    squash = Math.min(1, Math.max(0.55, (H / W) * 1.15)); // 宽屏下盘旋轨道压成椭圆
  }
  measure();

  /* 粒子：按 9 股“气流”分组，相邻气流反向旋转，形成相互缠绕的效果 */
  const N = Math.round(Math.min(3400, Math.max(1000, (W * H) / 560)));
  const STREAMS = 9;
  const streams = Array.from({ length: STREAMS }, (_, k) => ({
    angle: (k / STREAMS) * TAU + Math.random() * 0.5,
    dir: k % 2 ? 1 : -1,
    turns: 0.75 + Math.random() * 0.4,
    delay: Math.random() * 0.8,
    dur: 3.6 + Math.random() * 0.6,
    color: k % PALETTE.length,
  }));

  const parts = [];
  for (let i = 0; i < N; i++) {
    const s = streams[i % STREAMS];
    const big = Math.random() < 0.035; // 少量大而淡的光团，增加雾气层次
    const r = 0.7 + Math.random() ** 2 * 1.5;
    parts.push({
      x: -9999,
      y: -9999,
      ax: cx,
      ay: cy,
      bx: cx,
      by: cy,
      c: Math.random() < 0.68 ? s.color : (Math.random() * PALETTE.length) | 0,
      size: r * 9 * (big ? 2.6 : 1),
      alpha: (0.65 + Math.random() * 0.35) * (big ? 0.32 : 1),
      a: 0,
      ph: Math.random() * TAU,
      ts: 1.2 + Math.random() * 2.4,
      seed: Math.random() * TAU,
      // 汇聚轨迹
      th0: s.angle + gauss() * 0.32,
      r0: 1.05 + Math.random() * 0.45, // rmax 的倍数，保证从屏幕外进入
      dir: s.dir,
      turns: s.turns * (0.9 + Math.random() * 0.2),
      delay: s.delay + Math.random() * 0.6,
      dur: s.dur * (0.9 + Math.random() * 0.2),
      lane: gauss(),
      // 打散 / 消散阶段的临时参数
      x0: 0,
      y0: 0,
      dx: 0,
      dy: 0,
      d: 0,
      f: 0,
      rot: 0,
    });
  }
  api.count = N;

  /* 环境微尘：不参与组字，只在黑幕中缓慢漂浮 */
  const motes = Array.from({ length: Math.round(N * 0.07) }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    c: (Math.random() * PALETTE.length) | 0,
    size: (0.6 + Math.random() * 1.2) * 9,
    alpha: 0.18 + Math.random() * 0.3,
    ph: Math.random() * TAU,
    ts: 0.8 + Math.random() * 1.6,
    seed: Math.random() * TAU,
  }));

  /* ------------------------------------------------ 文字采样 */
  function sample(word, n) {
    const w = Math.max(1, Math.round(W));
    const h = Math.max(1, Math.round(H));
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const g = off.getContext('2d', { willReadFrequently: true });
    const chars = [...word.text];
    const maxW = w * (w < 700 ? word.maxW[1] : word.maxW[0]);
    let size = h * word.maxH;
    const setFont = () => {
      g.font = `${word.weight} ${size}px ${word.family}`;
    };
    const textWidth = () =>
      chars.reduce((sum, ch) => sum + g.measureText(ch).width, 0) + size * word.track * (chars.length - 1);
    setFont();
    let tw = textWidth();
    if (tw > maxW) {
      size *= maxW / tw;
      setFont();
      tw = textWidth();
    }
    g.fillStyle = '#fff';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    let x = (w - tw) / 2;
    for (const ch of chars) {
      g.fillText(ch, x, h / 2);
      x += g.measureText(ch).width + size * word.track;
    }

    const data = g.getImageData(0, 0, w, h).data;
    const step = 2;
    const xs = [];
    const ys = [];
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;
    for (let y = 0; y < h; y += step) {
      for (let px = 0; px < w; px += step) {
        if (data[(y * w + px) * 4 + 3] > 140) {
          xs.push(px);
          ys.push(y);
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    const out = new Float32Array(n * 2);
    const count = xs.length;
    if (!count) {
      for (let i = 0; i < n; i++) {
        out[i * 2] = cx;
        out[i * 2 + 1] = cy;
      }
      return out;
    }
    // 按可见轮廓重新居中（基线居中对拉丁大写和汉字都不准），并略微上移
    const ox = w / 2 - (minX + maxX) / 2;
    const oy = h / 2 - (minY + maxY) / 2 - h * 0.02;
    const idx = new Uint32Array(count);
    for (let i = 0; i < count; i++) idx[i] = i;
    for (let i = 0; i < n; i++) {
      let j;
      if (i < count) {
        const k = i + ((Math.random() * (count - i)) | 0);
        j = idx[k];
        idx[k] = idx[i];
        idx[i] = j;
      } else {
        j = idx[(Math.random() * count) | 0]; // 采样点不足时复用并加抖动
      }
      out[i * 2] = xs[j] + ox + (Math.random() - 0.5) * step;
      out[i * 2 + 1] = ys[j] + oy + (Math.random() - 0.5) * step;
    }
    return out;
  }

  function layoutWords() {
    const a = sample(WORDS.tea, N);
    const b = sample(WORDS.chaye, N);
    for (let i = 0; i < N; i++) {
      const p = parts[i];
      p.ax = a[i * 2];
      p.ay = a[i * 2 + 1];
      p.bx = b[i * 2];
      p.by = b[i * 2 + 1];
    }
  }
  layoutWords();

  // 网页字体到位后重新采样；此时粒子仍在远处盘旋，目标更新不可见
  if (document.fonts?.load) {
    const want = [`700 100px "Noto Serif SC"`];
    Promise.race([
      Promise.all(want.map((f) => document.fonts.load(f, 'TEA茶叶'))),
      new Promise((r) => setTimeout(r, 2500)),
    ])
      .then(() => {
        if (api.phase === 'gather') layoutWords();
      })
      .catch(() => {});
  }

  /* ------------------------------------------------ 状态 */
  let phase = 'gather';
  let vt = 0; // 动画时间（汇聚加速时会变快）
  let t0 = 0; // 当前阶段开始时间
  let speed = 1;
  let hintShown = false;
  let revealed = false;
  let trail = TRAIL_MOVING.gather;
  let settled = 0; // 上一帧已落定的粒子比例（0~1）
  let raf = 0;
  let last = performance.now();

  function setPhase(next) {
    phase = next;
    api.phase = next;
    t0 = vt;
    speed = 1;
    hintShown = false;
    settled = 0;
    hint?.classList.remove('is-visible');
    root.setAttribute('aria-label', t(LABEL[next]));
  }
  setPhase('gather');

  function idleStep(p, tx, ty, dt) {
    flow(tx, ty, vt * 0.6, p.seed);
    const gx = tx + Math.sin(vt * p.ts * 0.7 + p.ph) * 0.7 + FX * 1.1;
    const gy = ty + Math.cos(vt * p.ts * 0.6 + p.ph) * 0.7 + FY * 1.1;
    const k = 1 - Math.exp(-dt * 7);
    p.x += (gx - p.x) * k;
    p.y += (gy - p.y) * k;
  }

  function draw(x, y, size, c, a) {
    if (a <= 0.004 || x < -size || y < -size || x > W + size || y > H + size) return;
    ctx.globalAlpha = a > 1 ? 1 : a;
    ctx.drawImage(sprites[c], x - size / 2, y - size / 2, size, size);
  }

  /* ------------------------------------------------ 阶段切换 */
  function startMorph(ox, oy) {
    setPhase('morph');
    for (const p of parts) {
      p.x0 = p.x;
      p.y0 = p.y;
      let vx = p.x - ox;
      let vy = p.y - oy;
      const dist = Math.hypot(vx, vy) || 1;
      // 以点击点为爆心，叠加从字中心向外的分量，点在空白处也能均匀散开
      vx = vx / dist + ((p.x - cx) / rmax) * 0.8;
      vy = vy / dist + ((p.y - cy) / rmax) * 0.8;
      const len = Math.hypot(vx, vy) || 1;
      const turn = gauss() * 0.5;
      const ux = vx / len;
      const uy = vy / len;
      const rx = ux * Math.cos(turn) - uy * Math.sin(turn);
      const ry = ux * Math.sin(turn) + uy * Math.cos(turn);
      const reach = Math.min(W, H) * (0.14 + Math.random() ** 1.6 * 0.42) * (1 + (120 / (dist + 120)) * 0.5);
      p.dx = rx * reach;
      p.dy = ry * reach;
      p.d = 0.3 + Math.random() * 0.28;
      p.f = 0.85 + Math.random() * 0.4;
      p.rot = (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 0.9);
    }
  }

  function startDissolve() {
    setPhase('dissolve');
    for (const p of parts) {
      p.x0 = p.x;
      p.y0 = p.y;
      p.dx = ((p.x - cx) / W) * 46 + (Math.random() - 0.5) * 34; // 水平漂移速度
      p.dy = -(12 + Math.random() * 44); // 像茶汤热气一样缓缓上升
      p.d = Math.random() * 0.9;
      p.f = 1.5 + Math.random() * 1.1;
    }
  }

  function reveal() {
    if (revealed) return;
    revealed = true;
    root.classList.add('is-revealing');
    html.classList.remove('intro-lock');
    setPageInert(false);
    sceneIn();
    window.dispatchEvent(new CustomEvent('tea-intro:reveal'));
  }

  function advance(ox = cx, oy = cy) {
    if (phase === 'gather') speed = 3.2;
    else if (phase === 'tea') startMorph(ox, oy);
    else if (phase === 'chaye') startDissolve();
  }

  function skip() {
    if (phase !== 'dissolve') startDissolve();
  }

  /* ------------------------------------------------ 每帧 */
  function step(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    vt += dt * speed;
    const tau = vt - t0;

    const moving = TRAIL_MOVING[phase];
    const trailGoal = moving === undefined ? TRAIL_STILL : moving + (TRAIL_STILL - moving) * settled * settled;
    trail += (trailGoal - trail) * Math.min(1, dt * 6);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgba(0,0,0,${trail.toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';

    // 环境微尘
    const moteFade = phase === 'gather' ? smooth(tau / 2) : phase === 'dissolve' ? 1 - smooth(tau / 2.2) : 1;
    for (const m of motes) {
      flow(m.x, m.y, vt * 0.5, m.seed);
      const ddx = m.x - cx;
      const ddy = m.y - cy;
      const dr = Math.hypot(ddx, ddy) || 1;
      m.x += (FX * 14 - (ddy / dr) * 16) * dt;
      m.y += (FY * 14 + (ddx / dr) * 16) * dt;
      if (m.x < -20) m.x = W + 20;
      else if (m.x > W + 20) m.x = -20;
      if (m.y < -20) m.y = H + 20;
      else if (m.y > H + 20) m.y = -20;
      draw(m.x, m.y, m.size, m.c, m.alpha * moteFade * (0.7 + 0.3 * Math.sin(vt * m.ts + m.ph)));
    }

    let busy = false;
    let arrived = 0;

    if (phase === 'gather') {
      for (const p of parts) {
        const tw = 0.8 + 0.2 * Math.sin(vt * p.ts + p.ph);
        if (reduced) {
          const u = clamp01((tau - p.delay * 0.4) / 1.4);
          if (u < 1) busy = true;
          p.x = p.ax;
          p.y = p.ay;
          p.a = smooth(u);
        } else {
          const u = (tau - p.delay) / p.dur;
          if (u > 0.92) arrived++;
          if (u >= 1) {
            idleStep(p, p.ax, p.ay, dt);
            p.a = 1;
          } else {
            busy = true;
            const v = u < 0 ? 0 : u;
            const er = 1 - Math.pow(1 - v, 2.2); // 半径收紧
            const ea = easeInOutSine(v); // 旋转角
            const ec = easeInOutCubic(v); // 盘旋中心从屏幕中心漂向各自落点
            const rho = p.r0 * rmax * (1 - er);
            const th = p.th0 + p.dir * p.turns * TAU * ea;
            const ox = cx + (p.ax - cx) * ec;
            const oy = cy + (p.ay - cy) * ec;
            const lane = p.lane * (rho * 0.1 + 6 * (1 - v)); // 气流带的厚度
            let x = ox + (rho + lane) * Math.cos(th);
            let y = oy + (rho + lane) * Math.sin(th) * squash;
            const amp = 70 * scale * Math.pow(1 - v, 1.4);
            flow(x, y, vt, p.seed);
            x += FX * amp;
            y += FY * amp;
            p.x = x;
            p.y = y;
            p.a = smooth(v / 0.22);
          }
        }
        draw(p.x, p.y, p.size, p.c, p.alpha * p.a * tw);
      }
      settled = reduced ? 1 : arrived / N;
      if (!busy) setPhase('tea');
    } else if (phase === 'morph') {
      const k = 1 - Math.exp(-tau / 0.2);
      const turb = 46 * scale * Math.sin(Math.min(1, tau / 1.3) * Math.PI);
      const flash = 1 + 0.5 * Math.exp(-tau / 0.35);
      for (const p of parts) {
        const tw = 0.8 + 0.2 * Math.sin(vt * p.ts + p.ph);
        if (reduced) {
          if (tau < 0.35) {
            busy = true;
            p.a = 1 - tau / 0.35;
          } else {
            p.x = p.bx;
            p.y = p.by;
            p.a = clamp01((tau - 0.35) / 0.5);
            if (p.a < 1) busy = true;
          }
          draw(p.x, p.y, p.size, p.c, p.alpha * p.a * tw);
          continue;
        }
        const w = easeInOutCubic(clamp01((tau - p.d) / p.f));
        if (w > 0.92) arrived++;
        if (w >= 1) {
          idleStep(p, p.bx, p.by, dt);
        } else {
          busy = true;
          let axp = p.x0 + p.dx * k;
          let ayp = p.y0 + p.dy * k;
          flow(axp, ayp, vt, p.seed);
          axp += FX * turb;
          ayp += FY * turb;
          // 飞向新落点时带一点弧线回旋，两端角度为 0，保证起止连续
          const ang = p.rot * w * (1 - w) * 4;
          const vx = axp - p.bx;
          const vy = ayp - p.by;
          const cs = Math.cos(ang);
          const sn = Math.sin(ang);
          p.x = p.bx + (vx * cs - vy * sn) * (1 - w);
          p.y = p.by + (vx * sn + vy * cs) * (1 - w);
        }
        p.a = 1;
        draw(p.x, p.y, p.size, p.c, p.alpha * tw * flash);
      }
      settled = reduced ? 1 : arrived / N;
      if (!busy) setPhase('chaye');
    } else if (phase === 'dissolve') {
      if (tau >= (reduced ? 0.2 : 0.45)) reveal();
      const amp = 26 * scale * tau;
      for (const p of parts) {
        const fade = 1 - smooth((tau - p.d) / p.f);
        if (fade <= 0) continue;
        busy = true;
        if (!reduced) {
          flow(p.x0, p.y0, vt * 0.7, p.seed);
          p.x = p.x0 + p.dx * tau + FX * amp;
          p.y = p.y0 + p.dy * tau - 7 * tau * tau + FY * amp;
        }
        const tw = 0.8 + 0.2 * Math.sin(vt * p.ts + p.ph);
        draw(p.x, p.y, p.size, p.c, p.alpha * p.a * tw * fade);
      }
      // 黑幕的 CSS 过渡为 2.6s（减少动态时 1.2s），全部结束后移除开场层
      if (!busy && tau >= (reduced ? 1.6 : 3.2)) {
        finish();
        return;
      }
    } else {
      // tea / chaye：成字后轻微呼吸、闪烁
      const useB = phase === 'chaye';
      for (const p of parts) {
        idleStep(p, useB ? p.bx : p.ax, useB ? p.by : p.ay, dt);
        p.a = 1;
        draw(p.x, p.y, p.size, p.c, p.alpha * (0.8 + 0.2 * Math.sin(vt * p.ts + p.ph)));
      }
      if (!hintShown && tau > 0.7 && hint) {
        hintShown = true;
        if (hintText) hintText.textContent = t(useB ? '轻触进入' : '轻触继续');
        hint.classList.add('is-visible');
      }
    }

    raf = requestAnimationFrame(frame);
  }

  function frame(now) {
    try {
      step(now);
    } catch (error) {
      console.warn('intro.js: 开场动画出错，已直接进入网站', error);
      finish();
    }
  }

  /* ------------------------------------------------ 事件 */
  function onClick(event) {
    const rect = root.getBoundingClientRect();
    advance(event.clientX - rect.left, event.clientY - rect.top);
  }
  function onKey(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      skip();
    } else if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) {
      event.preventDefault();
      advance();
    }
  }
  let resizeTimer = 0;
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      measure();
      layoutWords();
    }, 120);
  }

  function finish() {
    cancelAnimationFrame(raf);
    clearTimeout(resizeTimer);
    root.removeEventListener('click', onClick);
    document.removeEventListener('keydown', onKey);
    removeEventListener('resize', onResize);
    teardown();
  }

  root.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey);
  addEventListener('resize', onResize);
  api.next = (x, y) => advance(x, y);
  api.skip = skip;

  setPageInert(true);
  try {
    root.focus({ preventScroll: true });
  } catch {
    /* 旧浏览器不支持 preventScroll */
  }
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  scrollTo(0, 0);
  raf = requestAnimationFrame(frame);
}

/* ---------------------------------------------------------------- 启动 */
function boot() {
  if (!root) return;
  if (!html.classList.contains('intro-on')) {
    root.remove();
    sceneIn();
    return;
  }
  let ctx = null;
  const canvas = root.querySelector('canvas');
  try {
    ctx = canvas?.getContext('2d') ?? null;
  } catch {
    ctx = null;
  }
  if (!ctx) {
    teardown();
    return;
  }
  try {
    run(canvas, ctx);
  } catch (error) {
    console.warn('intro.js: 开场动画无法启动，已直接进入网站', error);
    teardown();
  }
}

boot();
