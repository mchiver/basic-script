'use strict';

/* The Studio started again opens what was open the last time. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ROOT } = require('./helpers.js');

const hasDisplay = process.platform !== 'linux' || !!(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);

test('the folder, the open file and its breakpoint come back', { skip: hasDisplay ? false : 'no display' }, async (t) => {
  require('../tools/build.js');
  const { _electron } = require('playwright-core');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-session-'));
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-session-data-'));
  t.after(() => [folder, userData].forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));
  const file = path.join(folder, 'Main.bas');
  fs.writeFileSync(file, 'Sub Main()\n    x = 1\nEnd Sub\n');

  async function launch() {
    const app = await _electron.launch({ executablePath: require('electron'), args: [ROOT, '--no-sandbox', '--disable-gpu', '--user-data-dir=' + userData] });
    const page = await app.firstWindow();
    for (let i = 0; i < 100 && !(await page.evaluate(() => !!(window.app && window.app.views && window.app.views.debug))); i++) await page.waitForTimeout(100);
    return { app, page };
  }

  let run = await launch();
  await run.page.evaluate(async ([dir, main]) => {
    await app.openFolder(dir);
    await app.openPath(main);
    app.view.dispatch({ selection: { anchor: app.view.state.doc.line(2).from } });
    app.command('debug.toggle');
  }, [folder, file]);
  await run.page.waitForTimeout(1200);          // the session is kept a moment after a change
  await run.app.close();

  run = await launch();
  await run.page.waitForTimeout(1500);
  const back = await run.page.evaluate(() => ({ folder: app.folder, active: app.active && app.active.path, breakpoints: Array.from(app.breakpoints.values()) }));
  await run.app.close();
  assert.deepStrictEqual(back, { folder, active: file, breakpoints: [[2]] });
});
