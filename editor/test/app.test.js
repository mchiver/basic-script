'use strict';

/*
 * The editor in a real window, driven through Electron. Needs a display (set DISPLAY or WAYLAND_DISPLAY);
 * without one the tests are skipped. They build first, so they test what "npm start" would show.
 */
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
let folder;
let userData;
let mainErrors = '';          // what the main process printed

test.before(async () => {
  if (skip) return;
  require('../tools/build.js');
  const { _electron } = require('playwright-core');
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-editor-'));
  userData = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-editor-data-'));
  fs.writeFileSync(path.join(folder, 'Shapes.bas'), 'Option Explicit\n\nPublic Function CircleArea(ByVal radius As Double) As Double\n    CircleArea = 3.14159 * radius * radius\nEnd Function\n');
  fs.writeFileSync(path.join(folder, 'Main.bas'), 'Option Explicit\n\nSub Main()\n    Debug.Print "area: " & CircleArea(2)\nEnd Sub\n');
  fs.writeFileSync(path.join(folder, 'host.json'), JSON.stringify({
    globals: [{ name: 'Plan', type: 'PlanInfo' }],
    types: [{ name: 'PlanInfo', members: [{ name: 'Title', type: 'String', description: 'The title.' }, { name: 'Threads', type: 'Long' }] }]
  }));
  app = await _electron.launch({ executablePath: require('electron'), args: [ROOT, '--no-sandbox', '--disable-gpu', '--user-data-dir=' + userData] });
  app.process().stderr.on('data', (data) => { mainErrors += data; });
  page = await app.firstWindow();
  for (let i = 0; i < 100 && !(await page.evaluate(() => !!(window.app && window.app.program && window.app.docs))); i++) await page.waitForTimeout(100);
});

test.after(async () => {
  // A window with changed files asks what to do with them before it closes, and nobody is there to answer.
  if (page) await page.evaluate(() => app.docs.forEach((d) => { d.savedDoc = d === app.active ? app.view.state.doc : d.state.doc; })).catch(() => {});
  if (app) await app.close();
  [folder, userData].forEach((dir) => dir && fs.rmSync(dir, { recursive: true, force: true }));
});

const settle = (ms) => page.waitForTimeout(ms || 900);

/*
 * Playwright's own waits and clicks go by animation frames, and a window that the desktop is not drawing (it
 * happens under Wayland, and with the window behind others) gives none. These go by timers instead.
 */
async function until(check, what, ms) {
  const end = Date.now() + (ms || 6000);
  for (;;) {
    const got = await page.evaluate(check);
    if (got) return got;
    if (Date.now() > end) assert.fail('Waited for ' + what);
    await page.waitForTimeout(100);
  }
}
const focusEditor = () => page.evaluate(() => app.view.focus());

test('a new file takes typing, lays out blocks and closes them', { skip }, async () => {
  await page.evaluate(() => app.command('file.new'));
  await focusEditor();
  await page.keyboard.type('Sub Main()\nDebug.Print "hello"\n');
  const text = await page.evaluate(() => app.view.state.doc.toString());
  assert.strictEqual(text, 'Sub Main()\n    Debug.Print "hello"\n    \nEnd Sub');
});

test('Ctrl+Space offers what can come next, with help beside it', { skip }, async () => {
  await page.keyboard.type('Debug.Print Le');
  await page.keyboard.press('Control+Space');
  await until(() => !!document.querySelector('.cm-tooltip-autocomplete li'), 'the list');
  const items = await page.evaluate(() => Array.from(document.querySelectorAll('.cm-tooltip-autocomplete li')).map((l) => l.textContent));
  assert.ok(items.some((i) => i.startsWith('Left')), items.join('|'));
  await until(() => !!document.querySelector('.cm-completionInfo'), 'the help beside the list');
  await page.keyboard.press('Escape');
});

test('a mistake is underlined, listed in Problems, and goes when it is mended', { skip }, async () => {
  await page.keyboard.type('x = (1 +');
  await settle(2200);
  const problems = await page.evaluate(() => Array.from(app.problems.values()).flat().map((p) => p.line));
  assert.ok(problems.length >= 1);
  assert.ok(await page.evaluate(() => !!document.querySelector('.cm-lintRange-error')));
  await page.keyboard.press('Control+z');
  await settle(2200);
  assert.strictEqual(await page.evaluate(() => app.problems.size), 0);
});

test('a folder is one program: names cross files, and so does a run', { skip }, async () => {
  // The scratch file of the tests above is part of the program as long as it is open, and it has a Main of its own.
  await page.evaluate(async () => { for (const d of app.docs.slice()) { d.savedDoc = d === app.active ? app.view.state.doc : d.state.doc; await app.closeDoc(d); } });
  await page.evaluate((f) => app.openFolder(f), folder);
  await page.evaluate((f) => app.openPath(f + '/Main.bas'), folder);
  await settle();
  const found = await page.evaluate(() => JSON.stringify(Array.from(app.problems.entries())));
  assert.strictEqual(found, '[]', 'CircleArea is in the other file');
  await page.evaluate(() => app.command('run.start'));
  await until(() => /Finished/.test(app.views.output.element.innerText), 'the run to finish');
  const output = await page.evaluate(() => app.views.output.element.innerText);
  assert.match(output, /area: 12\.56636/);
});

test('go to definition leaves for the file that declares the name', { skip }, async () => {
  await page.evaluate(() => { const t = app.view.state.doc.toString(); app.view.dispatch({ selection: { anchor: t.indexOf('CircleArea') + 2 } }); app.view.focus(); });
  await page.keyboard.press('F12');
  await settle(500);
  assert.strictEqual(await page.evaluate(() => app.active.name), 'Shapes.bas');
});

test('a hover tells what a name is', { skip }, async () => {
  await page.evaluate((f) => app.openPath(f + '/Main.bas'), folder);
  const at = await page.evaluate(() => { const c = app.view.coordsAtPos(app.view.state.doc.toString().indexOf('CircleArea') + 3); return { x: c.left, y: (c.top + c.bottom) / 2 }; });
  await page.mouse.move(at.x, at.y);
  await until(() => !!document.querySelector('.cm-tooltip-hover'), 'the hover');
  assert.match(await page.evaluate(() => document.querySelector('.cm-tooltip-hover').innerText), /Function CircleArea\(radius As Double\) As Double/);
});

test('host.json tells the editor what the host hands to scripts', { skip }, async () => {
  const known = await page.evaluate((f) => app.openPath(f + '/Main.bas').then(() => app.program.project.world.globals.map((g) => g.name)), folder);
  assert.deepStrictEqual(known, ['Plan']);
  // completion after the dot
  await page.evaluate(() => { const d = app.view.state.doc; app.view.dispatch({ changes: { from: d.length, insert: 'Sub T()\n    Debug.Print Plan.' }, selection: { anchor: d.length + 29 } }); app.view.focus(); });
  await page.keyboard.press('Control+Space');
  await until(() => !!document.querySelector('.cm-tooltip-autocomplete li'), 'the list');
  const items = await page.evaluate(() => Array.from(document.querySelectorAll('.cm-tooltip-autocomplete li')).map((l) => l.textContent));
  assert.ok(items.some((i) => i.startsWith('Title')) && items.some((i) => i.startsWith('Threads')), items.join('|'));
  await page.keyboard.press('Escape');
  // a member the file does not list
  await page.keyboard.type('Titel');
  await settle(2200);
  const mistakes = await page.evaluate(() => Array.from(app.problems.values()).flat().map((p) => p.message));
  assert.ok(mistakes.some((m) => /PlanInfo has no member "Titel"/.test(m)), mistakes.join('|'));
  // editing the file changes what is known, at once
  await page.evaluate((f) => app.openPath(f + '/host.json'), folder);
  await page.evaluate(() => { const t = app.view.state.doc.toString(); app.view.dispatch({ changes: { from: 0, to: t.length, insert: t.replace('"Threads"', '"Titel"') } }); });
  await settle(2500);
  assert.ok(!(await page.evaluate(() => Array.from(app.problems.values()).flat().some((p) => /Titel/.test(p.message)))));
  // a file with a mistake in it is a problem of its own
  await page.evaluate(() => { app.view.dispatch({ changes: { from: 0, to: app.view.state.doc.length, insert: '{ "globals": [ ' } }); });
  await settle(1500);
  const own = await page.evaluate((f) => (app.problems.get(f + '/host.json') || []).map((p) => p.message), folder);
  assert.match(own[0] || '', /Not valid JSON/);
  // put it right again, and leave the folder as it was for the tests after
  await page.evaluate((f) => { const t = app.view.state.doc; app.view.dispatch({ changes: { from: 0, to: t.length, insert: '{ "globals": [ { "name": "Plan" } ] }' } }); app.openPath(f + '/Main.bas'); }, folder);
  await page.evaluate(() => { const d = app.view.state.doc; const t = d.toString(); app.view.dispatch({ changes: { from: t.indexOf('Sub T()'), to: d.length, insert: '' } }); });
  await settle(1500);
});

test('a run reports an error with a link to its line', { skip }, async () => {
  await page.evaluate(() => { const d = app.view.state.doc; app.view.dispatch({ changes: { from: d.toString().indexOf('Debug.Print'), insert: 'Debug.Print 1 / 0\n    ' } }); });
  await page.evaluate(() => app.command('run.start'));
  // The program is held on the error, with the Debug panel in front; the Output has it already.
  await until(() => !!app.views.output.element.querySelector('.line.error a.where'), 'the error');
  assert.match(await page.evaluate(() => app.views.output.element.querySelector('.line.error').textContent), /Main\.bas:4 .*Division by zero/);
  await until(() => !!app.paused && /Division by zero/.test(app.views.debug.element.innerText), 'the program held on it');
  await page.evaluate(() => { app.command('run.stop'); });
});

test('saving writes the file and clears the mark of a changed one', { skip }, async () => {
  await page.evaluate(() => app.view.dispatch({ changes: { from: 0, insert: "' note\n" } }));
  assert.strictEqual(await page.evaluate(() => app.isDirty(app.active)), true);
  await page.evaluate(() => app.command('file.save'));
  await settle(300);
  assert.strictEqual(await page.evaluate(() => app.isDirty(app.active)), false);
  assert.ok(fs.readFileSync(path.join(folder, 'Main.bas'), 'utf8').startsWith("' note\n"));
});

test('the settings page changes how code is laid out', { skip }, async () => {
  await page.evaluate(() => app.command('settings.open'));
  await page.evaluate(() => { const s = document.getElementById('set-indentWidth'); s.value = '2'; s.dispatchEvent(new Event('change')); });
  await page.keyboard.press('Escape');
  await page.evaluate(() => { app.command('file.new'); });
  await focusEditor();
  await page.keyboard.type('Sub A()\nx = 1');
  assert.strictEqual(await page.evaluate(() => app.view.state.doc.line(2).text), '  x = 1');
});

test('activating the file that is on screen already keeps what was typed', { skip }, async () => {
  await page.evaluate(() => {
    app.command('file.new');
    app.view.dispatch({ changes: { from: 0, insert: "' typed\nx = 1\n" } });
    document.querySelector('.tab.on').click();
    app.openKey(app.active.key, { line: 2 });
  });
  await settle(300);
  assert.strictEqual(await page.evaluate(() => app.view.state.doc.line(1).text), "' typed");
  assert.strictEqual(await page.evaluate(() => app.isDirty(app.active)), true);
});

/** Closes every tab without asking, and opens one file of the folder as it is now on disk. */
async function only(name, text) {
  await page.evaluate(async () => { for (const d of app.docs.slice()) { d.savedDoc = d === app.active ? app.view.state.doc : d.state.doc; await app.closeDoc(d); } });
  if (text !== undefined) fs.writeFileSync(path.join(folder, name), text);
  await page.evaluate(async (file) => { await app.reloadFolder(); await app.openPath(file); }, path.join(folder, name));
  await settle();
}
const cursorIn = (word) => page.evaluate((w) => { app.view.dispatch({ selection: { anchor: app.view.state.doc.toString().indexOf(w) + 1 } }); app.view.focus(); }, word);

test('references are listed, and a rename reaches the files that are not open', { skip }, async () => {
  fs.writeFileSync(path.join(folder, 'Shapes.bas'), 'Public Function CircleArea(ByVal radius As Double) As Double\n    CircleArea = radius\nEnd Function\n');
  await only('Main.bas', 'Sub Main()\n    Debug.Print CircleArea(2)\nEnd Sub\n');
  await cursorIn('CircleArea');
  await page.evaluate(() => { app.command('go.references'); });
  await until(() => document.querySelectorAll('.references .hit').length === 3, 'three places');
  await page.evaluate(() => { app.command('edit.rename'); });
  await until(() => !!document.querySelector('.qp-box input'), 'the question');
  await page.keyboard.type('Area');
  await page.keyboard.press('Enter');
  await until(() => app.docs.length === 2 && app.docs.every((d) => app.isDirty(d)), 'both files changed');
  assert.match(await page.evaluate(() => app.view.state.doc.toString()), /Debug\.Print Area\(2\)/);
  assert.ok(await page.evaluate((f) => app.program.text(f + '/Shapes.bas').includes('Function Area('), folder));
  assert.ok(fs.readFileSync(path.join(folder, 'Shapes.bas'), 'utf8').includes('CircleArea'), 'nothing is written until saved');
});

test('Replace All changes every file, unsaved', { skip }, async () => {
  await only('Main.bas');
  await page.evaluate(() => { app.command('search.files'); });
  await page.evaluate(() => {
    const fill = (label, value) => { const i = document.querySelector('[aria-label="' + label + '"]'); i.value = value; i.dispatchEvent(new Event('input')); };
    fill('Find in files', 'circlearea');
    fill('Replace with', 'Disc');
  });
  await until(() => document.querySelectorAll('.search .hit').length > 0, 'the results');
  await page.evaluate(() => {
    Array.from(document.querySelectorAll('.search button')).find((b) => b.textContent === 'Replace All').click();
  });
  await until(() => app.docs.length === 2, 'the other file to be opened');
  await settle(500);
  assert.ok(await page.evaluate(() => app.program.names().every((k) => !/CircleArea/.test(app.program.text(k)))));
});

test('a run-time error is marked on its line until the text changes', { skip }, async () => {
  await only('Shapes.bas', '');
  await only('Main.bas', 'Sub Main()\n    Dim x As Long\n    x = 1 / 0\nEnd Sub\n');
  await page.evaluate(() => { app.command('run.start'); });
  await until(() => !!document.querySelector('.cm-failedLine'), 'the marked line');
  assert.match(await page.evaluate(() => document.querySelector('.cm-failedLine').textContent), /1 \/ 0/);
  await until(() => Array.from(app.problems.values()).flat().some((p) => /Run-time error 11/.test(p.message)), 'the problem');
  await page.evaluate(() => { app.command('run.stop'); app.view.dispatch({ changes: { from: 0, insert: "' changed\n" } }); });
  await settle(2200);
  assert.strictEqual(await page.evaluate(() => !!document.querySelector('.cm-failedLine') || app.problems.size > 0), false);
});

test('a block can be chosen from the list and filled in with Tab', { skip }, async () => {
  await only('Main.bas', 'Sub Main()\n    \nEnd Sub\n');
  await page.evaluate(() => { app.view.dispatch({ selection: { anchor: 15 } }); app.view.focus(); });
  await page.keyboard.type('For');
  await until(() => Array.from(document.querySelectorAll('.cm-tooltip-autocomplete li')).some((l) => l.textContent.startsWith('For … Next')), 'the snippet');
  await page.evaluate(() => Array.from(document.querySelectorAll('.cm-tooltip-autocomplete li')).find((l) => l.textContent.startsWith('For … Next')).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 })));
  await page.keyboard.type('n');
  await page.keyboard.press('Tab');
  await page.keyboard.type('2');
  assert.match(await page.evaluate(() => app.view.state.doc.toString()), /\n    For n = 2 To count\n +\n    Next\n/);
});

test('host.json is coloured as JSON', { skip }, async () => {
  await only('host.json');
  await until(() => !!document.querySelector('.cm-content .tok-propertyName'), 'the colours');
});

const DEBUGGED = [
  'Function Twice(ByVal n As Long) As Long',
  '    Twice = n * 2',
  'End Function',
  'Sub Main()',
  '    Dim list(1 To 2) As Long',
  '    total = 3',
  '    list(2) = Twice(total)',
  '    Debug.Print list(2)',
  'End Sub',
  ''
].join('\n');
const pausedOn = (line) => until('!!app.paused && app.paused.stack[app.paused.frame].line === ' + line, 'the program to be held at line ' + line);
const debugText = () => page.evaluate(() => app.views.debug.element.innerText);

test('a breakpoint holds the program; stepping goes through it, with its variables', { skip }, async () => {
  await only('Main.bas', DEBUGGED);
  // one on the Dim, where nothing starts: it moves to the next line
  await page.evaluate(() => { app.view.dispatch({ selection: { anchor: app.view.state.doc.line(5).from } }); app.command('debug.toggle'); });
  await page.evaluate(() => { app.command('run.start'); });
  await pausedOn(6);
  await until(() => document.querySelector('.cm-pausedLine').textContent.includes('total = 3'), 'the line');
  assert.deepStrictEqual(await page.evaluate(() => app.breakpoints.get(app.active.key)), [6]);
  await page.evaluate(() => { app.command('debug.stepOver'); });
  await pausedOn(7);
  await page.evaluate(() => { app.command('debug.stepInto'); });
  await pausedOn(2);
  await until(() => /n = 3/.test(app.views.debug.element.innerText), 'the parameter');
  assert.match(await debugText(), /Twice\s*Main\.bas:2[^]*Main\s*Main\.bas:7/);
  await page.evaluate(() => { app.command('debug.stepOut'); });
  await pausedOn(8);
  await until(() => /list = \(1 To 2\)/.test(app.views.debug.element.innerText), 'the array');
  await page.evaluate(() => Array.from(document.querySelectorAll('.variable')).find((r) => r.textContent.includes('list')).click());
  await until(() => /\(2\) = 6/.test(app.views.debug.element.innerText), 'its elements');
});

test('while held, a hover tells what a name holds', { skip }, async () => {
  const at = await page.evaluate(() => { const c = app.view.coordsAtPos(app.view.state.doc.toString().indexOf('total = 3') + 2); return { x: c.left, y: (c.top + c.bottom) / 2 }; });
  await page.mouse.move(at.x, at.y);
  await until(() => !!document.querySelector('.bs-tip-value'), 'the value');
  assert.strictEqual(await page.evaluate(() => document.querySelector('.bs-tip-value').textContent), 'total = 3');
  await page.evaluate(() => { app.command('run.start'); });
  await until(() => !app.running && /Finished/.test(app.views.output.element.innerText), 'the end');
  assert.ok(await page.evaluate(() => Array.from(app.views.output.element.children).some((line) => line.textContent === '6')), 'what was printed');
  assert.strictEqual(await page.evaluate(() => !!document.querySelector('.cm-pausedLine')), false);
});

test('an error holds the program where it happened; Stop ends it', { skip }, async () => {
  await page.evaluate(() => { app.command('debug.clear'); });
  await only('Main.bas', 'Sub Main()\n    Dim x As Long\n    x = 4\n    x = x / 0\nEnd Sub\n');
  await page.evaluate(() => { app.command('run.start'); });
  await pausedOn(4);
  await until(() => /Stopped on an error/.test(app.views.debug.element.innerText) && /x = 4/.test(app.views.debug.element.innerText), 'the variables');
  assert.match(await page.evaluate(() => app.views.output.element.innerText), /Division by zero/);
  await page.evaluate(() => { app.command('run.stop'); });
  await until(() => !app.running && !app.paused, 'the end');
});

test('Pause holds a program that does not end', { skip }, async () => {
  await only('Main.bas', 'Sub Main()\n    Do\n        n = n + 1\n    Loop\nEnd Sub\n');
  await page.evaluate(() => { app.command('run.start'); });
  await settle(500);
  await page.evaluate(() => { app.command('debug.pause'); });
  await until(() => !!app.paused && /n = \d/.test(app.views.debug.element.innerText), 'the pause');
  await page.evaluate(() => { app.command('run.stop'); });
  await until(() => !app.running, 'the end');
});

test('the Debug panel follows the program while it stays in front', { skip }, async () => {
  const says = (text) => until('app.views.debug.element.querySelector(".state").textContent.startsWith(' + JSON.stringify(text) + ')', 'the panel to say ' + text);
  await only('Main.bas', 'Sub Main()\n    x = 1\nEnd Sub\n');
  await page.evaluate(() => { app.command('view.debug'); app.view.dispatch({ selection: { anchor: app.view.state.doc.line(3).from } }); app.command('debug.toggle'); app.command('run.start'); });
  await pausedOn(3);                 // End Sub
  await page.evaluate(() => { app.command('run.start'); });
  await says('Not running');
  assert.strictEqual(await page.evaluate(() => app.views.debug.element.querySelector('[data-command="run.stop"]').disabled), true);
  // and from the start of a run that is not held
  await page.evaluate(() => { app.command('debug.clear'); });
  await only('Main.bas', 'Sub Main()\n    Do\n    Loop\nEnd Sub\n');
  await page.evaluate(() => { app.command('run.start'); });
  await says('Running');
  await page.evaluate(() => { app.command('run.stop'); });
  await says('Not running');
});

test('a folder without host.json is opened without an error in the main process', { skip }, async () => {
  const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-editor-bare-'));
  fs.writeFileSync(path.join(bare, 'Main.bas'), 'Sub Main()\nEnd Sub\n');
  mainErrors = '';
  await page.evaluate((f) => app.openFolder(f), bare);
  await settle();
  assert.doesNotMatch(mainErrors, /Error occurred in handler/);
});
