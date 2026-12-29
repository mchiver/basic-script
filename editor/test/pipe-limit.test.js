'use strict';

/* A host that sends a message without end: the Studio keeps no more of it than its limit, and lets the host go. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { ROOT } = require('./helpers.js');
const adapter = require('../../adapter.js');

const hasDisplay = process.platform !== 'linux' || !!(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);
const skip = hasDisplay ? false : 'no display';

/* One more character than main.js keeps (MAX_MESSAGE), in pieces, and never the end of a line. */
const LIMIT = 64 * 1000 * 1000;
const PIECE = 'x'.repeat(1000 * 1000);

let app;
let page;
let server;
let userData;
let ended = null;

test.before(async () => {
  if (skip) return;
  require('../tools/build.js');
  const { _electron } = require('playwright-core');
  userData = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-limit-data-'));
  const pipe = adapter.pipeName();
  /* The host of this test speaks no protocol: it waits to be greeted, and then sends without end. */
  ended = new Promise((resolve) => {
    server = net.createServer((socket) => {
      socket.on('error', () => {});
      socket.on('close', () => resolve(true));
      socket.once('data', () => {
        for (let sent = 0; sent <= LIMIT; sent += PIECE.length) socket.write(PIECE);
      });
    });
  });
  await new Promise((resolve) => server.listen(pipe, resolve));
  app = await _electron.launch({ executablePath: require('electron'), args: [ROOT, '--no-sandbox', '--disable-gpu', '--user-data-dir=' + userData, '--pipe', pipe] });
  page = await app.firstWindow();
});

test.after(async () => {
  if (app) await app.close();
  if (server) server.close();
  if (userData) fs.rmSync(userData, { recursive: true, force: true });
});

test('a host that sends a message without end is let go, and the output says why', { skip }, async () => {
  assert.strictEqual(await ended, true, 'the Studio closed the pipe');
  const end = Date.now() + 8000;
  let output = '';
  for (;;) {
    output = await page.evaluate(() => (window.app ? app.views.output.element.innerText : ''));
    if (/was let go/.test(output)) break;
    if (Date.now() > end) assert.fail('Waited for the output to say why: ' + output);
    await page.waitForTimeout(100);
  }
  assert.match(output, /The application sent a message of more than 64000000 characters, and was let go\./);
  assert.strictEqual(await page.evaluate(() => app.link.ready), false);
});
