// 茶类章节背景的浏览器验证：九个章节各自使用对应背景，图片真实加载，桌面与手机截图。
// 运行：node qa-tea-backgrounds.mjs    截图输出：.qa-tools/cache/backgrounds/
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, '.qa-tools', 'cache', 'backgrounds');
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
const profile = await mkdtemp(path.join(tmpdir(), 'chaye-bg-'));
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
const failed404 = [];
listeners.add((m) => {
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) failed404.push(m.params.response.url);
});
await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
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
  const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70 });
  await writeFile(path.join(shots, `${name}.jpg`), Buffer.from(data, 'base64'));
};
await mkdir(shots, { recursive: true });

try {
  for (const [label, width, height, mobile] of [['desktop', 1440, 900, false], ['mobile', 390, 844, true]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await open(`${base}/?intro=off&view=${label}#green-tea`);
    for (const id of chapters) {
      // 计算样式中的背景图必须指向该章节自己的文件，且图片可真实解码。
      const info = await js(`(async () => {
        const s = document.getElementById('${id}');
        s.scrollIntoView({ behavior: 'instant', block: 'start' });
        const bg = getComputedStyle(s).backgroundImage;
        const url = (bg.match(/url\\("?([^")]+)"?\\)/) || [])[1];
        const img = new Image(); img.src = url;
        await img.decode().catch(() => {});
        const mountains = getComputedStyle(s.querySelector('.chapter-mountains')).display;
        return { bg, url, w: img.naturalWidth, mountains };
      })()`);
      assert(info.url && info.url.endsWith(`/assets/tea-backgrounds/${id}.jpg`), `${id} 背景错误：${info.bg}`);
      assert(info.w > 1000, `${id} 背景图未加载`);
      assert.equal(info.mountains, 'none', `${id} 旧山形装饰未隐藏`);
      await sleep(400);
      await shot(`${label}-${id}`);
      console.log(`PASS ${label} ${id} → ${path.basename(info.url)} (${info.w}px)`);
    }
  }
  assert.deepEqual(errors, [], `页面脚本错误：\n${errors.join('\n')}`);
  assert.deepEqual(failed404.filter((u) => u.includes('tea-backgrounds')), [], '背景图请求失败');
  console.log(`\nPASS 18 项，无脚本错误。截图：${shots}`);
} finally {
  ws.close();
  chrome.kill();
  server.kill();
  await sleep(300);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
