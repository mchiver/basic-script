'use strict';

/* The editor launched by a host, as PROTOCOL.md has it: a real window on a real pipe, with adapter.js. */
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

const FORM = 'Dim WithEvents button As Object\nPublic Clicks\n\nSub button_Click()\n    Clicks = Clicks + 1\n    Debug.Print "click " & Clicks\nEnd Sub\n\nSet button = OkButton\n';

let app;
let page;
let link;
let folder;
let userData;
let click = null;
const printed = [];
const changes = [];

test.before(async () => {
  if (skip) return;
  require('../tools/build.js');
  const { _electron } = require('playwright-core');
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-host-'));
  userData = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-host-data-'));
  fs.writeFileSync(path.join(folder, 'Form.bas'), FORM);
  const button = { [BasicScript.hostListen]: (event, callback) => { click = callback; return () => {}; } };
  const runtime = new BasicScript.Runtime({ host: { print: (line) => printed.push(line) }, globals: { OkButton: button } });
  runtime.load(BasicScript.compile(FORM, { name: 'Form.bas' }));
  await runtime.run();
  link = await adapter.listen({
    path: adapter.pipeName(), runtime, name: 'Test', folder,
    world: { globals: [{ name: 'OkButton' }] },
    reload: (names) => { changes.push(names); return new BasicScript.Runtime({ host: { print: () => {} } }); },
    createRuntime: () => new BasicScript.Runtime({ host: { print: () => {} }, globals: { OkButton: { [BasicScript.hostListen]: () => () => {} } } })
  });
  app = await _electron.launch({ executablePath: require('electron'), args: [ROOT, '--no-sandbox', '--disable-gpu', '--user-data-dir=' + userData, '--pipe', link.path] });
  page = await app.firstWindow();
});

test.after(async () => {
  if (page) await page.evaluate(() => app.docs.forEach((d) => { d.savedDoc = d === app.active ? app.view.state.doc : d.state.doc; })).catch(() => {});
  if (app) await app.close();
  if (link) await link.close();
  [folder, userData].forEach((dir) => dir && fs.rmSync(dir, { recursive: true, force: true }));
});

async function until(check, what, ms) {
  const end = Date.now() + (ms || 8000);
  for (;;) {
    const got = await page.evaluate(check);
    if (got) return got;
    if (Date.now() > end) assert.fail('Waited for ' + what);
    await page.waitForTimeout(100);
  }
}
const output = () => page.evaluate(() => app.views.output.element.innerText);

test('it opens the folder of the host, which knows the host objects', { skip }, async () => {
  await until(() => !!(window.app && app.link && app.link.ready && app.program.names().length === 1), 'the folder');
  await page.waitForTimeout(1500);
  assert.strictEqual(await page.evaluate(() => Array.from(app.problems.values()).flat().length), 0);
  assert.match(await output(), /Connected to Test/);
});

test('a breakpoint holds an event of the host; step, values and continue', { skip }, async () => {
  await page.evaluate(() => app.openPath(app.program.names()[0]));
  await page.evaluate(() => { app.view.dispatch({ selection: { anchor: app.view.state.doc.line(5).from } }); app.command('debug.toggle'); });
  await page.waitForTimeout(500);
  const clicked = click();
  await until(() => !!app.paused && app.paused.stack[0].line === 5, 'the pause');
  await page.evaluate(() => app.command('debug.stepOver'));
  await until(() => !!app.paused && app.paused.stack[0].line === 6, 'the step');
  await until(() => /Clicks = 1/.test(app.views.debug.element.innerText), 'the module variable');
  await page.evaluate(() => app.command('run.start'));
  await clicked;
  await until(() => !app.paused && !app.running, 'the end');
  assert.match(await output(), /click 1/);
  assert.deepStrictEqual(printed, ['click 1']);
});

test('Stop ends a held event', { skip }, async () => {
  const clicked = click();
  await until(() => !!app.paused, 'the pause');
  await page.evaluate(() => app.command('run.stop'));
  await clicked;
  await until(() => !app.paused && !app.running, 'the end');
  assert.match(await output(), /button_Click stopped/);
});

test('F5 runs unsaved text in the host, apart from its scripts', { skip }, async () => {
  await page.evaluate(() => {
    app.command('debug.clear');
    app.view.dispatch({ changes: { from: app.view.state.doc.length, insert: '\nSub Main()\n    Debug.Print "edited"\nEnd Sub\n' } });
    app.command('run.start');
  });
  await until(() => /edited/.test(app.views.output.element.innerText) && !app.running, 'the run', 8000);
  assert.match(await output(), /Main finished/);
  assert.deepStrictEqual(printed, ['click 1']);       // the live scripts did not run it
});

const dots = () => page.evaluate(() => Array.from(app.root.querySelectorAll('.cm-gutterElement .cm-breakpoint')).filter((n) => getComputedStyle(n).visibility !== 'hidden').map((n) => n.classList.contains('cm-breakpoint-stale')));

test('a breakpoint at or after an unsaved change is greyed until the file is saved', { skip }, async () => {
  // The test before left the text unsaved, with its change at the end: a breakpoint above it is good.
  await page.evaluate(() => { app.view.dispatch({ selection: { anchor: app.view.state.doc.line(5).from } }); app.command('debug.toggle'); });
  assert.deepStrictEqual(await dots(), [false]);
  await page.evaluate(() => app.view.dispatch({ changes: { from: 0, insert: "' moved\n" } }));
  assert.deepStrictEqual(await dots(), [true]);
  await page.evaluate(() => app.view.dispatch({ changes: { from: 0, to: 8 } }));
  assert.deepStrictEqual(await dots(), [false]);
});

test('saving tells the host, which may load the scripts again', { skip }, async () => {
  await page.evaluate(() => app.command('file.save'));
  await until(() => /reloaded the scripts/.test(app.views.output.element.innerText), 'the reload');
  assert.deepStrictEqual(changes, [['Form.bas']]);
});

test('a script changed by another program is told to the host, once', { skip }, async () => {
  await page.evaluate(() => app.command('debug.clear'));
  await page.waitForTimeout(600);
  assert.strictEqual(changes.length, 1, 'the editor\'s own save is not told again');
  fs.writeFileSync(path.join(folder, 'Other.bas'), 'Public Function Two()\n    Two = 2\nEnd Function\n');
  await until(() => app.program.names().length === 2, 'the new file');
  await page.waitForTimeout(600);
  assert.deepStrictEqual(changes.slice(1), [['Other.bas']]);
  fs.rmSync(path.join(folder, 'Other.bas'));
  await until(() => app.program.names().length === 1, 'the file to go');
  await page.waitForTimeout(600);
  assert.deepStrictEqual(changes.slice(1), [['Other.bas'], ['Other.bas']]);
});
