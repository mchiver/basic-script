'use strict';

/*
 * The library in a plain browser: the sample page, served on localhost, in Google Chrome without a window.
 * A test cannot answer the folder picker, so it is replaced by one that gives a folder of the browser's
 * private file system, which has the same handles. Skipped without Chrome.
 */
const test = require('node:test');
const assert = require('node:assert');
const { serve } = require('../web/serve.js');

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
  page = await browser.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('scripts', { create: true });
  });
  await page.goto('http://localhost:' + server.address().port + '/');
});

test.after(async () => {
  if (browser) await browser.close();
  if (server) server.close();
});

const inApp = (code) => page.locator('#workbench').evaluate((element, source) => {
  const app = { root: element.shadowRoot };
  return new Function('root', 'return (' + source + ')')(app.root);
}, code);
const output = () => inApp('root.querySelector("#panel").innerText');
async function until(check, what) {
  const end = Date.now() + 8000;
  for (;;) {
    if (await check()) return;
    if (Date.now() > end) assert.fail('Waited for ' + what + '. ' + errors.join('; ') + ' Panel: ' + await output().catch(() => ''));
    await page.waitForTimeout(100);
  }
}
const run = (t) => { if (missing) t.skip('no Google Chrome'); return !missing; };

test('choosing a folder writes the sample script there and attaches', async (t) => {
  if (!run(t)) return;
  await page.click('#choose');
  await until(() => page.isEnabled('#ok'), 'the application to be attached');
  assert.match(await page.textContent('#said'), /Running the scripts of scripts\./);
  await until(async () => /Set Ok = OkButton/.test(await inApp('root.querySelector(".cm-content").innerText')), 'the script to be open');
});

test('a breakpoint holds the click, and the debugger shows it', async (t) => {
  if (!run(t)) return;
  await page.getByText('clicks = clicks + 1').click();
  await page.keyboard.press('F9');
  await page.waitForTimeout(100);
  await page.click('#ok');
  await until(async () => /Ok_Click/.test(await output()), 'the run to be held');
  await page.getByText('clicks = clicks + 1').click();
  await page.keyboard.press('F5');
  await until(async () => /finished/.test(await inApp('root.querySelector("#panel [data-p=output]").click(), root.querySelector("#panel").innerText')), 'the run to finish');
  await page.keyboard.press('F9');
});

test('a saved change is what the next click runs, and it is in the file', async (t) => {
  if (!run(t)) return;
  await page.getByText('" times"').click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Debug.Print "and saved"');
  await page.keyboard.press('Control+s');
  await until(async () => /reloaded the scripts/.test(await output()), 'the reload');
  const text = await page.evaluate(async () => (await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('scripts')).getFileHandle('App.bas')).getFile()).text());
  assert.match(text, /and saved/);
});

test('the application\'s form is drawn in its page, designed in the editor, and held with a run of it', async (t) => {
  if (!run(t)) return;
  await page.locator('#forms .bs-form [data-name=btnGreet]').waitFor();
  await page.locator('#workbench').getByText('Hello.bas').first().click();
  await until(async () => /Sub btnGreet_Click/.test(await inApp('root.querySelector(".cm-content").innerText')), 'the form\'s file to be open');
  await until(() => inApp('!!root.querySelector(".bs-form")'), 'the designer to draw the form');
  await page.getByText('Debug.Print "Hello, "').click();
  await page.keyboard.press('F9');
  await page.waitForTimeout(100);
  await page.fill('#forms [data-name=txtName] input', 'Ann');
  await page.click('#forms [data-name=btnGreet]');
  await until(async () => /btnGreet_Click/.test(await output()), 'the run to be held');
  assert.strictEqual(await page.evaluate(() => document.querySelector('#forms .bs-form').inert), true, 'held, the form takes no clicks');
  await page.getByText('Debug.Print "Hello, "').click();
  await page.keyboard.press('F5');
  await until(async () => /Hello, Ann/.test(await inApp('root.querySelector("#panel [data-p=output]").click(), root.querySelector("#panel").innerText')), 'the run to go on');
  await until(() => page.evaluate(() => document.querySelector('#forms .bs-form').inert === false), 'the form to be let go');
  await page.keyboard.press('F9');
});

test('with an application that has no forms, a Page block is the mistake it would be there, and is not designed', async (t) => {
  if (!run(t)) return;
  const found = await page.evaluate(async () => {
    const element = document.body.appendChild(document.createElement('div'));
    element.style.height = '400px';
    const editor = await window.BasicScriptEditor.create(element, { name: 'plain' });
    const folder = await editor.chooseFolder();
    const link = await editor.attach({ runtime: new window.BasicScript.Runtime({}), folder, name: 'Plain', version: '1' });
    const app = editor.workbench.app;
    await app.openPath(folder + '/Hello.bas');
    await new Promise((resolve) => setTimeout(resolve, 1500));
    app.root.querySelector('#panel [data-p=problems]').click();
    const said = app.root.querySelector('#panel').innerText;
    const drawn = !!app.root.querySelector('.bs-form');
    link.close();
    await new Promise((resolve) => setTimeout(resolve, 600));
    const after = !!app.root.querySelector('.bs-form');
    await editor.close();
    element.remove();
    return { said, drawn, after };
  });
  assert.match(found.said, /A Page block needs a base class, and this host names none for Page blocks/);
  assert.strictEqual(found.drawn, false, 'no designer while the application has no forms');
  assert.strictEqual(found.after, true, 'detached, the form is designed again');
});

test('files are made, renamed and deleted in the folder', async (t) => {
  if (!run(t)) return;
  const names = await page.evaluate(async () => {
    const editor = await window.BasicScriptEditor.create(document.body.appendChild(document.createElement('div')), { name: 'second' });
    const folder = await editor.chooseFolder();
    const list = async () => (await editor.files.list(folder)).map((e) => e.name);
    await editor.files.create(folder + '/A.bas', 'x = 1\r\n');
    const taken = await editor.files.create(folder + '/A.bas').then(() => 'made', () => 'refused');
    await editor.files.rename(folder + '/A.bas', folder + '/B.bas');
    const renamed = await list();
    const read = await editor.files.read(folder + '/B.bas');
    await editor.files.trash(folder + '/B.bas');
    const left = await list();
    await editor.close();
    return { taken, renamed, text: read.text, eol: read.eol, left };
  });
  assert.deepStrictEqual(names, { taken: 'refused', renamed: ['App.bas', 'B.bas', 'Hello.bas'], text: 'x = 1\n', eol: 'crlf', left: ['App.bas', 'Hello.bas'] });
});

test('the last session comes back after the page is loaded again', async (t) => {
  if (!run(t)) return;
  const restored = async () => page.evaluate(async () => {
    const element = document.body.appendChild(document.createElement('div'));
    const editor = await window.BasicScriptEditor.create(element, { name: 'third' });
    if (!editor.workbench.app.store.session) await editor.workbench.app.openFolder(await editor.chooseFolder());
    else await editor.restore();
    const app = editor.workbench.app;
    const folder = app.folder;
    await new Promise((resolve) => setTimeout(resolve, 900));      // the session is kept a moment later
    return folder;
  });
  assert.strictEqual(await restored(), '/scripts');
  await page.reload();
  assert.strictEqual(await restored(), '/scripts');
});

test('a browser without the folder picker gets a message', async (t) => {
  if (!run(t)) return;
  const other = await browser.newPage();
  await other.addInitScript(() => { delete window.showDirectoryPicker; });
  await other.goto(page.url());
  await other.getByText('Use Chrome or Edge').waitFor();
  await other.close();
  assert.deepStrictEqual(errors, []);
});
