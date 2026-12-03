import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = fileURLToPath(new URL('./dist/', import.meta.url));
const identity = createHash('sha256').update(path.resolve(root).toLowerCase()).digest('hex');
const host = '127.0.0.1';
const initialPort = Number(process.env.PORT ?? 4273);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.svg': 'image/svg+xml',
};
const server = http.createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname === '/__chaye_health') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ app: 'chaye-local-preview', identity }));
      return;
    }
    const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(path.resolve(root) + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    const content = await readFile(file);
    res.writeHead(200, {
      'Content-Type': types[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(content);
  } catch {
    res.writeHead(404).end('Not found');
  }
});

function listen(port) {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      server.off('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve(server.address().port);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}

async function isThisSite(port) {
  try {
    const response = await fetch(`http://${host}:${port}/__chaye_health`, {
      signal: AbortSignal.timeout(1200),
      redirect: 'error',
    });
    if (!response.ok) return false;
    const status = await response.json();
    return status.app === 'chaye-local-preview' && status.identity === identity;
  } catch {
    return false;
  }
}

async function start() {
  if (!Number.isInteger(initialPort) || initialPort < 0 || initialPort > 65535) {
    throw new Error('PORT 必须是 0 到 65535 之间的整数。');
  }
  for (let offset = 0; offset < 20 && initialPort + offset <= 65535; offset++) {
    const port = initialPort + offset;
    try {
      const actualPort = await listen(port);
      console.log(`Local: http://${host}:${actualPort}`);
      console.log('茶叶已启动。请在浏览器打开以上网址；保持此终端运行，按 Ctrl+C 停止。');
      console.log('Cha Ye has started. Open the URL above in your browser. Keep this terminal running and press Ctrl+C to stop.');
      return;
    } catch (error) {
      if (error.code !== 'EADDRINUSE') throw error;
      if (await isThisSite(port)) {
        console.log('茶叶已经在运行，无需重复启动。');
        console.log(`Local: http://${host}:${port}`);
        console.log('请在浏览器打开以上网址。此命令已退出，原来的服务仍在运行。');
        console.log('Cha Ye is already running. Open the URL above in your browser. This command has exited and the original server is still running.');
        return;
      }
      console.log(`端口 ${port} 正被其他服务占用，正在尝试下一个端口…`);
    }
  }
  throw new Error('附近端口均不可用。请通过 PORT 指定其他端口后重试。');
}

start().catch((error) => {
  console.error(`无法启动茶叶：${error.message}`);
  process.exitCode = 1;
});
