// 像素茶树：骨架驱动的可交互像素画。
// 思路参考 FeralUI「Pixel Play」（骨架 + 像素叶团 + 抖动 / 拉拽 / 风），代码为本站自行实现，未使用其源码。
//
// 交互：
// - 按住拖拽：抓住最近的枝条，茶树按拖拽方向弯曲、上下拖拽会压扁 / 拉伸；松手后回弹并晃动。
// - 顺风方向远拖（左侧的树向右、右侧的树向左）：起大风，叶子由外向内被吹向风向，地上的落叶也会被卷走。
//   逆风方向只能轻微弯曲，不会起风。
// - 单击：枝条从点击处向外抖开，叶子由外向内原地落下，堆在树下；停手几秒后叶子慢慢长回。
// - 键盘：Enter / 空格抖落茶叶；顺风方向键吹一阵风。

const DEG = Math.PI / 180;
const UP = -Math.PI / 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 平滑值噪声：叶团的参差边缘、透光孔与明暗斑块。
function makeNoise(rand) {
  const g = new Float32Array(64 * 64);
  for (let i = 0; i < g.length; i++) g[i] = rand();
  const at = (i, j) => g[((j & 63) << 6) | (i & 63)];
  const s = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const u = s(x - xi);
    const v = s(y - yi);
    const a = at(xi, yi);
    const b = at(xi + 1, yi);
    const c = at(xi, yi + 1);
    const d = at(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

// #rrggbb → 小端 RGBA Uint32（直接写入 ImageData）。
export function rgba(hex, alpha = 255) {
  const n = parseInt(hex.replace('#', ''), 16);
  return (((alpha & 255) << 24) | ((n & 255) << 16) | (n & 0xff00) | ((n >> 16) & 255)) >>> 0;
}

/*
 * 九类茶对应的真实茶树（树形依据各茶类代表品种）。
 * stems：主干 [偏离竖直的角度°, 长度占树高]；envelope：树冠外形椭圆 [cx, cy, rx, ry]（占树高）；
 * flatTop：茶蓬修剪平顶高度；grain：明暗斑块颗粒（2 = 大叶种的粗叶感）；
 * leaf：五阶叶色（暗 → 亮），配色取自各卷背景，避免与水彩界面冲突。
 */
export const TREE_SPECS = {
  'green-tea': {
    name: '龙井群体种', form: '灌木 · 茶园修剪成弧形茶蓬',
    height: 0.58, // 占茶树区高度：修剪茶蓬，最矮
    stems: [[-32, 0.42], [-16, 0.5], [-3, 0.55], [10, 0.52], [24, 0.46], [38, 0.38]],
    base: 0.35, levels: 3, branchProb: 0.55, fork: 0.75, spread: 28, decay: 0.6, jitter: 16, upBias: 0.18, droop: 0,
    seg: 0.055, thick: 0.5, flex: 0.11, clumpR: 0.1, clumpFlat: 0.72, clumpLevel: 2, innerClump: 0.4, holes: 0.14, grain: 1,
    envelope: [0, 0.56, 0.62, 0.4], flatTop: 0.88,
    leaf: ['#3d6845', '#527f4e', '#6c9a57', '#90b86a', '#b8d488'], bud: '#d8eaa6', budRate: 0.1,
    wood: ['#463628', '#65503d', '#86705a'],
  },
  'red-tea': {
    name: '祁门槠叶种', form: '灌木 · 半开张，树冠圆浑',
    height: 0.78, // 占茶树区高度：中等灌木
    stems: [[-18, 0.48], [-4, 0.56], [12, 0.5]],
    base: 0.3, levels: 3, branchProb: 0.55, fork: 0.7, spread: 34, decay: 0.62, jitter: 18, upBias: 0.15, droop: 0.1,
    seg: 0.055, thick: 0.55, flex: 0.12, clumpR: 0.11, clumpFlat: 0.8, clumpLevel: 2, innerClump: 0.45, holes: 0.16, grain: 1,
    envelope: [0, 0.56, 0.52, 0.44],
    leaf: ['#3f5638', '#566f43', '#738a50', '#9aa662', '#c2b679'], accent: '#b5643f', accentRate: 0.05,
    bud: '#c97b4e', budRate: 0.08, wood: ['#4a3226', '#694734', '#8b6647'],
  },
  'puer-tea': {
    name: '云南大叶种古茶树', form: '乔木 · 主干高大，树冠分层',
    height: 1, // 占茶树区高度：古树乔木，撑满
    stems: [[4, 0.46]],
    base: 0.45, levels: 4, branchProb: 0.62, fork: 0.8, spread: 46, decay: 0.64, jitter: 20, upBias: 0.04, droop: 0.55,
    seg: 0.05, thick: 1, flex: 0.1, clumpR: 0.1, clumpFlat: 0.55, clumpLevel: 3, innerClump: 0.3, holes: 0.2, grain: 2,
    leaf: ['#2e4e36', '#3f6445', '#567f52', '#789c62', '#a2bc7b'], bud: '#c6d897', budRate: 0.05,
    wood: ['#3a2c23', '#584334', '#7a6150'],
  },
  'oolong-tea': {
    name: '铁观音', form: '灌木 · 树姿开张，枝条斜展',
    height: 0.66, // 占茶树区高度：开张矮灌木
    stems: [[-46, 0.5], [-24, 0.52], [20, 0.52], [44, 0.5]],
    base: 0.2, levels: 3, branchProb: 0.5, fork: 0.7, spread: 26, decay: 0.62, jitter: 14, upBias: 0.06, droop: 0.15,
    seg: 0.055, thick: 0.6, flex: 0.12, clumpR: 0.11, clumpFlat: 0.7, clumpLevel: 2, innerClump: 0.4, holes: 0.15, grain: 1,
    envelope: [0, 0.5, 0.8, 0.42],
    leaf: ['#2e4a33', '#3f603f', '#55794b', '#779a5b', '#a2ba74'], bud: '#c0d488', budRate: 0.07,
    wood: ['#43322a', '#62493a', '#836752'],
  },
  'white-tea': {
    name: '福鼎大白茶', form: '小乔木 · 主干明显，满树银毫',
    height: 0.95, // 占茶树区高度：小乔木
    stems: [[0, 0.5]],
    base: 0.5, levels: 3, branchProb: 0.55, fork: 0.8, spread: 40, decay: 0.62, jitter: 14, upBias: 0.2, droop: 0.05,
    seg: 0.055, thick: 0.7, flex: 0.11, clumpR: 0.12, clumpFlat: 0.78, clumpLevel: 2, innerClump: 0.4, holes: 0.16, grain: 1,
    envelope: [0, 0.66, 0.42, 0.34],
    leaf: ['#486450', '#5f7f5d', '#7c9b71', '#a0b88b', '#c6d5ae'], bud: '#f3f3ec', budRate: 0.18,
    wood: ['#4b3c31', '#6b5848', '#8d7a68'],
  },
  'rock-tea': {
    name: '武夷大红袍', form: '灌木 · 生于岩壁，新梢紫红', rock: true,
    height: 0.84, // 占茶树区高度：含岩石
    stems: [[-26, 0.4], [-6, 0.46], [18, 0.42]],
    base: 0.25, levels: 3, branchProb: 0.55, fork: 0.65, spread: 32, decay: 0.6, jitter: 26, upBias: 0.1, droop: 0.1,
    seg: 0.05, thick: 0.65, flex: 0.11, clumpR: 0.11, clumpFlat: 0.7, clumpLevel: 2, innerClump: 0.4, holes: 0.2, grain: 1,
    envelope: [0, 0.66, 0.56, 0.36],
    leaf: ['#2f4632', '#41593d', '#59704a', '#7b8957', '#a39a6b'], bud: '#a14c3f', budRate: 0.12,
    wood: ['#3f2e25', '#5e4535', '#80654f'], rockColors: ['#5d564d', '#7a7166', '#958b7d', '#b3a896'],
  },
  'yellow-tea': {
    name: '君山种', form: '灌木 · 枝条直立细长',
    height: 0.86, // 占茶树区高度：直立细长灌木
    stems: [[-12, 0.6], [-4, 0.66], [5, 0.64], [13, 0.58]],
    base: 0.35, levels: 3, branchProb: 0.5, fork: 0.6, spread: 20, decay: 0.58, jitter: 10, upBias: 0.45, droop: 0,
    seg: 0.055, thick: 0.45, flex: 0.13, clumpR: 0.085, clumpFlat: 0.95, clumpLevel: 2, innerClump: 0.45, holes: 0.15, grain: 1,
    envelope: [0, 0.6, 0.38, 0.5],
    leaf: ['#526838', '#6b8344', '#8aa052', '#adbe68', '#d4d98c'], bud: '#efe7a2', budRate: 0.1,
    wood: ['#4c3d2c', '#6c5940', '#8f7a5b'],
  },
  'dark-tea': {
    name: '安化云台山大叶种', form: '灌木至小乔木 · 树冠高大浓密',
    height: 0.9, // 占茶树区高度：灌木至小乔木
    stems: [[-10, 0.52], [8, 0.54]],
    base: 0.35, levels: 3, branchProb: 0.6, fork: 0.75, spread: 36, decay: 0.63, jitter: 16, upBias: 0.12, droop: 0.2,
    seg: 0.055, thick: 0.7, flex: 0.11, clumpR: 0.13, clumpFlat: 0.7, clumpLevel: 2, innerClump: 0.45, holes: 0.16, grain: 2,
    envelope: [0, 0.6, 0.56, 0.46],
    leaf: ['#2b3e32', '#3a5140', '#4f684f', '#6b8362', '#91a581'], bud: '#b2bf8e', budRate: 0.04,
    snow: '#f4f6f8', snowRate: 0.22, wood: ['#3a2d25', '#574437', '#776050'],
  },
  'flower-tea': {
    name: '福州茶树伴生茉莉', form: '灌木 · 茶丛间开茉莉',
    height: 0.72, // 占茶树区高度：茶丛灌木
    stems: [[-22, 0.46], [-6, 0.54], [14, 0.5], [28, 0.42]],
    base: 0.3, levels: 3, branchProb: 0.55, fork: 0.7, spread: 30, decay: 0.6, jitter: 16, upBias: 0.16, droop: 0.05,
    seg: 0.055, thick: 0.5, flex: 0.12, clumpR: 0.105, clumpFlat: 0.78, clumpLevel: 2, innerClump: 0.4, holes: 0.15, grain: 1,
    envelope: [0, 0.55, 0.6, 0.44],
    leaf: ['#3c6340', '#527b4b', '#6c9757', '#91b56b', '#bad18b'], flower: '#fbfaf1', flowerCenter: '#e9d679', flowerRate: 0.035,
    wood: ['#47382b', '#665241', '#87725d'],
  },
};

/*
 * 生成茶树：骨架节点（相对树根，y 向上为负）+ 叶像素（挂在节点上）+ 岩石像素。
 * 同一 seed 的骨架与树高 H 成比例，便于先试算再按区域大小缩放。
 */
export function buildTree(spec, H, seed = 1) {
  const rand = seeded(seed);
  const lift = spec.rock ? Math.round(H * 0.12) : 0;
  const env = spec.envelope;
  const inEnv = (x, y, k = 1) => !env
    || ((x - env[0] * H) / (env[2] * H)) ** 2 + ((y + env[1] * H) / (env[3] * H)) ** 2 <= k * k;
  const nodes = [{ x: 0, y: -lift, parent: -1, angle: UP, len: 0, level: 0, desc: 0, tip: false }];
  const seg = Math.max(2.5, H * spec.seg);

  const grow = (from, angle, length, level) => {
    const n = Math.max(1, Math.round(length / seg));
    const start = level === 1 ? spec.base : 0.25;
    let cur = from;
    let a = angle;
    let side = rand() < 0.5 ? 1 : -1;
    for (let i = 1; i <= n; i++) {
      a += (rand() - 0.5) * spec.jitter * DEG;
      a += (UP - a) * spec.upBias * 0.2;
      a += spec.droop * 0.07 * Math.cos(a); // 横向枝条下垂（向左向右都适用）
      const p = nodes[cur];
      const step = length / n;
      const x = p.x + Math.cos(a) * step;
      const y = p.y + Math.sin(a) * step;
      if (level > 1 && !inEnv(x, y, 1.06)) break; // 修剪：不长出树冠外形
      if (spec.flatTop && y < -spec.flatTop * H - 1) break; // 茶蓬平顶：枝条不长过修剪面
      nodes.push({ x, y, parent: cur, angle: a, len: step, level, desc: 0, tip: false });
      cur = nodes.length - 1;
      if (level < spec.levels && i / n >= start && i < n && rand() < spec.branchProb) {
        grow(cur, a + side * spec.spread * (0.75 + rand() * 0.5) * DEG, length * spec.decay * (1 - 0.3 * i / n), level + 1);
        side = -side;
      }
    }
    if (cur === from) return;
    if (level < spec.levels && rand() < spec.fork) {
      for (const s of [-1, 1]) grow(cur, a + s * spec.spread * 0.6 * (0.8 + rand() * 0.4) * DEG, length * spec.decay, level + 1);
    } else nodes[cur].tip = true;
  };
  for (const [deg, len] of spec.stems) grow(0, UP + deg * DEG, H * len, 1);

  for (let i = nodes.length - 1; i > 0; i--) nodes[nodes[i].parent].desc += nodes[i].desc + 1;
  const maxT = Math.max(2, Math.round(H * 0.06 * spec.thick * 1.5));
  for (const n of nodes) {
    n.thick = clamp(Math.round(spec.thick * Math.sqrt(n.desc + 1) * (H / 100)), 1, maxT);
    n.flex = spec.flex * (0.25 + 0.75 * (1 - (n.thick - 1) / maxT));
  }

  // 叶团：挂在枝端与部分内侧节点上，每个像素归属最近的叶团。
  const sites = [];
  nodes.forEach((n, i) => {
    if (i === 0) return;
    // 叶团整体分前后层：枝端叶团多在前层，内侧叶团多在后层（压暗一阶，枝干从两层之间露出）。
    if (n.tip) sites.push({ i, r: spec.clumpR * H * (0.8 + rand() * 0.45), front: rand() < 0.62 });
    else if (n.level >= spec.clumpLevel && rand() < spec.innerClump) sites.push({ i, r: spec.clumpR * H * (0.55 + rand() * 0.35), front: rand() < 0.25 });
  });
  const noise = makeNoise(rand);
  const owner = new Map();
  for (let s = 0; s < sites.length; s++) {
    const { i, r } = sites[s];
    const n = nodes[i];
    const ry = r * spec.clumpFlat;
    const cx = Math.round(n.x);
    const cy = Math.round(n.y - ry * 0.25);
    for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry); dy++) {
      for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (y >= -1 - lift) continue;
        const d = (dx / r) ** 2 + (dy / ry) ** 2;
        const nz = noise(x * 0.32 + 7, y * 0.32 + 3);
        if (d > 0.5 + 0.7 * nz) continue; // 参差的叶团边缘
        if (noise(x * 0.55 + 40, y * 0.55 + 11) < spec.holes) continue; // 透光孔
        if (env && !inEnv(x, y, 1 + (nz - 0.5) * 0.18)) continue;
        if (spec.flatTop && y < -spec.flatTop * H + (nz - 0.5) * 2.5) continue; // 茶蓬平顶
        const key = `${x},${y}`;
        const prev = owner.get(key);
        if (!prev || prev.d > d) owner.set(key, { s, d, x, y, cx, cy, r });
      }
    }
  }

  // 明暗：以叶团为单位左上受光，叠加树冠上部偏亮与低频斑块，只保留少量逐像素抖动，形成成团的明暗而非碎点。
  const leaves = [];
  const dither = new Map();
  for (const { s, x, y, cx, cy, r } of owner.values()) {
    const gx = Math.floor(x / spec.grain);
    const gy = Math.floor(y / spec.grain);
    const lit = (-(x - cx) * 0.5 - (y - cy) * 0.85) / r;
    const upper = -y / H - 0.55;
    const low = noise(gx * spec.grain * 0.16 + 91, gy * spec.grain * 0.16 + 17) - 0.5;
    const dk = `${gx},${gy}`;
    if (!dither.has(dk)) dither.set(dk, (rand() - 0.5) * 0.2);
    const v = lit * 0.6 + upper * 0.5 + low * 0.6 + dither.get(dk);
    let tone = v > 0.5 ? 4 : v > 0.18 ? 3 : v > -0.15 ? 2 : v > -0.48 ? 1 : 0;
    const front = sites[s].front;
    if (!front) tone = Math.max(0, tone - 1);
    const leaf = { node: sites[s].i, x, y, front, color: spec.leaf[tone] };
    const top = !owner.has(`${x},${y - 1}`);
    if (top && spec.snowRate && rand() < spec.snowRate) leaf.color = spec.snow;
    else if (top && spec.budRate && rand() < spec.budRate) leaf.color = spec.bud;
    else if (spec.accentRate && rand() < spec.accentRate) leaf.color = spec.accent;
    leaves.push(leaf);
  }
  // 茉莉：十字形白花点缀在茶丛前层。
  if (spec.flowerRate) {
    for (const L of leaves.slice()) {
      if (!L.front || rand() > spec.flowerRate) continue;
      leaves.push({ ...L, color: spec.flowerCenter });
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) leaves.push({ ...L, x: L.x + dx, y: L.y + dy, color: spec.flower });
    }
  }

  // 岩石（大红袍）：树根所在的岩块，带受光面与裂纹。
  const rock = [];
  if (spec.rock) {
    const rw = Math.round(H * 0.5);
    for (let x = -rw; x <= rw; x++) {
      const top = Math.round(lift * 1.3 * (1 - (x / rw) ** 2) ** 0.55 * (0.85 + 0.3 * noise(x * 0.2, 5)));
      for (let y = -top; y <= 0; y++) {
        const nv = noise(x * 0.18 + 3, y * 0.18 + 60);
        let tone = clamp(Math.floor((nv + (x < 0 ? 0.18 : -0.08) + (y <= -top + 1 ? 0.35 : 0)) * 3.2), 0, 3);
        if (Math.abs(noise(x * 0.45 + 9, y * 0.45 + 2) - 0.5) < 0.03) tone = 0;
        rock.push({ x, y, color: spec.rockColors[tone] });
      }
    }
  }

  // 包围盒与树冠中心（用于缩放、由外向内落叶排序）。
  let minX = 0;
  let maxX = 0;
  let minY = 0;
  let sx = 0;
  let sy = 0;
  for (const n of nodes) { minX = Math.min(minX, n.x); maxX = Math.max(maxX, n.x); minY = Math.min(minY, n.y); }
  for (const L of leaves) { minX = Math.min(minX, L.x); maxX = Math.max(maxX, L.x); minY = Math.min(minY, L.y); sx += L.x; sy += L.y; }
  for (const p of rock) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); }
  const ccx = leaves.length ? sx / leaves.length : 0;
  const ccy = leaves.length ? sy / leaves.length : -H / 2;
  return { H, lift, nodes, leaves, rock, maxT, bbox: { minX, maxX, minY, width: maxX - minX + 1, height: -minY + 1 }, canopy: { x: ccx, y: ccy } };
}

// 按可用区域（单位：像素格）缩放茶树。
export function fitTree(spec, maxW, maxH, seed = 1) {
  const probe = buildTree(spec, 100, seed);
  const k = Math.min(maxW / probe.bbox.width, maxH / probe.bbox.height);
  return buildTree(spec, Math.max(36, Math.floor(100 * k)), seed);
}

// 把生成结果整理成渲染用的紧凑数组。
function pack(tree) {
  const { nodes, leaves } = tree;
  const N = nodes.length;
  const M = leaves.length;
  const P = {
    n: N, m: M, H: tree.H, lift: tree.lift, canopy: tree.canopy, bbox: tree.bbox,
    parent: new Int32Array(N), rdx: new Float32Array(N), rdy: new Float32Array(N), rx: new Float32Array(N), ry: new Float32Array(N),
    thick: new Uint8Array(N), flex: new Float32Array(N), k: new Float32Array(N), phase: new Float32Array(N), level: new Uint8Array(N),
    leafNode: new Int32Array(M), leafOx: new Float32Array(M), leafOy: new Float32Array(M), leafColor: new Uint32Array(M),
    back: null, front: null, outer: null, rock: tree.rock.map((p) => ({ x: p.x, y: p.y, c: rgba(p.color) })),
    rockTop: new Map(), // 每列岩面高度：落叶落在岩石上
  };
  for (const p of tree.rock) P.rockTop.set(p.x, Math.min(P.rockTop.get(p.x) ?? 0, p.y - 1));
  const rand = seeded(N * 31 + M);
  nodes.forEach((n, i) => {
    P.parent[i] = n.parent;
    P.rdx[i] = Math.cos(n.angle) * n.len;
    P.rdy[i] = Math.sin(n.angle) * n.len;
    P.rx[i] = n.x;
    P.ry[i] = n.y;
    P.thick[i] = n.thick;
    P.flex[i] = n.flex;
    P.k[i] = 42 + 130 * (n.thick / tree.maxT);
    P.phase[i] = rand() * Math.PI * 2;
    P.level[i] = n.level;
  });
  const back = [];
  const front = [];
  const dist = new Float32Array(M);
  const w = Math.max(1, tree.bbox.width / 2);
  const h = Math.max(1, tree.bbox.height / 2);
  leaves.forEach((L, j) => {
    const n = nodes[L.node];
    P.leafNode[j] = L.node;
    P.leafOx[j] = L.x - n.x;
    P.leafOy[j] = L.y - n.y;
    P.leafColor[j] = rgba(L.color);
    (L.front ? front : back).push(j);
    dist[j] = ((L.x - tree.canopy.x) / w) ** 2 + ((L.y - tree.canopy.y) / h) ** 2 + rand() * 0.08;
  });
  P.back = Int32Array.from(back);
  P.front = Int32Array.from(front);
  P.outer = Int32Array.from([...dist.keys()].sort((a, b) => dist[b] - dist[a])); // 外层在前
  return P;
}


class PixelTeaTree {
  constructor(section, zone, spec, { dir, seed, chapterName }) {
    this.section = section;
    this.zone = zone;
    this.spec = spec;
    this.dir = dir; // 风向：+1 向右，-1 向左
    this.seed = seed;
    this.chapterName = chapterName;
    this.time = 0;
    this.raf = 0;
    this.visible = false;
    this.ready = false;
    this.lastInput = -1e9;
    this.gustUntil = 0;
    this.windNow = 0;
    this.frame = this.frame.bind(this);
    this.bind();
  }

  get idleOn() {
    return this.visible && !document.body.classList.contains('motion-paused');
  }

  // 依据茶树区的实际尺寸生成茶树与像素画布（全章宽度，便于叶子被风吹过卡片）。
  layout() {
    const sec = this.section.getBoundingClientRect();
    const z = this.zone.getBoundingClientRect();
    if (!z.width || !z.height) return false;
    if (!this.canvas) {
      // 画布在首次显示时才创建。
      this.canvas = document.createElement('canvas');
      this.canvas.className = 'tea-tree-canvas';
      this.canvas.setAttribute('aria-hidden', 'true');
      this.section.appendChild(this.canvas);
      this.ctx = this.canvas.getContext('2d');
      this.off = document.createElement('canvas');
      this.offCtx = this.off.getContext('2d');
    }
    if (!this.ctx || !this.offCtx) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vw = window.innerWidth;
    const px = vw >= 1900 ? 3 : 2; // 与参考相同的细像素：每格约 2 个 CSS 像素
    this.cell = Math.max(1, Math.round(px * dpr));
    this.cssCell = this.cell / dpr;
    this.u = 3 / this.cssCell; // 速度按 CSS 像素换算：像素粗细改变时，落叶与风的快慢保持一致
    this.lastInput = performance.now();
    const zTop = z.top - sec.top;
    const zBottom = z.bottom - sec.top;
    const top = Math.max(0, zTop - z.height * 0.5);
    const bottom = Math.min(sec.height, zBottom + Math.max(36, z.height * 0.12));
    this.top = top;
    this.bw = Math.ceil(sec.width / this.cssCell);
    this.bh = Math.max(1, Math.ceil((bottom - top) / this.cssCell));
    Object.assign(this.canvas.style, { left: '0px', top: `${top}px`, width: `${(this.bw * this.cell) / dpr}px`, height: `${(this.bh * this.cell) / dpr}px` });
    this.canvas.width = this.bw * this.cell;
    this.canvas.height = this.bh * this.cell;
    this.off.width = this.bw;
    this.off.height = this.bh;
    this.image = this.offCtx.createImageData(this.bw, this.bh);
    this.buf = new Uint32Array(this.image.data.buffer);
    const stacked = getComputedStyle(this.zone).getPropertyValue('--tree-stacked').trim() === '1';
    const place = stacked ? (this.dir > 0 ? 0.3 : 0.7) : 0.5;
    this.baseX = Math.round((z.left - sec.left + z.width * place) / this.cssCell);
    this.groundY = Math.round((zBottom - top) / this.cssCell) - 1;
    const maxW = (z.width * (stacked ? 0.62 : 1.04)) / this.cssCell;
    // 灌木矮、乔木高：按品种的高度系数使用茶树区的高度。
    const maxH = (z.height * (stacked ? 0.98 : 1.06) * (this.spec.height ?? 1)) / this.cssCell;
    this.T = pack(fitTree(this.spec, maxW, maxH, this.seed));
    const N = this.T.n;
    const M = this.T.m;
    this.th = new Float32Array(N);
    this.tv = new Float32Array(N);
    this.wx = new Float32Array(N);
    this.wy = new Float32Array(N);
    this.cs = new Float32Array(N);
    this.sn = new Float32Array(N);
    this.cum = new Float32Array(N);
    this.onPath = new Uint8Array(N);
    this.attached = new Uint8Array(M).fill(1);
    this.detached = 0;
    this.heights = new Uint8Array(this.bw);
    this.particles = [];
    this.litter = [];
    this.dropped = 0; // 交互落下（非预铺）的落叶数
    this.sy = 1;
    this.syV = 0;
    this.dragging = false;
    this.dragL = 0;
    this.dragSy = 1;
    this.wind = 0;
    this.emitAcc = 0;
    this.ready = true;
    this.pose();
    this.seedLitter();
    this.draw();
    return true;
  }

  // 地面高度（像素格 y）：有岩石的列落在岩面上，再叠加已堆的落叶。
  groundAt(col) {
    return this.groundY + (this.T.rockTop.get(col - this.baseX) ?? 0) - this.heights[col];
  }

  // 落叶落地：堆得不高，满了向两侧散开。
  settle(col, c, seed = false) {
    let x = clamp(col, 0, this.bw - 1);
    if (this.heights[x] >= 2) x = clamp(x + (Math.random() < 0.5 ? -1 : 1) * (1 + Math.floor(Math.random() * 6)), 0, this.bw - 1);
    this.litter.push({ x, y: this.groundAt(x), c, seed });
    if (!seed) this.dropped++;
    if (this.heights[x] < 3 && Math.random() < 0.35) this.heights[x]++;
  }

  // 树下预先散落一层落叶，代替生硬的阴影线（参考画面里树下也有落叶）。
  seedLitter() {
    const T = this.T;
    const rand = seeded(this.seed + 5);
    const span = T.bbox.width * 0.42;
    const count = Math.round(T.bbox.width * 0.55);
    for (let i = 0; i < count; i++) {
      const u = (rand() + rand() + rand()) / 1.5 - 1; // 近似正态，树下更密
      this.settle(Math.round(this.baseX + T.canopy.x * 0.4 + u * span), T.leafColor[Math.floor(rand() * T.m)], true);
    }
  }

  bind() {
    const z = this.zone;
    let drag = null;
    z.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !this.ensure()) return;
      e.preventDefault();
      z.setPointerCapture?.(e.pointerId);
      drag = { x0: e.clientX, y0: e.clientY, t0: performance.now(), moved: false };
      this.grab(e.clientX, e.clientY);
      this.dragging = true;
      this.dragL = 0;
      this.dragSy = 1;
      this.wind = 0;
      z.classList.add('is-grabbing');
      this.touch();
    });
    z.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x0;
      const dy = e.clientY - drag.y0;
      if (Math.hypot(dx, dy) > 6) drag.moved = true;
      const Dx = dx / this.cssCell;
      const Dy = dy / this.cssCell;
      const ss = this.S[0] * this.S[0] + this.S[1] * this.S[1];
      let L = ss > 1e-6 ? (Dx * this.S[0] + Dy * this.S[1]) / ss : 0;
      // 逆风方向只能轻微弯曲；顺风方向可以弯得很深。
      L = L * this.dir < 0 ? clamp(L, -0.1, 0.1) : clamp(L, -0.62, 0.62);
      this.dragL = L;
      this.dragSy = 1 + clamp(-Dy / this.T.H, -0.22, 0.1);
      // 顺风方向拖过茶树区宽度的 45% 起风，约 1 倍宽度时为最大风力。
      this.wind = clamp(((dx * this.dir) / this.zone.clientWidth - 0.45) / 0.55, 0, 1);
      this.touch();
    });
    const end = (e) => {
      if (!drag) return;
      const click = !drag.moved && performance.now() - drag.t0 < 450 && e.type === 'pointerup';
      drag = null;
      this.dragging = false;
      this.dragL = 0;
      this.dragSy = 1;
      this.wind = 0;
      this.onPath.fill(0);
      z.classList.remove('is-grabbing');
      if (click) this.shake(e.clientX, e.clientY);
      this.touch();
    };
    z.addEventListener('pointerup', end);
    z.addEventListener('pointercancel', end);
    z.addEventListener('keydown', (e) => {
      if (!this.ensure()) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const r = this.section.getBoundingClientRect();
        this.shake(r.left + (this.baseX + this.T.canopy.x) * this.cssCell, r.top + this.top + (this.groundY + this.T.canopy.y) * this.cssCell);
      } else if ((e.key === 'ArrowRight' && this.dir > 0) || (e.key === 'ArrowLeft' && this.dir < 0)) {
        e.preventDefault();
        this.gustUntil = performance.now() + 1100;
        this.touch();
      }
    });
  }

  ensure() {
    if (!this.ready) this.layout();
    return this.ready;
  }

  touch() {
    this.lastInput = performance.now();
    this.wake();
  }

  // 屏幕坐标 → 相对树根的像素格坐标。
  local(clientX, clientY) {
    const r = this.section.getBoundingClientRect();
    return [(clientX - r.left) / this.cssCell - this.baseX, (clientY - r.top - this.top) / this.cssCell - this.groundY];
  }

  // 抓住最近的枝条：沿抓点到树根的枝段计算弯曲方向，使抓点跟随指针（最小二乘投影）。
  grab(clientX, clientY) {
    const [px, py] = this.local(clientX, clientY);
    let best = 1;
    let bd = Infinity;
    for (let i = 1; i < this.T.n; i++) {
      const d = (this.wx[i] - px) ** 2 + (this.wy[i] - py) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    this.onPath.fill(0);
    let sx = 0;
    let sy = 0;
    const gx = this.wx[best];
    const gy = this.wy[best];
    for (let a = best; a > 0; a = this.T.parent[a]) {
      this.onPath[a] = 1;
      const p = this.T.parent[a];
      const w = this.T.flex[a] * 1.6;
      sx += w * -(gy - this.wy[p]);
      sy += w * (gx - this.wx[p]);
    }
    this.S = [sx, sy];
    this.grabbed = best;
  }

  // 单击：枝条从点击处向外抖开，叶子由外向内原地落下。
  shake(clientX, clientY) {
    const [px, py] = this.local(clientX, clientY);
    const T = this.T;
    for (let i = 1; i < T.n; i++) {
      const dx = this.wx[i] - px;
      const d = Math.hypot(dx, this.wy[i] - py);
      this.tv[i] += (dx >= 0 ? 1 : -1) * T.flex[i] * (2 + Math.random()) * Math.exp(-d / (T.H * 0.7)) * 9;
    }
    const attached = T.m - this.detached;
    const want = Math.max(1, Math.round(attached * 0.16));
    let got = 0;
    for (let k = 0; k < T.m && got < want; k++) {
      const j = T.outer[k];
      if (!this.attached[j]) continue;
      const [lx, ly] = this.leafPos(j);
      if (Math.hypot(lx - px, ly - py) > T.H * 0.55 && Math.random() > 0.35) continue;
      this.release(j, 'fall', 0.08 + Math.random() * 0.3 + (got / want) * 0.35);
      got++;
    }
    this.touch();
  }

  leafPos(j) {
    const T = this.T;
    const n = T.leafNode[j];
    const ox = T.leafOx[j];
    const oy = T.leafOy[j];
    return [this.wx[n] + ox * this.cs[n] - oy * this.sn[n], this.wy[n] + ox * this.sn[n] + oy * this.cs[n]];
  }

  release(j, mode, delay = 0) {
    if (!this.attached[j] || this.particles.length > 2600) return;
    this.attached[j] = 0;
    this.detached++;
    const [lx, ly] = this.leafPos(j);
    const fx = 1 + (1 - this.sy) * 0.6;
    const u = this.u;
    const p = {
      x: this.baseX + lx * fx, y: this.groundY + ly * this.sy, c: this.T.leafColor[j], mode, delay,
      vx: (Math.random() - 0.5) * 4 * u, vy: -Math.random() * 8 * u, phase: Math.random() * 6.28,
    };
    if (mode === 'wind') {
      p.vx = this.dir * (50 + Math.random() * 80) * (0.5 + this.windNow) * u;
      p.vy = -(10 + Math.random() * 26) * u;
      p.delay = 0;
    }
    this.particles.push(p);
  }

  pose() {
    const T = this.T;
    this.wx[0] = T.rx[0];
    this.wy[0] = T.ry[0];
    this.cum[0] = 0;
    this.cs[0] = 1;
    this.sn[0] = 0;
    for (let i = 1; i < T.n; i++) {
      const p = T.parent[i];
      const c = this.cum[p] + this.th[i];
      const co = Math.cos(c);
      const si = Math.sin(c);
      this.cum[i] = c;
      this.cs[i] = co;
      this.sn[i] = si;
      this.wx[i] = this.wx[p] + T.rdx[i] * co - T.rdy[i] * si;
      this.wy[i] = this.wy[p] + T.rdx[i] * si + T.rdy[i] * co;
    }
  }

  step(dt) {
    const T = this.T;
    const now = performance.now();
    this.time += dt;
    const t = this.time;
    const wind = Math.max(this.wind, now < this.gustUntil ? 0.85 : 0);
    this.windNow = wind;
    const idle = this.idleOn ? 0.018 * Math.sin(t * 0.9) + 0.01 * Math.sin(t * 2.3 + 1.1) : 0;
    const lean = (this.dragging ? this.dragL : 0) + idle + this.dir * wind * 0.32;
    const zeta = this.dragging ? 0.85 : 0.16;
    for (let i = 1; i < T.n; i++) {
      const w = T.flex[i] * (this.dragging && this.onPath[i] ? 1.6 : 1);
      const flutter = wind ? wind * 0.1 * T.flex[i] * Math.sin(t * (6 + T.level[i]) + T.phase[i]) * 4 : 0;
      const k = this.dragging ? T.k[i] * 2.2 : T.k[i];
      const c = 2 * Math.sqrt(k) * zeta;
      this.tv[i] += ((w * lean + flutter - this.th[i]) * k - this.tv[i] * c) * dt;
      this.th[i] += this.tv[i] * dt;
    }
    const syT = this.dragging ? this.dragSy : 1;
    this.syV += ((syT - this.sy) * 120 - this.syV * (this.dragging ? 20 : 6)) * dt;
    this.sy += this.syV * dt;
    this.pose();

    // 大风：叶子由外向内持续被吹走。
    if (wind > 0.02) {
      this.emitAcc += wind * clamp(T.m * 0.08, 400, 1000) * dt; // 吹叶速率随叶量换算
      for (let k = 0; k < T.m && this.emitAcc >= 1; k++) {
        const j = T.outer[k];
        if (!this.attached[j]) continue;
        this.release(j, 'wind');
        this.emitAcc--;
      }
      this.emitAcc = Math.min(this.emitAcc, 3);
      // 地上的落叶也被卷起。
      for (let k = Math.floor(wind * 70 * dt + Math.random()); k > 0 && this.litter.length; k--) {
        const L = this.removeLitter(Math.floor(Math.random() * this.litter.length));
        this.particles.push({ x: L.x, y: L.y, c: L.c, mode: 'wind', delay: 0, vx: this.dir * (40 + Math.random() * 60) * this.u, vy: -(8 + Math.random() * 20) * this.u, phase: Math.random() * 6.28 });
      }
    }

    // 飘落与飞散（速度单位按 CSS 像素换算，见 this.u）。
    const u = this.u;
    const keep = [];
    for (const p of this.particles) {
      if (p.delay > 0) { p.delay -= dt; keep.push(p); continue; }
      if (p.mode === 'wind') {
        if (wind < 0.02 && Math.random() < dt * 1.5) p.mode = 'fall';
        p.vx += this.dir * 40 * wind * dt * u;
        p.vy += (10 + Math.sin(t * 4 + p.phase) * 45) * dt * u;
        p.vy *= 1 - 0.6 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.x < -2 || p.x > this.bw + 2 || p.y < -20 || p.y > this.bh + 2) continue;
        keep.push(p);
        continue;
      }
      p.vx *= 1 - 2.5 * dt;
      p.vy = Math.min(p.vy + 100 * u * dt, 50 * u); // 约 150 CSS px/s 的终速，树冠顶的叶子约 3 秒落地
      p.x += (p.vx + Math.sin(t * 5 + p.phase) * 7 * u) * dt;
      p.y += p.vy * dt;
      const col = Math.round(p.x);
      if (col < 0 || col >= this.bw) continue;
      if (p.y >= this.groundAt(col)) {
        this.settle(col, p.c);
        continue;
      }
      keep.push(p);
    }
    this.particles = keep;
    while (this.litter.length > 2200) this.removeLitter(0);

    // 停手 3.5 秒后叶子由内向外长回；落叶静置 14 秒后慢慢化去。
    const idleFor = now - this.lastInput;
    if (!this.dragging && idleFor > 3500 && this.detached > 0) {
      let grow = Math.ceil(220 * dt);
      for (let k = T.m - 1; k >= 0 && grow > 0; k--) {
        const j = T.outer[k];
        if (this.attached[j]) continue;
        this.attached[j] = 1;
        this.detached--;
        grow--;
      }
    }
    if (idleFor > 14000 && this.dropped > 0) {
      // 只化去交互落下的叶子，树下预铺的落叶保留（新落的叶子在数组末尾）。
      for (let k = Math.ceil(30 * dt), i = this.litter.length - 1; k > 0 && i >= 0; i--) {
        if (this.litter[i].seed) continue;
        this.removeLitter(i);
        k--;
      }
    }
  }

  removeLitter(i) {
    const [L] = this.litter.splice(i, 1);
    if (!L) return null;
    if (this.heights[L.x] > 0) this.heights[L.x]--;
    if (!L.seed) this.dropped--;
    return L;
  }

  put(x, y, c) {
    if (x >= 0 && x < this.bw && y >= 0 && y < this.bh) this.buf[y * this.bw + x] = c;
  }

  drawLeaves(list) {
    const T = this.T;
    const fx = 1 + (1 - this.sy) * 0.6;
    const fy = this.sy;
    const jit = this.windNow > 0.05 ? this.windNow * 1.4 : 0;
    const { buf, bw, bh, baseX, groundY } = this;
    for (let q = 0; q < list.length; q++) {
      const j = list[q];
      if (!this.attached[j]) continue;
      const n = T.leafNode[j];
      const ox = T.leafOx[j];
      const oy = T.leafOy[j];
      let X = baseX + Math.round((this.wx[n] + ox * this.cs[n] - oy * this.sn[n]) * fx);
      const Y = groundY + Math.round((this.wy[n] + ox * this.sn[n] + oy * this.cs[n]) * fy);
      if (jit) X += Math.round(Math.sin(this.time * 13 + j) * jit);
      if (X < 0 || X >= bw || Y < 0 || Y >= bh) continue;
      const at = Y * bw + X;
      buf[at] = T.leafColor[j];
      // 大幅弯曲时旋转后的像素网格会出现空隙，用相邻空位补一格。
      if (Math.abs(this.cum[n]) > 0.18 && Y + 1 < bh && buf[at + bw] === 0) buf[at + bw] = T.leafColor[j];
    }
  }

  drawBranches() {
    const T = this.T;
    const wood = this.spec.wood.map((c) => rgba(c));
    const fx = 1 + (1 - this.sy) * 0.6;
    const fy = this.sy;
    for (let i = 1; i < T.n; i++) {
      const p = T.parent[i];
      const x0 = this.baseX + this.wx[p] * fx;
      const y0 = this.groundY + this.wy[p] * fy;
      const x1 = this.baseX + this.wx[i] * fx;
      const y1 = this.groundY + this.wy[i] * fy;
      const t = T.thick[i];
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
      for (let s = 0; s <= steps; s++) {
        const cx = Math.round(x0 + ((x1 - x0) * s) / steps - (t - 1) / 2);
        const cy = Math.round(y0 + ((y1 - y0) * s) / steps - (t - 1) / 2);
        for (let a = 0; a < t; a++) {
          const c = t >= 3 && a === 0 ? wood[2] : t >= 2 && a === t - 1 ? wood[0] : wood[1];
          for (let b = 0; b < t; b++) this.put(cx + a, cy + b, c);
        }
      }
    }
  }

  draw() {
    if (!this.ready) return;
    const T = this.T;
    this.buf.fill(0);
    for (const p of T.rock) this.put(this.baseX + p.x, this.groundY + p.y, p.c);
    this.drawLeaves(T.back);
    this.drawBranches();
    for (const L of this.litter) this.put(L.x, L.y, L.c);
    this.drawLeaves(T.front);
    for (const p of this.particles) this.put(Math.round(p.x), Math.round(p.y), p.c);
    this.offCtx.putImageData(this.image, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.drawImage(this.off, 0, 0, this.bw * this.cell, this.bh * this.cell);
  }

  busy() {
    if (this.dragging || this.particles.length || performance.now() < this.gustUntil) return true;
    if (this.detached > 0 || (this.dropped > 0 && performance.now() - this.lastInput > 14000)) return true;
    if (Math.abs(this.sy - 1) > 1e-3 || Math.abs(this.syV) > 1e-3) return true;
    for (let i = 1; i < this.T.n; i++) if (Math.abs(this.tv[i]) > 2e-3 || Math.abs(this.th[i]) > 2e-3) return true;
    return false;
  }

  wake() {
    if (this.raf || !this.ready) return;
    this.last = performance.now();
    this.acc = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  frame(now) {
    this.raf = 0;
    let dt = Math.min(1 / 30, (now - this.last) / 1000);
    this.last = now;
    const busy = this.busy();
    if (!busy && this.idleOn) {
      // 只有轻风摆动时按约 30 帧绘制，降低耗电。
      this.acc += dt;
      if (this.acc < 1 / 31) { this.raf = requestAnimationFrame(this.frame); return; }
      dt = Math.min(1 / 30, this.acc);
      this.acc = 0;
    }
    this.step(dt);
    this.draw();
    if (busy || this.idleOn) this.raf = requestAnimationFrame(this.frame);
  }

  setVisible(on) {
    this.visible = on;
    if (on && this.ensure()) this.wake();
  }

  stats() {
    let lean = 0;
    if (this.ready) for (let i = 1; i < this.T.n; i++) if (Math.abs(this.cum[i]) > Math.abs(lean)) lean = this.cum[i];
    return {
      ready: this.ready, nodes: this.T?.n || 0, leaves: this.T?.m || 0, attached: this.ready ? this.T.m - this.detached : 0,
      falling: this.particles?.filter((p) => p.mode === 'fall').length || 0,
      flying: this.particles?.filter((p) => p.mode === 'wind').length || 0,
      flyingDir: this.particles?.filter((p) => p.mode === 'wind').reduce((s, p) => s + Math.sign(p.vx), 0) || 0,
      litter: this.litter?.length || 0, lean, wind: this.windNow, dir: this.dir, cssCell: this.cssCell,
      baseX: this.baseX, groundY: this.groundY, top: this.top, H: this.T?.H || 0, bbox: this.T?.bbox,
      litterSpan: this.litter?.length ? [Math.min(...this.litter.map((l) => l.x)), Math.max(...this.litter.map((l) => l.x))] : null,
    };
  }
}

// 挂载：茶树区进入视口才生成（首屏不做多余计算），离开视口停止绘制；尺寸变化时重建。
export function mountTeaTrees(root) {
  const zones = [...root.querySelectorAll('.tea-tree-zone[data-tree]')];
  if (!zones.length || typeof window === 'undefined') return [];
  const trees = zones.map((zone, index) => {
    const section = zone.closest('.season-chapter');
    const spec = TREE_SPECS[zone.dataset.tree];
    if (!section || !spec) return null;
    const tree = new PixelTeaTree(section, zone, spec, { dir: Number(zone.dataset.wind) || 1, seed: 97 + index * 131, chapterName: zone.dataset.name });
    (window.__teaTrees ||= {})[section.id] = tree;
    return tree;
  }).filter(Boolean);
  if (typeof IntersectionObserver === 'function') {
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries || []) {
        const tree = trees.find((t) => t.section === entry.target);
        tree?.setVisible(entry.isIntersecting);
      }
    }, { rootMargin: '80px 0px' });
    trees.forEach((t) => io.observe(t.section));
  }
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const tree = trees.find((t) => t.section === entry.target);
        if (tree?.ready) { tree.layout(); if (tree.visible) tree.wake(); }
      }
    });
    trees.forEach((t) => ro.observe(t.section));
  }
  if (typeof MutationObserver === 'function') {
    new MutationObserver(() => trees.forEach((t) => t.visible && t.wake())).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }
  return trees;
}
