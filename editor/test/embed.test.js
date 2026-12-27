'use strict';

/* The workbench as an application embeds it: parts switched off, and the keys taken by the workbench itself. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ROOT } = require('./helpers.js');

const hasDisplay = process.platform !== 'linux' || !!(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);
const skip = hasDisplay ? false : 'no display';

let app;
let page;
let userData;

test.before(async () => {
  if (skip) return;
  require('../tools/build.js');
  require('esbuild').buildSync({ absWorkingDir: ROOT, entryPoints: ['test/fixtures/embed.js'], outfile: 'renderer/dist-test/embed.js', bundle: true, format: 'iife', loader: { '.css': 'text' }, logLevel: 'warning' });
  const { _electron } = require('playwright-core');
  userData = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-embed-'));
  app = await _electron.launch({ executablePath: require('electron'), args: [ROOT, '--no-sandbox', '--disable-gpu', '--user-data-dir=' + userData] });
  page = await app.firstWindow();
  for (let i = 0; i < 100 && !(await page.evaluate(() => !!(window.app && window.app.views && window.app.views.debug))); i++) await page.waitForTimeout(100);
  await page.evaluate(() => new Promise((resolve, reject) => {
    const script = document.head.appendChild(document.createElement('script'));
    script.onload = resolve;
    script.onerror = reject;
    script.src = 'dist-test/embed.js';
  }));
});

test.after(async () => {
  if (app) await app.close();
  if (userData) fs.rmSync(userData, { recursive: true, force: true });
});

/* Presses a key inside the small workbench. */
const press = (init) => page.evaluate((i) => window.small.app.root.querySelector('.bsw').dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, cancelable: true, ...i })), init);
const shown = (selector) => page.evaluate((s) => Array.from(window.small.app.root.querySelectorAll(s)).filter((n) => n.getClientRects().length).length, selector);

test('parts that are switched off are not drawn, and cannot be opened', { skip }, async () => {
  await page.evaluate(async () => {
    window.small = await window.embed({ parts: { explorer: false, search: false, outline: false, reference: false, design: false, run: false, status: false, tabs: false } });
    window.small.app.command('file.new');
    ['view.explorer', 'view.debug', 'run.start', 'debug.toggle'].forEach((c) => window.small.app.command(c));
  });
  for (const selector of ['#activity', '#sidebar', '#status', '#tabs', '.cm-breakpoints', '[data-p="debug"]']) assert.strictEqual(await shown(selector), 0, selector);
  assert.strictEqual(await shown('.cm-content'), 1);
  assert.strictEqual(await page.evaluate(() => window.small.app.running), false);
});

test('the workbench takes its commands\' keys, those of parts that are on', { skip }, async () => {
  await press({ key: 'F5', code: 'F5' });
  assert.strictEqual(await page.evaluate(() => window.small.app.running), false);
  await press({ key: 'F7', code: 'F7' });
  assert.strictEqual(await shown('#panel [data-p="problems"].on'), 1);
  await press({ key: 'P', code: 'KeyP', ctrlKey: true, shiftKey: true });
  const listed = await page.evaluate(() => Array.from(window.small.app.root.querySelectorAll('.qp-item')).map((i) => i.textContent).join('|'));
  assert.match(listed, /File: Save/);
  assert.doesNotMatch(listed, /Run: Run|Run: Stop|Debug:|Explorer/);
});

test('the Studio\'s own workbench is not touched, and leaves the keys to its menu', { skip }, async () => {
  const state = await page.evaluate(() => {
    const before = app.docs.length;
    app.root.querySelector('.bsw').dispatchEvent(new KeyboardEvent('keydown', { key: 'n', code: 'KeyN', ctrlKey: true, bubbles: true, composed: true }));
    return { before, after: app.docs.length, activity: app.root.querySelector('#activity').hidden };
  });
  assert.deepStrictEqual(state, { before: 0, after: 0, activity: false });
});

test('a part that does not exist is an error', { skip }, async () => {
  await assert.rejects(page.evaluate(() => window.embed({ parts: { explorre: false } })), /no part "explorre"/);
});

test('where there is no window for it, a program with forms is not run, and that is said', { skip }, async () => {
  const state = await page.evaluate(async () => {
    const plain = await window.embed({});
    plain.app.command('file.new');
    plain.app.view.dispatch({ changes: { from: 0, insert: 'Page Home\nEnd Page\n\nSub Main()\nEnd Sub\n' } });
    await new Promise((resolve) => setTimeout(resolve, 900));
    plain.app.command('run.start');
    return { running: plain.app.running, said: (plain.app.root.querySelector('.toast') || {}).textContent || '' };
  });
  assert.deepStrictEqual(state, { running: false, said: 'Forms do not run here yet: only in the desktop Studio.' });
});
