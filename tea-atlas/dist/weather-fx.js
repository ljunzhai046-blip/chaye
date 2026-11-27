/*
  首屏天气画布 weather-fx.js —— 只负责“画”，天气切换、地区查询与自然声仍由 weather.js 负责。
  - 监听 #weather-layer 的 data-weather（sunny / cloudy / rain / snow），切换时约 0.6s 交叉淡化。
  - 地图区域由 scenery.css 的遮罩留出（只透出很淡一层），位置随地图实时计算。
  - 「静止画卷」或系统减少动态效果（body.motion-paused）：保留色调、光束与云雾的静态画面，不画飘落粒子。
  - 首屏不在视口、标签页隐藏、开场动画进行中时停止绘制。
  - 画布不可用时什么也不做，weather.js 原有的 CSS 粒子照常显示。
*/
const layer = document.querySelector('#weather-layer');
const hero = layer?.closest('.atlas-chapter');
const html = document.documentElement;

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);

/** 预渲染的柔和圆形贴图 */
function sprite(stops, size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

/* ---------------------------------------------------------------- 四种天气 */
function createScenes() {
  const mote = sprite([
    [0, 'rgba(255,236,180,1)'],
    [0.25, 'rgba(240,196,106,.8)'],
    [1, 'rgba(240,196,106,0)'],
  ]);
  const mistLight = sprite(
    [
      [0, 'rgba(226,232,231,.95)'],
      [0.5, 'rgba(220,227,227,.55)'],
      [1, 'rgba(220,227,227,0)'],
    ],
    128,
  );
  const mistDark = sprite(
    [
      [0, 'rgba(160,174,180,.6)'],
      [0.55, 'rgba(160,174,180,.25)'],
      [1, 'rgba(160,174,180,0)'],
    ],
    128,
  );
  // 浅色纸面上的雪需要一圈冷灰边才看得见（沿用原 CSS 雪花的描边思路）
  const flake = sprite([
    [0, 'rgba(255,255,255,1)'],
    [0.42, 'rgba(255,255,255,1)'],
    [0.56, 'rgba(103,131,148,.55)'],
    [0.72, 'rgba(103,131,148,.16)'],
    [1, 'rgba(103,131,148,0)'],
  ]);
  const bokeh = sprite([
    [0, 'rgba(255,255,255,.9)'],
    [0.6, 'rgba(240,246,250,.55)'],
    [0.85, 'rgba(103,131,148,.18)'],
    [1, 'rgba(103,131,148,0)'],
  ]);

  return {
    sunny: {
      rays: [],
      motes: [],
      init(W, H) {
        this.rays = Array.from({ length: 7 }, () => ({
          angle: rand(1.85, 2.6),
          width: rand(0.035, 0.09),
          len: H * rand(1.2, 1.8),
          alpha: rand(0.2, 0.34),
          ph: rand(0, TAU),
          sp: rand(0.05, 0.12),
        }));
        this.motes = Array.from({ length: Math.round((W * H) / 24000) }, () => ({
          x: rand(0, W),
          y: rand(0, H),
          r: rand(1.2, 3.4),
          a: rand(0.3, 0.75),
          vx: rand(-7, -2),
          vy: rand(-10, -3),
          ph: rand(0, TAU),
          sp: rand(0.6, 1.6),
        }));
      },
      update(dt, W, H) {
        for (const m of this.motes) {
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          if (m.y < -10) {
            m.y = H + 10;
            m.x = rand(0, W);
          }
          if (m.x < -10) m.x = W + 10;
        }
      },
      draw(ctx, W, H, t, w, still) {
        ctx.globalAlpha = w;
        // 右上角暖阳与左侧余晖
        let g = ctx.createRadialGradient(W * 0.97, H * 0.02, 0, W * 0.97, H * 0.02, Math.max(W, H) * 0.6);
        const breath = still ? 1 : 0.85 + 0.15 * Math.sin(t * 0.35);
        g.addColorStop(0, `rgba(255,214,128,${0.62 * breath})`);
        g.addColorStop(0.45, `rgba(255,230,176,${0.26 * breath})`);
        g.addColorStop(1, 'rgba(255,240,200,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        g = ctx.createRadialGradient(0, H * 0.62, 0, 0, H * 0.62, H * 0.6);
        g.addColorStop(0, 'rgba(255,238,178,.32)');
        g.addColorStop(1, 'rgba(255,238,178,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        // 光束
        const ox = W * 1.01;
        const oy = -H * 0.12;
        for (const r of this.rays) {
          const a = r.angle + (still ? 0 : Math.sin(t * r.sp + r.ph) * 0.03);
          const pulse = still ? 1 : 0.7 + 0.3 * Math.sin(t * r.sp * 2.3 + r.ph);
          const ex = ox + Math.cos(a) * r.len;
          const ey = oy + Math.sin(a) * r.len;
          const rg = ctx.createLinearGradient(ox, oy, ex, ey);
          rg.addColorStop(0, `rgba(255,220,140,${r.alpha * pulse})`);
          rg.addColorStop(0.55, `rgba(255,228,164,${r.alpha * 0.45 * pulse})`);
          rg.addColorStop(1, 'rgba(255,236,190,0)');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(ox + Math.cos(a - r.width / 2) * r.len, oy + Math.sin(a - r.width / 2) * r.len);
          ctx.lineTo(ox + Math.cos(a + r.width / 2) * r.len, oy + Math.sin(a + r.width / 2) * r.len);
          ctx.closePath();
          ctx.fill();
        }
        if (still) return;
        // 光中浮尘
        for (const m of this.motes) {
          const a = m.a * (0.55 + 0.45 * Math.sin(t * m.sp + m.ph)) * w;
          if (a < 0.02) continue;
          ctx.globalAlpha = a;
          const s = m.r * 4;
          ctx.drawImage(mote, m.x - s / 2, m.y - s / 2, s, s);
        }
      },
    },

    cloudy: {
      banks: [],
      init(W, H) {
        this.banks = Array.from({ length: 18 }, (_, i) => {
          const dark = i % 4 === 0;
          const h = H * rand(0.16, 0.34);
          return {
            dark,
            x: rand(-0.2, 1.2) * W,
            y: H * rand(0.04, 0.86),
            w: h * rand(2.2, 3.6),
            h,
            vx: -rand(4, 16) * (dark ? 0.6 : 1),
            a: dark ? rand(0.35, 0.6) : rand(0.45, 0.85),
          };
        });
      },
      update(dt, W) {
        for (const b of this.banks) {
          b.x += b.vx * dt;
          if (b.x + b.w / 2 < -40) b.x = W + b.w / 2 + 40;
        }
      },
      draw(ctx, W, H, t, w) {
        ctx.globalAlpha = w;
        let g = ctx.createLinearGradient(0, 0, W, 0);
        g.addColorStop(0, 'rgba(146,162,170,.34)');
        g.addColorStop(0.3, 'rgba(146,162,170,0)');
        g.addColorStop(0.7, 'rgba(146,162,170,0)');
        g.addColorStop(1, 'rgba(146,162,170,.34)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, 'rgba(136,152,160,.22)');
        g.addColorStop(0.45, 'rgba(136,152,160,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        for (const b of this.banks) {
          ctx.globalAlpha = b.a * w;
          ctx.drawImage(b.dark ? mistDark : mistLight, b.x - b.w / 2, b.y - b.h / 2, b.w, b.h);
        }
      },
    },

    rain: {
      drops: [],
      splashes: [],
      init(W, H) {
        this.drops = Array.from({ length: Math.round((W * H) / 6000) }, () => this.spawn({}, W, H, true));
        this.splashes = [];
      },
      spawn(d, W, H, anywhere = false) {
        d.z = Math.random() ** 1.6; // 远处的雨更多
        d.vy = 720 + d.z * 820;
        d.vx = -d.vy * 0.2; // 与原 CSS 雨一致：向左斜落
        d.len = 12 + d.z * 28;
        d.ground = H * (0.8 + d.z * 0.18);
        d.x = rand(0, W * 1.25);
        d.y = anywhere ? rand(-H * 0.2, d.ground) : rand(-H * 0.25, -10);
        return d;
      },
      update(dt, W, H) {
        for (const d of this.drops) {
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          if (d.y >= d.ground) {
            if (d.x > 0 && d.x < W && this.splashes.length < 90 && Math.random() < 0.55)
              this.splashes.push({ x: d.x, y: d.ground, z: d.z, t: 0, life: 0.35 + d.z * 0.25 });
            this.spawn(d, W, H);
          }
        }
        for (const s of this.splashes) s.t += dt;
        this.splashes = this.splashes.filter((s) => s.t < s.life);
      },
      draw(ctx, W, H, t, w, still) {
        ctx.globalAlpha = w;
        let g = ctx.createLinearGradient(0, 0, W, 0);
        g.addColorStop(0, 'rgba(92,122,136,.22)');
        g.addColorStop(0.3, 'rgba(92,122,136,0)');
        g.addColorStop(0.7, 'rgba(92,122,136,0)');
        g.addColorStop(1, 'rgba(92,122,136,.22)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        g = ctx.createLinearGradient(0, H * 0.62, 0, H);
        g.addColorStop(0, 'rgba(176,192,198,0)');
        g.addColorStop(1, 'rgba(170,188,195,.4)');
        ctx.fillStyle = g;
        ctx.fillRect(0, H * 0.62, W, H * 0.38);
        if (still) return;
        // 三层景深分批描边
        const k = 0.2; // vx / vy
        const norm = 1 / Math.hypot(k, 1);
        for (let layerIndex = 0; layerIndex < 3; layerIndex++) {
          const lo = layerIndex / 3;
          const hi = (layerIndex + 1) / 3;
          ctx.globalAlpha = w;
          ctx.strokeStyle = `rgba(62,104,122,${0.18 + layerIndex * 0.16})`;
          ctx.lineWidth = 0.7 + layerIndex * 0.55;
          ctx.beginPath();
          for (const d of this.drops) {
            if (d.z < lo || d.z >= hi) continue;
            ctx.moveTo(d.x, d.y);
            ctx.lineTo(d.x + k * d.len * norm, d.y - d.len * norm);
          }
          ctx.stroke();
        }
        // 溅落：涟漪 + 两粒水珠
        ctx.strokeStyle = 'rgba(62,104,122,.5)';
        ctx.fillStyle = 'rgba(62,104,122,.5)';
        ctx.lineWidth = 0.8;
        for (const s of this.splashes) {
          const p = s.t / s.life;
          const rx = (3 + s.z * 11) * p;
          ctx.globalAlpha = (1 - p) * (0.35 + s.z * 0.5) * w;
          ctx.beginPath();
          ctx.ellipse(s.x, s.y, rx, rx * 0.28, 0, 0, TAU);
          ctx.stroke();
          const hop = Math.sin(p * Math.PI) * (2 + s.z * 7);
          ctx.fillRect(s.x - rx * 0.9, s.y - hop, 1.2, 1.2);
          ctx.fillRect(s.x + rx * 0.8, s.y - hop * 0.8, 1.2, 1.2);
        }
      },
    },

    snow: {
      flakes: [],
      init(W, H) {
        this.flakes = Array.from({ length: Math.round((W * H) / 5200) }, () => {
          const z = Math.random() ** 1.4;
          const big = z > 0.93;
          return {
            z,
            big,
            x: rand(0, W),
            y: rand(-H * 0.1, H),
            size: big ? rand(12, 20) : 3 + z * 7,
            a: big ? rand(0.3, 0.45) : 0.55 + z * 0.4,
            vy: 14 + z * 44,
            vx: -(5 + z * 9),
            sway: 6 + z * 22,
            sw: rand(0.4, 1.1),
            ph: rand(0, TAU),
          };
        });
      },
      update(dt, W, H) {
        for (const f of this.flakes) {
          f.x += f.vx * dt;
          f.y += f.vy * dt;
          if (f.y > H + 20) {
            f.y = -20;
            f.x = rand(0, W * 1.15);
          }
          if (f.x < -40) f.x = W + 40;
        }
      },
      draw(ctx, W, H, t, w, still) {
        ctx.globalAlpha = w;
        let g = ctx.createRadialGradient(0, H, 0, 0, H, H * 0.75);
        g.addColorStop(0, 'rgba(208,224,236,.6)');
        g.addColorStop(1, 'rgba(208,224,236,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        g = ctx.createRadialGradient(W, H, 0, W, H, H * 0.75);
        g.addColorStop(0, 'rgba(208,224,236,.6)');
        g.addColorStop(1, 'rgba(208,224,236,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        g = ctx.createLinearGradient(0, 0, 0, H * 0.5);
        g.addColorStop(0, 'rgba(190,206,218,.22)');
        g.addColorStop(1, 'rgba(190,206,218,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H * 0.5);
        if (still) return;
        for (const f of this.flakes) {
          const x = f.x + Math.sin(t * f.sw + f.ph) * f.sway;
          ctx.globalAlpha = f.a * w;
          ctx.drawImage(f.big ? bokeh : flake, x - f.size / 2, f.y - f.size / 2, f.size, f.size);
        }
      },
    },
  };
}

/* ---------------------------------------------------------------- 主循环 */
function init() {
  const canvas = document.createElement('canvas');
  let ctx = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }
  if (!ctx) return;
  canvas.className = 'weather-fx';
  canvas.setAttribute('aria-hidden', 'true');
  layer.prepend(canvas);
  layer.classList.add('fx-on');

  const mapArea = hero.querySelector('.map-area');
  const scenes = createScenes();
  const weights = { sunny: 0, cloudy: 0, rain: 0, snow: 0 };
  let current = scenes[layer.dataset.weather] ? layer.dataset.weather : 'sunny';
  weights[current] = 1;

  let W = 1;
  let H = 1;
  let visible = true;
  let paused = document.body.classList.contains('motion-paused');
  let running = false;
  let raf = 0;
  let last = 0;
  let t = 0;

  function measure() {
    const rect = layer.getBoundingClientRect();
    W = Math.max(1, rect.width);
    H = Math.max(1, rect.height);
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const s of Object.values(scenes)) s.init(W, H);
    if (mapArea) {
      const m = mapArea.getBoundingClientRect();
      canvas.style.setProperty('--clear-x', `${m.left - rect.left + m.width / 2}px`);
      canvas.style.setProperty('--clear-y', `${m.top - rect.top + m.height / 2}px`);
      canvas.style.setProperty('--clear-rx', `${m.width * 0.56}px`);
      canvas.style.setProperty('--clear-ry', `${m.height * 0.6}px`);
    }
  }

  function render(dt, still) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);
    for (const [name, scene] of Object.entries(scenes)) {
      const target = name === current ? 1 : 0;
      weights[name] = still ? target : weights[name] + (target - weights[name]) * Math.min(1, dt * 4);
      if (weights[name] < 0.01) continue;
      if (!still) scene.update(dt, W, H);
      scene.draw(ctx, W, H, t, weights[name], still);
    }
    ctx.globalAlpha = 1;
    if (!canvas.classList.contains('is-ready')) canvas.classList.add('is-ready');
  }

  const live = () => visible && !paused && !document.hidden;

  function frame(now) {
    if (!live()) {
      running = false;
      return;
    }
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (html.classList.contains('intro-lock')) return; // 开场动画期间不画，留出性能
    t += dt;
    render(dt, false);
  }

  function sync() {
    if (live()) {
      if (!running) {
        running = true;
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    } else {
      running = false;
      cancelAnimationFrame(raf);
      if (paused) render(0, true);
    }
  }

  measure();
  if (paused) render(0, true);

  new MutationObserver(() => {
    const next = layer.dataset.weather;
    if (!scenes[next] || next === current) return;
    current = next;
    if (paused) render(0, true);
  }).observe(layer, { attributes: true, attributeFilter: ['data-weather'] });

  new MutationObserver(() => {
    const next = document.body.classList.contains('motion-paused');
    if (next === paused) return;
    paused = next;
    sync();
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  // 点导航跳到下一章时，首屏底边恰好停在视口顶边：零面积相交仍算“相交”，状态不翻转就不会回调。
  // 观察区上下各收 1px，贴边即视为离开。
  new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio > 0;
      sync();
    },
    { rootMargin: '-1px 0px' },
  ).observe(hero);
  document.addEventListener('visibilitychange', sync);

  let resizeTimer = 0;
  const ro = new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      measure();
      if (paused || !running) render(0, true);
    }, 120);
  });
  ro.observe(hero);
  if (mapArea) ro.observe(mapArea);

  // 供浏览器验证脚本读取
  window.__weatherFx = {
    get scene() {
      return current;
    },
    get running() {
      return running;
    },
  };
  sync();
}

if (layer && hero) {
  try {
    init();
  } catch (error) {
    console.warn('weather-fx.js: 天气画布未能启动，保留原 CSS 天气', error);
    layer.classList.remove('fx-on');
    layer.querySelector('.weather-fx')?.remove();
  }
}
