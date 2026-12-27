'use strict';

/*
 * Programs with forms in the library for a web page: the program runs in a frame of the page, and each
 * form has a small window in front of the workbench. In Google Chrome without a window, as web.test.js;
 * skipped without Chrome.
 */
const test = require('node:test');
const assert = require('node:assert');
const { serve } = require('../web/serve.js');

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
const FOREVER = 'Option Explicit\n\nSub Main()\n    Dim frm As Home\n    Set frm = New Home\n    frm.Show\n    Do\n    Loop\nEnd Sub\n';

let browser;
let page;
let server;
let missing = false;
const errors = [];

test.before(async () => {
  require('../tools/build.js');
  const { chromium } = require('playwright-core');
  try {
    browser = await chromium.launch({ channel: 'chrome' });
  } catch (error) {
    missing = true;
    return;
  }
  server = await serve(0);
  page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('forms', { create: true });
  });
  await page.goto('http://localhost:' + server.address().port + '/');
  // A workbench of its own, with no application: the sample's is put away.
  await page.evaluate(async (files) => {
    document.getElementById('workbench').style.display = 'none';
    const element = document.body.appendChild(document.createElement('div'));
    element.id = 'alone';
    element.style.height = '700px';
    const editor = await window.BasicScriptEditor.create(element, { name: 'forms-alone' });
    const folder = await editor.chooseFolder();
    for (const name of Object.keys(files)) await editor.files.create(folder + '/' + name, files[name]);
    window.app = editor.workbench.app;
    window.folder = folder;
    await window.app.openFolder(folder);
    window.app.store.values.theme = 'Light';
    window.app.command('view.theme');       // dark, whatever the computer says
  }, { 'Home.bas': HOME, 'Ask.bas': ASK, 'Main.bas': MAIN });
});

test.after(async () => {
  if (browser) await browser.close();
  if (server) server.close();
});

const run = (t) => { if (missing) t.skip('no Google Chrome'); return !missing; };
const output = () => page.evaluate(() => app.views.output.element.innerText);

async function until(check, what, argument) {
  const end = Date.now() + 8000;
  for (;;) {
    const got = await page.evaluate(check, argument);
    if (got) return got;
    if (Date.now() > end) assert.fail('Waited for ' + what + '. ' + errors.join('; ') + ' Output: ' + await output());
    await page.waitForTimeout(100);
  }
}

const printed = (text) => until((t) => app.views.output.element.innerText.includes(t), '"' + text + '" in the output', text);
const openFile = (name) => page.evaluate((file) => app.openPath(window.folder + '/' + file), name);
const command = (name) => page.evaluate((id) => { app.command(id); }, name);

/** The forms on screen, by the titles of their windows. */
const formTitles = () => page.evaluate(() => Array.from(app.root.querySelectorAll('.run-form .rf-name')).map((name) => name.textContent).sort());
const shown = (title) => until((t) => Array.from(app.root.querySelectorAll('.run-form .rf-name')).some((name) => name.textContent === t), 'the form ' + title, title);
const noForms = () => until(() => app.root.querySelectorAll('.run-form').length === 0 && app.root.querySelectorAll('iframe').length === 0, 'the forms to go');
/** Whether the form with that name cannot be used now. */
const inert = (name) => page.evaluate((n) => app.root.querySelector('.run-form .bs-form[data-name=' + n + ']').inert, name);

test('F5 shows the form in front of the workbench; its buttons run its procedures, and closing it ends the run', async (t) => {
  if (!run(t)) return;
  await openFile('Main.bas');
  await command('run.start');
  await shown('Notes');
  await printed('shown');
  assert.strictEqual(await page.evaluate(() => app.running), true, 'Main has returned, and the program runs while its form is open');
  const look = await page.evaluate(() => {
    const pane = app.root.querySelector('.run-form');
    const box = pane.getBoundingClientRect();
    const around = app.root.querySelector('.bsw').getBoundingClientRect();
    return {
      inside: box.left >= around.left && box.right <= around.right && box.top >= around.top && box.bottom <= around.bottom,
      dark: getComputedStyle(pane.querySelector('.bs-form')).colorScheme
    };
  });
  assert.deepStrictEqual(look, { inside: true, dark: 'dark' }, 'inside the workbench, in the Studio\'s theme');

  await page.fill('.run-form [data-name=txtNote] input', 'milk');
  await page.click('.run-form [data-name=btnAdd]');
  await printed('added milk');
  await shown('Notes (1)');

  // Dragged by its title bar.
  const before = await page.evaluate(() => app.root.querySelector('.run-form').offsetLeft);
  const bar = await page.locator('.run-form .rf-bar').boundingBox();
  await page.mouse.move(bar.x + 60, bar.y + 10);
  await page.mouse.down();
  await page.mouse.move(bar.x + 160, bar.y + 50, { steps: 4 });
  await page.mouse.up();
  assert.strictEqual(await page.evaluate(() => app.root.querySelector('.run-form').offsetLeft), before + 100);

  await page.click('.run-form .rf-close');
  await until(() => !app.running && /bye\n[^\n]*Finished/.test(app.views.output.element.innerText), 'Unload, and the end of the run');
  await noForms();
});

test('a form shown modal holds the others and the script until it is closed; Stop closes every form', async (t) => {
  if (!run(t)) return;
  await command('run.start');
  await shown('Notes');
  await page.click('.run-form [data-name=btnAsk]');
  await shown('Sure?');
  assert.strictEqual(await inert('Home'), true, 'the form behind cannot be used');
  assert.doesNotMatch(await output(), /asked/);
  await page.click('.run-form [data-name=btnOk]');
  await printed('asked');
  assert.strictEqual(await inert('Home'), false);
  assert.deepStrictEqual(await formTitles(), ['Notes']);

  // A modal form closed by its own button lets the script go on too, and its window goes.
  await page.click('.run-form [data-name=btnAsk]');
  await shown('Sure?');
  await page.click('.run-form:has([data-name=btnOk]) .rf-close');
  await until(() => (app.views.output.element.innerText.match(/asked/g) || []).length === 2, 'the script to go on');
  assert.deepStrictEqual(await formTitles(), ['Notes']);

  await command('run.stop');
  await until(() => !app.running && /Stopped/.test(app.views.output.element.innerText), 'the program to stop');
  await noForms();
});

test('a breakpoint in an event procedure holds the program, and an error in one is shown with its line', async (t) => {
  if (!run(t)) return;
  await openFile('Home.bas');
  await page.evaluate(() => { app.view.dispatch({ selection: { anchor: app.view.state.doc.line(19).from } }); app.command('debug.toggle'); });
  await command('run.start');
  await shown('Notes');
  await page.fill('.run-form [data-name=txtNote] input', 'eggs');
  await page.click('.run-form [data-name=btnAdd]');
  await until(() => !!app.paused && app.paused.stack[app.paused.frame].line === 19, 'the program to be held');
  assert.strictEqual(await inert('Home'), true, 'held, the form takes no clicks');
  assert.doesNotMatch(await output(), /added eggs/);
  await command('run.start');        // continues
  await printed('added eggs');
  await until(() => !app.paused && app.running, 'the program to go on');
  assert.strictEqual(await inert('Home'), false);
  await command('debug.clear');

  await page.evaluate(() => { app.store.values.pauseOnError = false; });
  await command('run.start');
  await shown('Notes');
  await page.click('.run-form [data-name=btnBad]');
  await until(() => /Home\.bas:31 .*Division by zero/.test(app.views.output.element.innerText), 'the error with its line');
  await page.click('.run-form [data-name=btnAdd]');
  await printed('added ');
  assert.strictEqual(await page.evaluate(() => app.running), true);
  await command('run.stop');
  await noForms();
});

test('Run Current File Only shows the form of the file on screen', async (t) => {
  if (!run(t)) return;
  await openFile('Ask.bas');
  await command('run.file');
  await shown('Sure?');
  await until(() => /▶ Form Ask — 3 files/.test(app.views.output.element.innerText), 'what is run');
  assert.doesNotMatch(await output(), /shown/, 'Main is not called');
  await page.click('.run-form [data-name=btnOk]');
  await until(() => !app.running && /Finished/.test(app.views.output.element.innerText), 'the end, with the last form closed');
  await noForms();
});

test('Stop ends a program with forms that never returns, and the page stays alive meanwhile', async (t) => {
  if (!run(t)) return;
  await openFile('Main.bas');
  await page.evaluate((text) => app.view.dispatch({ changes: { from: 0, to: app.view.state.doc.length, insert: text } }), FOREVER);
  await command('run.start');
  await shown('Notes');
  const waited = await page.evaluate(() => new Promise((resolve) => {
    const from = performance.now();
    setTimeout(() => resolve(performance.now() - from), 50);
  }));
  assert.ok(waited < 1000, 'the page answers while the program loops: ' + waited);
  await command('run.stop');
  await until(() => !app.running && /Stopped/.test(app.views.output.element.innerText), 'the program to stop');
  await noForms();
  assert.deepStrictEqual(errors, []);
});
