'use strict';

/*
 * The grid (forms/grid.js): what it holds and what can be done to it, under Node with no
 * screen. What the user does is done here as the screen does it, by calls on the content.
 * Brought over from WebStarter's tests of its grid.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const F = require(path.join(__dirname, '..', 'forms.js'));
const BasicScript = require(path.join(__dirname, '..', 'index.js'));

function setup(properties) {
  const forms = F.create();
  const page = forms.controls.create('FormPage', 'Lab');
  const grid = page.Add('Grid', 'grd', properties);
  const log = [];
  ['Change', 'CellChanged', 'CurrentCellChanged'].forEach(function (event) {
    grid.on(event, function () { log.push(event + '(' + Array.prototype.slice.call(arguments).join(', ') + ')'); });
  });
  return { forms: forms, controls: forms.controls, page: page, grid: grid, content: grid._content, log: log };
}

function code(expected) {
  return function (error) {
    if (!(error instanceof F.Error) || error.code !== expected) {
      throw new Error('expected a forms error with code ' + expected + ', got: ' + (error && (error.code || error.name)) + ' - ' + (error && error.message));
    }
    return true;
  };
}

/** Lets the events of a change be raised: they come one cell after the other. */
async function settle(content) {
  await content.work;
  await new Promise(function (resolve) { setImmediate(resolve); });
}

/** What the user types into a cell on screen. */
function type(content, pos, col, text) {
  content.enter([{ pos: pos, column: content.visible()[col], text: text }]);
}

test('Grid: cells are read and assigned by row and column, counted from 1', function () {
  const { grid } = setup();
  assert.deepEqual([grid.RowCount, grid.ColumnCount, grid.Value, grid.CurrentRow, grid.CurrentColumn], [10, 5, '\n\n\n\n\n\n\n\n\n'.replace(/\n/g, '\t\t\t\t\n') + '\t\t\t\t', 1, 1]);
  const when = new Date(2026, 11, 27);
  grid.Cells.Set(1, 1, 'Nails');
  grid.Cells.Set(1, 2, 200);
  grid.Cells.Set(2, '3', when);
  grid.Cells.Set(2, 4, true);
  assert.deepEqual([grid.Cells.Get(1, 1), grid.Cells.Get(1, 2), grid.Cells.Get(2, 3), grid.Cells.Get(2, 4), grid.Cells.Get(3, 1)], ['Nails', 200, when, true, undefined]);
  grid.Cells.Set(1, 1, '');
  grid.Cells.Set(1, 2, null);
  assert.deepEqual([grid.Cells.Get(1, 1), grid.Cells.Get(1, 2)], [undefined, undefined], 'nothing assigned empties the cell');

  assert.throws(function () { grid.Cells.Get(11, 1); }, /grd: there is no row 11; it has 10\./);
  assert.throws(function () { grid.Cells.Get(0, 1); }, code('E_ARGUMENT'));
  assert.throws(function () { grid.Cells.Set(1, 6, 'x'); }, /grd: there is no column 6\. It has 5\./);
  assert.throws(function () { grid.Cells.Get(1, 'Qty'); }, /grd: there is no column "Qty"\. It has 5\./);
  assert.throws(function () { grid.Cells.Get(1); }, /grd: Cells needs a row and a column, as in Cells\(1, 1\)\./);
  assert.throws(function () { grid.Cells.Set(1, 1, { a: 1 }); }, /grd, column 1, cannot hold \{"a":1\}\./);
  assert.throws(function () { grid.Cells = 1; }, code('E_READ_ONLY'));
});

test('Grid: the counts of rows and columns, and what they refuse', function () {
  const { grid, content } = setup({ RowCount: 3, ColumnCount: 2, Headings: 'Item, Qty , Price' });
  assert.deepEqual([grid.RowCount, grid.ColumnCount], [3, 2]);
  assert.deepEqual(content.columns().map(function (column) { return column.Caption; }), ['Item', 'Qty']);
  grid.Cells.Set(3, 2, 'last');
  grid.ColumnCount = 3;
  grid.RowCount = 4;
  assert.deepEqual(content.columns().map(function (column) { return column.Caption; }), ['Item', 'Qty', 'Price'], 'a heading waits for its column');
  assert.equal(grid.Cells.Get(3, 2), 'last', 'more rows and columns leave what is there');
  grid.ColumnCount = 1;
  grid.ColumnCount = 2;
  assert.equal(grid.Cells.Get(3, 2), undefined, 'what was in a column that went is gone');
  grid.SelectCell(4, 2);
  grid.RowCount = 2;
  assert.deepEqual([grid.CurrentRow, grid.CurrentColumn], [2, 2], 'the current cell stays inside');
  grid.RowCount = 0;
  assert.deepEqual([grid.CurrentRow, grid.Value], [0, '']);
  grid.ColumnCount = 0;
  assert.equal(grid.CurrentColumn, 0);

  assert.throws(function () { grid.RowCount = -1; }, /grd: RowCount must be from 0 to 1000000\./);
  assert.throws(function () { grid.ColumnCount = 1001; }, /grd: ColumnCount must be from 0 to 1000\./);
  assert.throws(function () { grid.RowCount = 'many'; }, code('E_VALUE'));
});

test('Grid: Value is the whole content as text, there and back', function () {
  const { grid } = setup({ RowCount: 2, ColumnCount: 3 });
  grid.Cells.Set(1, 1, 'Nails');
  grid.Cells.Set(1, 2, 200);
  grid.Cells.Set(1, 3, '200');
  grid.Cells.Set(2, 1, 'two\nlines');
  grid.Cells.Set(2, 2, false);
  grid.Cells.Set(2, 3, new Date(2026, 0, 5));
  const text = grid.Value;
  assert.equal(text, 'Nails\t200\t"200"\n"two\nlines"\tFalse\t2026-01-05');

  grid.Clear();
  assert.deepEqual([grid.Value, grid.RowCount], ['\t\t\n\t\t', 2], 'Clear empties the cells and keeps the rows');
  grid.Value = text;
  assert.deepEqual([grid.Cells.Get(1, 1), grid.Cells.Get(1, 2), grid.Cells.Get(1, 3), grid.Cells.Get(2, 1), grid.Cells.Get(2, 2)], ['Nails', 200, '200', 'two\nlines', false]);
  assert.equal(grid.Cells.Get(2, 3).getTime(), new Date(2026, 0, 5).getTime());
  assert.equal(grid.Value, text);

  // The text says how many rows there are, and makes columns if it has more.
  grid.Value = 'a\tb\tc\td\r\n1\t2\r\n\r\nx\r\n';
  assert.deepEqual([grid.RowCount, grid.ColumnCount, grid.Cells.Get(2, 2), grid.Cells.Get(4, 1), grid.Cells.Get(1, 4)], [4, 4, 2, 'x', 'd']);
  grid.Value = '';
  assert.deepEqual([grid.RowCount, grid.ColumnCount], [4, 4], 'an empty text empties the cells');
  assert.equal(grid.Cells.Get(1, 1), undefined);
});

test('Grid: the current cell and the selected range', function () {
  const { grid, content, log } = setup({ RowCount: 4, ColumnCount: 3 });
  grid.SelectCell(2, 3);
  assert.deepEqual([grid.CurrentRow, grid.CurrentColumn, log], [2, 3, []], 'what a script selects raises nothing');
  grid.CurrentRow = 4;
  grid.CurrentColumn = 1;
  assert.deepEqual([grid.CurrentRow, grid.CurrentColumn], [4, 1]);
  assert.throws(function () { grid.SelectCell(5, 1); }, /there is no row 5/);
  assert.throws(function () { grid.CurrentColumn = 4; }, /there is no column 4/);

  // As the user moves: by the keys, and with Shift for a range.
  content.select(0, 0, false, true);
  content.select(2, 1, true, true);
  assert.deepEqual(content.range(), { top: 0, bottom: 2, left: 0, right: 1 });
  content.select(2, 1, true, true);
  assert.deepEqual(log, ['CurrentCellChanged(1, 1)', 'CurrentCellChanged(3, 2)'], 'only when it is another cell');
  content.select(99, 99, false, true);
  assert.deepEqual([grid.CurrentRow, grid.CurrentColumn], [4, 3], 'no further than the last cell');

  // Tab goes on to the next line at the end of one, and leaves the grid after the last cell.
  content.select(0, 2, false, false);
  assert.equal(content.step(1), true);
  assert.deepEqual([grid.CurrentRow, grid.CurrentColumn], [2, 1]);
  assert.equal(content.step(-1), true);
  assert.deepEqual([grid.CurrentRow, grid.CurrentColumn], [1, 3]);
  content.select(3, 2, false, false);
  assert.equal(content.step(1), false);
  content.select(0, 0, false, false);
  assert.equal(content.step(-1), false);
});

test('Grid: what the user types is a number, a date or True or False where it reads as one, and raises the events in order', async function () {
  const { grid, content, log } = setup({ RowCount: 3, ColumnCount: 3 });
  type(content, 0, 0, 'Nails');
  type(content, 0, 1, '200');
  type(content, 0, 2, ' 1.50 ');
  type(content, 1, 0, 'True');
  type(content, 1, 1, '2026-01-05');
  type(content, 1, 2, '007');
  await settle(content);
  assert.deepEqual([grid.Cells.Get(1, 1), grid.Cells.Get(1, 2), grid.Cells.Get(1, 3), grid.Cells.Get(2, 1), grid.Cells.Get(2, 3)], ['Nails', 200, ' 1.50 ', true, '007']);
  assert.equal(grid.Cells.Get(2, 2).getTime(), new Date(2026, 0, 5).getTime());
  // Change comes at once; what happened to each cell follows, one after the other.
  assert.deepEqual(log, ['Change()', 'Change()', 'Change()', 'Change()', 'Change()', 'Change()',
    'CellChanged(1, 1)', 'CellChanged(1, 2)', 'CellChanged(1, 3)', 'CellChanged(2, 1)', 'CellChanged(2, 2)', 'CellChanged(2, 3)']);
  assert.equal(grid.Modified, true);

  // What changes nothing raises nothing, and what a script assigns neither.
  log.length = 0;
  type(content, 0, 0, 'Nails');
  type(content, 0, 1, '200.0');
  type(content, 2, 2, '   ');
  grid.Cells.Set(3, 3, 'by script');
  await settle(content);
  assert.deepEqual(log, []);

  // A grid that is locked takes nothing from the user.
  grid.Locked = true;
  type(content, 2, 0, 'no');
  content.select(0, 0, false, false);
  content.empty();
  content.paste('x');
  await settle(content);
  assert.deepEqual([grid.Cells.Get(3, 1), grid.Cells.Get(1, 1), log], [undefined, 'Nails', []]);
});

test('Grid: a range is emptied, copied and pasted, and each thing done is taken back and done again', async function () {
  const { grid, content, log } = setup({ RowCount: 4, ColumnCount: 3 });
  grid.Value = 'a\t1\tx\nb\t2\ty\nc\t3\tz\n\t\t';
  content.select(0, 0, false, false);
  content.select(1, 1, true, false);
  assert.equal(content.copy(), 'a\t1\nb\t2');

  // Pasted from the top left of what is selected; what does not fit is left out.
  content.select(2, 1, false, false);
  content.paste('a\t1\nb\t2\r\n');
  await settle(content);
  assert.equal(grid.Value, 'a\t1\tx\nb\t2\ty\nc\ta\t1\n\tb\t2');
  assert.deepEqual(content.range(), { top: 2, bottom: 3, left: 1, right: 2 }, 'what was pasted is selected');
  assert.deepEqual(log, ['Change()', 'CellChanged(3, 2)', 'CellChanged(3, 3)', 'CellChanged(4, 2)', 'CellChanged(4, 3)']);

  // One value fills everything that is selected; in quotes it is text, whatever it looks like.
  content.select(0, 0, false, false);
  content.select(1, 0, true, false);
  content.paste('"7"');
  await settle(content);
  assert.deepEqual([grid.Cells.Get(1, 1), grid.Cells.Get(2, 1)], ['7', '7']);

  content.select(0, 1, false, false);
  content.select(1, 2, true, false);
  content.empty();
  await settle(content);
  assert.equal(grid.Value, '"7"\t\t\n"7"\t\t\nc\ta\t1\n\tb\t2');

  // Back, step by step, and forward again.
  log.length = 0;
  grid.Undo();
  assert.equal(grid.Value, '"7"\t1\tx\n"7"\t2\ty\nc\ta\t1\n\tb\t2');
  assert.deepEqual([grid.CurrentRow, grid.CurrentColumn], [1, 2], 'the current cell goes to what came back');
  grid.Undo();
  grid.Undo();
  assert.equal(grid.Value, 'a\t1\tx\nb\t2\ty\nc\t3\tz\n\t\t');
  grid.Undo();
  assert.equal(grid.Value, 'a\t1\tx\nb\t2\ty\nc\t3\tz\n\t\t', 'nothing more to take back');
  grid.Redo();
  grid.Redo();
  assert.equal(grid.Value, '"7"\t1\tx\n"7"\t2\ty\nc\ta\t1\n\tb\t2');
  await settle(content);
  assert.equal(log.filter(function (line) { return line === 'Change()'; }).length, 5, 'each step is a change');
  assert.equal(log.indexOf('CurrentCellChanged(1, 2)'), -1, 'going there is not the user going there');

  // A new change ends what could be done again; what a script sets for the whole ends both.
  type(content, 3, 0, 'new');
  grid.Redo();
  assert.equal(grid.Cells.Get(1, 2), 1);
  grid.Value = 'fresh';
  grid.Undo();
  assert.equal(grid.Cells.Get(1, 1), 'fresh');
});

test('Grid: a script refuses a cell in CellValidating, and Validate names the first that is wrong', async function () {
  const { grid, content, page } = setup({ RowCount: 3, ColumnCount: 2, Headings: 'Item, Qty' });
  const asked = [];
  grid.on('CellValidating', function (row, column) {
    asked.push(row + ',' + column);
    if (column === 2 && grid.Cells.Get(row, 2) < 0) grid.CellErrors.Set(row, 2, 'Not below zero.');
  });
  type(content, 1, 1, '-5');
  type(content, 0, 1, '5');
  await settle(content);
  assert.deepEqual(asked, ['2,2', '1,2']);
  assert.deepEqual([grid.CellErrors.Get(2, 2), grid.CellErrors.Get(1, 2), grid.Cells.Get(2, 2)], ['Not below zero.', '', -5]);
  assert.equal(grid.Error, '', 'nothing is said until the grid is checked');

  assert.equal(await grid.Validate(), false);
  assert.equal(grid.Error, 'Row 2, Qty: Not below zero.');
  assert.deepEqual([grid.CurrentRow, grid.CurrentColumn], [2, 2], 'the wrong cell is the current one');
  assert.equal(await page.Validate(), false, 'and the form is not in order');

  // Put right, the text under the grid follows.
  type(content, 1, 1, '5');
  await settle(content);
  assert.deepEqual([grid.CellErrors.Get(2, 2), grid.Error], ['', '']);
  assert.equal(await grid.Validate(), true);

  // A script marks a cell by itself too, and takes the mark away.
  grid.CellErrors.Set(3, 1, 'Missing.');
  assert.equal(grid.CellErrors.Get(3, 1), 'Missing.');
  grid.CellErrors.Set(3, 1, '');
  assert.equal(grid.CellErrors.Get(3, 1), '');

  // Required: a grid with nothing in it is empty.
  grid.Clear();
  grid.Required = true;
  assert.equal(await grid.Validate(), false);
  assert.equal(grid.Error, 'This is required.');
});

test('a Page block with a grid: a script reads and assigns cells in parentheses, and hears what the user changes', async function () {
  const printed = [];
  const forms = F.create();
  const runtime = forms.runtime({ host: { print: function (line) { printed.push(line); } } });
  runtime.load(BasicScript.compile([
    'Option Explicit',
    'Page Home',
    '    Grid grdSheet',
    '        RowCount = 3',
    '        ColumnCount = 4',
    '        Headings = "Item, Qty, Price, Sum"',
    '    End Grid',
    '',
    '    Sub Page_Load()',
    '        Dim row As Long',
    '        grdSheet.Cells(1, 1) = "Nails"',
    '        grdSheet.Cells(1, 2) = 200',
    '        grdSheet.Cells(1, 3) = 0.05',
    '        grdSheet.Cells(2, 1) = "Screws"',
    '        For row = 1 To 2',
    '            grdSheet.Cells(row, 4) = grdSheet.Cells(row, 2) * grdSheet.Cells(row, 3)',
    '        Next',
    '        Debug.Print grdSheet.Cells(1, 1) & " " & grdSheet.Cells(1, 4) & " " & IsEmpty(grdSheet.Cells(3, 1)) & " " & grdSheet.RowCount & "x" & grdSheet.ColumnCount',
    '        grdSheet.SelectCell 2, 2',
    '        Debug.Print grdSheet.CurrentRow & "," & grdSheet.CurrentColumn',
    '    End Sub',
    '',
    '    Sub grdSheet_CellChanged(row As Long, column As Variant)',
    '        Debug.Print "changed " & row & "," & column & " to " & grdSheet.Cells(row, column)',
    '    End Sub',
    '',
    '    Sub grdSheet_CellValidating(row As Long, column As Variant)',
    '        If column = 2 And grdSheet.Cells(row, 2) < 0 Then grdSheet.CellErrors(row, 2) = "Not below zero."',
    '    End Sub',
    '',
    '    Sub Whole()',
    '        Debug.Print grdSheet.CellErrors(2, 2) & "|" & Replace(Replace(grdSheet.Value, vbTab, ";"), vbLf, "/")',
    '        grdSheet.Cells(9, 1) = "nowhere"',
    '    End Sub',
    'End Page',
    'Public frm As Home',
    'Sub Main()',
    '    Set frm = New Home',
    '    frm.Show',
    'End Sub'
  ].join('\n'), { name: 'Home.bas' }));
  await runtime.run();
  await runtime.call('Main', []);
  const form = await runtime.getVariable('frm');
  const grid = runtime.hostObjectOf(form).grdSheet;
  type(grid._content, 1, 1, '-3');
  await settle(grid._content);
  await assert.rejects(function () { return runtime.invoke(form, 'Whole', []); }, /grdSheet: there is no row 9; it has 3\./);
  assert.deepEqual(printed, ['Nails 10 True 3x4', '2,2', 'changed 2,2 to -3', 'Not below zero.|Nails;200;0.05;10/Screws;-3;;0/;;;']);
});
