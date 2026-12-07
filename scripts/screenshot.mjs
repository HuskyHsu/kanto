#!/usr/bin/env node
/**
 * Reusable screenshot generator for FireRed & LeafGreen Pokédex.
 * Captures Desktop (1440x900) and Mobile (390x844) views into doc/screenshots/.
 *
 * Usage:
 *   node scripts/screenshot.mjs
 *   node scripts/screenshot.mjs --only=home,pokemon
 *   node scripts/screenshot.mjs --url=http://localhost:5173/kanto/
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const OUTPUT_DIR = path.join(ROOT_DIR, 'doc', 'screenshots');

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  'google-chrome',
  'chromium',
].filter(Boolean);

const VIEWPORTS = {
  desktop: {
    width: 1440,
    height: 900,
    deviceScaleFactor: 2,
    mobile: false,
  },
  mobile: {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  },
};

/**
 * Shots to capture. Each shot produces `<name>-desktop.png` and `<name>-mobile.png`.
 */
const SHOTS = [
  {
    name: 'home',
    hash: '#/',
    waitForSelector: 'input',
    extraWaitMs: 1200,
  },
  {
    name: 'pokemon-detail',
    hash: '#/pokemon/6',
    waitForSelector: '#basic-info',
    extraWaitMs: 1200,
  },
  {
    name: 'companion',
    hash: '#/pokemon/6',
    waitForSelector: '#basic-info',
    extraWaitMs: 1000,
    action: async (cdp) => {
      // Click the Companion trigger button in the floating top-right bar
      await cdp.eval(`
        (() => {
          const btn = document.querySelector('button[aria-label*="Companion"], button[title*="夥伴"], button[title*="Companion"]')
            || Array.from(document.querySelectorAll('div.fixed button')).at(-1);
          if (btn) btn.click();
        })()
      `);
      await delay(500);
    },
  },
  {
    name: 'moves',
    hash: '#/moves',
    waitForSelector: 'input',
    extraWaitMs: 1200,
  },
  {
    name: 'locations',
    hash: '#/locations',
    waitForSelector: 'input',
    extraWaitMs: 1200,
  },
];

function parseArgs(argv) {
  const args = { only: null, url: null };
  for (const arg of argv) {
    if (arg.startsWith('--only=')) {
      args.only = new Set(arg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean));
    } else if (arg.startsWith('--url=')) {
      args.url = arg.slice('--url='.length).replace(/\/?$/, '/');
    }
  }
  return args;
}

async function findChrome() {
  for (const candidate of CHROME_CANDIDATES) {
    try {
      if (candidate.startsWith('/')) {
        await fs.access(candidate);
        return candidate;
      }
      return candidate;
    } catch {
      // try next
    }
  }
  throw new Error('Google Chrome / Chromium not found. Set CHROME_PATH env var.');
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function waitForHttp(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await delay(250);
  }
  throw new Error(`Timed out waiting for server at ${url}`);
}

async function startViteServer() {
  const port = await getFreePort();
  const proc = spawn(
    'npx',
    ['vite', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    {
      cwd: ROOT_DIR,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );

  const baseUrl = `http://127.0.0.1:${port}/kanto/`;
  try {
    await waitForHttp(baseUrl);
  } catch (err) {
    proc.kill('SIGTERM');
    throw err;
  }

  return {
    baseUrl,
    stop: () => proc.kill('SIGTERM'),
  };
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
  }

  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });

    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) {
          reject(new Error(`${msg.error.message} (${msg.error.code})`));
        } else {
          resolve(msg.result);
        }
      }
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || 'Runtime evaluation error');
    }
    return res.result?.value;
  }

  close() {
    this.ws.close();
  }
}

async function launchChrome() {
  const chromePath = await findChrome();
  const debugPort = await getFreePort();
  const userDataDir = await fs.mkdtemp(path.join('/tmp', 'kanto-chrome-'));

  const proc = spawn(
    chromePath,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--hide-scrollbars',
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

  const versionUrl = `http://127.0.0.1:${debugPort}/json/list`;
  await waitForHttp(versionUrl, 15000);
  const targets = await (await fetch(versionUrl)).json();
  const pageTarget = targets.find((t) => t.type === 'page');
  if (!pageTarget?.webSocketDebuggerUrl) {
    proc.kill('SIGTERM');
    throw new Error('Could not find Chrome page target');
  }

  const cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('DOM.enable');

  return {
    cdp,
    stop: async () => {
      cdp.close();
      proc.kill('SIGTERM');
      await fs.rm(userDataDir, { recursive: true, force: true }).catch(() => {});
    },
  };
}

async function waitForPageReady(cdp, selector, extraWaitMs) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const ready = await cdp.eval(`
      (() => {
        const root = document.querySelector('#root');
        if (!root || !root.innerHTML.trim()) return false;
        const target = ${JSON.stringify(selector)} ? document.querySelector(${JSON.stringify(selector)}) : true;
        if (!target) return false;
        const imgs = Array.from(document.querySelectorAll('img'));
        const pendingImgs = imgs.filter((img) => !img.complete);
        return pendingImgs.length === 0;
      })()
    `);
    if (ready) break;
    await delay(250);
  }
  await delay(extraWaitMs);
}

async function captureShot(cdp, baseUrl, shot, deviceName, viewport) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: viewport.width,
    height: viewport.height,
    deviceScaleFactor: viewport.deviceScaleFactor,
    mobile: viewport.mobile,
  });

  const targetUrl = `${baseUrl}${shot.hash}`;
  await cdp.send('Page.navigate', { url: targetUrl });
  await waitForPageReady(cdp, shot.waitForSelector, shot.extraWaitMs);

  // Hide PWA install button and ensure Companion drawer is closed unless this shot opens it
  await cdp.eval(`
    (() => {
      const pwaBtn = document.querySelector('div.fixed.top-3 button:has(svg.lucide-download)');
      if (pwaBtn) pwaBtn.style.display = 'none';
      const closeBtn = document.querySelector('button[title="關閉 (ESC)"]');
      if (closeBtn) closeBtn.click();
    })()
  `);

  // Scroll back to top before taking action or screenshot
  await cdp.eval('window.scrollTo(0, 0)');
  await delay(200);

  if (shot.action) {
    await shot.action(cdp);
  }

  const { data } = await cdp.send('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
  });

  const filename = `${shot.name}-${deviceName}.png`;
  const filePath = path.join(OUTPUT_DIR, filename);
  await fs.writeFile(filePath, Buffer.from(data, 'base64'));
  console.log(`Captured ${path.relative(ROOT_DIR, filePath)} (${viewport.width}x${viewport.height})`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const shots = args.only ? SHOTS.filter((s) => args.only.has(s.name)) : SHOTS;
  if (shots.length === 0) {
    console.error('No matching shots selected.');
    process.exit(1);
  }

  await fs.mkdir(OUTPUT_DIR, { recursive: true });

  const server = args.url ? { baseUrl: args.url, stop: () => {} } : await startViteServer();
  const chrome = await launchChrome();

  try {
    for (const shot of shots) {
      for (const [deviceName, viewport] of Object.entries(VIEWPORTS)) {
        await captureShot(chrome.cdp, server.baseUrl, shot, deviceName, viewport);
      }
    }
  } finally {
    await chrome.stop();
    server.stop();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
