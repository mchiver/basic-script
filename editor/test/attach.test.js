'use strict';

/* An application in the same page as the workbench: its live Runtime is run and debugged without a pipe. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ROOT } = require('./helpers.js');

const hasDisplay = process.platform !== 'linux' || !!(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);
const skip = hasDisplay ? false : 'no display';

const SCRIPT = ['Public total', 'Public Function Add(amount)', '    total = total + amount', '    Debug.Print "total " & total', '    Add = total', 'End Function', ''].join('\n');

let app;
let page;
let folder;
let userData;

test.before(async () => {
  if (skip) return;
  require('../tools/build.js');
  require('esbuild').buildSync({ absWorkingDir: ROOT, entryPoints: ['test/fixtures/embed.js'], outfile: 'renderer/dist-test/embed.js', bundle: true, format: 'iife', loader: { '.css': 'text' }, logLevel: 'warning' });
  const { _electron } = require('playwright-core');
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-attach-'));
  userData = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-attach-data-'));
  fs.writeFileSync(path.join(folder, 'App.bas'), SCRIPT);
  app = await _electron.launch({ executablePath: require('electron'), args: [ROOT, '--no-sandbox', '--disable-gpu', '--user-data-dir=' + userData] });
  page = await app.firstWindow();
  for (let i = 0; i < 100 && !(await page.evaluate(() => !!(window.app && window.app.views && window.app.views.debug))); i++) await page.waitForTimeout(100);
  await page.evaluate(() => new Promise((resolve, reject) => {
    const script = document.head.appendChild(document.createElement('script'));
    script.onload = resolve;
    script.onerror = reject;
    script.src = 'dist-test/embed.js';
  }));
  await page.evaluate(async (f) => { window.sample = await window.application(f); }, folder);
});

test.after(async () => {
  if (page) await page.evaluate(() => { const a = window.sample && window.sample.workbench.app; if (a) a.docs.forEach((d) => { d.savedDoc = d === a.active ? a.view.state.doc : d.state.doc; }); }).catch(() => {});
  if (app) await app.close();
  [folder, userData].forEach((dir) => dir && fs.rmSync(dir, { recursive: true, force: true }));
});

async function until(check, what) {
  const end = Date.now() + 6000;
  for (;;) {
    const got = await page.evaluate(check);
    if (got) return got;
    if (Date.now() > end) assert.fail('Waited for ' + what + '. Output: ' + await page.evaluate(() => window.sample.workbench.app.views.output.element.innerText));
    await page.waitForTimeout(50);
  }
}

/* The application calls its script, as for an event; the outcome is kept, so that a held call can be looked at. */
const call = (amount) => page.evaluate((n) => {
  window.outcome = null;
  window.sample.link.call('Add', [n]).then((value) => { window.outcome = { value }; }, (error) => { window.outcome = { error: error.name }; });
}, amount);
const held = () => until(() => !!window.sample.workbench.app.paused, 'the run to be held');
const ended = () => until(() => window.outcome, 'the call to end');
const output = () => page.evaluate(() => window.sample.workbench.app.views.output.element.innerText);

test('attaching opens the application\'s folder', { skip }, async () => {
  const state = await page.evaluate(() => ({ folder: window.sample.workbench.app.folder, names: window.sample.workbench.app.program.names().length }));
  assert.deepStrictEqual(state, { folder, names: 1 });
  assert.match(await output(), /Connected to Sample/);
});

test('a breakpoint holds a call of the application until it is continued', { skip }, async () => {
  await page.evaluate(async (f) => {
    const w = window.sample.workbench.app;
    await w.openPath(f + f.match(/[\\/]/)[0] + 'App.bas', { line: 4 });
    w.command('debug.toggle');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }, folder);
  await call(2);
  await held();
  const at = await page.evaluate(async () => {
    const w = window.sample.workbench.app;
    return { line: w.paused.stack[0].line, total: await w.ask('lookup', { frame: 0, name: 'total' }), outcome: window.outcome };
  });
  assert.strictEqual(at.line, 4);
  assert.match(JSON.stringify(at.total), /2/);
  assert.strictEqual(at.outcome, null);
  await page.evaluate(() => window.sample.workbench.app.command('debug.continue'));
  assert.deepStrictEqual(await ended(), { value: 2 });
  assert.deepStrictEqual(await page.evaluate(() => window.sample.printed), ['total 2']);
  await until(() => !window.sample.workbench.app.running, 'the run to be over');
});

test('text that is not saved runs apart, and a saved file is reloaded', { skip }, async () => {
  await page.evaluate(() => {
    const w = window.sample.workbench.app;
    w.command('debug.clear');
    w.view.dispatch({ changes: { from: w.view.state.doc.length, insert: 'Sub Main()\n    Debug.Print "edited"\nEnd Sub\n' } });
    w.command('run.start');
  });
  await until(() => window.sample.printed.includes('unsaved: edited'), 'the unsaved text to run');
  await page.evaluate(() => window.sample.workbench.app.command('file.save'));
  await until(() => /reloaded the scripts/.test(window.sample.workbench.app.views.output.element.innerText), 'the reload');
  assert.match(fs.readFileSync(path.join(folder, 'App.bas'), 'utf8'), /edited/);
  await call(5);
  assert.deepStrictEqual(await ended(), { value: 5 }, 'module variables start afresh');
});

test('detaching stops a held run, and the application can attach again', { skip }, async () => {
  await page.evaluate(async () => {
    const w = window.sample.workbench.app;
    w.view.dispatch({ selection: { anchor: w.view.state.doc.line(4).from } });
    w.command('debug.toggle');
    await new Promise((resolve) => setTimeout(resolve, 100));
  });
  await call(1);
  await held();
  await assert.rejects(page.evaluate(() => window.sample.workbench.attach(window.sample.options)), /already/);
  await page.evaluate(() => window.sample.link.close());
  assert.deepStrictEqual(await ended(), { error: 'AbortError' });
  assert.deepStrictEqual(await page.evaluate(() => ({ paused: window.sample.workbench.app.paused, running: window.sample.workbench.app.running })), { paused: null, running: false });
  await page.evaluate(async () => { window.sample.link = await window.sample.workbench.attach(window.sample.options); });
  await call(1);
  await held();          // the workbench kept its breakpoint, and gave it to the application again
  await page.evaluate(() => window.sample.workbench.app.command('run.stop'));
  assert.deepStrictEqual(await ended(), { error: 'AbortError' });
});

test('a Stop statement holds the run for the debugger', { skip }, async () => {
  await page.evaluate(() => {
    const B = window.BasicScript;
    const runtime = new B.Runtime({ host: { print: () => {} } });
    runtime.load(B.compile('Sub Halt()\n    Stop\nEnd Sub\n', { name: 'App.bas' }));
    window.sample.link.setRuntime(runtime);
    window.outcome = null;
    window.sample.link.call('Halt', []).then(() => { window.outcome = { done: true }; });
  });
  await held();
  assert.strictEqual(await page.evaluate(() => window.sample.workbench.app.paused.reason), 'stop');
  await page.evaluate(() => window.sample.workbench.app.command('debug.continue'));
  assert.deepStrictEqual(await ended(), { done: true });
});
