'use strict';

/*
 * The table (forms/grid.js): records in named columns, under Node with no screen. What the
 * user does is done here as the screen does it, by calls on the content.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const F = require(path.join(__dirname, '..', 'forms.js'));
const BasicScript = require(path.join(__dirname, '..', 'index.js'));

const ORDERS = [
  ['colItem', { Caption: 'Item', Required: true }],
  ['colQty', { Kind: 'Number', Min: 0 }],
  ['colPrice', { Kind: 'Money' }],
  ['colSum', { Kind: 'Money', Formula: 'colQty * colPrice', Total: 'Sum' }]
];

/** A table named "tbl" with the columns given, in a program with the source given. */
async function setup(columns, properties, source) {
  const forms = F.create();
  const runtime = forms.runtime({});
  runtime.load(BasicScript.compile(source || 'Option Explicit', { name: 'Program.bas' }));
  await runtime.run();
  const errors = [];
  forms.controls.on('error', function (error) { errors.push(error.message); });
  const page = forms.controls.create('FormPage', 'Lab');
  const table = page.Add('Table', 'tbl', properties);
  columns.forEach(function (column) { table.Add('TableColumn', column[0], column[1]); });
  const log = [];
  ['Change', 'CellChanged', 'CurrentCellChanged'].forEach(function (event) {
    table.on(event, function () { log.push(event + '(' + Array.prototype.slice.call(arguments).join(', ') + ')'); });
  });
  return { forms: forms, controls: forms.controls, page: page, table: table, content: table._content, log: log, errors: errors };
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

/** The cells of a column in the order on screen. */
function shown(content, name) {
  const slot = content.column(name)._slot;
  return content.shown().map(function (record) { return record.cells[slot]; });
}

test('Table: its columns are the TableColumns written inside it, named or numbered', async function () {
  const { table, page } = await setup(ORDERS);
  assert.deepEqual([table.ColumnCount, table.Headings, table.RowCount, table.Value], [4, 'Item, colQty, colPrice, colSum', 0, 'colItem\tcolQty\tcolPrice']);
  assert.throws(function () { table.ColumnCount = 3; }, code('E_READ_ONLY'));
  assert.throws(function () { table.Headings = 'a, b'; }, code('E_READ_ONLY'));
  assert.throws(function () { page.Add('TableColumn', 'colLoose'); }, /TableColumn "colLoose" belongs in a Table, not in FormPage "Lab"\./);
  assert.throws(function () { table.Add('Label', 'lbl'); }, /Table "tbl" can hold only TableColumn, not Label\./);

  table.AddRow('Nails', 200, 0.02);
  assert.deepEqual([table.RowCount, table.Cells.Get(1, 'colqty'), table.Cells.Get(1, 2), table.Cells.Get(1, '3'), table.Cells.Get(1, ' colItem ')], [1, 200, 200, 0.02, 'Nails']);
  assert.throws(function () { table.Cells.Get(1, 'colNope'); }, /tbl: there is no column .*colNope.* It has: colItem, colQty, colPrice, colSum\./);
  assert.throws(function () { table.Cells.Get(1); }, /tbl: Cells needs a row and a column, as in Cells\(1, "colItem"\)\./);
  assert.throws(function () { table.AddRow('a', 1, 2, 3); }, /tbl: AddRow was given 4 values, but there are only 3 columns to fill\./);
  assert.throws(function () { table.Cells.Set(1, 'colSum', 5); }, code('E_READ_ONLY'));

  table.RemoveRow(1);
  assert.equal(table.RowCount, 0);
  assert.throws(function () { table.RemoveRow(1); }, /tbl: there is no row 1; it has 0\./);
  table.RowCount = 3;
  assert.equal(table.RowCount, 3);
  table.Clear();
  assert.equal(table.RowCount, 0, 'Clear takes all records out');
});

test('Table: what a script assigns must be of the column\'s kind', async function () {
  const { table } = await setup([['colText', {}], ['colNum', { Kind: 'Number' }], ['colDate', { Kind: 'Date' }], ['colCheck', { Kind: 'Check' }]], { RowCount: 1 });
  const when = new Date(2026, 11, 27);
  table.Cells.Set(1, 'colText', 12);
  table.Cells.Set(1, 'colNum', '12.5');
  table.Cells.Set(1, 'colDate', when);
  table.Cells.Set(1, 'colCheck', 1);
  assert.deepEqual([table.Cells.Get(1, 1), table.Cells.Get(1, 2), table.Cells.Get(1, 3), table.Cells.Get(1, 4)], ['12', 12.5, when, true]);
  table.Cells.Set(1, 'colNum', true);
  assert.equal(table.Cells.Get(1, 'colNum'), -1);
  assert.throws(function () { table.Cells.Set(1, 'colNum', 'many'); }, /tbl\.colNum holds cells of the kind Number, and .*many.* cannot be one\./);
  assert.throws(function () { table.Cells.Set(1, 'colNum', when); }, /tbl\.colNum holds cells of the kind Number/);
  assert.throws(function () { table.Cells.Set(1, 'colDate', 5); }, /tbl\.colDate holds cells of the kind Date, and 5 cannot be one\./);
  assert.throws(function () { table.Cells.Set(1, 'colText', {}); }, /tbl\.colText cannot hold/);
});

test('Table: what the user types is read by the column\'s kind, and what is not of the kind is marked and kept', async function () {
  const columns = [['colText', {}], ['colNum', { Kind: 'Number' }], ['colDate', { Kind: 'Date' }], ['colCheck', { Kind: 'Check' }], ['colChoice', { Kind: 'Choice', Choices: 'Red, Green' }]];
  const { table, content } = await setup(columns, { RowCount: 1 });
  assert.deepEqual(content.column('colChoice').Choices, ['Red', 'Green']);

  type(content, 0, 0, ' 12 ');
  type(content, 0, 1, '1.50');
  type(content, 0, 2, '2026-12-27');
  type(content, 0, 3, 'yes');
  type(content, 0, 4, 'green');
  assert.deepEqual([table.Cells.Get(1, 1), table.Cells.Get(1, 2), table.Cells.Get(1, 3) instanceof Date, table.Cells.Get(1, 4), table.Cells.Get(1, 5)], [' 12 ', 1.5, true, true, 'Green']);
  type(content, 0, 3, 'no');
  assert.equal(table.Cells.Get(1, 'colCheck'), false);

  type(content, 0, 1, 'abc');
  type(content, 0, 2, 'soon');
  type(content, 0, 3, 'maybe');
  type(content, 0, 4, 'Blue');
  assert.deepEqual([table.Cells.Get(1, 2), table.Cells.Get(1, 3), table.Cells.Get(1, 4), table.Cells.Get(1, 5)], [undefined, undefined, undefined, 'Blue']);
  assert.deepEqual([table.CellErrors.Get(1, 2), table.CellErrors.Get(1, 3), table.CellErrors.Get(1, 4), table.CellErrors.Get(1, 5)],
    ['Enter a number.', 'Enter a date.', 'Enter True or False.', 'Choose one of: Red, Green.']);
  assert.equal(content.editText(content.rows[0], content.column('colNum')), 'abc', 'what was typed is kept');
  assert.equal(table.Value, 'colText\tcolNum\tcolDate\tcolCheck\tcolChoice\n 12 \tabc\tsoon\tmaybe\tBlue');
  await settle(content);
  assert.equal(await table.Validate(), false);
  assert.equal(table.Error, 'Row 1, colNum: Enter a number.');

  content.column('colChoice').Choices = ['Blue', 'Black'];
  assert.deepEqual(content.column('colChoice').Choices, ['Blue', 'Black'], 'a list is taken too');
});

test('Table: Required, Min, Max and Locked of a column', async function () {
  const { table, content } = await setup(ORDERS);
  table.AddRow('', -5, 1);
  assert.deepEqual([table.CellErrors.Get(1, 'colItem'), table.CellErrors.Get(1, 'colQty')], ['', 'This must be 0 or more.']);
  assert.equal(await table.Validate(), false);
  assert.equal(table.Error, 'Row 1, Item: This is required.', 'an empty cell that is required is found by Validate');
  table.Cells.Set(1, 'colItem', 'Nails');
  assert.equal(await table.Validate(), false);
  assert.equal(table.Error, 'Row 1, colQty: This must be 0 or more.');
  table.Cells.Set(1, 'colQty', 5);
  assert.equal(await table.Validate(), true);
  assert.equal(table.Error, '');

  type(content, 0, 0, '');
  assert.equal(table.CellErrors.Get(1, 'colItem'), 'This is required.', 'emptied by the user, it is marked at once');
  type(content, 0, 0, 'Nails');

  content.column('colPrice').Locked = true;
  type(content, 0, 2, '9');
  type(content, 0, 3, '9');
  assert.deepEqual([table.Cells.Get(1, 'colPrice'), await table.Cells.Get(1, 'colSum')], [1, 5], 'a locked column and one with a formula are not typed in');
  await settle(content);
});

test('Table: formulas are worked out by the program, one using another, and a row that fails is marked alone', async function () {
  const columns = [
    ['colA', { Kind: 'Number' }], ['colB', { Kind: 'Number' }],
    ['colMore', { Formula: 'Twice(colDiv) + 1' }], ['colDiv', { Formula: 'colA / colB' }], ['colText', { Formula: '"n=" & colA' }]
  ];
  const { table, content, errors } = await setup(columns, {}, 'Public Function Twice(n)\nTwice = n * 2\nEnd Function');
  table.AddRow(6, 3);
  table.AddRow(1, 0);
  assert.deepEqual([await table.Cells.Get(1, 'colDiv'), await table.Cells.Get(1, 'colMore'), await table.Cells.Get(1, 'colText')], [2, 5, 'n=6']);
  assert.equal(await table.Cells.Get(2, 'colDiv'), undefined);
  assert.match(await table.CellErrors.Get(2, 'colDiv'), /zero/i);
  assert.equal(content.shownText(content.rows[1], content.column('colDiv')), '#Error');
  assert.equal(await table.Cells.Get(2, 'colMore'), 1, 'a cell that failed counts as empty for what uses it');

  table.Cells.Set(2, 'colB', 4);
  assert.deepEqual([await table.Cells.Get(2, 'colDiv'), await table.CellErrors.Get(2, 'colDiv'), await table.Cells.Get(2, 'colMore')], [0.25, '', 1.5]);
  assert.equal(table.Value, 'colA\tcolB\n6\t3\n1\t4', 'Value leaves out the columns with a formula');
  assert.deepEqual(errors, [], 'a row that fails is no error of the program');
});

test('Table: a formula that cannot be used is reported once, and its cells show #Error', async function () {
  const round = await setup([['colX', { Formula: 'colY + 1' }], ['colY', { Formula: 'colX + 1' }]]);
  round.table.AddRow();
  round.table.AddRow();
  assert.equal(await round.table.Cells.Get(1, 'colX'), undefined);
  assert.equal(round.content.shownText(round.content.rows[0], round.content.column('colX')), '#Error');
  assert.deepEqual(Array.from(new Set(round.errors)), ['tbl: the formulas of colX, colY need each other, so they cannot be worked out.']);

  const own = await setup([['colZ', { Formula: 'colZ * 2' }]]);
  own.table.AddRow();
  await own.table.TotalOf('colZ');
  assert.deepEqual(own.errors, ['tbl: the formula of colZ uses its own column, so they cannot be worked out.']);

  const bad = await setup([['colA', { Kind: 'Number' }], ['colBad', { Formula: 'colA +* 2' }]]);
  bad.table.AddRow(1);
  bad.table.AddRow(2);
  assert.equal(await bad.table.Cells.Get(2, 'colBad'), undefined);
  assert.equal(bad.errors.length, 1);
  assert.match(bad.errors[0], /^tbl\.colBad: The formula "colA \+\* 2" cannot be used: /);

  // Controls with no Runtime behind them.
  const forms = F.create();
  const said = [];
  forms.controls.on('error', function (error) { said.push(error.message); });
  const table = forms.controls.create('FormPage', 'Lab').Add('Table', 'tbl');
  table.Add('TableColumn', 'colA', { Formula: '1 + 1' });
  table.AddRow();
  await table.Cells.Get(1, 'colA');
  assert.equal(said.length, 1);
  assert.match(said[0], /^tbl\.colA: A formula is worked out by the Runtime of the program/);
});

test('Table: the total of a column, as its Total says', async function () {
  const { table, content } = await setup([['colN', { Kind: 'Number' }]].concat(ORDERS), { RowCount: 4 });
  const column = content.column('colN');
  table.Cells.Set(1, 'colN', 0.1);
  table.Cells.Set(2, 'colN', 0.2);
  type(content, 3, 0, 'x');
  assert.equal(await table.TotalOf('colN'), 0.3, 'the sum when Total is empty; a marked cell and an empty one do not count');
  const totals = {};
  for (const kind of ['Sum', 'Average', 'Count', 'Min', 'Max']) {
    column.Total = kind;
    totals[kind] = await table.TotalOf(1);
  }
  assert.deepEqual(totals, { Sum: 0.3, Average: 0.15, Count: 2, Min: 0.1, Max: 0.2 });
  assert.throws(function () { column.Total = 'Median'; }, code('E_VALUE'));

  table.Cells.Set(1, 'colQty', 200);
  table.Cells.Set(1, 'colPrice', 0.02);
  table.Cells.Set(2, 'colQty', 1);
  table.Cells.Set(2, 'colPrice', 12.5);
  assert.equal(await table.TotalOf('colSum'), 16.5, 'the total of a column with a formula waits for it');
  assert.equal(content.shownText(content.rows[0], content.column('colSum')), '4.00', 'money has two decimals');
  content.column('colSum').NumberFormat = '0.0';
  assert.equal(content.shownText(content.rows[0], content.column('colSum')), '4.0', 'NumberFormat is a pattern of Format');
  await settle(content);
});

test('Table: sorting changes the order on screen, not the row numbers', async function () {
  const { table, content } = await setup([['colName', {}], ['colN', { Kind: 'Number' }]]);
  table.AddRow('pear', 2);
  table.AddRow('apple', 10);
  table.AddRow('fig');
  table.SelectCell(1, 'colN');
  table.SortBy('colN');
  assert.deepEqual(shown(content, 'colName'), ['pear', 'apple', 'fig']);
  table.SortBy('colN', true);
  assert.deepEqual(shown(content, 'colName'), ['apple', 'pear', 'fig'], 'empty cells are last either way');
  table.SortBy('colName');
  assert.deepEqual(shown(content, 'colName'), ['apple', 'fig', 'pear']);
  assert.deepEqual([table.Cells.Get(1, 'colName'), table.CurrentRow, table.CurrentColumn, content.at.pos], ['pear', 1, 'colN', 2], 'the current cell goes with its record');
  table.SortBy('');
  assert.deepEqual(shown(content, 'colName'), ['pear', 'apple', 'fig']);

  // A click on a heading: up, down, not at all.
  const column = content.column('colName');
  content.sortNext(column);
  assert.deepEqual(shown(content, 'colName'), ['apple', 'fig', 'pear']);
  content.sortNext(column);
  assert.deepEqual(shown(content, 'colName'), ['pear', 'fig', 'apple']);
  content.sortNext(column);
  assert.deepEqual([shown(content, 'colName'), content.sorted], [['pear', 'apple', 'fig'], null]);
});

test('Table: the user adds records in the empty row and removes the selected ones, and takes both back', async function () {
  const { table, content, log } = await setup(ORDERS, { AllowAddRows: true });
  assert.deepEqual([table.RowCount, content.lines()], [0, 1]);
  type(content, 0, 0, 'Nails');
  await settle(content);
  assert.deepEqual([table.RowCount, content.lines(), table.Cells.Get(1, 'colItem')], [1, 2, 'Nails']);
  assert.deepEqual(log, ['Change()', 'CellChanged(1, colItem)']);

  table.SelectCell(2, 'colItem');
  assert.equal(table.CurrentRow, 2, 'the empty row can be selected');
  content.paste('Screws\t5\t1\nBolts\t2\t3');
  await settle(content);
  assert.deepEqual([table.RowCount, table.Cells.Get(3, 'colItem'), await table.TotalOf('colSum')], [3, 'Bolts', 11]);
  table.Undo();
  assert.equal(table.RowCount, 1);
  table.Redo();
  assert.equal(table.RowCount, 3);

  content.select(0, 0);
  content.select(1, 0, true);
  content.deleteRows();
  assert.equal(table.RowCount, 3, 'not without AllowDeleteRows');
  table.AllowDeleteRows = true;
  content.deleteRows();
  assert.deepEqual([table.RowCount, table.Cells.Get(1, 'colItem')], [1, 'Bolts']);
  table.Undo();
  assert.deepEqual([table.Cells.Get(1, 'colItem'), table.Cells.Get(2, 'colItem'), table.Cells.Get(3, 'colItem')], ['Nails', 'Screws', 'Bolts']);
  table.Redo();
  assert.equal(table.RowCount, 1);

  table.Locked = true;
  assert.equal(content.lines(), 1, 'a locked table has no empty row');
  await settle(content);
});

test('Table: Value has the names of the columns as its first line', async function () {
  const { table } = await setup(ORDERS);
  table.AddRow('Nails', 200, 0.02);
  assert.equal(table.Value, 'colItem\tcolQty\tcolPrice\nNails\t200\t0.02');
  table.Value = 'colPrice\tCOLITEM\tnope\n3\tBolts\tx\n\t12\t';
  assert.deepEqual([table.RowCount, table.Cells.Get(1, 'colItem'), table.Cells.Get(1, 'colPrice'), table.Cells.Get(2, 'colItem'), table.Cells.Get(2, 'colPrice')],
    [2, 'Bolts', 3, '12', undefined]);
  assert.equal(await table.Cells.Get(1, 'colSum'), 0);
  assert.throws(function () { table.Value = 'what\never'; }, /tbl: the first line of Value must hold the names of the columns; none of them was found\./);
  table.Value = '';
  assert.equal(table.RowCount, 0);
});

test('a Page block with a table: columns are written inside it, and a script adds records and reads totals', async function () {
  const printed = [];
  const forms = F.create();
  const runtime = forms.runtime({ host: { print: function (line) { printed.push(line); } } });
  runtime.load(BasicScript.compile([
    'Option Explicit',
    'Page Orders',
    '    Table tblOrders',
    '        AllowAddRows = True',
    '        TableColumn colItem',
    '            Caption = "Item"',
    '            Required = True',
    '        End TableColumn',
    '        TableColumn colQty',
    '            Kind = "Number"',
    '            Min = 0',
    '        End TableColumn',
    '        TableColumn colPrice',
    '            Kind = "Money"',
    '        End TableColumn',
    '        TableColumn colSum',
    '            Kind = "Money"',
    '            Formula = "colQty * colPrice"',
    '            Total = "Sum"',
    '        End TableColumn',
    '    End Table',
    '',
    '    Sub Page_Load()',
    '        tblOrders.AddRow "Nails", 200, 0.02',
    '        tblOrders.AddRow "Hammer", 1, 12.5',
    '        Debug.Print tblOrders.TotalOf("colSum") & " " & tblOrders.Cells(1, "colSum") & " " & tblOrders.RowCount & " " & tblOrders.Headings',
    '        tblOrders.SortBy "colItem"',
    '        colQty.Caption = "Qty"',
    '        Debug.Print tblOrders.Headings',
    '    End Sub',
    '',
    '    Sub tblOrders_CellChanged(row As Long, column As Variant)',
    '        Debug.Print "changed " & row & "," & column & " sum " & tblOrders.Cells(row, "colSum")',
    '    End Sub',
    '',
    '    Sub Wrong()',
    '        tblOrders.Cells(1, "colSum") = 5',
    '    End Sub',
    'End Page',
    'Public frm As Orders',
    'Sub Main()',
    '    Set frm = New Orders',
    '    frm.Show',
    'End Sub'
  ].join('\n'), { name: 'Orders.bas' }));
  await runtime.run();
  await runtime.call('Main', []);
  const form = await runtime.getVariable('frm');
  const table = runtime.hostObjectOf(form).tblOrders;
  // Page_Load waits for the formulas, so it is not finished when Show returns.
  while (printed.length < 2) await settle(table._content);
  type(table._content, 0, 1, '2');
  await settle(table._content);
  await assert.rejects(function () { return runtime.invoke(form, 'Wrong', []); }, /tblOrders\.colSum has a formula, so its cells cannot be assigned to\./);
  assert.deepEqual(printed, ['16.5 4 2 Item, colQty, colPrice, colSum', 'Item, Qty, colPrice, colSum', 'changed 2,colQty sum 25']);
});
