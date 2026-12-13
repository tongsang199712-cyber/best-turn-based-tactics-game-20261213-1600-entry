// Self-test for EMBERFALL TACTICS: drives the real game in headless Chromium over CDP.
// Captures the four staged screenshots (shots.json), then plays real turns with real clicks —
// select, move, wait, end turn, enemy phase — asserting no console error ever fires.
// Usage: node serve.ts --port 8091 &  node selftest.mjs

import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';

const SHELL = `${homedir()}/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell`;
const BASE = 'http://127.0.0.1:8091';
const SHOT_DIR = new URL('./screenshots', import.meta.url).pathname;
const PROOF_DIR = new URL('./shots', import.meta.url).pathname;
const SHOTS = JSON.parse(readFileSync(new URL('./shots.json', import.meta.url), 'utf8'));

const failures = [];
const notes = [];
function check(name, ok, detail = '') {
  if (ok) notes.push(`ok: ${name}${detail ? ` (${detail})` : ''}`);
  else failures.push(`FAIL: ${name}${detail ? ` (${detail})` : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

mkdirSync(SHOT_DIR, { recursive: true });
mkdirSync(PROOF_DIR, { recursive: true });

const chrome = spawn(SHELL, [
  '--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--window-size=1280,800', '--remote-debugging-port=9228', '--user-data-dir=/tmp/emberfall-cdp-profile',
  'about:blank',
], { stdio: 'ignore' });

async function getTarget() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch('http://127.0.0.1:9228/json');
      const list = await res.json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page;
    } catch { /* not up yet */ }
    await sleep(250);
  }
  throw new Error('CDP did not come up');
}

let id = 0;
const pending = new Map();
const consoleErrors = [];
let ws;
async function connect(url) {
  ws = new WebSocket(url);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  ws.onmessage = (msg) => {
    const data = JSON.parse(msg.data);
    if (data.id && pending.has(data.id)) {
      pending.get(data.id)(data);
      pending.delete(data.id);
    }
    if (data.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(data.params.exceptionDetails?.text || 'exception');
    }
    if (data.method === 'Runtime.consoleAPICalled' && data.params.type === 'error') {
      consoleErrors.push('console.error');
    }
  };
}
function send(method, params = {}) {
  id += 1;
  const myId = id;
  return new Promise((resolve) => {
    pending.set(myId, resolve);
    ws.send(JSON.stringify({ id: myId, method, params }));
  });
}
async function evaluate(expression) {
  const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  return res.result?.result?.value;
}
async function navigate(url) {
  await send('Page.navigate', { url });
  await sleep(700);
}
async function capture(path) {
  const res = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
  const data = res.result?.data;
  if (!data) throw new Error('capture failed');
  writeFileSync(path, Buffer.from(data, 'base64'));
}
async function click(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await sleep(250);
}
async function moveMouse(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await sleep(150);
}
const tile = (x, y) => ({ x: 24 + x * 58 + 29, y: 96 + y * 58 + 29 });

const target = await getTarget();
await connect(target.webSocketDebuggerUrl);
await send('Page.enable');
await send('Runtime.enable');

// 1. Staged screenshots.
for (const shot of SHOTS) {
  await navigate(`${BASE}/${shot.query}`);
  for (let i = 0; i < 20; i += 1) {
    if (await evaluate('window.__shotReady === true')) break;
    await sleep(200);
  }
  check(`shot ${shot.name} ready`, await evaluate('window.__shotReady === true'));
  await capture(`${SHOT_DIR}/${shot.name}`);
}

// 2. Real play: select Sera, move, wait; move Tomas; end turn; enemy phase resolves.
await navigate(`${BASE}/?seed=42`);
await sleep(500);
await capture(`${PROOF_DIR}/play-start.jpg`);
let t = tile(1, 4);
await click(t.x, t.y);
await capture(`${PROOF_DIR}/play-selected.jpg`);
t = tile(4, 4);
await moveMouse(t.x, t.y);
await capture(`${PROOF_DIR}/play-path.jpg`);
await click(t.x, t.y);
await sleep(1200);
await capture(`${PROOF_DIR}/play-moved.jpg`);
// Wait button (first action row, second row left)
await click(744 + 12 + 116, 470 + 46 + 19);
await capture(`${PROOF_DIR}/play-waited.jpg`);
// Select Tomas and move him toward the bridge
t = tile(1, 2);
await click(t.x, t.y);
t = tile(4, 2);
await click(t.x, t.y);
await sleep(1200);
await click(744 + 12 + 116, 470 + 46 + 19);
// End turn
await click(744 + 12 + 116, 570 + 22);
await sleep(2500);
await capture(`${PROOF_DIR}/play-enemy.jpg`);
await sleep(9000);
await capture(`${PROOF_DIR}/play-turn2.jpg`);

check('no console errors', consoleErrors.length === 0, consoleErrors.join('; '));

console.log(notes.join('\n'));
if (failures.length) {
  console.log(failures.join('\n'));
  process.exitCode = 1;
} else {
  console.log('SELFTEST PASS');
}
chrome.kill();
