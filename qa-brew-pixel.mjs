// 终卷像素茶席的浏览器验证：选茶准备、最后 3 秒沸腾、出汤熄火、换茶重触发、响应式。
// 运行：node qa-brew-pixel.mjs    截图输出：.qa-tools/cache/brew/
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, '.qa-tools', 'cache', 'brew');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chromePath = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => existsSync(p));
assert(chromePath, '未找到 Chrome / Edge');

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
const profile = await mkdtemp(path.join(tmpdir(), 'chaye-brew-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', '--remote-allow-origins=*', `--user-data-dir=${profile}`, '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', 'about:blank']);
let port = 0;
for (let i = 0; i < 100 && !port; i++) {
  await sleep(100);
  try { port = Number((await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]); } catch { /* 等待 */ }
}
assert(port, 'Chrome 远程调试端口未就绪');
const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0;
const pending = new Map();
const listeners = new Set();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const p = pending.get(m.id); pending.delete(m.id);
    m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result);
  } else listeners.forEach((fn) => fn(m));
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++seq; pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});
const errors = [];
listeners.add((m) => {
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/favicon/.test(m.params.entry.url || '')) errors.push(m.params.entry.text);
});
await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
const js = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
const open = async (url) => {
  const loaded = new Promise((r) => { const fn = (m) => { if (m.method === 'Page.loadEventFired') { listeners.delete(fn); r(); } }; listeners.add(fn); });
  await send('Page.navigate', { url });
  await loaded;
};
const viewport = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
const shot = async (name) => {
  const clip = await js(`(() => { const r = document.querySelector('.brew-panel').getBoundingClientRect(); return { x: r.x, y: r.y + scrollY, width: r.width, height: r.height, scale: 1 }; })()`);
  const { data } = await send('Page.captureScreenshot', { format: 'png', clip, captureBeyondViewport: true });
  await writeFile(path.join(shots, `${name}.png`), Buffer.from(data, 'base64'));
};
const phase = () => js(`document.querySelector('#brew-pixel').dataset.phase`);
const waitPhase = async (want, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if ((await phase()) === want) return; await sleep(100); }
  throw new Error(`等待阶段 ${want} 超时，当前 ${await phase()}`);
};
// 统计画布中接近某颜色的像素数
const colorPixels = (rgb) => js(`(() => {
  const c = document.querySelector('#brew-pixel');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i]-${rgb[0]}) + Math.abs(d[i+1]-${rgb[1]}) + Math.abs(d[i+2]-${rgb[2]}) < 6) n++;
  return n;
})()`);
await mkdir(shots, { recursive: true });
let passCount = 0;
const pass = (msg) => { passCount++; console.log(`  PASS ${msg}`); };
const select = (type) => js(`(() => { const s = document.querySelector('#brew-type'); s.value = '${type}'; s.dispatchEvent(new Event('change')); })()`);

try {
  await viewport(1440, 900);
  await open(`${base}/?intro=off#brew`);
  await sleep(800);
  await js(`document.querySelector('#brew').scrollIntoView({ behavior: 'instant' })`);
  await sleep(500);

  // 布局：画布位于计时器右侧，并在面板内
  const geo = await js(`(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    const c = r('#brew-pixel'), t = r('#timer-display'), p = r('.brew-panel'), q = r('.brew-quote');
    const cv = document.querySelector('#brew-pixel');
    return { c: [c.left, c.top, c.right, c.bottom], tRight: t.right, p: [p.left, p.top, p.right, p.bottom], qTop: q.top, w: cv.width, h: cv.height, render: getComputedStyle(cv).imageRendering };
  })()`);
  assert(geo.c[0] >= geo.tRight, '画布应位于计时器右侧');
  assert(geo.c[2] <= geo.p[2] && geo.c[3] <= geo.qTop, '画布应在面板内、引言上方');
  assert.equal(geo.w % 120, 0, '画布按整数倍放大');
  assert.equal(geo.render, 'pixelated');
  pass(`桌面布局：画布 ${Math.round(geo.c[2] - geo.c[0])}×${Math.round(geo.c[3] - geo.c[1])}，位于计时器右侧`);

  // 选择绿茶：开盖投茶注水
  await select('绿茶');
  await sleep(1500);
  await shot('1-prep-leaves');
  await sleep(1800);
  await shot('2-prep-water');
  await waitPhase('ready', 6000);
  await sleep(1500);
  await shot('3-on-stove');
  assert(await colorPixels([255, 211, 92]) > 0, '炭火应可见');
  pass('选茶后完成开盖、投茶、注水并移上茶炉，炭火燃烧');

  // 开始计时（绿茶 20 秒）：前段不沸腾，最后 3 秒沸腾
  await js(`document.querySelector('#timer-start').click()`);
  await sleep(2000);
  assert.equal(await js(`document.querySelector('#brew-pixel').getAttribute('aria-label').includes('将沸')`), false);
  // 用 Runtime 推进：等到剩 2 秒
  const wait = await js(`(() => { const [m, s] = document.querySelector('#timer-display').textContent.split(':').map(Number); return m * 60 + s; })()`);
  await sleep((wait - 2) * 1000);
  await shot('4-boiling');
  assert(await js(`document.querySelector('#brew-pixel').getAttribute('aria-label').includes('将沸')`), '最后 3 秒应沸腾');
  pass('计时最后 3 秒壶嘴冒汽、壶盖跳动');

  // 计时结束：出汤
  await waitPhase('pour', 4000);
  await sleep(2600);
  await shot('5-pouring');
  await waitPhase('out', 5000);
  await waitPhase('done', 5000);
  await shot('6-done');
  assert.equal(await colorPixels([255, 211, 92]), 0, '火应熄灭');
  assert(await colorPixels([0xc4, 0xc8, 0x6a]) > 0, '杯中应有绿茶茶汤色');
  pass('计时结束：倒茶入杯，回炉，炉火熄灭');

  // 换红茶重新触发
  await select('红茶');
  assert.equal(await phase(), 'prep');
  await waitPhase('ready', 8000);
  await js(`document.querySelector('#timer-reset').click()`);
  await sleep(300);
  await shot('7-red-ready');
  pass('换茶后重新开始准备流程');

  // 响应式
  for (const [w, h] of [[1024, 800], [820, 1000], [390, 844]]) {
    await viewport(w, h);
    await sleep(500);
    await js(`document.querySelector('#brew-pixel').scrollIntoView({ behavior: 'instant', block: 'center' })`);
    await sleep(300);
    const r = await js(`(() => { const c = document.querySelector('#brew-pixel').getBoundingClientRect(); const p = document.querySelector('.brew-panel').getBoundingClientRect(); return { w: c.width, h: c.height, inside: c.left >= p.left - 0.5 && c.right <= p.right + 0.5, overflow: document.documentElement.scrollWidth > innerWidth }; })()`);
    assert(r.inside && !r.overflow && r.w >= 120, `${w}px 布局异常 ${JSON.stringify(r)}`);
    await shot(`8-viewport-${w}`);
    pass(`${w}px：画布 ${Math.round(r.w)}×${Math.round(r.h)}，无横向溢出`);
  }

  assert.deepEqual(errors, [], '控制台不应有错误');
  pass('控制台无报错');
  console.log(`PASS ${passCount} 项，截图位于 ${shots}`);
} finally {
  ws.close();
  chrome.kill();
  server.kill();
  await sleep(300);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
