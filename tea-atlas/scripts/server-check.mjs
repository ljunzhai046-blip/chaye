import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const children = [];
const entry = fileURLToPath(new URL('../server.mjs', import.meta.url));
function launch(port) {
  const process = spawn(globalThis.process.execPath, [entry], {
    env: { ...globalThis.process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(process);
  const result = { process, output: '', closed: once(process, 'close') };
  process.stdout.on('data', (chunk) => {
    result.output += chunk;
  });
  process.stderr.on('data', (chunk) => {
    result.output += chunk;
  });
  return result;
}
async function ready(run) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    const match = run.output.match(/Local: (http:\/\/127\.0\.0\.1:\d+)/);
    if (match) return match[1];
    if (run.process.exitCode !== null) throw new Error(run.output);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('Server startup timed out: ' + run.output);
}

const unrelated = http.createServer((req, res) => res.writeHead(404).end('Unrelated service'));
try {
  const first = launch(0);
  const url = await ready(first);
  const page = await fetch(url);
  assert.equal(page.status, 200);
  assert((await page.text()).includes('<title>茶叶'));
  assert.equal(
    (await fetch(url + '/assets/tea-scroll.gif')).headers.get('content-type'),
    'image/gif',
  );
  assert.equal(
    (await fetch(url + '/__chaye_health').then((r) => r.json())).app,
    'chaye-local-preview',
  );
  const duplicate = launch(new URL(url).port);
  assert.equal(await ready(duplicate), url);
  const [code] = await duplicate.closed;
  assert.equal(code, 0, duplicate.output);
  assert(duplicate.output.includes('已经在运行'));
  assert.equal((await fetch(url)).status, 200, 'Original server must stay available');
  unrelated.listen(0, '127.0.0.1');
  await once(unrelated, 'listening');
  const occupiedPort = unrelated.address().port;
  const fallback = launch(occupiedPort);
  const fallbackUrl = await ready(fallback);
  assert.notEqual(Number(new URL(fallbackUrl).port), occupiedPort);
  assert(fallback.output.includes('正被其他服务占用'));
  assert.equal((await fetch(fallbackUrl)).status, 200);
  assert.equal(
    (await fetch(`http://127.0.0.1:${occupiedPort}`)).status,
    404,
    'Unrelated service must stay untouched',
  );
  console.log(
    'PASS: startup from another directory; duplicate startup exits successfully; occupied port fallback; existing services remain available.',
  );
} finally {
  unrelated.closeAllConnections();
  unrelated.close();
  for (const child of children) if (child.exitCode === null) child.kill();
}
