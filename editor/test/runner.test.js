'use strict';

/* The Runner (--runner): on its own with a folder, and launched by a host on a real pipe. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ROOT } = require('./helpers.js');
const BasicScript = require('../../index.js');
const adapter = require('../../adapter.js');

const hasDisplay = process.platform !== 'linux' || !!(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);
const skip = hasDisplay ? false : 'no display';

const made = [];
const temp = (name) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), name)); made.push(dir); return dir; };

test.before(() => { if (!skip) require('../tools/build.js'); });
test.after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

async function runner(t, args) {
  const { _electron } = require('playwright-core');
  const app = await _electron.launch({ executablePath: require('electron'), args: [ROOT, '--no-sandbox', '--disable-gpu', '--user-data-dir=' + temp('basic-runner-data-'), '--runner', ...args] });
  t.after(() => app.close());
  const page = await app.firstWindow();
  const text = () => page.evaluate(() => document.getElementById('console').innerText);
  return {
    page, text,
    press: (id) => page.evaluate((i) => document.getElementById(i).click(), id),
    async until(pattern) {
      const end = Date.now() + 8000;
      while (!pattern.test(await text())) {
        if (Date.now() > end) assert.fail('Waited for ' + pattern + ' in: ' + await text());
        await page.waitForTimeout(100);
      }
    }
  };
}

test('a folder is run, and run again as it is then', { skip }, async (t) => {
  const folder = temp('basic-runner-');
  fs.writeFileSync(path.join(folder, 'Main.bas'), 'Sub Main()\n    Debug.Print Twice(21)\nEnd Sub\n');
  fs.writeFileSync(path.join(folder, 'Twice.bas'), 'Public Function Twice(n)\n    Twice = n * 2\nEnd Function\n');
  const r = await runner(t, ['--folder', folder]);
  await r.until(/42\n.*Finished/s);
  assert.strictEqual(await r.page.evaluate(() => !!document.querySelector('.cm-editor')), false);
  fs.writeFileSync(path.join(folder, 'Main.bas'), 'Sub Main()\n    Debug.Print 1 \\ 0\nEnd Sub\n');
  await r.press('run');
  await r.until(/Main\.bas:2 Error 11:/);
  assert.strictEqual(await r.page.evaluate(() => document.querySelectorAll('#console a').length), 0, 'nothing to go to');
});

test('Stop ends a program that never returns', { skip }, async (t) => {
  const folder = temp('basic-runner-');
  fs.writeFileSync(path.join(folder, 'Main.bas'), 'Sub Main()\n    Do\n    Loop\nEnd Sub\n');
  const r = await runner(t, ['--folder', folder]);
  await r.until(/▶ Main/);
  await r.press('stop');
  await r.until(/Stopped/);
  assert.strictEqual(await r.page.evaluate(() => document.getElementById('stop').disabled), true);
});

test('launched by a host, it shows the host\'s runs and stops them', { skip }, async (t) => {
  const printed = [];
  const runtime = new BasicScript.Runtime({ sliceMs: 2, host: { print: (line) => printed.push(line) } });
  runtime.load(BasicScript.compile('Sub Hello()\n    Debug.Print "hello"\nEnd Sub\nSub Forever()\n    Do\n    Loop\nEnd Sub\n', { name: 'App.bas' }));
  const link = await adapter.listen({ path: adapter.pipeName(), runtime, name: 'Test', folder: temp('basic-runner-') });
  t.after(() => link.close());
  const r = await runner(t, ['--pipe', link.path]);
  await r.until(/Connected to Test/);
  assert.strictEqual(await r.page.evaluate(() => document.getElementById('run').hidden), true);
  await link.call('Hello', [], { event: 'click' });
  await r.until(/▶ Hello — event click\nhello\n.*Hello finished/s);
  const forever = link.call('Forever', []).then(() => 'returned', (error) => error.name);
  await r.until(/▶ Forever/);
  await r.press('stop');
  assert.strictEqual(await forever, 'AbortError');
  await r.until(/Forever stopped/);
  await link.close();
  await r.until(/Host disconnected/);
  assert.deepStrictEqual(printed, ['hello']);
});

test('a Stop statement holds nothing in the Runner, on its own or with a host', { skip }, async (t) => {
  const source = 'Sub Main()\n    Stop\n    Debug.Print "past it"\nEnd Sub\n';
  const folder = temp('basic-runner-');
  fs.writeFileSync(path.join(folder, 'Main.bas'), source);
  await (await runner(t, ['--folder', folder])).until(/past it\n.*Finished/s);
  const runtime = new BasicScript.Runtime({ host: { print: () => {} } });
  runtime.load(BasicScript.compile(source, { name: 'Main.bas' }));
  const link = await adapter.listen({ path: adapter.pipeName(), runtime, name: 'Test', folder });
  t.after(() => link.close());
  const r = await runner(t, ['--pipe', link.path]);
  await r.until(/Connected to Test/);
  await link.call('Main', []);
  await r.until(/past it\n.*Main finished/s);
});
