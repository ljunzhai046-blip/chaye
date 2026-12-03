import { english, t } from './locale.js';
// 终卷冲泡区的像素小动效：紫砂壶、红泥炭炉、青花小杯。
// 画面在 120×100 的帧缓冲里逐像素绘制，再按整数倍放大到画布，保证像素边缘清晰。
// createBrewScene 只依赖 Uint8ClampedArray，可在 Node 中直接测试；installBrewPixel 负责挂到页面。

export const W = 120;
export const H = 100;
const TABLE = 90; // 桌面所在行，器物底部落在 TABLE - 1
const SX = 60; // 茶炉中线
const CUP_X = 101;
const CUP_TOP = TABLE - 10;
export const POT_TABLE = { x: 24, y: 82 };
export const POT_STOVE = { x: 60, y: 47 };
const POT_POUR = { x: 80, y: 65 };
const POUR_CTRL = { x: 76, y: 34 };
const POUR_ANGLE = 0.75;
const SPOUT_TIP = { x: 18.5, y: -8.5 };
export const PREP_SECONDS = 6.6;
export const POUR_SECONDS = 5.5;
const OUT_SECONDS = 3;
export const BOIL_MS = 3000;

// 每种茶的干叶、茶汤与茶席颜色；茶席与背景会随茶类轻微染色。
export const brewPalettes = {
  绿茶: { leaf: '#4f7a34', leafHi: '#8db45a', liquor: '#c4c86a', mat: '#a9bf8a' },
  白茶: { leaf: '#9a9f86', leafHi: '#e6e4d4', liquor: '#e2d596', mat: '#cfcdb8' },
  黄茶: { leaf: '#8f8a34', leafHi: '#c9b85a', liquor: '#dcbb55', mat: '#d6c690' },
  乌龙茶: { leaf: '#3f5a2c', leafHi: '#6f8a44', liquor: '#cf9440', mat: '#c3ad86' },
  岩茶: { leaf: '#3a2619', leafHi: '#6b4429', liquor: '#b05e2a', mat: '#b98f6e' },
  红茶: { leaf: '#2f1c14', leafHi: '#6b3a22', liquor: '#b2442a', mat: '#c48b7a' },
  黑茶: { leaf: '#2a2119', leafHi: '#5a4430', liquor: '#6e3620', mat: '#9a8a76' },
  花茶: { leaf: '#5c6e3c', leafHi: '#8a9b58', liquor: '#d6bd6c', mat: '#d8bfc6', petal: '#f7f3e8' },
  普洱生茶: { leaf: '#56602e', leafHi: '#8f9447', liquor: '#cdb65a', mat: '#c6bc8a' },
};

export const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const seg = (t, a, b) => clamp((t - a) / (b - a));
const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const bez = (a, c, b, t) => ({
  x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t * t * b.x,
  y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t * t * b.y,
});
const rand = (a, b) => a + Math.random() * (b - a);

const C = {
  potOut: hex('#2b140e'), potDark: hex('#4f2418'), potBase: hex('#6e3424'),
  potMid: hex('#87452f'), potHi: hex('#a8634a'), potSpec: hex('#d4967a'),
  potInner: hex('#1c0d09'),
  stOut: hex('#3a1a10'), stBody: hex('#a64b2e'), stShade: hex('#7d3421'), stHi: hex('#c76a45'),
  rim: hex('#3b2f2a'), rimHi: hex('#6a5a50'), doorIn: hex('#1e0f0a'),
  coalCold: hex('#2b211d'), ash: hex('#5b524c'),
  fire: [hex('#6e2414'), hex('#c2401f'), hex('#f08a2c'), hex('#ffd35c')],
  glow: hex('#f0a050'),
  water: hex('#a9cfd6'), waterHi: hex('#e6f4f4'),
  steam: hex('#ffffff'), steamShade: hex('#aeb8b5'), smoke: hex('#8d877e'),
  bamboo: hex('#c9a35f'), bambooHi: hex('#e0c07c'), bambooDark: hex('#8f6d36'), bambooOut: hex('#5a4220'),
  cupOut: hex('#7d8682'), cupWhite: hex('#f7f6f0'), cupShade: hex('#d8dbd4'), cupShade2: hex('#b9beb8'),
  cupIn1: hex('#e6e7e1'), cupIn2: hex('#cdd0c9'), blue: hex('#2f4f8f'), blueHi: hex('#7d98c6'),
  wood: hex('#a87e56'), woodHi: hex('#c39b6f'), woodFront: hex('#8e6545'), woodGrain: hex('#7d573a'), woodEdge: hex('#6a4830'),
};

export class Frame {
  constructor(w, h, ox = 0, oy = 0) {
    this.w = w;
    this.h = h;
    this.ox = ox;
    this.oy = oy;
    this.d = new Uint8ClampedArray(w * h * 4);
  }
  clear() {
    this.d.fill(0);
  }
  put(x, y, r, g, b, a = 1) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0) return;
    const i = (y * this.w + x) * 4;
    const d = this.d;
    if (a >= 1) {
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
      d[i + 3] = 255;
      return;
    }
    const da = d[i + 3] / 255;
    const oa = a + da * (1 - a);
    d[i] = (r * a + d[i] * da * (1 - a)) / oa;
    d[i + 1] = (g * a + d[i + 1] * da * (1 - a)) / oa;
    d[i + 2] = (b * a + d[i + 2] * da * (1 - a)) / oa;
    d[i + 3] = oa * 255;
  }
  set(x, y, c, a = 1) {
    this.put(x, y, c[0], c[1], c[2], a);
  }
  // 以 ox/oy 为原点的局部坐标
  lset(x, y, c) {
    this.put(x + this.ox, y + this.oy, c[0], c[1], c[2], 1);
  }
  alphaAt(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.d[(y * this.w + x) * 4 + 3];
  }
  lalpha(x, y) {
    return this.alphaAt(x + this.ox, y + this.oy);
  }
  pixel(x, y) {
    const i = (y * this.w + x) * 4;
    return [...this.d.subarray(i, i + 4)];
  }
}

// 向外描一圈 1px 轮廓，保留内部配色
function outline(spr, c) {
  const marks = [];
  for (let y = 0; y < spr.h; y++)
    for (let x = 0; x < spr.w; x++) {
      if (spr.alphaAt(x, y)) continue;
      if (spr.alphaAt(x - 1, y) || spr.alphaAt(x + 1, y) || spr.alphaAt(x, y - 1) || spr.alphaAt(x, y + 1))
        marks.push(x, y);
    }
  for (let i = 0; i < marks.length; i += 2) spr.put(marks[i], marks[i + 1], c[0], c[1], c[2], 1);
}

// 最近邻旋转贴图：把 src 的原点放到 dst 的 (px, py)，不产生半透明锯齿。
export function blit(dst, src, px, py, ang = 0) {
  px = Math.round(px);
  py = Math.round(py);
  const d = src.d;
  if (Math.abs(ang) < 0.02) {
    for (let y = 0; y < src.h; y++)
      for (let x = 0; x < src.w; x++) {
        const i = (y * src.w + x) * 4;
        if (d[i + 3]) dst.put(px + x - src.ox, py + y - src.oy, d[i], d[i + 1], d[i + 2], d[i + 3] / 255);
      }
    return;
  }
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const r = Math.ceil(Math.hypot(Math.max(src.ox, src.w - src.ox), Math.max(src.oy, src.h - src.oy)));
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++) {
      const u = (x + 0.5) * c + (y + 0.5) * s;
      const v = -(x + 0.5) * s + (y + 0.5) * c;
      const sx = Math.floor(u + src.ox);
      const sy = Math.floor(v + src.oy);
      if (sx < 0 || sy < 0 || sx >= src.w || sy >= src.h) continue;
      const i = (sy * src.w + sx) * 4;
      if (d[i + 3]) dst.put(px + x, py + y, d[i], d[i + 1], d[i + 2], d[i + 3] / 255);
    }
}

function makePotBody() {
  const spr = new Frame(48, 40, 24, 24);
  const fillEmpty = (x, y, c) => {
    if (!spr.lalpha(x, y)) spr.lset(x, y, c);
  };
  const rx = 12;
  const ry = 8;
  for (let y = -6; y <= 6; y++)
    for (let x = -12; x <= 11; x++) {
      const nx = (x + 0.5) / rx;
      const ny = (y + 0.5) / ry;
      if (nx * nx + ny * ny > 1) continue;
      const l = -nx * 0.55 - ny * 0.75 + ((x + y) & 1 ? 0.05 : 0);
      spr.lset(x, y, l > 0.5 ? C.potHi : l > 0.02 ? C.potMid : l > -0.5 ? C.potBase : C.potDark);
    }
  for (let x = -7; x <= 6; x++) spr.lset(x, 7, C.potDark);
  for (let x = -6; x <= 5; x++) spr.lset(x, -7, C.potMid);
  // 壶把：左侧圆环
  for (let y = -7; y <= 5; y++)
    for (let x = -21; x <= -10; x++) {
      const r = Math.hypot((x + 0.5 + 15) / 5.6, (y + 0.5 + 1) / 5.4);
      if (r <= 1 && r >= 0.45) fillEmpty(x, y, y < -1 ? C.potMid : C.potBase);
    }
  // 壶嘴：右侧向上弯
  for (let t = 0; t <= 1; t += 0.02) {
    const p = bez({ x: 9, y: 3 }, { x: 17, y: 3 }, { x: 18, y: -7 }, t);
    const rad = 2.1 - 0.7 * t;
    for (let y = Math.floor(p.y - rad); y <= p.y + rad; y++)
      for (let x = Math.floor(p.x - rad); x <= p.x + rad; x++)
        if (Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) <= rad) fillEmpty(x, y, y < p.y ? C.potMid : C.potBase);
  }
  spr.lset(-7, -4, C.potSpec);
  spr.lset(-6, -4, C.potSpec);
  spr.lset(-7, -3, C.potSpec);
  spr.lset(-3, -5, C.potHi);
  outline(spr, C.potOut);
  return spr;
}

function makeLid() {
  const spr = new Frame(18, 10, 9, 6);
  for (let x = -6; x <= 5; x++) spr.lset(x, 0, C.potMid);
  for (let x = -5; x <= 4; x++) spr.lset(x, -1, x < -2 ? C.potHi : C.potBase);
  for (let x = -3; x <= 2; x++) spr.lset(x, -2, x < 0 ? C.potMid : C.potBase);
  spr.lset(-1, -3, C.potHi);
  spr.lset(0, -3, C.potMid);
  outline(spr, C.potOut);
  return spr;
}

function makeLadle() {
  const spr = new Frame(22, 12, 17, 6);
  for (let x = -6; x <= 0; x++) spr.lset(x, 0, C.bambooHi);
  for (let y = 1; y <= 2; y++) for (let x = -6; x <= 0; x++) spr.lset(x, y, x > -2 ? C.bambooDark : C.bamboo);
  for (let x = -5; x <= -1; x++) spr.lset(x, 3, C.bambooDark);
  [[-7, 0], [-8, -1], [-9, -1], [-10, -2], [-11, -2], [-12, -3], [-13, -3], [-14, -4]].forEach(([x, y]) =>
    spr.lset(x, y, C.bamboo),
  );
  outline(spr, C.bambooOut);
  return spr;
}

const POT_BODY = makePotBody();
const LID = makeLid();
const LADLE = makeLadle();

function heatColor(h) {
  if (h < 0.12) return C.coalCold;
  const stops = [C.coalCold, ...C.fire];
  const p = clamp(h) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(p));
  return mix(stops[i], stops[i + 1], p - i);
}
const COAL = ['..##..##....', '.####.###...', '.##########.', '############', '############'];

function paletteOf(type) {
  const p = brewPalettes[type] ?? brewPalettes.岩茶;
  const liquor = hex(p.liquor);
  return {
    leaf: hex(p.leaf),
    leafHi: hex(p.leafHi),
    liquor,
    liquorDark: mix(liquor, [40, 20, 10], 0.22),
    liquorHi: mix(liquor, [255, 255, 255], 0.5),
    mat: hex(p.mat),
    matDark: mix(hex(p.mat), [60, 40, 30], 0.3),
    petal: p.petal ? hex(p.petal) : null,
  };
}

export function createBrewScene({ still = () => false } = {}) {
  const s = {
    type: '岩茶',
    pal: paletteOf('岩茶'),
    phase: 'prep',
    pt: 0,
    t: 0,
    pot: { ...POT_TABLE, ang: 0 },
    lid: { dx: 0, dy: 0, ang: 0 },
    content: 0, // 0 空壶 · 1 已投茶 · 2 已注水
    waterMix: 0,
    ladle: null,
    stream: null,
    cup: 0,
    cupWarm: 0,
    draining: false,
    fire: 1,
    fireTarget: 1,
    boil: 0,
    timer: { running: false, endAt: 0, remaining: 0 },
    pendingPour: false,
    particles: [],
    leavesSpawned: 0,
    acc: { smoke: 0, spark: 0.4, cup: 0, spout: 0, gap: 0, top: 0, drop: 0 },
  };

  const setPhase = (name) => {
    s.phase = name;
    s.pt = 0;
  };
  const toWorld = (lx, ly) => {
    const c = Math.cos(s.pot.ang);
    const n = Math.sin(s.pot.ang);
    return { x: s.pot.x + lx * c - ly * n, y: s.pot.y + lx * n + ly * c };
  };
  const potOnStove = () => Math.abs(s.pot.x - POT_STOVE.x) < 1.5 && Math.abs(s.pot.y - POT_STOVE.y) < 1.5;
  const add = (p) => {
    p.age = 0;
    p.seed = Math.random() * 10;
    s.particles.push(p);
  };

  function startPrep() {
    setPhase('prep');
    s.pot = { ...POT_TABLE, ang: 0 };
    s.lid = { dx: 0, dy: 0, ang: 0 };
    s.content = 0;
    s.waterMix = 0;
    s.ladle = null;
    s.stream = null;
    s.cup = 0;
    s.cupWarm = 0;
    s.draining = false;
    s.boil = 0;
    s.fireTarget = 1;
    s.pendingPour = false;
    s.leavesSpawned = 0;
    s.particles = s.particles.filter((p) => p.kind === 'smoke' || p.kind === 'spark');
  }
  function startPour() {
    s.pendingPour = false;
    setPhase('pour');
  }

  function select(type) {
    s.type = brewPalettes[type] ? type : '岩茶';
    s.pal = paletteOf(s.type);
    startPrep();
  }
  function timer(next) {
    s.timer = { ...s.timer, ...next };
    // 「再泡一杯」：同一壶茶叶续水，炉火重新燃起，杯中茶汤被饮尽。
    if (s.timer.running && (s.phase === 'out' || s.phase === 'done')) {
      setPhase('ready');
      s.fireTarget = 1;
      s.draining = s.cup > 0;
    }
  }
  function finish() {
    if (s.phase === 'ready') startPour();
    else if (s.phase === 'prep') s.pendingPour = true;
  }
  function reset() {
    s.pendingPour = false;
    if (s.phase === 'pour' || s.phase === 'out' || s.phase === 'done') startPrep();
  }

  function msLeft(now) {
    return s.timer.running ? s.timer.endAt - now : s.timer.remaining * 1000;
  }
  function boilTarget(now) {
    // 暂停在最后 3 秒内时保持沸腾；未开始时 remaining 为整泡时长，不会触发
    if (s.phase !== 'ready' || (!s.timer.running && !s.timer.remaining)) return 0;
    const left = msLeft(now);
    if (left > BOIL_MS) return 0;
    return clamp(0.35 + 0.65 * (1 - left / BOIL_MS));
  }

  function spawnLeaf() {
    s.leavesSpawned++;
    const petal = s.pal.petal && s.leavesSpawned % 3 === 0;
    add({ kind: petal ? 'petal' : 'leaf', x: s.pot.x + rand(-3, 3), y: rand(-4, 8), vx: 0, vy: rand(28, 42), life: 9 });
  }
  function spawnSmoke(burst = false) {
    let x;
    let y;
    if (burst && Math.random() < 0.4) {
      x = SX + rand(-4, 4);
      y = 68;
    } else if (potOnStove()) {
      x = SX + (Math.random() < 0.5 ? rand(-13, -10) : rand(9, 12));
      y = 53;
    } else {
      x = SX + rand(-6, 6);
      y = 52;
    }
    add({ kind: 'smoke', x, y, vx: rand(-1, 1), vy: burst ? rand(-12, -8) : rand(-9, -6), life: rand(2.4, 3.6), big: burst });
  }
  function spawnSpark() {
    const door = Math.random() < 0.5;
    add({
      kind: 'spark',
      x: door ? SX + rand(-4, 4) : SX + (potOnStove() ? (Math.random() < 0.5 ? -11 : 10) : rand(-5, 5)),
      y: door ? 72 : 53,
      vx: rand(-10, 10),
      vy: rand(-30, -18),
      life: rand(0.6, 1),
    });
  }
  function spawnSteam(x, y, vx, vy, life) {
    add({ kind: 'steam', x, y, vx, vy, life });
  }

  function lidFromBoil() {
    const b = s.boil;
    if (!b) {
      s.lid = { dx: 0, dy: 0, ang: 0 };
      return;
    }
    const k = Math.floor(s.t * 14);
    const hop = hash(k);
    s.lid = {
      dx: 0,
      dy: -Math.round(b * 1.2 + (hop > 0.3 ? hop * b * 3 : 0)),
      ang: b * 0.22 * (hash(k + 91) - 0.5) * 2,
    };
  }

  function updatePrep(dt, quiet) {
    const t = s.pt;
    const o = ease(seg(t, 0.3, 1.0)) - ease(seg(t, 4.5, 5.1));
    s.lid = { dx: -14 * o, dy: -9 * o - 2 * Math.sin(Math.PI * o), ang: -0.45 * o };
    if (!quiet && t >= 1.1 && t < 2.3) {
      const target = Math.floor(seg(t, 1.1, 2.3) * 14);
      while (s.leavesSpawned < target) spawnLeaf();
    }
    if (t >= 2.3 && s.content < 1) s.content = 1;
    if (t >= 2.5 && t < 4.4) {
      const inn = ease(seg(t, 2.5, 2.8));
      const out = ease(seg(t, 4.1, 4.4));
      s.ladle = {
        x: s.pot.x + 1,
        y: -10 + 58 * inn - 58 * out,
        ang: 0.95 * ease(seg(t, 2.8, 3.0)) * (1 - ease(seg(t, 3.9, 4.1))),
      };
    } else s.ladle = null;
    if (t >= 3.0 && t < 3.9) {
      s.stream = {
        x0: s.pot.x + 1, y0: 49, x1: s.pot.x + 1, y1: s.pot.y - 8,
        water: true, grow: seg(t, 3.0, 3.15), shrink: seg(t, 3.75, 3.9),
      };
      if (t > 3.15) s.content = 2;
      if (!quiet) {
        s.acc.drop += dt * 14;
        while (s.acc.drop >= 1) {
          s.acc.drop--;
          add({ kind: 'drop', x: s.pot.x + 1, y: s.pot.y - 9, vx: rand(-14, 14), vy: rand(-22, -10), life: 0.5, water: true });
        }
      }
    } else s.stream = null;
    if (t >= 3.9) s.content = 2;
    if (s.content === 2) s.waterMix = Math.min(1, s.waterMix + dt / 1.6);
    const m = seg(t, 5.2, PREP_SECONDS);
    const e = ease(m);
    s.pot.x = lerp(POT_TABLE.x, POT_STOVE.x, e);
    s.pot.y = lerp(POT_TABLE.y, POT_STOVE.y, e) - 16 * Math.sin(Math.PI * e);
    s.pot.ang = m > 0 && m < 1 ? 0.14 * Math.sin(Math.PI * 2 * m) : 0;
    if (t >= PREP_SECONDS) {
      s.pot = { ...POT_STOVE, ang: 0 };
      s.lid = { dx: 0, dy: 0, ang: 0 };
      s.waterMix = 1;
      setPhase('ready');
      if (s.pendingPour) startPour();
    }
  }

  function updatePour(dt, quiet) {
    const t = s.pt;
    const p =
      t < 4.3
        ? bez(POT_STOVE, POUR_CTRL, POT_POUR, ease(seg(t, 0, 1.0)))
        : bez(POT_POUR, POUR_CTRL, POT_STOVE, ease(seg(t, 4.3, POUR_SECONDS)));
    s.pot.x = p.x;
    s.pot.y = p.y;
    s.pot.ang = POUR_ANGLE * ease(seg(t, 1.0, 1.5)) * (1 - ease(seg(t, 3.7, 4.2)));
    if (t >= 1.5 && t < 3.7) {
      const tip = toWorld(SPOUT_TIP.x, SPOUT_TIP.y);
      s.stream = { x0: tip.x, y0: tip.y, x1: CUP_X - 1, y1: CUP_TOP + 1, grow: seg(t, 1.5, 1.7), shrink: seg(t, 3.5, 3.7) };
      s.cup = Math.max(s.cup, seg(t, 1.6, 3.6));
      s.cupWarm = 14;
      if (!quiet) {
        s.acc.drop += dt * 6;
        while (s.acc.drop >= 1) {
          s.acc.drop--;
          add({ kind: 'drop', x: CUP_X - 1, y: CUP_TOP + 1, vx: rand(-10, 10), vy: rand(-16, -8), life: 0.4 });
        }
      }
    } else s.stream = null;
    if (t >= 3.6) s.cup = 1;
    if (t >= POUR_SECONDS) {
      s.pot = { ...POT_STOVE, ang: 0 };
      s.stream = null;
      if (s.timer.running) {
        setPhase('ready');
        s.draining = true;
      } else {
        setPhase('out');
        s.fireTarget = 0;
        if (!quiet) for (let i = 0; i < 9; i++) spawnSmoke(true);
      }
    }
  }

  function ambient(dt, quiet) {
    if (quiet) return;
    if (s.fire > 0.25) {
      s.acc.smoke += dt * (0.8 + 1.2 * s.fire);
      while (s.acc.smoke >= 1) {
        s.acc.smoke--;
        spawnSmoke();
      }
      s.acc.spark -= dt;
      if (s.acc.spark <= 0) {
        s.acc.spark = rand(0.5, 1.6);
        if (Math.random() < s.fire) spawnSpark();
      }
    } else if (s.phase === 'out' && s.fire > 0.02) {
      s.acc.smoke += dt * 2.5;
      while (s.acc.smoke >= 1) {
        s.acc.smoke--;
        spawnSmoke();
      }
    }
    if (s.cup > 0.5 && s.cupWarm > 0) {
      s.acc.cup += dt * 1.4 * Math.min(1, s.cupWarm / 4);
      while (s.acc.cup >= 1) {
        s.acc.cup--;
        add({ kind: 'steam', x: CUP_X - 1 + rand(-3, 3), y: CUP_TOP, vx: rand(-1, 1), vy: rand(-8, -5), life: 2, soft: true });
      }
    }
    if (s.boil > 0.05) {
      const b = s.boil;
      const tip = toWorld(SPOUT_TIP.x, SPOUT_TIP.y);
      s.acc.spout += dt * 34 * b;
      while (s.acc.spout >= 1) {
        s.acc.spout--;
        spawnSteam(tip.x, tip.y, rand(8, 18), rand(-20, -10), rand(0.8, 1.4));
      }
      s.acc.gap += dt * 16 * b;
      while (s.acc.gap >= 1) {
        s.acc.gap--;
        const side = Math.random() < 0.5 ? -1 : 1;
        const g = toWorld(side * 7, -8 + s.lid.dy);
        spawnSteam(g.x, g.y, side * rand(3, 8), rand(-17, -9), rand(0.7, 1.1));
      }
      s.acc.top += dt * 11 * b;
      while (s.acc.top >= 1) {
        s.acc.top--;
        const g = toWorld(rand(-4, 4), -12 + s.lid.dy);
        spawnSteam(g.x, g.y, rand(-2, 2), rand(-26, -14), rand(1, 1.6));
      }
    }
  }

  function updateParticles(dt) {
    const next = [];
    for (const p of s.particles) {
      p.age += dt;
      if (p.kind === 'leaf' || p.kind === 'petal') {
        p.y += p.vy * dt;
        p.x += Math.sin(s.t * 6 + p.seed) * 6 * dt;
        if (p.y >= s.pot.y - 8 && s.phase === 'prep') {
          s.content = Math.max(s.content, 1);
          continue;
        }
      } else if (p.kind === 'smoke') {
        p.vx += Math.sin(s.t * 1.7 + p.seed) * dt * 4;
        p.vy += (-7 - p.vy) * dt * 0.8;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      } else if (p.kind === 'spark') {
        p.vy += 30 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      } else if (p.kind === 'steam') {
        p.vx *= 1 - Math.min(1, 1.6 * dt);
        p.vy += (-7 - p.vy) * Math.min(1, 1.3 * dt);
        p.x += (p.vx + Math.sin(s.t * 3 + p.seed) * 3) * dt;
        p.y += p.vy * dt;
      } else if (p.kind === 'drop') {
        p.vy += 80 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      if (p.age < p.life && p.y > -4 && p.y < H) next.push(p);
    }
    s.particles = next;
  }

  function update(dt, now = Date.now()) {
    dt = clamp(dt, 0, 0.1);
    const quiet = still();
    s.t += dt;
    s.pt += dt;
    const up = s.fireTarget > s.fire;
    s.fire = up ? Math.min(s.fireTarget, s.fire + dt / 1.2) : Math.max(s.fireTarget, s.fire - dt / 2.4);
    if (s.phase === 'prep') updatePrep(dt, quiet);
    else if (s.phase === 'pour') updatePour(dt, quiet);
    else if (s.phase === 'out' && s.pt >= OUT_SECONDS) setPhase('done');
    else if (s.phase === 'ready') s.pot = { ...POT_STOVE, ang: 0 };
    const target = boilTarget(now);
    s.boil = quiet ? target : s.boil + (target - s.boil) * Math.min(1, dt * 5);
    if (s.boil < 0.01 && !target) s.boil = 0;
    if (s.phase !== 'prep') lidFromBoil();
    if (s.draining) {
      s.cup = Math.max(0, s.cup - dt / 0.8);
      if (!s.cup) s.draining = false;
    }
    if (s.cupWarm > 0) s.cupWarm = Math.max(0, s.cupWarm - dt);
    ambient(dt, quiet);
    updateParticles(dt);
  }

  // 静态模式（系统减少动态效果 / 静止画卷）：直接走到当前阶段的终态
  function settle(now = Date.now()) {
    for (let i = 0; i < 400 && (s.phase === 'prep' || s.phase === 'pour' || s.phase === 'out'); i++) update(0.1, now);
    update(0, now);
    s.particles = [];
  }

  /* ---------------- 绘制 ---------------- */
  function drawBackdrop(f) {
    const top = mix(hex('#f3eee1'), s.pal.mat, 0.16);
    const low = mix(hex('#ece4d2'), s.pal.mat, 0.3);
    const mid = mix(top, low, 0.5);
    const moon = (c) => mix(c, [255, 253, 245], 0.28);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const cx = x < 4 ? 4 - x : x > W - 5 ? x - (W - 5) : 0;
        const cy = y < 4 ? 4 - y : y > H - 5 ? y - (H - 5) : 0;
        if (cx * cx + cy * cy > 16) continue;
        let c;
        if (y >= TABLE) {
          c = y === TABLE ? C.woodHi : y === TABLE + 1 ? C.wood : y === H - 1 ? C.woodEdge : C.woodFront;
          if (y > TABLE + 2 && y < H - 1 && hash(x * 7 + y * 131) > 0.86) c = C.woodGrain;
        } else {
          const d = (x + y) & 1;
          c = y < 30 ? top : y < 34 ? (d ? top : mid) : y < 59 ? mid : y < 63 ? (d ? mid : low) : low;
          const r = Math.hypot(x + 0.5 - SX, y + 0.5 - 36);
          if (r < 26) c = moon(c);
          else if (r < 27) c = mix(c, [107, 90, 69], 0.14);
        }
        f.set(x, y, c);
      }
    // 茶席：随茶类变色
    for (let x = 8; x <= 112; x++) {
      f.set(x, TABLE, s.pal.mat);
      f.set(x, TABLE + 1, s.pal.matDark);
    }
    [8, 112].forEach((x) => {
      f.set(x, TABLE + 2, s.pal.matDark);
      f.set(x, TABLE + 3, s.pal.matDark);
    });
  }

  function drawShadows(f) {
    const sh = mix(s.pal.matDark, [30, 20, 15], 0.35);
    const lift = POT_TABLE.y - s.pot.y;
    if (lift < 12 && s.pot.x < 46) for (let x = -9; x <= 8; x++) f.set(s.pot.x + x, TABLE, sh, 0.7 - lift * 0.05);
    for (let x = -4; x <= 3; x++) f.set(CUP_X + x, TABLE, sh, 0.6);
    for (let x = -12; x <= 11; x++) f.set(SX + x, TABLE, sh, 0.6);
  }

  function drawGlow(f, flick) {
    if (s.fire <= 0.02) return;
    for (let y = 52; y < TABLE; y++)
      for (let x = SX - 20; x <= SX + 20; x++) {
        const d = Math.hypot(x - SX, (y - 73) * 1.1);
        const a = d < 11 ? 0.16 : d < 18 ? 0.08 : 0;
        if (a) f.set(x, y, C.glow, a * s.fire * flick);
      }
  }

  function drawStove(f, tq) {
    const fire = s.fire;
    for (let x = -12; x <= 11; x++) f.set(SX + x, 55, mix(C.rim, C.fire[1], 0.45 * fire));
    for (let x = -13; x <= 12; x++) {
      f.set(SX + x, 56, x === -13 || x === 12 ? C.stOut : C.rimHi);
      f.set(SX + x, 57, x === -13 || x === 12 ? C.stOut : C.rim);
    }
    for (let y = 58; y <= 85; y++) {
      const k = Math.floor((y - 58) / 10);
      const x0 = -11 - k;
      const x1 = 10 + k;
      for (let x = x0; x <= x1; x++) {
        let c = x === x0 || x === x1 ? C.stOut : x <= x0 + 2 ? C.stHi : x >= x1 - 3 ? C.stShade : C.stBody;
        if ((y === 61 || y === 82) && c !== C.stOut) c = C.stShade;
        if (y === 59 && x % 3 === 0 && x > x0 + 1 && x < x1 - 1) c = C.stHi;
        f.set(SX + x, y, c);
      }
    }
    for (let x = -14; x <= 13; x++) f.set(SX + x, 86, C.stOut);
    for (let x = -13; x <= 12; x++) f.set(SX + x, 87, C.rim);
    for (let y = 88; y <= 89; y++)
      [-12, -11, -10, -9, 8, 9, 10, 11].forEach((x) => f.set(SX + x, y, C.stOut));
    // 炉门
    const inDoor = (x, y) => {
      if (y < 67 || y > 79) return false;
      const hw = y === 67 ? [-3, 2] : y === 68 ? [-5, 4] : [-6, 5];
      return x >= hw[0] && x <= hw[1];
    };
    for (let y = 66; y <= 80; y++)
      for (let x = -7; x <= 6; x++) {
        if (inDoor(x, y)) f.set(SX + x, y, C.doorIn);
        else if (inDoor(x - 1, y) || inDoor(x + 1, y) || inDoor(x, y - 1) || inDoor(x, y + 1)) f.set(SX + x, y, C.stOut);
      }
    // 火苗
    if (fire > 0.03)
      for (let x = -5; x <= 4; x++) {
        const n = 0.5 + 0.25 * Math.sin(tq * 9.1 + x * 2.3) + 0.25 * Math.sin(tq * 4.7 + x * 5.1 + 1.3);
        const hgt = Math.round(fire * (1.5 + 4.5 * n));
        for (let i = 0; i < hgt; i++) {
          const y = 74 - i;
          if (!inDoor(x, y)) continue;
          const fr = i / Math.max(1, hgt);
          f.set(SX + x, y, fr < 0.35 ? C.fire[3] : fr < 0.7 ? C.fire[2] : C.fire[1]);
        }
      }
    // 炭块
    COAL.forEach((row, j) => {
      [...row].forEach((ch, i) => {
        const x = i - 6;
        const y = 75 + j;
        if (!inDoor(x, y)) return;
        if (ch !== '#') {
          if (j >= 3) f.set(SX + x, y, C.ash);
          return;
        }
        const n = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(tq * 5.3 + i * 1.9 + j * 3.1));
        const surface = j === 0 || row[i] !== COAL[j - 1]?.[i] ? 1 : 0.75;
        f.set(SX + x, y, heatColor(fire * n * surface));
      });
    });
  }

  function drawRimFlames(f, tq) {
    if (s.fire <= 0.05) return;
    const cols = potOnStove() ? [-12, -11, -10, 9, 10, 11] : [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5];
    for (const x of cols) {
      const n = 0.5 + 0.5 * Math.sin(tq * 8.3 + x * 1.7);
      const hgt = Math.round(s.fire * (potOnStove() ? n * 2.2 : 1 + n * 3));
      for (let i = 0; i < hgt; i++) f.set(SX + x, 54 - i, i === 0 ? C.fire[3] : i === 1 ? C.fire[2] : C.fire[1]);
    }
  }

  const potSpr = new Frame(48, 40, 24, 24);
  function drawPot(f) {
    potSpr.d.set(POT_BODY.d);
    const content =
      s.content === 0 ? null : s.content === 1 ? 'leaf' : mix(C.water, s.pal.liquor, s.waterMix);
    for (let x = -4; x <= 3; x++) {
      let c = C.potInner;
      if (content === 'leaf') c = (x + 4) % 3 === 0 ? s.pal.leafHi : s.pal.leaf;
      else if (content) c = Math.floor(s.t * 6 + x) % 5 === 0 ? mix(content, [255, 255, 255], 0.4) : content;
      potSpr.lset(x, -7, c);
    }
    blit(potSpr, LID, potSpr.ox + s.lid.dx, potSpr.oy - 8 + s.lid.dy, s.lid.ang);
    const shake = s.boil > 0.55 && hash(Math.floor(s.t * 20)) > 0.55 ? (hash(Math.floor(s.t * 20) + 7) > 0.5 ? 1 : -1) : 0;
    blit(f, potSpr, s.pot.x + shake, s.pot.y, s.pot.ang);
  }

  function drawCup(f) {
    const cx = CUP_X;
    const y0 = CUP_TOP;
    const P = (x, y, c) => f.set(cx + x, y0 + y, c);
    for (let x = -4; x <= 3; x++) P(x, 0, C.cupOut);
    [-6, -5, 4, 5].forEach((x) => P(x, 1, C.cupOut));
    for (let x = -4; x <= 3; x++) P(x, 1, C.cupIn1);
    for (let y = 2; y <= 3; y++) {
      P(-6, y, C.cupOut);
      P(5, y, C.cupOut);
      for (let x = -5; x <= 4; x++) P(x, y, y === 2 ? C.cupIn2 : C.cupWhite);
    }
    const rows = { 4: [-6, 5], 5: [-6, 5], 6: [-5, 4], 7: [-4, 3], 8: [-3, 2] };
    for (const [yy, [a, b]] of Object.entries(rows)) {
      const y = Number(yy);
      for (let x = a; x <= b; x++) {
        let c = x === a || x === b ? C.cupOut : x >= b - 1 ? C.cupShade2 : x >= b - 3 ? C.cupShade : C.cupWhite;
        if (y === 5 && c !== C.cupOut) c = x & 1 ? C.blueHi : C.blue;
        if (y === 7 && (x === -2 || x === 1)) c = C.blue;
        P(x, y, c);
      }
    }
    for (let x = -3; x <= 2; x++) P(x, 9, x === -3 || x === 2 ? C.cupOut : C.cupShade2);
    // 茶汤：先铺满下层，再升到上层
    if (s.cup > 0.03) {
      const w2 = Math.ceil(5 * clamp(s.cup / 0.45));
      for (let x = -w2; x < w2; x++) P(clamp(x, -5, 4), 2, s.pal.liquorDark);
      if (s.cup > 0.5) {
        const w1 = Math.ceil(4 * clamp((s.cup - 0.5) / 0.4));
        for (let x = -w1; x < w1; x++) P(clamp(x, -4, 3), 1, s.pal.liquor);
      }
      if (s.cup > 0.9) P(-3, 1, s.pal.liquorHi);
    }
  }

  function drawLadle(f) {
    if (!s.ladle) return;
    blit(f, LADLE, s.ladle.x, s.ladle.y, s.ladle.ang);
  }

  function drawStream(f) {
    const st = s.stream;
    if (!st) return;
    const len = st.y1 - st.y0;
    const from = st.y0 + len * st.shrink;
    const to = st.y0 + len * st.grow;
    const base = st.water ? C.water : s.pal.liquor;
    const hi = st.water ? C.waterHi : s.pal.liquorHi;
    for (let y = Math.floor(from); y <= to; y++) {
      const fr = len ? (y - st.y0) / len : 0;
      const x = st.x0 + (st.x1 - st.x0) * Math.sqrt(clamp(fr));
      const shimmer = Math.floor(y - s.t * 30) % 4 === 0;
      f.set(x, y, shimmer ? hi : base);
      if (fr > 0.15 && st.shrink < 0.5) f.set(x + 1, y, base, 0.85);
    }
  }

  function drawParticles(f) {
    for (const p of s.particles) {
      const k = p.age / p.life;
      if (p.kind === 'leaf') {
        f.set(p.x, p.y, s.pal.leaf);
        f.set(p.x + 1, p.y, s.pal.leafHi);
      } else if (p.kind === 'petal') {
        f.set(p.x, p.y, s.pal.petal);
        f.set(p.x + 1, p.y + 1, s.pal.petal);
      } else if (p.kind === 'smoke') {
        const a = (p.big ? 0.5 : 0.32) * (1 - k);
        f.set(p.x, p.y, C.smoke, a);
        if (p.age > 1 || p.big) f.set(p.x + 1, p.y, C.smoke, a * 0.7);
      } else if (p.kind === 'spark') {
        f.set(p.x, p.y, k < 0.3 ? [255, 233, 160] : k < 0.65 ? C.fire[2] : C.fire[1]);
      } else if (p.kind === 'steam') {
        const a = (p.soft ? 0.5 : 0.9) * (1 - k) ** 0.8;
        f.set(p.x + 1, p.y + 1, C.steamShade, a * 0.45);
        f.set(p.x, p.y, C.steam, a);
        if (p.age > 0.3) {
          f.set(p.x + 1, p.y, C.steam, a * 0.7);
          f.set(p.x, p.y - 1, C.steam, a * 0.5);
        }
      } else if (p.kind === 'drop') {
        f.set(p.x, p.y, p.water ? C.waterHi : s.pal.liquor);
      }
    }
  }

  function drawStaticSteam(f) {
    const tip = toWorld(SPOUT_TIP.x, SPOUT_TIP.y);
    [[1, -1], [2, -2], [2, -3], [3, -4], [4, -5], [4, -6], [3, -7]].forEach(([x, y]) => f.set(tip.x + x, tip.y + y, C.steam, 0.85));
    const top = toWorld(0, -12 + s.lid.dy);
    [[-1, -1], [0, -2], [0, -3], [1, -4], [1, -5], [0, -6], [4, -2], [5, -3], [5, -4]].forEach(([x, y]) =>
      f.set(top.x + x, top.y + y, C.steam, 0.85),
    );
  }

  function render(f) {
    const tq = Math.floor(s.t * 10) / 10;
    const flick = 0.85 + 0.15 * Math.sin(tq * 7);
    drawBackdrop(f);
    drawShadows(f);
    drawGlow(f, flick);
    drawStove(f, tq);
    drawPot(f);
    drawRimFlames(f, tq);
    drawCup(f);
    drawLadle(f);
    drawStream(f);
    drawParticles(f);
    if (still() && s.boil > 0.05) drawStaticSteam(f);
  }

  function label() {
    const name = s.type;
    if (english) {
      const tea = t(name);
      if (s.phase === 'prep') return `Adding ${tea} and water to the clay teapot.`;
      if (s.phase === 'ready') return s.boil > 0.05 ? 'Steam rises from the spout as the lid rattles.' : `${tea} is steeping over the charcoal stove.`;
      if (s.phase === 'pour') return `Pouring ${tea} into a porcelain cup.`;
      return `${tea} is ready. Choose another tea to brew again.`;
    }
    if (s.phase === 'prep') return `像素茶席：紫砂壶开盖，投入${name}，注水后移上炭炉`;
    if (s.phase === 'ready') return s.boil > 0.05 ? '像素茶席：水将沸，壶嘴冒汽，壶盖轻跳' : `像素茶席：${name}在炭炉上候汤，炭火微燃`;
    if (s.phase === 'pour') return `像素茶席：紫砂壶向青花杯斟出${name}茶汤`;
    return `像素茶席：${name}已入杯，炉火已熄，换一种茶可再冲泡`;
  }

  return { state: s, select, timer, finish, reset, update, settle, render, label, toWorld };
}

export function installBrewPixel(canvas) {
  if (!canvas || typeof window === 'undefined') return null;
  const host = canvas.parentElement;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reduced.matches || document.body.classList.contains('motion-paused');
  const scene = createBrewScene({ still });
  const frame = new Frame(W, H);
  const low = document.createElement('canvas');
  low.width = W;
  low.height = H;
  const lctx = low.getContext('2d');
  const ctx = canvas.getContext('2d');
  if (!lctx || !ctx) return null;
  const image = new ImageData(frame.d, W, H);
  let visible = false;
  let raf = 0;
  let last = 0;
  let lastLabel = '';

  function paint() {
    scene.render(frame);
    lctx.putImageData(image, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(low, 0, 0, canvas.width, canvas.height);
    const l = scene.label();
    if (l !== lastLabel) canvas.setAttribute('aria-label', (lastLabel = l));
    canvas.dataset.phase = scene.state.phase;
    canvas.dataset.tea = scene.state.type;
  }
  const running = () => visible && !document.hidden && !still();
  function loop(now) {
    raf = 0;
    if (!running()) return;
    scene.update(last ? (now - last) / 1000 : 0, Date.now());
    last = now;
    paint();
    raf = requestAnimationFrame(loop);
  }
  function wake() {
    if (still()) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      scene.settle();
      paint();
      return;
    }
    if (running() && !raf) {
      last = 0;
      raf = requestAnimationFrame(loop);
    }
  }
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const cw = host.clientWidth;
    const ch = host.clientHeight || cw;
    const scale = Math.max(1, Math.floor(Math.min((cw * dpr) / W, (ch * dpr) / H)));
    if (canvas.width !== W * scale) {
      canvas.width = W * scale;
      canvas.height = H * scale;
    }
    canvas.style.width = `${(W * scale) / dpr}px`;
    canvas.style.height = `${(H * scale) / dpr}px`;
    paint();
  }

  new ResizeObserver(resize).observe(host);
  new IntersectionObserver(
    (entries) => {
      visible = entries.some((e) => e.isIntersecting);
      wake();
    },
    { threshold: 0.2 },
  ).observe(canvas);
  document.addEventListener('visibilitychange', wake);
  reduced.addEventListener?.('change', wake);
  new MutationObserver(wake).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  resize();

  return {
    scene,
    select(type) {
      scene.select(type);
      wake();
      paint();
    },
    timer(next) {
      scene.timer(next);
      if (still()) wake();
    },
    finish() {
      scene.finish();
      wake();
    },
    reset() {
      scene.reset();
      wake();
      paint();
    },
  };
}
