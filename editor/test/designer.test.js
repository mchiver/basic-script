'use strict';

/*
 * The form designer in a real window, driven with the mouse and the keys through Electron. Needs a
 * display, as app.test.js does; without one the tests are skipped. What the designer changes in a
 * text, without a screen, is in design.test.js.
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
  'Control AddressBox',
  '    TextBox txtStreet',
  '        Label = "Street"',
  '    End TextBox',
  'End Control',
  '',
  'Page Home',
  '    Title = "Notes"',
  '    TextBox txtNote',
  '        Label = "Note"',
  '    End TextBox',
  '    Row rowMain',
  '        Column colLeft',
  '            Width = 4',
  '            Button btnAdd',
  '                Caption = "Add"',
  '            End Button',
  '        End Column',
  '        Column colRight',
  '            ListBox lstNotes',
  '            End ListBox',
  '        End Column',
  '    End Row',
  '    Layout layMain',
  '        Columns = "120, *, *"',
  '        Label lblA',
  '            Caption = "A1"',
  '        End Label',
  '        Button btnExact',
  '            Caption = "exact"',
  '            X = 200',
  '            Y = 40',
  '        End Button',
  '    End Layout',
  '',
  '    Sub btnAdd_Click()',
  '        lstNotes.AddItem txtNote.Text',
  '    End Sub',
  'End Page',
  ''
].join('\n');

let app;
let page;
let folder;
let userData;

test.before(async () => {
  if (skip) return;
  require('../tools/build.js');
  const { _electron } = require('playwright-core');
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-designer-'));
  userData = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-designer-data-'));
  fs.writeFileSync(path.join(folder, 'Home.bas'), HOME);
  fs.writeFileSync(path.join(folder, 'Main.bas'), 'Option Explicit\n\nSub Main()\n    Debug.Print "hi"\nEnd Sub\n');
  app = await _electron.launch({ executablePath: require('electron'), args: [ROOT, '--no-sandbox', '--disable-gpu', '--user-data-dir=' + userData] });
  page = await app.firstWindow();
  for (let i = 0; i < 100 && !(await page.evaluate(() => !!(window.app && window.app.program && window.app.docs))); i++) await page.waitForTimeout(100);
  await page.evaluate((f) => app.openFolder(f), folder);
});

test.after(async () => {
  // A window with changed files asks what to do with them before it closes, and nobody is there to answer.
  if (page) await page.evaluate(() => app.docs.forEach((d) => { d.savedDoc = d === app.active ? app.view.state.doc : d.state.doc; })).catch(() => {});
  if (app) await app.close();
  [folder, userData].forEach((dir) => dir && fs.rmSync(dir, { recursive: true, force: true }));
});

async function until(check, what, argument) {
  const end = Date.now() + 6000;
  for (;;) {
    const got = await page.evaluate(check, argument);
    if (got) return got;
    if (Date.now() > end) assert.fail('Waited for ' + what);
    await page.waitForTimeout(100);
  }
}

const openFile = (name) => page.evaluate((file) => app.openPath(file), path.join(folder, name));
const text = () => page.evaluate(() => app.view.state.doc.toString());
/** The lines of the text between two marks, the marks left out. */
const between = async (from, to) => (await text()).split(from)[1].split(to)[0].split('\n').map((line) => line.trim()).filter(Boolean);
const selection = () => page.evaluate(() => app.designer.selection());
/** Puts the cursor at the first place a text is found in the code. */
const cursorAt = (words) => page.evaluate((w) => app.view.dispatch({ selection: { anchor: app.view.state.doc.toString().indexOf(w) } }), words);

/** Where a control is in the window, and a point inside it. */
async function place(name) {
  const rect = await page.evaluate((n) => app.designer.rectOf(n), name);
  assert.ok(rect, name + ' is drawn');
  return { rect, x: rect.left + Math.min(12, rect.width / 2), y: rect.top + rect.height / 2 };
}

async function click(name, modifiers) {
  const at = await place(name);
  for (const key of modifiers || []) await page.keyboard.down(key);
  await page.mouse.click(at.x, at.y);
  for (const key of modifiers || []) await page.keyboard.up(key);
  await until((n) => app.designer.selection().some((s) => s === n), name + ' to be selected', name);
}

async function drag(from, to) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.waitForTimeout(60);
  await page.mouse.up();
  await page.waitForTimeout(150);
}

/** A point on a tool of the toolbox, brought into view first. */
async function tool(type) {
  return page.evaluate((t) => {
    const node = app.root.querySelector('.ds-tool[data-type=' + t + ']');
    node.scrollIntoView({ block: 'nearest' });
    const box = node.getBoundingClientRect();
    return { x: box.left + 10, y: box.top + box.height / 2 };
  }, type);
}

test('a file with a Page or Control block shows its form beside the code, and the form the cursor is in', { skip }, async () => {
  await openFile('Main.bas');
  assert.deepStrictEqual(await page.evaluate(() => [app.root.querySelector('#designer').hidden, app.root.querySelector('#design-open').hidden]), [true, true], 'no block, no designer');

  await openFile('Home.bas');
  await page.evaluate(() => { app.root.querySelector('#designer').style.width = '640px'; });
  await until(() => !!app.root.querySelector('.ds-place .bs-form'), 'a form to be drawn');
  const first = await page.evaluate(() => [app.root.querySelector('#designer').hidden, app.root.querySelector('.ds-head select').value, Array.from(app.root.querySelector('.ds-head select').options).map((o) => o.text), app.root.querySelector('.ds-place .bs-form').inert]);
  assert.deepStrictEqual(first, [false, 'AddressBox', ['Control AddressBox', 'Page Home'], true], 'the first block of the file, and nothing on it can be used');

  await cursorAt('Title = "Notes"');
  await until(() => app.root.querySelector('.ds-head select').value === 'Home', 'the form the cursor is in');
  assert.strictEqual(await page.evaluate(() => app.root.querySelector('.ds-place .bs-title').textContent), 'Notes');

  // The list chooses too, and takes the cursor along.
  await page.selectOption('.ds-head select', 'AddressBox');
  await until(() => app.view.state.doc.lineAt(app.view.state.selection.main.head).number === 3, 'the cursor to go to the block');
  await cursorAt('Title = "Notes"');
  await until(() => app.root.querySelector('.ds-head select').value === 'Home', 'the form to follow again');
  await page.evaluate(() => app.command('view.form'));
  const side = await page.evaluate(() => [app.side, Array.from(app.root.querySelectorAll('.ds-tool')).map((t) => t.dataset.type).join(' '), Array.from(app.root.querySelectorAll('.ds-tree .row .name')).map((n) => n.textContent).join(' ')]);
  assert.deepStrictEqual(side, ['design', 'Panel Row Composite Layout Tabs SplitPane Column Tab Label TextBox NumberBox DateBox Button CheckBox ComboBox ListBox Tree Alert PropertyGrid Grid Table TableColumn AddressBox',
    'Home txtNote rowMain colLeft btnAdd colRight lstNotes layMain lblA btnExact']);
});

test('a click selects a control, shows its lines in the code and its properties in the list', { skip }, async () => {
  await click('btnAdd');
  const seen = await page.evaluate(() => ({
    selected: app.designer.selection(),
    marks: app.root.querySelectorAll('.ds-mark').length,
    what: app.root.querySelector('.ds-what').textContent,
    properties: Array.from(app.root.querySelectorAll('.ds-prop[data-property]')).map((row) => row.dataset.property + (row.classList.contains('set') ? '*' : '')).join(' '),
    caption: app.root.querySelector('.ds-prop[data-property=Caption] input').value,
    style: app.root.querySelector('.ds-prop[data-property=Style] select').value,
    events: Array.from(app.root.querySelectorAll('.ds-event')).map((b) => b.textContent + (b.classList.contains('set') ? '*' : '')).join(' '),
    line: app.view.state.doc.lineAt(app.view.state.selection.main.head).number,
    focus: app.designer.hasFocus(),
    treeOn: Array.from(app.root.querySelectorAll('.ds-tree .row.on')).map((r) => r.dataset.name).join()
  }));
  assert.deepStrictEqual(seen, {
    selected: ['btnAdd'], marks: 1, what: 'btnAddButton',
    properties: 'Visible Enabled ToolTip Tag TabStop Caption* Style', caption: 'Add', style: 'primary',
    events: 'Click* DblClick GotFocus LostFocus KeyDown', line: 17, focus: true, treeOn: 'btnAdd'
  }, 'a place in a Layout is not offered for a control that is in a column');

  // Ctrl adds to the selection, the arrows go through the controls, and the tree selects too.
  await click('txtNote', ['Control']);
  assert.deepStrictEqual(await selection(), ['btnAdd', 'txtNote']);
  assert.match(await page.evaluate(() => app.root.querySelector('.ds-what').textContent), /^2 controls/);
  await page.click('.ds-tree .row[data-name=lblA]');
  assert.deepStrictEqual(await selection(), ['lblA']);
  assert.match(await page.evaluate(() => Array.from(app.root.querySelectorAll('.ds-prop[data-property]')).map((row) => row.dataset.property).join(' ')), /Cell X Y Width Height/);
  await click('lblA');
  await page.keyboard.press('ArrowLeft');
  assert.deepStrictEqual(await selection(), ['layMain']);
  await page.keyboard.press('ArrowUp');
  assert.deepStrictEqual(await selection(), ['lstNotes']);
});

test('a property set in the list is written into the text and drawn; the usual value needs no line, and a wrong one is refused', { skip }, async () => {
  await click('btnAdd');
  await page.fill('.ds-prop[data-property=Caption] input', 'Add note');
  await page.keyboard.press('Enter');
  await page.selectOption('.ds-prop[data-property=Style] select', 'danger');
  await page.uncheck('.ds-prop[data-property=Enabled] input');
  await page.waitForTimeout(150);
  assert.deepStrictEqual(await between('Button btnAdd', 'End Button'), ['Caption = "Add note"', 'Style = "danger"', 'Enabled = False']);
  assert.deepStrictEqual(await page.evaluate(() => { const b = app.root.querySelector('.ds-place [data-name=btnAdd]'); return [b.textContent, b.dataset.style, b.disabled]; }), ['Add note', 'danger', true]);

  await page.click('.ds-prop[data-property=Style] .ds-clear');
  await page.check('.ds-prop[data-property=Enabled] input');
  await page.waitForTimeout(150);
  assert.deepStrictEqual(await between('Button btnAdd', 'End Button'), ['Caption = "Add note"']);

  await page.click('.ds-tree .row[data-name=btnExact]');
  await page.fill('.ds-prop[data-property=X] input', 'abc');
  await page.keyboard.press('Enter');
  await until(() => /btnExact\.X must be/.test((app.root.querySelector('.toast') || {}).textContent || ''), 'the reason to be said');
  assert.deepStrictEqual(await between('Button btnExact', 'End Button'), ['Caption = "exact"', 'X = 200', 'Y = 40']);

  // A value that is worked out when the program runs is shown as it is written.
  await page.evaluate(() => { const at = app.view.state.doc.toString().indexOf('"Notes"'); app.view.dispatch({ changes: { from: at, to: at + 7, insert: '"Notes " & Now' } }); });
  await page.click('.ds-tree .row[data-name=Home]');
  await until(() => { const box = app.root.querySelector('.ds-prop[data-property=Title] input'); return box && box.value === '= "Notes " & Now'; }, 'the line as it is written');
  await page.evaluate(() => { const at = app.view.state.doc.toString().indexOf('"Notes " & Now'); app.view.dispatch({ changes: { from: at, to: at + 14, insert: '"Notes"' } }); });
});

test('a type dragged from the toolbox becomes a control where it is let go; a double click puts one where the selection is', { skip }, async () => {
  const list = await place('lstNotes');
  await drag(await tool('CheckBox'), { x: list.x, y: list.rect.top + list.rect.height - 4 });
  assert.deepStrictEqual(await between('Column colRight', 'End Column'), ['ListBox lstNotes', 'End ListBox', 'CheckBox chk1', 'Caption = "chk1"', 'End CheckBox']);
  assert.deepStrictEqual(await selection(), ['chk1']);

  // In front of the first control of a holder.
  const note = await place('txtNote');
  await drag(await tool('Label'), { x: note.x, y: note.rect.top + 2 });
  assert.deepStrictEqual((await between('Title = "Notes"', 'Row rowMain')).slice(0, 4), ['Label lbl1', 'Caption = "lbl1"', 'End Label', 'TextBox txtNote']);

  // A column goes into a row only: on a text box it is refused, by a place that takes it or not at all.
  const before = await text();
  await page.click('.ds-tree .row[data-name=rowMain]');
  await page.evaluate(() => app.root.querySelector('.ds-tool[data-type=Column]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
  await until(() => app.designer.selection()[0] === 'col1', 'the new column');
  assert.notStrictEqual(await text(), before);
  assert.deepStrictEqual((await between('End Column\n        Column col1', 'End Row')), ['End Column']);

  await click('chk1');
  await page.evaluate(() => app.root.querySelector('.ds-tool[data-type=AddressBox]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
  await until(() => app.designer.selection()[0] === 'adr1', 'the control of the program');
  assert.deepStrictEqual(await between('End CheckBox', 'End Column'), ['AddressBox adr1', 'End AddressBox'], 'after what was selected, in its holder');
  assert.strictEqual(await page.evaluate(() => app.root.querySelector('.ds-place [data-name=adr1] label').textContent), 'Street', 'drawn with what its block is written with');
});

test('a control is dragged to another place, into a cell of a Layout and to an exact place, and its edges size it', { skip }, async () => {
  // Another place in the order: in front of the text box.
  const note = await place('txtNote');
  await drag(await place('btnAdd'), { x: note.x + 20, y: note.rect.top + 2 });
  assert.deepStrictEqual((await between('End Label', 'Row rowMain')).slice(0, 4), ['Button btnAdd', 'Caption = "Add note"', 'End Button', 'TextBox txtNote']);
  assert.deepStrictEqual(await between('Column colLeft', 'End Column'), ['Width = 4']);

  // Into a cell: the second column of the first row.
  const layout = await place('layMain');
  await drag(await place('btnAdd'), { x: layout.rect.left + 300, y: layout.rect.top + 10 });
  assert.deepStrictEqual(await between('Button btnAdd', 'End Button'), ['Caption = "Add note"', 'Cell = "B1"']);
  assert.match((await text()).split('Layout layMain')[1].split('End Layout')[0], /Button btnAdd/);

  // What has an exact place moves by as much as it is dragged, also where it lies below its holder's own box.
  const exact = await place('btnExact');
  await drag(exact, { x: exact.x + 50, y: exact.y + 10 });
  assert.deepStrictEqual(await between('Button btnExact', 'End Button'), ['Caption = "exact"', 'X = 250', 'Y = 50']);

  await click('btnExact');
  const handle = await page.evaluate(() => { const box = app.root.querySelector('.ds-handle.se').getBoundingClientRect(); return { x: box.left + 4, y: box.top + 4 }; });
  const was = (await place('btnExact')).rect;
  await drag(handle, { x: handle.x + 40, y: handle.y + 20 });
  assert.deepStrictEqual(await between('Button btnExact', 'End Button'), ['Caption = "exact"', 'X = 250', 'Y = 50', 'Width = ' + Math.round(was.width + 40), 'Height = ' + Math.round(was.height + 20)]);

  // Out of the Layout again: its cell goes with it.
  const list = await place('lstNotes');
  await drag(await place('btnAdd'), { x: list.x, y: list.rect.top + 2 });
  assert.deepStrictEqual(await between('Column colRight', 'ListBox lstNotes'), ['Button btnAdd', 'Caption = "Add note"', 'End Button']);

  // What cannot go somewhere is not put there: a column onto the form.
  const before = await text();
  const title = await page.evaluate(() => { const box = app.root.querySelector('.ds-place .bs-title').getBoundingClientRect(); return { x: box.left + 200, y: box.top + 4 }; });
  await drag(await place('colLeft'), title);
  assert.strictEqual(await text(), before);
});

test('Delete removes, copy and paste give new names, and each thing done is one step of undo', { skip }, async () => {
  await click('chk1');
  const before = await text();
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await until(() => app.designer.selection()[0] === 'chk2', 'the copy');
  assert.match(await text(), /CheckBox chk2\n\s+Caption = "chk1"/);
  await page.keyboard.press('Delete');
  await until(() => app.designer.selection()[0] === 'colRight', 'the holder to be selected');
  assert.strictEqual(await text(), before);

  await click('chk1');
  await page.keyboard.press('Control+x');
  await until(() => !/chk1/.test(app.view.state.doc.toString()), 'the control to go');
  await page.keyboard.press('Control+z');
  await until((t) => app.view.state.doc.toString() === t, 'one undo to bring it back', before);
  assert.strictEqual(await page.evaluate(() => !!app.designer.rectOf('chk1')), true, 'and it is drawn again');
  await page.keyboard.press('Control+y');
  await until(() => !/chk1/.test(app.view.state.doc.toString()), 'redo');
  await page.keyboard.press('Control+z');
  await until((t) => app.view.state.doc.toString() === t, 'undo again', before);
});

test('renaming a control changes its uses, and a double click goes to its event procedure, written if it is not there', { skip }, async () => {
  await click('lstNotes');
  await page.fill('.ds-prop input[aria-label=Name]', 'lstAll');
  await page.keyboard.press('Enter');
  await until(() => app.designer.selection()[0] === 'lstAll', 'the new name');
  assert.match(await text(), /ListBox lstAll\n[\s\S]*lstAll\.AddItem txtNote\.Text/);
  assert.doesNotMatch(await text(), /lstNotes/);

  await click('lstAll');
  await page.keyboard.press('F2');
  await until(() => !!app.root.querySelector('.qp-box input'), 'the box for the name');
  await page.keyboard.type('txtNote');
  await page.keyboard.press('Enter');
  await until(() => /already used/.test((app.root.querySelector('.toast') || {}).textContent || ''), 'a name that is taken to be refused');

  const note = await place('txtNote');
  await page.mouse.dblclick(note.x, note.y);
  await until(() => /Private Sub txtNote_Change\(\)/.test(app.view.state.doc.toString()) && app.view.hasFocus, 'the procedure of the usual event');
  const add = await place('btnAdd');
  await page.mouse.dblclick(add.x, add.y);
  await until(() => /Sub btnAdd_Click/.test(app.view.state.doc.lineAt(app.view.state.selection.main.head).text), 'the procedure that was there');
  assert.strictEqual((await text()).split('btnAdd_Click').length, 2, 'not written twice');

  // Beside each event is the procedure that handles it, and nothing where there is none.
  await click('txtNote');
  const handlerOf = (name) => page.evaluate((event) => app.root.querySelector('.ds-handler[data-handler=' + event + ']').textContent, name);
  assert.strictEqual(await handlerOf('Change'), 'txtNote_Change');
  assert.strictEqual(await handlerOf('Enter'), '');
  await page.click('.ds-event[data-event=Enter]');
  await until(() => /Private Sub txtNote_Enter\(\)/.test(app.view.state.doc.toString()), 'an event of the list');
  await click('txtNote');
  await until(() => { const shown = app.root.querySelector('.ds-handler[data-handler=Enter]'); return shown && shown.textContent === 'txtNote_Enter'; }, 'the new procedure to be named beside its event');

  // A click on the name of the procedure goes to it too.
  await click('btnAdd');
  assert.strictEqual(await handlerOf('Click'), 'btnAdd_Click');
  await page.click('.ds-handler[data-handler=Click]');
  await until(() => /Sub btnAdd_Click/.test(app.view.state.doc.lineAt(app.view.state.selection.main.head).text), 'the procedure by its name in the list');
});

test('typing in the code is seen on the form, and a block that cannot be read keeps the form and says the line', { skip }, async () => {
  await page.evaluate(() => { const at = app.view.state.doc.toString().indexOf('"Note"'); app.view.dispatch({ changes: { from: at, to: at + 6, insert: '"Your note"' } }); });
  await until(() => app.root.querySelector('.ds-place [data-name=txtNote] label').textContent === 'Your note', 'the form to follow the code');

  await page.evaluate(() => { const at = app.view.state.doc.toString().indexOf('End Row'); app.view.dispatch({ changes: { from: at, to: at + 7, insert: 'End Ro' } }); });
  await until(() => /^Line \d+: Row rowMain has no End Row\.$/.test(app.root.querySelector('.ds-said').textContent), 'the mistake to be said');
  assert.strictEqual(await page.evaluate(() => !!app.root.querySelector('.ds-place [data-name=txtNote]')), true, 'the form stays as it was');
  const before = await text();
  await click('txtNote');
  await page.keyboard.press('Delete');
  await until(() => /^Line \d+: /.test((app.root.querySelector('.toast') || {}).textContent || ''), 'the change to be refused');
  assert.strictEqual(await text(), before);
  await page.evaluate(() => { const at = app.view.state.doc.toString().indexOf('End Ro\n'); app.view.dispatch({ changes: { from: at, to: at + 6, insert: 'End Row' } }); });
  await until(() => app.root.querySelector('.ds-said').textContent === '', 'the mistake to go');
});

test('the designer folds away and comes back, and is remembered', { skip }, async () => {
  await page.click('.ds-head button');
  assert.deepStrictEqual(await page.evaluate(() => [app.root.querySelector('#designer').hidden, app.root.querySelector('#design-open').hidden, app.root.querySelectorAll('.ds-tool').length]), [true, false, 0]);
  await until(() => !!app.store.session && app.store.session.designOpen === false, 'the fold to be kept for the next time');
  await page.click('#design-open');
  await until(() => !app.root.querySelector('#designer').hidden && !!app.root.querySelector('.ds-place .bs-form') && app.root.querySelectorAll('.ds-tool').length > 0, 'the form to come back');
  await until(() => app.store.session.designOpen === true, 'that to be kept too');
});

test('New Form and New Control write an empty block by a name that is asked for, and the designer shows it', { skip }, async () => {
  const answer = async (command, name) => {
    await page.evaluate((c) => { app.command(c); }, command);
    await until(() => !!app.root.querySelector('.qp-box input'), 'the box for the name');
    await page.keyboard.type(name);
    await page.keyboard.press('Enter');
  };
  await openFile('Main.bas');
  await answer('form.new', 'Orders');
  await until(() => !app.root.querySelector('#designer').hidden && !!app.root.querySelector('.ds-tree .row[data-name=Orders]'), 'the new form in the designer');
  assert.strictEqual(await text(), 'Option Explicit\n\nSub Main()\n    Debug.Print "hi"\nEnd Sub\n\nPage Orders\nEnd Page\n');

  // The empty form takes controls from the toolbox.
  await page.evaluate(() => app.command('view.form'));
  const form = await place('Orders');
  await drag(await tool('Button'), { x: form.rect.left + form.rect.width / 2, y: form.rect.top + form.rect.height / 2 });
  assert.deepStrictEqual(await between('Page Orders', 'End Page'), ['Button btn1', 'Caption = "btn1"', 'End Button']);

  await answer('control.new', 'Button');
  await until(() => /already used/.test((app.root.querySelector('.toast') || {}).textContent || ''), 'a name that is taken to be refused');
  await answer('control.new', 'PriceBox');
  await until(() => /\nControl PriceBox\nEnd Control\n$/.test(app.view.state.doc.toString()) && !!app.root.querySelector('.ds-tree .row[data-name=PriceBox]'), 'the new control, designed');

  // With no BASIC file on screen, the block gets a file of its own.
  await page.evaluate(async () => { for (const d of app.docs.slice()) { d.savedDoc = d === app.active ? app.view.state.doc : d.state.doc; await app.closeDoc(d); } });
  await answer('form.new', 'Alone');
  await until(() => !!app.active && app.view.state.doc.toString() === 'Option Explicit\n\nPage Alone\nEnd Page\n' && !!app.root.querySelector('.ds-tree .row[data-name=Alone]'), 'a new file with the form');
});
