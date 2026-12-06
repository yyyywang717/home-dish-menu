/**
 * 离线壳验证：先正常打开一次让 Service Worker 装好缓存，再切断网络重载，
 * 检查 App 外壳是否仍能渲染。
 * 用法：npm run build && npm run preview &  然后 node scripts/offline-check.mjs [url]
 */
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const base = process.argv[2] ?? 'http://127.0.0.1:4183';
const port = 9950 + Math.floor(Math.random() * 40);
const chrome = spawn(
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--no-first-run',
    '--disable-breakpad',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=/tmp/dsh-offline-${port}`,
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'ignore'] },
);
process.on('exit', () => chrome.kill('SIGKILL'));

async function devtoolsUrl() {
  for (let i = 0; i < 100; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return (await res.json()).webSocketDebuggerUrl;
    } catch {
      /* 等 */
    }
    await delay(100);
  }
  throw new Error('Chrome 没有启动');
}

const ws = new WebSocket(await devtoolsUrl());
await new Promise((ok, fail) => {
  ws.addEventListener('open', ok, { once: true });
  ws.addEventListener('error', fail, { once: true });
});

let seq = 0;
const pending = new Map();
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message));
    else resolve(msg.result);
  }
});

function send(method, params = {}, sessionId) {
  const id = ++seq;
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Page.enable', {}, sessionId);
await send('Runtime.enable', {}, sessionId);
await send('Network.enable', {}, sessionId);

async function evaluate(expression) {
  const result = await send(
    'Runtime.evaluate',
    { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true },
    sessionId,
  );
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? '页面脚本报错');
  return result.result.value;
}

const waitFor = async (expression, label, timeout = 8000) => {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (await evaluate(`return Boolean(${expression});`)) return;
    await delay(150);
  }
  throw new Error(`等待超时：${label}`);
};

await send('Page.navigate', { url: `${base}/` }, sessionId);
await waitFor("document.querySelector('.app')", '首次加载外壳');
await waitFor("navigator.serviceWorker && navigator.serviceWorker.controller", 'SW 接管页面', 12000);
const cached = await evaluate(`
  const keys = await caches.keys();
  const cache = await caches.open(keys[0]);
  const requests = await cache.keys();
  return requests.map((request) => new URL(request.url).pathname);
`);
console.log(`缓存 ${cached.length} 个资源：${cached.slice(0, 6).join('、')}${cached.length > 6 ? ' …' : ''}`);

await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 }, sessionId);
await send('Page.reload', {}, sessionId);
await delay(1200);
const offline = await evaluate(`
  return {
    shell: Boolean(document.querySelector('.app')),
    brand: document.querySelector('.brand')?.textContent?.trim() ?? '',
    cards: document.querySelectorAll('.card').length,
    boot: document.querySelector('.boot')?.textContent ?? '',
  };
`);
console.log('离线重载结果：', JSON.stringify(offline));

if (!offline.shell) {
  console.error('✗ 离线后外壳没有渲染');
  process.exit(1);
}
console.log('✓ 断网重载后外壳仍能打开（SW 壳缓存生效）');
chrome.kill('SIGKILL');
