'use strict';

/*
 * Programs with forms, run in the Studio and in the Runner: each form in a window of its own. Needs a
 * display, as app.test.js does; without one the tests are skipped.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ROOT } = require('./helpers.js');

const hasDisplay = process.platform !== 'linux' || !!(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);
const skip = hasDisplay ? false : 'no display';

const HOME = [
  'Option Explicit',
  '',
  'Page Home',
  '    Title = "Notes"',
  '    TextBox txtNote',
  '        Label = "Note"',
  '    End TextBox',
  '    Button btnAdd',
  '        Caption = "Add"',
  '    End Button',
  '    Button btnAsk',
  '        Caption = "Ask"',
  '    End Button',
  '    Button btnBad',
  '        Caption = "Bad"',
  '    End Button',
  '',
  '    Sub btnAdd_Click()',
  '        Debug.Print "added " & txtNote.Text',     // line 19
  '        Title = "Notes (1)"',
  '    End Sub',
  '',
  '    Sub btnAsk_Click()',
  '        Dim frm As Ask',
  '        Set frm = New Ask',
  '        frm.Show vbModal',
  '        Debug.Print "asked"',
  '    End Sub',
  '',
  '    Sub btnBad_Click()',
  '        Debug.Print 1 \\ 0',                      // line 31
  '    End Sub',
  '',
  '    Sub Page_Unload()',
  '        Debug.Print "bye"',
  '    End Sub',
  'End Page',
  ''
].join('\n');

const ASK = [
  'Option Explicit',
  '',
  'Page Ask',
  '    Title = "Sure?"',
  '    Button btnOk',
  '        Caption = "OK"',
  '    End Button',
  '',
  '    Sub btnOk_Click()',
  '        Me.Close',
  '    End Sub',
  'End Page',
  ''
].join('\n');

const MAIN = 'Option Explicit\n\nSub Main()\n    Dim frm As Home\n    Set frm = New Home\n    frm.Show\n    Debug.Print "shown"\nEnd Sub\n';

const made = [];
const temp = (name) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), name)); made.push(dir); return dir; };

let app;
let page;
let folder;

test.before(async () => {
  if (skip) return;
  require('../tools/build.js');
  const { _electron } = require('playwright-core');
  folder = temp('basic-run-forms-');
  fs.writeFileSync(path.join(folder, 'Home.bas'), HOME);
  fs.writeFileSync(path.join(folder, 'Ask.bas'), ASK);
  fs.writeFileSync(path.join(folder, 'Main.bas'), MAIN);
  app = await _electron.launch({ executablePath: require('electron'), args: [ROOT, '--no-sandbox', '--disable-gpu', '--user-data-dir=' + temp('basic-run-forms-data-')] });
  page = await app.firstWindow();
  for (let i = 0; i < 100 && !(await page.evaluate(() => !!(window.app && window.app.program && window.app.docs))); i++) await page.waitForTimeout(100);
  await page.evaluate((f) => app.openFolder(f), folder);
  await page.evaluate(() => { app.store.values.theme = 'Light'; app.command('view.theme'); });      // dark, whatever the computer says
});

test.after(async () => {
  if (page) await page.evaluate(() => app.docs.forEach((d) => { d.savedDoc = d === app.active ? app.view.state.doc : d.state.doc; })).catch(() => {});
  if (app) await app.close();
  made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true }));
});

async function until(check, what, argument) {
  const end = Date.now() + 8000;
  for (;;) {
    const got = await page.evaluate(check, argument);
    if (got) return got;
    if (Date.now() > end) assert.fail('Waited for ' + what + '. Output: ' + await output());
    await page.waitForTimeout(100);
  }
}

const output = () => page.evaluate(() => app.views.output.element.innerText);
const printed = (text) => until((t) => app.views.output.element.innerText.includes(t), '"' + text + '" in the output', text);
const openFile = (name) => page.evaluate((file) => app.openPath(file), path.join(folder, name));

/** The windows of forms that are open, by their titles. */
async function formTitles(electron) {
  const titles = [];
  for (const each of (electron || app).windows()) {
    if (each.url() === 'about:blank' && !each.isClosed()) titles.push(await each.title().catch(() => ''));
  }
  return titles.sort();
}

/** The window of the form with that title, waited for. */
async function formWindow(title, electron) {
  const end = Date.now() + 8000;
  for (;;) {
    for (const each of (electron || app).windows()) {
      if (each.url() === 'about:blank' && !each.isClosed() && await each.title().catch(() => '') === title) return each;
    }
    if (Date.now() > end) assert.fail('Waited for the window of ' + title);
    await page.waitForTimeout(100);
  }
}

async function noForms(electron) {
  const end = Date.now() + 8000;
  while ((await formTitles(electron)).length) {
    if (Date.now() > end) assert.fail('Waited for the forms to close: ' + await formTitles(electron));
    await page.waitForTimeout(100);
  }
}

test('F5 shows the form in a window of its own; its buttons run its procedures, and closing it ends the run', { skip }, async () => {
  await openFile('Main.bas');
  await page.evaluate(() => { app.command('run.start'); });
  const home = await formWindow('Notes');
  await printed('shown');
  assert.strictEqual(await page.evaluate(() => app.running), true, 'Main has returned, and the program runs while its form is open');
  assert.deepStrictEqual(await home.evaluate(() => [document.documentElement.dataset.theme, !!document.querySelector('.bs-form [data-name=btnAdd]'), document.styleSheets.length]), ['dark', true, 1], 'the Studio\'s theme, not the computer\'s');

  await home.fill('[data-name=txtNote] input', 'milk');
  await home.click('[data-name=btnAdd]');
  await printed('added milk');
  await formWindow('Notes (1)');

  await home.close();
  await until(() => !app.running && /bye\n[^\n]*Finished/.test(app.views.output.element.innerText), 'Unload, and the end of the run');
  await noForms();
});

test('a form shown modal holds the others and the script until it is closed', { skip }, async () => {
  await page.evaluate(() => { app.command('run.start'); });
  const home = await formWindow('Notes');
  await home.click('[data-name=btnAsk]');
  const ask = await formWindow('Sure?');
  assert.strictEqual(await home.evaluate(() => document.querySelector('.bs-form').inert), true, 'the form behind cannot be used');
  assert.doesNotMatch(await output(), /asked/);
  await ask.click('[data-name=btnOk]');
  await printed('asked');
  assert.strictEqual(await home.evaluate(() => document.querySelector('.bs-form').inert), false);
  assert.deepStrictEqual(await formTitles(), ['Notes']);

  // Stop ends the program and closes its forms.
  await page.evaluate(() => { app.command('run.stop'); });
  await until(() => !app.running && /Stopped/.test(app.views.output.element.innerText), 'the program to stop');
  await noForms();
});

test('a breakpoint in an event procedure holds the program when the button is pressed', { skip }, async () => {
  await openFile('Home.bas');
  await page.evaluate(() => { app.view.dispatch({ selection: { anchor: app.view.state.doc.line(19).from } }); app.command('debug.toggle'); });
  await page.evaluate(() => { app.command('run.start'); });
  const home = await formWindow('Notes');
  await home.fill('[data-name=txtNote] input', 'eggs');
  await home.click('[data-name=btnAdd]');
  await until(() => !!app.paused && app.paused.stack[app.paused.frame].line === 19, 'the program to be held');
  assert.strictEqual(await home.evaluate(() => document.querySelector('.bs-form').inert), true, 'held, the form takes no clicks');
  assert.doesNotMatch(await output(), /added eggs/);
  await page.evaluate(() => { app.command('run.start'); });        // continues
  await printed('added eggs');
  await until(() => !app.paused && app.running, 'the program to go on');
  assert.strictEqual(await home.evaluate(() => document.querySelector('.bs-form').inert), false);
  await page.evaluate(() => { app.command('debug.clear'); });

  // An event procedure that fails is shown with its line, and the form goes on.
  await page.evaluate(() => { app.store.values.pauseOnError = false; });
  await page.evaluate(() => { app.command('run.start'); });
  const again = await formWindow('Notes');
  await again.click('[data-name=btnBad]');
  await until(() => /Home\.bas:31 .*Division by zero/.test(app.views.output.element.innerText), 'the error with its line');
  await again.click('[data-name=btnAdd]');
  await printed('added ');
  assert.strictEqual(await page.evaluate(() => app.running), true);
  await page.evaluate(() => { app.command('run.stop'); });
  await noForms();
});

test('Run Current File Only shows the form of the file on screen, and a program without forms runs as before', { skip }, async () => {
  await openFile('Ask.bas');
  await page.evaluate(() => { app.command('run.file'); });
  const ask = await formWindow('Sure?');
  await until(() => /▶ Form Ask — 3 files/.test(app.views.output.element.innerText), 'what is run');
  assert.doesNotMatch(await output(), /shown/, 'Main is not called');
  await ask.click('[data-name=btnOk]');
  await until(() => !app.running && /Finished/.test(app.views.output.element.innerText), 'the end, with the last form closed');

  // A file without a form, alone: in a worker, with nothing of forms.
  await page.evaluate(() => { app.command('file.new'); app.view.dispatch({ changes: { from: 0, insert: 'Sub Main()\n    Debug.Print "plain"\nEnd Sub\n' } }); });
  await page.evaluate(() => { app.command('run.file'); });
  await until(() => !app.running && /plain\n[^\n]*Finished/.test(app.views.output.element.innerText), 'the plain program');
  assert.deepStrictEqual(await formTitles(), []);
  await page.evaluate(async () => { app.active.savedDoc = app.view.state.doc; await app.closeDoc(app.active); });
});

test('a program with forms and no Main says so', { skip }, async () => {
  await openFile('Main.bas');
  await page.evaluate(() => app.view.dispatch({ changes: { from: 0, to: app.view.state.doc.length, insert: 'Option Explicit\n' } }));
  await page.evaluate(() => { app.command('run.start'); });
  await until(() => !app.running && /no Sub Main to show one/.test(app.views.output.element.innerText), 'the reason');
  await noForms();
});

test('the Runner shows the forms of the folder it runs', { skip }, async (t) => {
  const { _electron } = require('playwright-core');
  const runner = await _electron.launch({ executablePath: require('electron'), args: [ROOT, '--no-sandbox', '--disable-gpu', '--user-data-dir=' + temp('basic-run-forms-data-'), '--runner', '--folder', folder] });
  t.after(() => runner.close());
  const console = await runner.firstWindow();
  const home = await formWindow('Notes', runner);
  await home.fill('[data-name=txtNote] input', 'tea');
  await home.click('[data-name=btnAdd]');
  const says = async (pattern) => {
    const end = Date.now() + 8000;
    while (!pattern.test(await console.evaluate(() => document.getElementById('console').innerText))) {
      if (Date.now() > end) assert.fail('Waited for ' + pattern);
      await console.waitForTimeout(100);
    }
  };
  await says(/shown\nadded tea/);
  await console.evaluate(() => document.getElementById('stop').click());
  await says(/Stopped/);
  await noForms(runner);
});
