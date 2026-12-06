/**
 * 用 Chrome DevTools Protocol 截图，方便在没有图形界面的环境里取证。
 * 用法：node scripts/shot.mjs <url> <out.png> [width] [height] [light|dark] [mobile|desktop]
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const [url, out, widthArg = '390', heightArg = '844', scheme = 'light', mode = 'mobile'] = process.argv.slice(2);
if (!url || !out) {
  console.error('用法：node scripts/shot.mjs <url> <out.png> [width] [height] [light|dark] [mobile|desktop]');
  process.exit(1);
}

const width = Number(widthArg);
const height = Number(heightArg);
const port = 9333 + Math.floor(Math.random() * 300);
const userDataDir = `/tmp/dsh-chrome-${port}`;

const chrome = spawn(
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-breakpad',
    '--disable-crash-reporter',
    '--hide-scrollbars',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'ignore'] },
);

const cleanup = () => {
  try {
    chrome.kill('SIGKILL');
  } catch {
    /* 忽略 */
  }
};
process.on('exit', cleanup);

async function waitForDevtools() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (response.ok) return (await response.json()).webSocketDebuggerUrl;
    } catch {
      /* 还没起来 */
    }
    await delay(100);
  }
  throw new Error('Chrome 调试端口没有起来');
}

const wsUrl = await waitForDevtools();
const ws = new WebSocket(wsUrl);
await new Promise((ok, fail) => {
  ws.addEventListener('open', ok, { once: true });
  ws.addEventListener('error', fail, { once: true });
});

let seq = 0;
const pending = new Map();

ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { resolve: done, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(`${message.error.message} (${message.error.code})`));
    else done(message.result);
  }
});

function send(method, params = {}, sessionId) {
  const id = ++seq;
  const payload = { id, method, params };
  if (sessionId) payload.sessionId = sessionId;
  ws.send(JSON.stringify(payload));
  return new Promise((done, reject) => pending.set(id, { resolve: done, reject }));
}

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });

await send('Page.enable', {}, sessionId);
await send('Emulation.setEmulatedMedia', {
  features: [{ name: 'prefers-color-scheme', value: scheme }],
}, sessionId);
await send('Emulation.setDeviceMetricsOverride', {
  width,
  height,
  deviceScaleFactor: 2,
  mobile: mode === 'mobile',
}, sessionId);

const loaded = new Promise((done) => {
  const onMessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.method === 'Page.loadEventFired' && message.sessionId === sessionId) {
      ws.removeEventListener('message', onMessage);
      done();
    }
  };
  ws.addEventListener('message', onMessage);
});

await send('Page.navigate', { url }, sessionId);
await loaded;
await delay(900);

const { data } = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
const file = resolve(out);
mkdirSync(dirname(file), { recursive: true });
writeFileSync(file, Buffer.from(data, 'base64'));
console.log(`已保存 ${file} (${width}x${height}, ${scheme}, ${mode})`);

await send('Target.closeTarget', { targetId });
ws.close();
cleanup();
process.exit(0);
