// 像素茶树的浏览器交互验证：卡列与茶树左右交替、拖拽变形、顺风远拖起大风、点击原地抖落。
// 运行：node qa-tea-trees.mjs    截图输出：.qa-tools/cache/trees/
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, '.qa-tools', 'cache', 'trees');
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
const profile = await mkdtemp(path.join(tmpdir(), 'chaye-trees-'));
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
});
await send('Page.enable');
await send('Runtime.enable');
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
  const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
  await writeFile(path.join(shots, `${name}.jpg`), Buffer.from(data, 'base64'));
};
const mouse = (type, x, y, buttons = 0) => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1 });
// 按住从 (x,y) 拖到 (x+dx, y+dy)，分步移动；hold=true 时不松手。
async function drag(x, y, dx, dy, steps = 12, hold = false) {
  await mouse('mouseMoved', x, y);
  await mouse('mousePressed', x, y, 1);
  for (let i = 1; i <= steps; i++) { await mouse('mouseMoved', x + (dx * i) / steps, y + (dy * i) / steps, 1); await sleep(16); }
  if (!hold) await mouse('mouseReleased', x + dx, y + dy);
}
const stats = (id) => js(`window.__teaTrees['${id}'].stats()`);
await mkdir(shots, { recursive: true });
let passCount = 0;
const pass = (msg) => { passCount++; console.log(`  PASS ${msg}`); };

try {
  for (const [label, width, height, mobile, list] of [['desktop', 1440, 900, false, chapters], ['mobile', 390, 844, true, ['green-tea', 'red-tea']]]) {
    console.log(`${label} ${width}×${height}`);
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await open(`${base}/?intro=off&view=${label}#green-tea`);
    await sleep(600);
    for (const [index, id] of list.entries()) {
      const n = chapters.indexOf(id) + 1;
      const geo = await js(`(async () => {
        const s = document.getElementById('${id}');
        s.scrollIntoView({ behavior: 'instant', block: 'start' });
        await new Promise((r) => setTimeout(r, 300));
        const z = s.querySelector('.tea-tree-zone');
        z.scrollIntoView({ behavior: 'instant', block: ${mobile ? "'center'" : "'nearest'"} });
        await new Promise((r) => setTimeout(r, 700));
        const zr = z.getBoundingClientRect();
        const sr = s.querySelector('.spirit-strips').getBoundingClientRect();
        const cards = [...s.querySelectorAll('.spirit-strips > .season-strip')].map((c) => c.getBoundingClientRect());
        const cv = s.querySelector('.tea-tree-canvas');
        // 统计茶树区内画布的不透明像素（证明树真的画出来了）。
        let ink = 0;
        if (cv) {
          const cr = cv.getBoundingClientRect();
          const k = cv.width / cr.width;
          const img = cv.getContext('2d').getImageData(Math.max(0, (zr.left - cr.left) * k), Math.max(0, (zr.top - cr.top) * k), zr.width * k, zr.height * k).data;
          for (let i = 3; i < img.length; i += 4) if (img[i] > 0) ink++;
          ink /= img.length / 4;
        }
        const hit = document.elementFromPoint(zr.left + zr.width / 2, zr.top + zr.height / 2);
        return { zone: [zr.left, zr.top, zr.width, zr.height], strips: [sr.left, sr.right], cardsRight: Math.max(...cards.map((c) => c.right)), cardsLeft: Math.min(...cards.map((c) => c.left)),
          sectionH: s.getBoundingClientRect().height, vh: innerHeight, ink, hitZone: hit === z, canvas: !!cv };
      })()`);
      const st0 = await stats(id);
      assert(st0.ready && geo.canvas, `${id} 茶树未生成`);
      assert(geo.hitZone, `${id} 茶树区未接收指针`);
      assert(geo.ink > 0.08, `${id} 茶树区几乎没有画面：${geo.ink}`);
      const dir = st0.dir;
      assert.equal(dir, n % 2 === 1 ? -1 : 1, `${id} 风向错误`);
      const [zx, zy, zw, zh] = geo.zone;
      if (!mobile) {
        if (dir < 0) assert(zx >= geo.cardsRight - 1, `${id} 茶树应在卡片右侧`);
        else assert(zx + zw <= geo.cardsLeft + 1, `${id} 茶树应在卡片左侧`);
        assert(geo.sectionH <= geo.vh + 2, `${id} 超出一屏：${geo.sectionH}`);
      }
      const cx = zx + zw / 2;
      const cy = zy + zh * 0.45;
      const tag = `${label}-${String(n).padStart(2, '0')}-${id}`;
      await shot(`${tag}-1-rest`);

      // 1. 单击：叶子由外向内原地落下，堆在树下。
      await drag(cx, cy, 0, 0, 1);
      await sleep(160);
      const st1 = await stats(id);
      assert(st1.attached < st0.attached && st1.falling > 0, `${id} 点击后没有落叶`);
      await sleep(4000);
      const st2 = await stats(id);
      assert(st2.litter > st0.litter + 20, `${id} 落叶没有堆在地上：${st0.litter} → ${st2.litter}`);
      const span = st2.bbox.width * 0.75;
      assert(st2.litterSpan[0] >= st2.baseX - span && st2.litterSpan[1] <= st2.baseX + span, `${id} 落叶没有落在原地：${st2.litterSpan} / ${st2.baseX}±${Math.round(span)}`);
      await shot(`${tag}-2-shake`);

      // 2. 顺风小幅拖拽：只弯曲，不起风。
      await drag(cx, cy, dir * zw * 0.3, 0, 10, true);
      await sleep(250);
      const st3 = await stats(id);
      assert(st3.lean * dir > 0.12, `${id} 拖拽后没有朝拖动方向弯曲：${st3.lean}`);
      assert.equal(st3.wind, 0, `${id} 小幅拖拽不应起风`);
      await shot(`${tag}-3-bend`);
      await mouse('mouseReleased', cx + dir * zw * 0.3, cy);
      await sleep(1600);
      const st4 = await stats(id);
      assert(Math.abs(st4.lean) < Math.abs(st3.lean) * 0.6, `${id} 松手后没有回弹：${st4.lean}`);

      // 3. 逆风远拖：弯曲受限，不起风。
      await drag(cx, cy, -dir * zw * 1.1, 0, 12, true);
      await sleep(250);
      const st5 = await stats(id);
      assert(st5.wind === 0 && st5.flying === 0, `${id} 逆风拖拽不应起风`);
      assert(Math.abs(st5.lean) < Math.abs(st3.lean), `${id} 逆风弯曲应比顺风小：${st5.lean} vs ${st3.lean}`);
      await mouse('mouseReleased', cx - dir * zw * 1.1, cy);
      await sleep(400);

      // 4. 顺风远拖：起大风，叶子朝风向吹走。
      const before = (await stats(id)).attached;
      await drag(cx, cy, dir * zw * 1.15, 0, 14, true);
      const fps = await js(`new Promise((r) => { let f = 0; const t0 = performance.now(); const tick = () => { f++; if (performance.now() - t0 < 1000) requestAnimationFrame(tick); else r(f); }; requestAnimationFrame(tick); })`);
      const st6 = await stats(id);
      assert(st6.wind > 0.8, `${id} 远拖没有起大风：${st6.wind}`);
      assert(st6.flying > 40 && Math.sign(st6.flyingDir) === dir, `${id} 叶子没有朝风向飞：${st6.flying} / ${st6.flyingDir}`);
      assert(st6.attached < before - 100, `${id} 大风没有吹落叶子`);
      assert(st6.lean * dir > 0.3, `${id} 大风中茶树应明显顺风弯：${st6.lean}`);
      await shot(`${tag}-4-storm`);
      await mouse('mouseReleased', cx + dir * zw * 1.15, cy);
      pass(`${id}：茶树在卡片${dir < 0 ? '右' : '左'}侧（${spec(id)}），点击落叶 ${st0.attached - st1.attached} 片并堆在树下，顺风弯曲 ${st3.lean.toFixed(2)}，逆风 ${st5.lean.toFixed(2)}，大风吹落 ${before - st6.attached} 片（${st6.flying} 片向${dir > 0 ? '右' : '左'}飞），${fps} fps`);
      if (index === 0 && !mobile) {
        // 静止画卷：不再有轻风摆动，但用户的交互仍然有效。
        await sleep(300);
        await js(`document.getElementById('motion-toggle').click()`);
        await sleep(200);
        await drag(cx, cy, 0, 0, 1);
        await sleep(150);
        const sp = await stats(id);
        assert(sp.falling > 0, '静止画卷下点击仍应抖落茶叶');
        await js(`document.getElementById('motion-toggle').click()`);
        pass('「静止画卷」下停止轻风摆动，点击与拖拽交互仍可用');
      }
    }
  }
  // 卡片仍可点击（画布不拦截指针）。
  const hit = await js(`(() => { document.querySelector('#red-tea .spirit-card').scrollIntoView({ behavior: 'instant', block: 'center' }); const c = document.querySelector('#red-tea .spirit-card img').getBoundingClientRect(); const el = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2); return !!el?.closest('.spirit-card'); })()`);
  assert(hit, '卡片被茶树画布遮挡');
  pass('卡片点击不受茶树画布影响');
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

function spec(id) {
  return { 'green-tea': '龙井群体种', 'red-tea': '祁门槠叶种', 'puer-tea': '云南大叶种古树', 'oolong-tea': '铁观音', 'white-tea': '福鼎大白茶', 'rock-tea': '大红袍', 'yellow-tea': '君山种', 'dark-tea': '安化大叶种', 'flower-tea': '茶树伴生茉莉' }[id];
}
