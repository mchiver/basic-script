'use strict';

/* Closing the window with a changed file. The question is a native dialog, which is replaced in the main process. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ROOT } = require('./helpers.js');

const hasDisplay = process.platform !== 'linux' || !!(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);

test('closing asks about a changed file: Cancel stays, Don\'t Save leaves', { skip: hasDisplay ? false : 'no display', timeout: 60000 }, async () => {
  const { _electron } = require('playwright-core');
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-editor-data-'));
  const app = await _electron.launch({ executablePath: require('electron'), args: [ROOT, '--no-sandbox', '--disable-gpu', '--user-data-dir=' + userData] });
  let closed = false;
  app.on('close', () => { closed = true; });
  const wait = async (check, what) => {
    for (let i = 0; i < 100; i++) {
      if (await check()) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.fail('waited for ' + what);
  };
  try {
    const page = await app.firstWindow();
    await wait(() => page.evaluate(() => !!(window.app && window.app.docs)), 'the editor');
    await page.evaluate(() => { window.app.command('file.new'); window.app.view.dispatch({ changes: { from: 0, insert: 'x' } }); });
    const answer = (button) => app.evaluate(({ dialog, BrowserWindow }, response) => {
      global.asked = null;
      dialog.showMessageBox = async (win, options) => { global.asked = options.message; return { response }; };
      BrowserWindow.getAllWindows()[0].close();
    }, button);
    await answer(2);
    await wait(async () => !!(await app.evaluate(() => global.asked)), 'the question');
    assert.match(await app.evaluate(() => global.asked), /Save the changes to untitled-1\.bas\?/);
    assert.strictEqual(await page.evaluate(() => window.app.docs.length), 1);
    await answer(1).catch(() => { /* the window goes while the call is answered */ });
    await wait(() => closed, 'the window to close');
  } finally {
    if (!closed) {
      await app.evaluate(({ app: electron }) => electron.exit(0)).catch(() => {});
    }
  }
});
