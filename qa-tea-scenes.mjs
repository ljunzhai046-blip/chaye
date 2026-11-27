// 茶魂长卷错落排列 + 九卷循环动效的浏览器验证。
// 运行：node qa-tea-scenes.mjs    截图输出：.qa-tools/cache/scenes/
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, '.qa-tools', 'cache', 'scenes');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chromePath = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => existsSync(p));
assert(chromePath, '未找到 Chrome / Edge');

const chapters = ['green-tea', 'red-tea', 'puer-tea', 'oolong-tea', 'white-tea', 'rock-tea', 'yellow-tea', 'dark-tea', 'flower-tea'];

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
const profile = await mkdtemp(path.join(tmpdir(), 'chaye-scenes-'));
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
const shot = async (name) => {
  const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 72 });
  await writeFile(path.join(shots, `${name}.jpg`), Buffer.from(data, 'base64'));
};
await mkdir(shots, { recursive: true });
let passCount = 0;
const pass = (msg) => { passCount++; console.log(`  PASS ${msg}`); };

// 读取一卷的卡片几何与动效状态。
const inspect = (id) => js(`(async () => {
  const s = document.getElementById('${id}');
  s.scrollIntoView({ behavior: 'instant', block: 'start' });
  await new Promise((r) => setTimeout(r, 450));
  const strips = s.querySelector('.spirit-strips');
  const sr = strips.getBoundingClientRect();
  const cards = [...strips.children].map((el) => {
    const art = el.querySelector('img') || el;
    const r = art.getBoundingClientRect();
    const c = el.getBoundingClientRect();
    // 只检查中心落在可视区（手机底部横栏之上）的卡片；视口外的点 elementFromPoint 取不到。
    const cy = r.top + r.height / 2;
    const inView = cy > 0 && cy < innerHeight - 70;
    const hit = inView ? document.elementFromPoint(r.left + r.width / 2, cy) : null;
    return { left: r.left, right: r.right, top: r.top, w: r.width, h: r.height, cardTop: c.top, hitOk: !inView || (!!hit && el.contains(hit)) };
  });
  const geometry = { stripsLeft: sr.left, stripsRight: sr.right, sectionH: s.getBoundingClientRect().height };
  const scenes = [];
  for (const sc of s.querySelectorAll('.tea-scene')) {
    // 长章节（手机）里小景可能在视口外：先滚到小景处，验证进入视口即播放。
    const before = sc.getBoundingClientRect();
    if (before.bottom < 0 || before.top > innerHeight) {
      sc.scrollIntoView({ behavior: 'instant', block: 'center' });
      await new Promise((r) => setTimeout(r, 450));
    }
    const svg = sc.querySelector('svg');
    const r = sc.getBoundingClientRect();
    scenes.push({
      name: sc.dataset.scene, playing: sc.classList.contains('is-playing'),
      running: sc.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length,
      smil: svg.querySelectorAll('animateMotion, animate').length, smilPaused: svg.animationsPaused(), t: svg.getCurrentTime(),
      w: r.width, h: r.height, pe: getComputedStyle(sc).pointerEvents,
    });
  }
  const cols = getComputedStyle(strips).gridTemplateColumns.split(' ').length;
  const land = s.querySelector('animateMotion[data-land]')?.getAttribute('keyPoints') || '';
  return { cards, scenes, cols, ...geometry, vh: innerHeight, land };
})()`);

try {
  for (const [label, width, height, mobile] of [['desktop', 1440, 900, false], ['wide', 1920, 1080, false], ['mobile', 390, 844, true]]) {
    console.log(`${label} ${width}×${height}`);
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
    await open(`${base}/?intro=off&view=${label}#green-tea`);
    await sleep(600);
    for (const [index, id] of chapters.entries()) {
      const info = await inspect(id);
      const { cards } = info;
      // 1. 所有卡片（含叶纹占位）牌面同宽同高。
      const w0 = cards[0].w;
      const h0 = cards[0].h;
      assert(cards.every((c) => Math.abs(c.w - w0) < 1.5 && Math.abs(c.h - h0) < 1.5), `${id} 卡片尺寸不一致：${JSON.stringify(cards.map((c) => [Math.round(c.w), Math.round(c.h)]))}`);
      assert(cards.every((c) => c.hitOk), `${id} 卡片中心被遮挡`);
      if (!mobile) {
        // 2. 六个卡槽；奇数卷从最左起，偶数卷从最右起；高低错落。
        assert.equal(info.cols, 6, `${id} 卡槽数`);
        const odd = index % 2 === 0;
        if (odd) assert(Math.abs(cards[0].left - info.stripsLeft) < 2, `${id} 应从最左开始`);
        else assert(Math.abs(cards[0].right - info.stripsRight) < 2, `${id} 应从最右开始`);
        if (cards.length > 1) {
          const step = cards[1].left - cards[0].left;
          assert(odd ? step > 0 : step < 0, `${id} 排列方向错误`);
        }
        const tops = cards.map((c) => Math.round(c.top));
        assert(new Set(tops).size === Math.min(cards.length, 6) || cards.length === 1, `${id} 未错落：${tops}`);
        assert(info.sectionH <= info.vh + 2, `${id} 超出一屏：${Math.round(info.sectionH)} > ${info.vh}`);
      }
      // 3. 动效：可见时 CSS 动画与 SMIL 都在播放，且不拦截点击。
      for (const sc of info.scenes) {
        assert(sc.playing, `${id}/${sc.name} 未标记播放`);
        assert(sc.running > 0, `${id}/${sc.name} 无运行中的 CSS 动画`);
        if (sc.smil) assert(!sc.smilPaused, `${id}/${sc.name} SMIL 被暂停`);
        assert.equal(sc.pe, 'none');
        assert(sc.w >= (mobile ? 180 : 250), `${id}/${sc.name} 尺寸过小：${Math.round(sc.w)}`);
      }
      if (id === 'puer-tea') assert(info.land && info.land !== '0;.72;.72;1', '蜻蜓落点未按路径长度校准');
      await shot(`${label}-${String(index + 1).padStart(2, '0')}-${id}-a`);
      const t0 = info.scenes.find((s) => s.smil)?.t;
      await sleep(3000);
      await shot(`${label}-${String(index + 1).padStart(2, '0')}-${id}-b`);
      if (t0 !== undefined) {
        const t1 = await js(`document.querySelector('#${id} .tea-scene svg animateMotion, #${id} .tea-scene svg animate')?.ownerSVGElement.getCurrentTime()`);
        assert(t1 - t0 > 2, `${id} SMIL 时间未推进`);
      }
      pass(`${id}：${cards.length} 张卡${mobile ? '' : `，${info.cols} 槽，${index % 2 === 0 ? '左起' : '右起'}，卡 ${Math.round(w0)}×${Math.round(h0)}，章节高 ${Math.round(info.sectionH)}/${info.vh}`}；小景 ${info.scenes.map((s) => `${s.name}(${s.running} 动画${s.smil ? '+SMIL' : ''}, ${Math.round(s.w)}px)`).join('、')}`);
    }
    if (label === 'desktop') {
      // 4. 离开视口的小景暂停；「静止画卷」暂停全部，再次点击恢复。
      const off = await js(`(async () => {
        document.getElementById('flower-tea').scrollIntoView({ behavior: 'instant' });
        await new Promise((r) => setTimeout(r, 450));
        const g = document.querySelector('#green-tea .tea-scene');
        return { playing: g.classList.contains('is-playing'), smilPaused: g.querySelector('svg').animationsPaused() };
      })()`);
      assert(!off.playing && off.smilPaused, '离开视口后应暂停');
      const toggled = await js(`(async () => {
        const btn = document.getElementById('motion-toggle');
        btn.click();
        await new Promise((r) => setTimeout(r, 200));
        const sc = document.querySelector('#flower-tea .tea-scene');
        const paused = !sc.classList.contains('is-playing') && sc.getAnimations({ subtree: true }).every((a) => a.playState !== 'running');
        btn.click();
        await new Promise((r) => setTimeout(r, 200));
        return { paused, resumed: sc.classList.contains('is-playing') };
      })()`);
      assert(toggled.paused && toggled.resumed, '「静止画卷」未能暂停/恢复小景');
      pass('离开视口自动暂停；「静止画卷」可暂停并恢复全部小景');
    }
  }
  assert.deepEqual(errors, [], `页面错误：\n${errors.join('\n')}`);
  pass('全程无页面脚本错误');
  console.log(`\nPASS ${passCount} 项。截图：${shots}`);
} finally {
  ws.close();
  chrome.kill();
  server.kill();
  await sleep(300);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
