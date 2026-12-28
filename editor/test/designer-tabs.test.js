'use strict';

/*
 * Tabs, split panes, the tree, the grid, the table and the property grid in the form designer and in a program that runs, in a real window. Needs a
 * display, as designer.test.js does; without one the tests are skipped.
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
  '    Grid grdSheet',
  '        RowCount = 2',
  '        ColumnCount = 2',
  '    End Grid',
  '    Tabs tabsMain',
  '        Tab tabNotes',
  '            Caption = "Notes"',
  '            TextBox txtNote',
  '            End TextBox',
  '        End Tab',
  '        Tab tabLog',
  '            Caption = "Log"',
  '            Label lblLog',
  '                Caption = "the log"',
  '            End Label',
  '        End Tab',
  '    End Tabs',
  '    SplitPane splMain',
  '        Height = 120',
  '        Label lblLeft',
  '            Caption = "left"',
  '        End Label',
  '    End SplitPane',
  '    PropertyGrid prgBox',
  '    End PropertyGrid',
  '    Tree treFiles',
  '        Items = Array("pages/about.html", "readme.txt")',
  '    End Tree',
  '',
  '    Sub Page_Load()',
  '        Set prgBox.Target = txtNote',
  '    End Sub',
  '',
  '    Sub prgBox_PropertyChanged(name As String, value)',
  '        Debug.Print name & " is now " & value',
  '    End Sub',
  '',
  '    Sub treFiles_ItemSelected(path As String)',
  '        Debug.Print "item " & path',
  '    End Sub',
  '',
  '    Sub grdSheet_CellChanged(row As Long, column As Variant)',
  '        Debug.Print "cell " & row & "," & column & " = " & grdSheet.Cells(row, column) * 2',
  '    End Sub',
  '',
  '    Sub tabsMain_TabChanged()',
  '        Debug.Print "front " & tabsMain.Current',
  '    End Sub',
  'End Page',
  ''
].join('\n');

const MAIN = 'Option Explicit\n\nSub Main()\n    Dim frm As Home\n    Set frm = New Home\n    frm.Show\nEnd Sub\n';

let app;
let page;
let folder;
let userData;

test.before(async () => {
  if (skip) return;
  require('../tools/build.js');
  const { _electron } = require('playwright-core');
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-tabs-'));
  userData = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-tabs-data-'));
  fs.writeFileSync(path.join(folder, 'Home.bas'), HOME);
  fs.writeFileSync(path.join(folder, 'Main.bas'), MAIN);
  app = await _electron.launch({ executablePath: require('electron'), args: [ROOT, '--no-sandbox', '--disable-gpu', '--user-data-dir=' + userData] });
  page = await app.firstWindow();
  for (let i = 0; i < 100 && !(await page.evaluate(() => !!(window.app && window.app.program && window.app.docs))); i++) await page.waitForTimeout(100);
  await page.evaluate((f) => app.openFolder(f), folder);
  await page.evaluate((file) => app.openPath(file), path.join(folder, 'Home.bas'));
  // Room for the form, and the side view with the toolbox, the controls and the properties.
  await page.evaluate(() => { app.root.querySelector('#designer').style.width = '640px'; });
  for (let i = 0; i < 60 && !(await page.evaluate(() => !!app.root.querySelector('.ds-place .bs-form'))); i++) await page.waitForTimeout(100);
  await page.evaluate(() => app.command('view.form'));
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

const text = () => page.evaluate(() => app.view.state.doc.toString());
/** The lines of the text between two marks, the marks left out. */
const between = async (from, to) => (await text()).split(from)[1].split(to)[0].split('\n').map((line) => line.trim()).filter(Boolean);
const selection = () => page.evaluate(() => app.designer.selection());
/** Whether a control of the drawn form is to be seen: one in a tab behind the others is not. */
const seen = (name) => page.evaluate((n) => {
  const node = app.root.querySelector('.ds-place [data-name=' + n + ']');
  return !!node && getComputedStyle(node).visibility === 'visible';
}, name);
/** A point inside something of the drawn form that a selector finds. */
const pointOf = (selector) => page.evaluate((s) => {
  const node = app.root.querySelector('.ds-place ' + s);
  node.scrollIntoView({ block: 'nearest' });
  const box = node.getBoundingClientRect();
  return { x: box.left + Math.min(12, box.width / 2), y: box.top + box.height / 2, box: { left: box.left, top: box.top, width: box.width, height: box.height } };
}, selector);
/** A point on a tool of the toolbox, brought into view first. */
const tool = (type) => page.evaluate((t) => {
  const node = app.root.querySelector('.ds-tool[data-type=' + t + ']');
  node.scrollIntoView({ block: 'nearest' });
  const box = node.getBoundingClientRect();
  return { x: box.left + 10, y: box.top + box.height / 2 };
}, type);
const twice = (type) => page.evaluate((t) => app.root.querySelector('.ds-tool[data-type=' + t + ']').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })), type);

async function drag(from, to) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.waitForTimeout(60);
  await page.mouse.up();
  await page.waitForTimeout(150);
}

test('the designer shows the tab in front; a caption or a control chosen brings its tab forward, and the text stays as it is', { skip }, async () => {
  await until(() => !!app.root.querySelector('.ds-place [data-name=tabsMain]'), 'the form to be drawn');
  const tools = await page.evaluate(() => Array.from(app.root.querySelectorAll('.ds-tool')).map((t) => t.dataset.type));
  ['Tabs', 'Tab', 'SplitPane'].forEach((type) => assert.ok(tools.includes(type), type + ' is in the toolbox'));
  assert.deepStrictEqual([await seen('txtNote'), await seen('lblLog')], [true, false]);

  const before = await text();
  const caption = await pointOf('[data-tab=tabLog]');
  await page.mouse.click(caption.x, caption.y);
  await until(() => app.designer.selection()[0] === 'tabLog', 'the tab to be selected');
  assert.deepStrictEqual([await seen('txtNote'), await seen('lblLog')], [false, true]);

  // A control behind is not under the mouse: a click where the two sheets lie selects what is seen.
  const sheet = await pointOf('[data-name=lblLog]');
  await page.mouse.click(sheet.x, sheet.y);
  await until(() => app.designer.selection()[0] === 'lblLog', 'the label in front to be selected');

  // Chosen in the list of controls, a control in a tab behind comes forward with its tab.
  await page.click('.ds-tree .row[data-name=txtNote]');
  await until(() => app.designer.selection()[0] === 'txtNote', 'the text box to be selected');
  assert.deepStrictEqual([await seen('txtNote'), await seen('lblLog')], [true, false]);
  assert.strictEqual(await text(), before, 'which tab is in front here is not written');
});

test('controls go into the tab in front, a Tab only into Tabs, and a split pane takes two', { skip }, async () => {
  const note = await pointOf('[data-name=txtNote]');
  await drag(await tool('Button'), { x: note.x, y: note.box.top + note.box.height - 3 });
  assert.deepStrictEqual(await between('Tab tabNotes', 'End Tab'), ['Caption = "Notes"', 'TextBox txtNote', 'End TextBox', 'Button btn1', 'Caption = "btn1"', 'End Button']);

  // A new tab, by a double click with the tabs selected: it is in front, and stays there when the form is drawn again.
  await page.click('.ds-tree .row[data-name=tabsMain]');
  await twice('Tab');
  await until(() => app.designer.selection()[0] === 'tab1', 'the new tab');
  assert.deepStrictEqual(await between('End Label\n        End Tab', 'End Tabs'), ['Tab tab1', 'End Tab']);
  assert.strictEqual(await seen('tab1'), true);
  await twice('Label');
  await until(() => app.designer.selection()[0] === 'lbl1', 'a label in the new tab');
  assert.deepStrictEqual(await between('Tab tab1', 'End Tab'), ['Label lbl1', 'Caption = "lbl1"', 'End Label']);
  assert.deepStrictEqual([await seen('lbl1'), await seen('txtNote')], [true, false]);

  // A Tab is refused everywhere but in Tabs, and anything but a Tab is refused by Tabs itself.
  const kept = await text();
  const left = await pointOf('[data-name=lblLeft]');
  await drag(await tool('Tab'), { x: left.x, y: left.y });
  assert.strictEqual(await text(), kept, 'a tab let go over a split pane goes nowhere');
  await page.click('.ds-tree .row[data-name=tabsMain]');
  await twice('Button');
  await until(() => app.designer.selection()[0] === 'btn2', 'the button');
  assert.deepStrictEqual(await between('End Tabs', 'SplitPane splMain'), ['Button btn2', 'Caption = "btn2"', 'End Button'], 'after the tabs, not in them');

  // The second control of a split pane, and no third.
  // The button above moved the split pane down: where its label is now.
  const pane = await pointOf('[data-name=lblLeft]');
  await drag(await tool('CheckBox'), { x: pane.box.left + pane.box.width - 4, y: pane.y });
  assert.deepStrictEqual(await between('SplitPane splMain', 'End SplitPane'), ['Height = 120', 'Label lblLeft', 'Caption = "left"', 'End Label', 'CheckBox chk1', 'Caption = "chk1"', 'End CheckBox']);
  await page.click('.ds-tree .row[data-name=splMain]');
  await twice('Alert');
  await until(() => app.designer.selection()[0] === 'alt1', 'the alert');
  assert.deepStrictEqual((await between('End SplitPane', 'Sub tabsMain_TabChanged')).slice(0, 1), ['Alert alt1'], 'after the split pane, which is full');

  // Position is set in the list of properties, and drawn.
  await page.click('.ds-tree .row[data-name=splMain]');
  await page.fill('.ds-prop[data-property=Position] input', '30%');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  assert.deepStrictEqual((await between('SplitPane splMain', 'Label lblLeft')), ['Height = 120', 'Position = "30%"']);
  const sizes = await page.evaluate(() => {
    const width = (name) => app.root.querySelector('.ds-place [data-name=' + name + ']').getBoundingClientRect().width;
    return Math.round(width('lblLeft') / width('splMain') * 100);
  });
  assert.strictEqual(sizes, 30);
});

test('a tree comes from the toolbox, and its items are set in the list of properties and drawn', { skip }, async () => {
  const items = () => page.evaluate(() => Array.from(app.root.querySelectorAll('.ds-place [data-name=tre1] .bs-tree-text')).map((n) => n.textContent));
  await page.click('.ds-tree .row[data-name=treFiles]');
  assert.strictEqual(await page.inputValue('.ds-prop[data-property=Items] input'), 'pages/about.html, readme.txt');
  await twice('Tree');
  await until(() => app.designer.selection()[0] === 'tre1', 'the new tree');
  assert.deepStrictEqual(await between('End Tree\n    Tree tre1', 'Sub Page_Load'), ['End Tree'], 'a new tree has no items');
  await page.fill('.ds-prop[data-property=Items] input', 'docs/guide.md, docs/api.md, notes.txt');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  assert.deepStrictEqual(await between('Tree tre1', 'End Tree'), ['Items = Array("docs/guide.md", "docs/api.md", "notes.txt")']);
  assert.deepStrictEqual(await items(), ['docs', 'notes.txt']);
});

test('a grid comes from the toolbox, and its rows, columns and headings are set in the list of properties and drawn', { skip }, async () => {
  const drawn = () => page.evaluate(() => {
    const grid = app.root.querySelector('.ds-place [data-name=grd1]');
    const heads = Array.from(grid.querySelectorAll('.bs-grid-head .bs-grid-cell')).map((n) => n.textContent).join(',');
    return heads + ' ' + grid.querySelectorAll('.bs-grid-body .bs-grid-line').length;
  });
  await page.click('.ds-tree .row[data-name=grdSheet]');
  await twice('Grid');
  await until(() => app.designer.selection()[0] === 'grd1', 'the new grid');
  assert.deepStrictEqual(await between('End Grid\n    Grid grd1', 'Tabs tabsMain'), ['End Grid'], 'a new grid is as a grid is: ten rows of five');
  await until(() => { const g = app.root.querySelector('.ds-place [data-name=grd1]'); return !!g && g.querySelectorAll('.bs-grid-body .bs-grid-line').length === 10; }, 'the grid to be drawn');
  await page.fill('.ds-prop[data-property=RowCount] input', '3');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  await page.fill('.ds-prop[data-property=Headings] input', 'Item, Qty');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  assert.deepStrictEqual(await between('Grid grd1', 'End Grid'), ['RowCount = 3', 'Headings = "Item, Qty"']);
  await until(() => { const g = app.root.querySelector('.ds-place [data-name=grd1]'); return !!g && g.querySelectorAll('.bs-grid-body .bs-grid-line').length === 3; }, 'three rows to be drawn');
  assert.strictEqual(await drawn(), 'Item,Qty,,, 3');
  const listed = await page.evaluate(() => Array.from(app.root.querySelectorAll('.ds-prop')).map((p) => p.dataset.property));
  assert.ok(!listed.includes('Cells') && !listed.includes('CellErrors'), 'what is reached by place is not a property to set');
});

test('a table comes from the toolbox, its columns go into it, and a heading stands for its column', { skip }, async () => {
  const heads = () => page.evaluate(() => {
    const table = app.root.querySelector('.ds-place [data-name=tbl1]');
    return Array.from(table.querySelectorAll('.bs-grid-head .bs-grid-cell')).map((n) => n.textContent).join(',');
  });
  const choose = async (property, value) => {
    await page.selectOption('.ds-prop[data-property=' + property + '] select', value);
    await page.waitForTimeout(150);
  };
  const fill = async (property, value) => {
    await page.fill('.ds-prop[data-property=' + property + '] input', value);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
  };
  await page.click('.ds-tree .row[data-name=grd1]');
  await twice('Table');
  await until(() => app.designer.selection()[0] === 'tbl1', 'the new table');
  assert.deepStrictEqual(await between('End Grid\n    Table tbl1', 'Tabs tabsMain'), ['End Table'], 'a new table has no columns');
  await until(() => { const t = app.root.querySelector('.ds-place [data-name=tbl1] .bs-grid-head'); return !!t && t.textContent === 'No columns'; }, 'the table to say that it has no columns');
  await page.click('.ds-prop[data-property=AllowAddRows] input');
  await page.waitForTimeout(150);

  // Columns go into the table that is selected.
  await twice('TableColumn');
  await until(() => app.designer.selection()[0] === 'col1', 'the first column');
  await page.click('.ds-tree .row[data-name=tbl1]');
  await twice('TableColumn');
  await until(() => app.designer.selection()[0] === 'col2', 'the second column');
  assert.deepStrictEqual(await between('Table tbl1', 'End Table\n'), ['AllowAddRows = True', 'TableColumn col1', 'Caption = "col1"', 'End TableColumn', 'TableColumn col2', 'Caption = "col2"', 'End TableColumn']);
  await until(() => !!app.root.querySelector('.ds-place [data-name=col2]'), 'the headings to be drawn');
  assert.strictEqual(await heads(), 'col1,col2');

  // A click on a heading selects its column, and its properties are set in the list and drawn.
  const first = await pointOf('[data-name=col1]');
  await page.mouse.click(first.x, first.y);
  await until(() => app.designer.selection()[0] === 'col1', 'the column under the mouse to be selected');
  const second = await pointOf('[data-name=col2]');
  await page.mouse.click(second.x, second.y);
  await until(() => app.designer.selection()[0] === 'col2', 'the other column to be selected');
  await fill('Caption', 'Qty');
  await choose('Kind', 'Number');
  await page.click('.ds-tree .row[data-name=tbl1]');
  await twice('TableColumn');
  await until(() => app.designer.selection()[0] === 'col3', 'the third column');
  await fill('Formula', 'col2 * 2');
  await choose('Total', 'Sum');
  assert.deepStrictEqual(await between('TableColumn col2', 'End Table\n'), ['Caption = "Qty"', 'Kind = "Number"', 'End TableColumn', 'TableColumn col3', 'Caption = "col3"', 'Formula = "col2 * 2"', 'Total = "Sum"', 'End TableColumn']);
  await until(() => !!app.root.querySelector('.ds-place [data-name=tbl1] .bs-grid-foot:not(.bs-grid-none)'), 'the line of totals to be drawn');
  assert.strictEqual(await heads(), 'col1,Qty,col3');

  // A column let go on a heading goes in front of that column; anywhere but in a table it goes nowhere.
  const qty = await pointOf('[data-name=col2]');
  await drag(await tool('TableColumn'), { x: qty.box.left + 6, y: qty.y });
  assert.deepStrictEqual(await between('TableColumn col1', 'TableColumn col2'), ['Caption = "col1"', 'End TableColumn', 'TableColumn col4', 'Caption = "col4"', 'End TableColumn']);
  const kept = await text();
  const left = await pointOf('[data-name=lblLeft]');
  await drag(await tool('TableColumn'), { x: left.x, y: left.y });
  assert.strictEqual(await text(), kept, 'a column let go over a split pane goes nowhere');
});

test('a property grid comes from the toolbox, and is drawn empty: its target is given by a script that runs', { skip }, async () => {
  await page.click('.ds-tree .row[data-name=prgBox]');
  await twice('PropertyGrid');
  await until(() => app.designer.selection()[0] === 'prg1', 'the new property grid');
  assert.deepStrictEqual(await between('End PropertyGrid\n    PropertyGrid prg1', 'Tree treFiles'), ['End PropertyGrid']);
  await until(() => { const g = app.root.querySelector('.ds-place [data-name=prg1] .bs-properties-list'); return !!g && g.textContent === 'No properties'; }, 'the property grid to be drawn empty');
  const listed = await page.evaluate(() => Array.from(app.root.querySelectorAll('.ds-prop')).map((p) => p.dataset.property));
  assert.ok(listed.includes('Visible') && !listed.includes('Target'), 'an object is no value to write in a block');
});

test('a program with tabs, a split pane and a tree runs: a caption chosen raises TabChanged, an item ItemSelected', { skip }, async () => {
  await page.evaluate(() => { app.command('run.start'); });
  let form = null;
  for (let i = 0; i < 80 && !form; i++) {
    for (const each of app.windows()) {
      if (each.url() === 'about:blank' && !each.isClosed() && await each.title().catch(() => '') === 'Notes') form = each;
    }
    if (!form) await page.waitForTimeout(100);
  }
  assert.ok(form, 'the form has a window');
  await form.click('[data-tab=tabLog] .bs-tab-button');
  await until(() => app.views.output.element.innerText.includes('front tabLog'), 'the event procedure to print');
  const drawn = await form.evaluate(() => [
    getComputedStyle(document.querySelector('[data-name=lblLog]')).visibility,
    getComputedStyle(document.querySelector('[data-name=txtNote]')).visibility,
    !!document.querySelector('[data-name=splMain] .bs-split-divider')
  ]);
  assert.deepStrictEqual(drawn, ['visible', 'hidden', true]);
  await form.click('[data-name=treFiles] [data-path="readme.txt"]');
  await until(() => app.views.output.element.innerText.includes('item readme.txt'), 'the tree\'s event procedure to print');
  // The grid: a cell typed into raises CellChanged, and the script reads the cell.
  await form.click('[data-name=grdSheet] [data-pos="1"][data-col="1"]');
  await form.keyboard.type('21');
  await form.keyboard.press('Enter');
  await until(() => app.views.output.element.innerText.includes('cell 2,2 = 42'), 'the grid\'s event procedure to print');
  // The table: what is typed in its empty row becomes a record, and the formula and the total are worked out.
  await form.click('[data-name=tbl1] [data-pos="0"][data-col="2"]');
  await form.keyboard.type('21');
  await form.keyboard.press('Enter');
  for (let i = 0; i < 60; i++) {
    const sum = await form.evaluate(() => document.querySelector('[data-name=tbl1] [data-pos="0"][data-col="3"] .bs-grid-text').textContent);
    if (sum === '42') break;
    await page.waitForTimeout(100);
  }
  const worked = await form.evaluate(() => [
    document.querySelector('[data-name=tbl1] [data-pos="0"][data-col="3"] .bs-grid-text').textContent,
    document.querySelector('[data-name=tbl1] .bs-grid-foot').textContent,
    document.querySelectorAll('[data-name=tbl1] .bs-grid-body .bs-grid-line').length
  ]);
  assert.deepStrictEqual(worked, ['42', '42', 2]);
  // The property grid: what is typed in a line of it the text box has, and PropertyChanged is raised.
  await form.fill('[data-name=prgBox] [data-property=Label] input', 'Note');
  await form.keyboard.press('Enter');
  await until(() => app.views.output.element.innerText.includes('Label is now Note'), 'the property grid\'s event procedure to print');
  assert.strictEqual(await form.evaluate(() => document.querySelector('[data-name=txtNote] label').textContent), 'Note');
  await page.evaluate(() => { app.command('run.stop'); });
  await until(() => !app.running, 'the program to stop');
});
