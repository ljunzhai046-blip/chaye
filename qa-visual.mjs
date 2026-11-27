// 首屏地图主视觉 / 卷轴导航 / 天气画布的浏览器验证：断言原有功能未变，并输出截图。
// 运行：node qa-visual.mjs    截图输出：.qa-tools/cache/visual/
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, '.qa-tools', 'cache', 'visual');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chromePath = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => existsSync(p));
assert(chromePath, '未找到 Chrome / Edge');

/* ---------------- 本地服务与 Chrome ---------------- */
const server = spawn(process.execPath, [path.join(here, 'tea-atlas', 'server.mjs')], { env: { ...process.env, PORT: '0' } });
const base = await new Promise((resolve, reject) => {
  let buf = '';
  server.stdout.on('data', (d) => {
    buf += d;
    const m = buf.match(/Local: (http:\/\/[\d.]+:\d+)/);
    if (m) resolve(m[1]);
  });
  server.on('exit', () => reject(new Error('服务启动失败')));
  setTimeout(() => reject(new Error('服务启动超时')), 8000);
});
const profile = await mkdtemp(path.join(tmpdir(), 'chaye-visual-'));
const chrome = spawn(chromePath, [
  '--headless=new',
  '--remote-debugging-port=0',
  '--remote-allow-origins=*',
  `--user-data-dir=${profile}`,
  '--hide-scrollbars',
  '--no-first-run',
  '--no-default-browser-check',
  'about:blank',
]);
let port = 0;
for (let i = 0; i < 100 && !port; i++) {
  await sleep(100);
  try {
    port = Number((await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]);
  } catch {
    /* 等待 */
  }
}
assert(port, 'Chrome 远程调试端口未就绪');
const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => {
  ws.onopen = r;
  ws.onerror = j;
});
let seq = 0;
const pending = new Map();
const listeners = new Set();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const p = pending.get(m.id);
    pending.delete(m.id);
    m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result);
  } else listeners.forEach((fn) => fn(m));
};
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
const errors = [];
listeners.add((m) => {
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) {
    const text = m.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
    if (/weather-fx|intro|scenery/i.test(text)) errors.push(text);
  }
});
await send('Page.enable');
await send('Runtime.enable');
const js = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
async function waitFor(expression, timeout, label) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await js(expression)) return Date.now() - start;
    await sleep(60);
  }
  throw new Error(`等待超时（${timeout}ms）：${label || expression}`);
}
await mkdir(shots, { recursive: true });
const shot = async (name) => {
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile(path.join(shots, `${name}.png`), Buffer.from(data, 'base64'));
};
const viewport = async (width, height, mobile = false) => {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
  await send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
};
async function open(url) {
  const loaded = new Promise((r) => {
    const fn = (m) => {
      if (m.method === 'Page.loadEventFired') {
        listeners.delete(fn);
        r();
      }
    };
    listeners.add(fn);
  });
  await send('Page.navigate', { url });
  await loaded;
}
async function clickSelector(selector) {
  const box = await js(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  for (const type of ['mousePressed', 'mouseReleased'])
    await send('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: 1 });
}
const setWeather = (value) =>
  js(`(() => { const s = document.querySelector('#weather-choice'); s.value = '${value}'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
/** 画布上不透明像素的比例（天气是否真的画出来了） */
const canvasInk = () =>
  js(`(() => {
    const c = document.querySelector('.weather-fx'); if (!c) return -1;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0, all = 0;
    for (let i = 3; i < d.length; i += 4 * 16) { all++; if (d[i] > 6) n++; }
    return n / all;
  })()`);
const scrollTo = async (selector) => {
  await js(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({ behavior: 'instant' })`);
  await sleep(700);
};

const results = [];
const pass = (msg) => {
  results.push(msg);
  console.log('  PASS', msg);
};

try {
  /* ============ 1. 桌面首屏 ============ */
  console.log('桌面 1600×900');
  await viewport(1600, 900);
  await open(`${base}/?intro=off`);
  await waitFor(`document.querySelectorAll('.province-path').length === 34`, 8000, '地图渲染');
  assert(await js(`document.documentElement.classList.contains('scene-in')`), '无开场时应直接触发入场');
  await sleep(500);
  await shot('d0-entrance-mid'); // 卷轴展开、地图墨晕的中间帧
  assert(await js(`!!document.querySelector('.map-halo .map-compass') && !!document.querySelector('.map-seal')`));
  assert.equal(await js(`getComputedStyle(document.querySelector('.map-halo')).pointerEvents`), 'none');
  await sleep(2300); // 墨晕入场 + 卷轴展开
  await shot('d1-hero-sunny');
  const mapBox = await js(`(() => { const r = document.querySelector('#china-map').getBoundingClientRect(); return { w: r.width, h: r.height }; })()`);
  // 上一版 1600×900 下地图约 888×594（实际图形高 594）；本版应明显更大，且底部筛选仍在首屏内
  assert(mapBox.h >= 660, `地图应放大，实际高 ${Math.round(mapBox.h)}`);
  const filtersBottom = await js(`document.querySelector('.atlas-filters').getBoundingClientRect().bottom`);
  assert(filtersBottom <= 900, `茶类筛选应留在首屏内，实际底边 ${Math.round(filtersBottom)}`);
  pass(`地图主视觉就绪：地图放大到 ${Math.round(mapBox.w)}×${Math.round(mapBox.h)}（上一版高 594），筛选栏仍在首屏内；装饰层不拦截点击`);

  // 悬停茶名环：真实鼠标移入省份，检查可读性
  const hoverPoint = await js(`(() => {
    const path = document.querySelector('.province-path[data-name="云南省"]');
    const r = path.getBoundingClientRect();
    for (let fy = .3; fy <= .7; fy += .1) for (let fx = .3; fx <= .7; fx += .1) {
      const x = r.left + r.width * fx, y = r.top + r.height * fy;
      if (document.elementFromPoint(x, y) === path) return { x, y };
    }
    return null;
  })()`);
  assert(hoverPoint, '未找到云南省内部的悬停点');
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hoverPoint.x - 40, y: hoverPoint.y - 40 });
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hoverPoint.x, y: hoverPoint.y });
  await waitFor(`!document.querySelector('#tea-orbit').hidden && document.querySelectorAll('#tea-orbit .orbit-name').length > 0`, 2000, '茶名环出现');
  await sleep(450);
  await shot('d1b-hover-orbit');
  const orbit = await js(`(() => {
    const lum = (c) => { const [r, g, b] = c.match(/[\\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
    const names = [...document.querySelectorAll('#tea-orbit .orbit-name')];
    const ratios = names.map(el => { const s = getComputedStyle(el); const a = lum(s.color), b = lum(s.backgroundColor); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); });
    return { count: names.length, minRatio: Math.min(...ratios), size: parseFloat(getComputedStyle(names[0]).fontSize) };
  })()`);
  assert(orbit.minRatio >= 7, `茶名对比度应 ≥ 7:1（WCAG AAA），实际 ${orbit.minRatio.toFixed(1)}`);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 20, y: 880 });
  await waitFor(`document.querySelector('#tea-orbit').hidden`, 2000, '移出后茶名环隐藏');
  pass(`悬停省份显示 ${orbit.count} 个茶名小签，字号 ${orbit.size}px，最低对比度 ${orbit.minRatio.toFixed(1)}:1；移出后隐藏`);

  // 卷轴导航
  assert.equal(await js(`document.querySelectorAll('.chapter-nav a').length`), 12);
  assert.equal(await js(`getComputedStyle(document.querySelector('.chapter-nav'), '::before').display`), 'block');
  assert.equal(await js(`getComputedStyle(document.querySelector('.chapter-nav a.active span')).backgroundColor`), 'rgb(167, 68, 50)');
  pass('右侧导航为立轴样式：12 个章节入口，当前章节为朱砂印高亮');

  // 省份点击 → 详情弹窗（原功能）
  await clickSelector('.province-path[data-name="浙江省"]');
  await waitFor(`document.querySelector('#detail-dialog').open`, 3000, '省份详情弹窗');
  await js(`document.querySelector('.dialog-close').click()`);
  await waitFor(`!document.querySelector('#detail-dialog').open`, 3000, '关闭弹窗');
  pass('点击省份仍弹出产区名录，关闭正常');

  // 茶类筛选 → 地图配色（原功能）
  const before = await js(`document.querySelector('.province-path[data-name="福建省"]').style.fill`);
  await js(`[...document.querySelectorAll('#type-filters .type-btn')].find(b => b.textContent.includes('红茶')).click()`);
  await sleep(300);
  const after = await js(`document.querySelector('.province-path[data-name="福建省"]').style.fill`);
  assert.notEqual(before, after, '筛选后地图配色应变化');
  await js(`[...document.querySelectorAll('#type-filters .type-btn')].find(b => b.textContent.includes('全部')).click()`);
  await sleep(300);
  assert.equal(await js(`document.querySelector('.province-path[data-name="福建省"]').style.fill`), before);
  pass('茶类筛选仍会改变地图配色，恢复“全部”后还原');

  /* ============ 2. 天气 ============ */
  assert(await js(`document.querySelector('#weather-layer').classList.contains('fx-on')`), '天气画布应启用');
  assert.equal(await js(`window.__weatherFx.scene`), 'sunny');
  assert(await js(`window.__weatherFx.running`), '首屏可见时天气应在播放');
  assert(await js(`getComputedStyle(document.querySelector('.weather-fx')).maskImage.includes('radial-gradient')`), '地图区域应有遮罩留白');
  const names = { sunny: '晴天', cloudy: '阴天', rain: '雨天', snow: '雪天' };
  const inks = {};
  for (const scene of ['sunny', 'cloudy', 'rain', 'snow']) {
    await setWeather(scene);
    await sleep(1600);
    assert.equal(await js(`document.querySelector('#weather-layer').dataset.weather`), scene);
    assert.equal(await js(`window.__weatherFx.scene`), scene);
    assert.equal(await js(`document.querySelector('#weather-name').textContent`), names[scene]);
    inks[scene] = await canvasInk();
    assert(inks[scene] > 0.05, `${scene} 画布应有内容`);
    await shot(`d2-weather-${scene}`);
  }
  pass(`四种天气切换正常，页眉标签同步；画布覆盖率 晴 ${inks.sunny.toFixed(2)} / 阴 ${inks.cloudy.toFixed(2)} / 雨 ${inks.rain.toFixed(2)} / 雪 ${inks.snow.toFixed(2)}`);

  // 静止画卷（原功能）：停止飘落粒子，保留色调
  await js(`document.querySelector('#motion-toggle').click()`);
  await sleep(300);
  assert(await js(`document.body.classList.contains('motion-paused') && !window.__weatherFx.running`));
  assert(await canvasInk() > 0.05, '静止时仍保留天气色调');
  await shot('d3-weather-snow-still');
  await js(`document.querySelector('#motion-toggle').click()`);
  await sleep(300);
  assert(await js(`!document.body.classList.contains('motion-paused') && window.__weatherFx.running`));
  pass('“静止画卷”暂停天气动画并保留色调，再次点击恢复播放');
  await setWeather('sunny');

  /* ============ 3. 卷轴在后续章节 ============ */
  await clickSelector('.chapter-nav a[href="#collection"]');
  await waitFor(`location.hash === '#collection' && scrollY > 300`, 4000, '导航跳转图鉴');
  await waitFor(`document.querySelector('.chapter-nav a.active')?.hash === '#collection'`, 4000, '高亮跟随');
  const heroPos = await js(`(() => { const r = document.querySelector('#atlas').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, scrollY, inner: innerHeight }; })()`);
  try {
    await waitFor(`!window.__weatherFx.running`, 2000, '离开首屏后天气应停止绘制');
  } catch (error) {
    const finalPos = await js(`(() => { const r = document.querySelector('#atlas').getBoundingClientRect(); const c = document.querySelector('#collection').getBoundingClientRect(); return { heroBottom: r.bottom, collectionTop: c.top, scrollY }; })()`);
    throw new Error(`${error.message}；跳转时 ${JSON.stringify(heroPos)}，最终 ${JSON.stringify(finalPos)}`);
  }
  await shot('d4-collection');
  pass('点击卷轴导航跳转图鉴，朱砂印高亮跟随；离开首屏后天气停止绘制');
  for (const id of ['green-tea', 'rock-tea', 'brew']) {
    await scrollTo(`#${id}`);
    await waitFor(`document.querySelector('.chapter-nav a.active')?.hash === '#${id}'`, 4000, `${id} 高亮`);
    await shot(`d5-${id}`);
  }
  pass('茶类章节与“一盏”页均沿用卷轴导航，高亮正确');
  await scrollTo('#atlas');
  await waitFor(`window.__weatherFx.running`, 3000, '回到首屏恢复天气');
  pass('回到首屏天气恢复播放');

  /* ============ 4. 开场衔接 ============ */
  await open(`${base}/?t=intro`);
  assert(await js(`!document.documentElement.classList.contains('scene-in')`), '开场期间不应提前入场');
  await js('window.__teaIntro.skip()');
  await waitFor(`document.documentElement.classList.contains('scene-in')`, 3000, '黑幕褪去时入场');
  await waitFor(`!document.getElementById('tea-intro')`, 6000, '开场结束');
  await waitFor(`document.querySelector('.weather-fx').classList.contains('is-ready')`, 2000, '天气画布显现');
  await sleep(800);
  await shot('d6-after-intro');
  pass('开场黑幕褪去时触发地图墨晕与卷轴展开，天气画布随后淡入');

  /* ============ 5. 1280×720 小屏桌面 ============ */
  await viewport(1280, 720);
  await open(`${base}/?intro=off&t=small`);
  await waitFor(`document.querySelectorAll('.province-path').length === 34`, 8000);
  await sleep(2300);
  await shot('d7-hero-1280');
  const navFits = await js(`(() => { const r = document.querySelector('.chapter-nav').getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; })()`);
  assert(navFits, '1280×720 下卷轴应完整显示在视口内');
  pass('1280×720 下首屏与卷轴完整显示');

  /* ============ 6. 手机 ============ */
  console.log('手机 390×844');
  await viewport(390, 844, true);
  await open(`${base}/?intro=off&t=mobile`);
  await waitFor(`document.querySelectorAll('.province-path').length === 34`, 8000);
  await setWeather('rain');
  await sleep(2300);
  await shot('m1-hero-rain');
  assert.equal(await js(`getComputedStyle(document.querySelector('.chapter-nav')).position`), 'fixed');
  assert.equal(await js(`getComputedStyle(document.querySelector('.chapter-nav'), '::after').display`), 'none');
  assert.equal(await js(`getComputedStyle(document.querySelector('.scroll-cord')).display`), 'none');
  await scrollTo('#green-tea');
  await shot('m2-green-tea');
  pass('手机端导航保持底部横栏（宣纸 + 朱砂印），首屏雨景正常');

  /* ============ 7. 减少动态效果 ============ */
  await viewport(1600, 900);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await open(`${base}/?intro=off&t=reduced`);
  await waitFor(`document.querySelectorAll('.province-path').length === 34`, 8000);
  await sleep(500);
  assert(await js(`document.body.classList.contains('motion-paused') && !window.__weatherFx.running`));
  assert(await js(`document.querySelector('.weather-fx').classList.contains('is-ready')`));
  assert.equal(await js(`getComputedStyle(document.querySelector('.chapter-nav')).animationName`), 'none');
  pass('减少动态效果：天气为静态画面，卷轴与地图不播放入场动画');
  await send('Emulation.setEmulatedMedia', { features: [] });

  assert.deepEqual(errors, [], `页面脚本错误：\n${errors.join('\n')}`);
  pass('全程无页面脚本错误');
  console.log(`\nPASS ${results.length} 项。截图：${shots}`);
} finally {
  ws.close();
  chrome.kill();
  server.kill();
  await sleep(300);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
