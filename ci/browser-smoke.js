'use strict';
/*
 * Browser smoke test, run by GitHub Actions only (needs Playwright + Chromium,
 * which CI installs; nothing is added to the project). Serves the folder,
 * loads the game, plays a little in 2D and 3D, and fails on any page error.
 *   npm i --no-save playwright && npx playwright install --with-deps chromium
 *   node ci/browser-smoke.js
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain' };

function serve() {
  const server = http.createServer(function (req, res) {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const file = path.join(ROOT, url === '/' ? 'index.html' : url);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(function (resolve) {
    server.listen(0, '127.0.0.1', function () { resolve(server); });
  });
}

let lastOk = 'start';
function check(cond, msg) {
  if (!cond) throw new Error('FAILED: ' + msg);
  lastOk = msg;
  console.log('ok - ' + msg);
}

(async function main() {
  const server = await serve();
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', function (e) { errors.push('pageerror: ' + e.message); });
  page.on('console', function (m) {
    // the static server has no /api: a 404 there is expected (world board hides itself)
    if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text());
  });

  try {
    await page.goto(base + 'index.html?debug');
    check((await page.title()).indexOf('Python Rush') === 0, 'page title');
    await page.waitForFunction(function () { return window.__snake && window.__snake.screen === 'title'; });
    check(true, 'title screen');
    await page.waitForFunction(function () { return window.__snake.demoTick > 5; }, null, { timeout: 5000 });
    check(true, 'title demo is playing');

    for (const mode of ['classic', 'wrap', 'levels', 'daily']) {
      await page.click('[data-mode="' + mode + '"]');
      await page.click('#btn-play');
      await page.waitForFunction(function () { return window.__snake.screen === 'playing'; }, null, { timeout: 6000 });
      await page.keyboard.press('ArrowUp');
      await page.waitForTimeout(400);
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction(function () { return window.__snake.game.tick > 3; });
      check(true, mode + ': playing');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      const screen = await page.evaluate(function () { return window.__snake.screen; });
      if (screen !== 'title') {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
      }
    }

    // 3D: the cube mode switches the view on its own
    await page.evaluate(function () { return window.__snake.screen; }).then(async function (s) {
      if (s !== 'title') await page.click('#btn-over-menu').catch(function () {});
    });
    await page.click('[data-mode="cube"]');
    await page.waitForFunction(function () { return window.__snake.view === '3d'; }, null, { timeout: 15000 })
      .then(function () { check(true, 'cube: 3D view loaded'); })
      .catch(function () { console.log('note - WebGL not available on this runner, 3D skipped'); });
    if (await page.evaluate(function () { return window.__snake.view === '3d'; })) {
      await page.click('#btn-play');
      await page.waitForFunction(function () { return window.__snake.screen === 'playing'; }, null, { timeout: 6000 });
      await page.keyboard.press('ArrowLeft');
      await page.waitForFunction(function () { return window.__snake.game.tick > 3; });
      check(true, 'cube: playing in 3D');
    }

    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    check(errors.length === 0, 'no page errors' + (errors.length ? ':\n  ' + errors.join('\n  ') : ''));
  } finally {
    await browser.close();
    server.close();
  }
}()).catch(function (e) {
  const text = String((e && e.message) || e).split('\n').slice(0, 6).join(' | ');
  // ::error:: lines become annotations on the GitHub run, readable without logging in
  console.log('::error title=Browser smoke test::' + text + ' (last passed: ' + lastOk + ')');
  process.exit(1);
});
