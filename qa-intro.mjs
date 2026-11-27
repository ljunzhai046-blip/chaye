// 开场粒子动画的浏览器验证：自动启动本地服务与无头 Chrome，分阶段截图并断言状态。
// 运行：node qa-intro.mjs    截图输出：.qa-tools/cache/intro/
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, '.qa-tools', 'cache', 'intro');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chromePath = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => existsSync(p));
assert(chromePath, '未找到 Chrome / Edge');

/* ---------------- 本地服务 ---------------- */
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

/* ---------------- Chrome ---------------- */
const profile = await mkdtemp(path.join(tmpdir(), 'chaye-intro-'));
const chrome = spawn(chromePath, [
  '--headless=new',
  '--remote-debugging-port=0',
  '--remote-allow-origins=*',
  `--user-data-dir=${profile}`,
  '--hide-scrollbars',
  '--no-first-run',
  '--no-default-browser-check',
  '--window-size=1440,900',
  'about:blank',
]);
let port = 0;
for (let i = 0; i < 100 && !port; i++) {
  await sleep(100);
  try {
    port = Number((await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]);
  } catch {
    /* 等待 Chrome 写出端口 */
  }
}
assert(port, 'Chrome 远程调试端口未就绪');
const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = targets.find((t) => t.type === 'page');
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
    if (/intro/i.test(text)) errors.push(text);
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
    await sleep(50);
  }
  throw new Error(`等待超时（${timeout}ms）：${label || expression}`);
}
await mkdir(shots, { recursive: true });
async function shot(name) {
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile(path.join(shots, `${name}.png`), Buffer.from(data, 'base64'));
}
async function viewport(width, height, mobile = false) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
  await send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
}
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
async function click(x, y) {
  for (const type of ['mousePressed', 'mouseReleased'])
    await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
}
async function key(k, code, keyCode) {
  for (const type of ['keyDown', 'keyUp'])
    await send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: keyCode });
}
const phase = () => js('window.__teaIntro && window.__teaIntro.phase');
/** 画布上发光像素集中在中央区域的比例：成字后应高 */
const centreRatio = () =>
  js(`(() => {
    const c = document.querySelector('.tea-intro__canvas');
    if (!c) return null;
    const g = c.getContext('2d'), w = c.width, h = c.height, d = g.getImageData(0, 0, w, h).data;
    let inside = 0, all = 0;
    const mx = innerWidth < 700 ? .04 : .14; // 窄屏文字本身占屏宽约 82%
    const x0 = w * mx, x1 = w * (1 - mx), y0 = h * .26, y1 = h * .74;
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
      const a = d[(y * w + x) * 4 + 3]; all += a;
      if (x >= x0 && x < x1 && y >= y0 && y < y1) inside += a;
    }
    return { ratio: all ? inside / all : 0, total: all };
  })()`);

const results = [];
const pass = (msg) => {
  results.push(msg);
  console.log('  PASS', msg);
};

try {
  /* ============ 1. 桌面完整流程 ============ */
  console.log('桌面 1440×900 完整流程');
  await viewport(1440, 900);
  await open(`${base}/`);
  assert.equal(await phase(), 'gather');
  assert(await js(`document.documentElement.classList.contains('intro-on') && !!document.getElementById('tea-intro')`));
  assert(await js(`document.querySelector('.site-header').inert && document.querySelector('main').inert`), '开场期间页面应不可交互');
  assert.equal(await js(`getComputedStyle(document.documentElement).overflow`), 'hidden');
  assert.equal(await js(`getComputedStyle(document.getElementById('tea-intro')).backgroundColor`), 'rgb(0, 0, 0)');
  const count = await js('window.__teaIntro.count');
  assert(count >= 1000, `粒子数 ${count}`);
  pass(`开场层就绪：纯黑背景，${count} 个粒子，页面锁定滚动与交互`);

  const fps = await js(`new Promise(r => { let n = 0; const t = performance.now(); const f = () => { n++; performance.now() - t < 1000 ? requestAnimationFrame(f) : r(n); }; requestAnimationFrame(f); })`);
  console.log(`  INFO 汇聚阶段帧率（无头软件渲染，仅供参考）：${fps} fps`);
  await shot('d1-gather-early');
  await sleep(900);
  await shot('d2-gather-swirl');
  const swirl = await centreRatio();
  await sleep(900);
  await shot('d3-gather-late');

  const gatherMs = await waitFor(`window.__teaIntro.phase === 'tea'`, 12000, '汇聚成 TEA');
  pass(`粒子盘旋汇聚成 TEA（再等待 ${(gatherMs / 1000).toFixed(1)}s 进入成字状态）`);
  await sleep(1100);
  await shot('d4-TEA');
  const tea = await centreRatio();
  assert(tea.ratio > 0.9, `TEA 应集中在屏幕中央，实际 ${tea.ratio.toFixed(3)}`);
  assert(tea.ratio > swirl.ratio, '成字后应比盘旋时更集中');
  assert(await js(`document.querySelector('.tea-intro__hint').classList.contains('is-visible') && document.querySelector('.tea-intro__hint').textContent.includes('轻触继续')`));
  pass(`TEA 居中成形（中央亮度占比 盘旋 ${swirl.ratio.toFixed(2)} → 成字 ${tea.ratio.toFixed(2)}），提示“轻触继续”出现`);

  await click(720, 450);
  assert.equal(await phase(), 'morph');
  await sleep(320);
  await shot('d5-scatter');
  const scatter = await centreRatio();
  assert(scatter.ratio < tea.ratio - 0.05, `点击后粒子应被打散，实际 ${scatter.ratio.toFixed(3)}`);
  const morphMs = await waitFor(`window.__teaIntro.phase === 'chaye'`, 5000, '重组为 茶叶');
  await sleep(1000);
  await shot('d6-chaye');
  const chaye = await centreRatio();
  assert(chaye.ratio > 0.9, `茶叶 应集中在屏幕中央，实际 ${chaye.ratio.toFixed(3)}`);
  assert(await js(`document.querySelector('.tea-intro__hint').textContent.includes('轻触进入')`));
  pass(`点击打散（中央占比降到 ${scatter.ratio.toFixed(2)}），约 ${((morphMs + 320) / 1000).toFixed(1)}s 内重组为“茶叶”（${chaye.ratio.toFixed(2)}）`);

  await click(720, 450);
  assert.equal(await phase(), 'dissolve');
  await sleep(1300);
  await shot('d7-dissolve');
  assert(await js(`document.getElementById('tea-intro').classList.contains('is-revealing')`), '黑幕应开始褪去');
  await sleep(1000);
  await shot('d8-reveal');
  const doneMs = await waitFor(`!document.getElementById('tea-intro')`, 6000, '开场层移除');
  await sleep(300);
  await shot('d9-site');
  assert(await js(`!document.documentElement.classList.contains('intro-on') && !document.documentElement.classList.contains('intro-lock')`));
  assert(await js(`!document.querySelector('.site-header').inert && !document.querySelector('main').inert`));
  assert.equal(await phase(), 'done');
  assert(await js(`document.querySelectorAll('.province-path').length === 34`), '首屏地图应已渲染');
  const scrolled = await js(`(window.scrollTo(0, 600), new Promise(r => setTimeout(() => r(scrollY), 100)))`);
  assert(scrolled > 0, '结束后页面应可滚动');
  await js('window.scrollTo(0, 0)');
  pass(`再次点击后粒子消散、黑幕褪去（约 ${((doneMs + 2300) / 1000).toFixed(1)}s），首屏地图可见，页面恢复滚动与交互`);

  /* ============ 2. 深链与参数跳过 ============ */
  console.log('跳过规则');
  await open(`${base}/?t=deep#collection`);
  await sleep(200);
  assert(await js(`!document.getElementById('tea-intro') && !document.documentElement.classList.contains('intro-on')`));
  pass('带章节锚点（#collection）打开时不播放开场');
  await open(`${base}/?intro=off`);
  await sleep(200);
  assert(await js(`!document.getElementById('tea-intro')`));
  pass('?intro=off 时不播放开场');
  await open(`${base}/?t=atlas#atlas`);
  assert.equal(await phase(), 'gather');
  pass('#atlas 首屏锚点仍播放开场');

  /* ============ 3. Esc 跳过 ============ */
  await sleep(800);
  await key('Escape', 'Escape', 27);
  assert.equal(await phase(), 'dissolve');
  await waitFor(`!document.getElementById('tea-intro')`, 6000, 'Esc 后开场层移除');
  pass('汇聚途中按 Esc 直接消散并进入网站');

  /* ============ 4. 键盘推进 ============ */
  await open(`${base}/?t=keys`);
  assert(await js(`document.activeElement === document.getElementById('tea-intro')`), '开场层应获得焦点');
  await key('Enter', 'Enter', 13); // 汇聚中回车：加速
  await waitFor(`window.__teaIntro.phase === 'tea'`, 6000, '加速汇聚');
  await key('Enter', 'Enter', 13);
  await waitFor(`window.__teaIntro.phase === 'chaye'`, 5000, '回车重组');
  await key(' ', 'Space', 32);
  await waitFor(`!document.getElementById('tea-intro')`, 6000, '空格进入网站');
  pass('键盘可操作：回车加速/继续，空格进入网站');

  /* ============ 5. 减少动态效果 ============ */
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await open(`${base}/?t=reduced`);
  await waitFor(`window.__teaIntro.phase === 'tea'`, 3500, '减少动态：TEA 淡入');
  await js('window.__teaIntro.next()');
  await waitFor(`window.__teaIntro.phase === 'chaye'`, 2000, '减少动态：茶叶');
  await js('window.__teaIntro.next()');
  await waitFor(`!document.getElementById('tea-intro')`, 4000, '减少动态：进入网站');
  pass('系统“减少动态效果”下改为原位淡入淡出，流程完整');
  await send('Emulation.setEmulatedMedia', { features: [] });

  /* ============ 6. 手机尺寸 ============ */
  console.log('手机 390×844');
  await viewport(390, 844, true);
  await open(`${base}/?t=mobile`);
  await waitFor(`window.__teaIntro.phase === 'tea'`, 12000, '手机 TEA');
  await sleep(900);
  await shot('m1-TEA');
  const mTea = await centreRatio();
  await js('window.__teaIntro.next(195, 422)');
  await waitFor(`window.__teaIntro.phase === 'chaye'`, 5000, '手机 茶叶');
  await sleep(900);
  await shot('m2-chaye');
  const mChaye = await centreRatio();
  assert(mTea.ratio > 0.85 && mChaye.ratio > 0.85, `手机端文字应居中：${mTea.ratio.toFixed(2)} / ${mChaye.ratio.toFixed(2)}`);
  await js('window.__teaIntro.next()');
  await waitFor(`!document.getElementById('tea-intro')`, 6000, '手机进入网站');
  await sleep(300);
  await shot('m3-site');
  pass(`手机端 TEA / 茶叶 居中（${mTea.ratio.toFixed(2)} / ${mChaye.ratio.toFixed(2)}），流程完整`);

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
