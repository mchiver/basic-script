'use strict';

/* Forms as the Studio knows them: the default palette of the forms runtime, alone and beside a host's definitions. */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { ROOT, loadLanguageService, loadModule } = require('./helpers.js');

const B = loadLanguageService();
const { Program } = loadModule('program');
const { normalize } = loadModule('host-api');

const FORM = [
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
  '    Public Saves As Long',
  '    Saves = 2',
  '    Row rowTop',
  '        Column colLeft',
  '            Width = 4',
  '            Button btnSave',
  '                Caption = "Save"',
  '                Style = "OUTLINE-DANGER"',
  '            End Button',
  '            ',
  '        End Column',
  '        ',
  '    End Row',
  '    Layout layMain',
  '        Columns = "200, *"',
  '        AddressBox addrHome',
  '            Cell = "B1"',
  '        End AddressBox',
  '    End Layout',
  '',
  '    Sub btnSave_Click()',
  '        Saves = Saves + 1',
  '        btnSave.Caption = "Saved " & Saves',
  '        btnSave.',
  '    End Sub',
  '',
  '    Sub Page_Load()',
  '        Title = addrHome.Name',
  '    End Sub',
  'End Page',
  ''
].join('\n');

/** The form without the line that is only there to be completed. */
const WHOLE = FORM.replace('        btnSave.\n', '');

/** The labels offered just after the first place a text is found. */
function offered(program, key, text, after) {
  const found = program.project.complete(key, text.indexOf(after) + after.length);
  return found ? found.items : [];
}

function labels(items) {
  return items.map((item) => item.label);
}

test('the Studio knows the default palette with no application connected', () => {
  const program = new Program(B);
  const names = program.project.world.types.filter((type) => type.kind === 'control').map((type) => type.name);
  assert.deepStrictEqual(names, ['FormPage', 'Panel', 'Row', 'Column', 'Composite', 'Layout', 'Tabs', 'Tab', 'SplitPane', 'Label', 'TextBox', 'NumberBox', 'DateBox', 'Button', 'CheckBox', 'ComboBox', 'ListBox', 'Tree', 'Alert', 'PropertyGrid', 'Grid', 'Table', 'TableColumn']);
  assert.deepStrictEqual(program.project.world.designers, { Page: 'FormPage', Control: 'Composite' });
});

test('the cells of a grid are read and assigned in parentheses without a mistake being marked', () => {
  const program = new Program(B);
  program.set('Home.bas', [
    'Option Explicit',
    'Page Home',
    '    Grid grdSheet',
    '        RowCount = 3',
    '    End Grid',
    '',
    '    Sub Page_Load()',
    '        Dim half As Variant',
    '        grdSheet.Cells(1, 1) = "Nails"',
    '        half = grdSheet.Cells(1, 2) / 2',
    '        grdSheet.CellErrors(1, 2) = "Too many."',
    '        grdSheet.SelectCell 1, 2',
    '        grdSheet.Wrong = 1',
    '    End Sub',
    '',
    '    Sub grdSheet_CellChanged(row As Long, column As Variant)',
    '    End Sub',
    'End Page',
    ''
  ].join('\n'));
  assert.deepStrictEqual(program.mistakes('Home.bas').map((mistake) => mistake.line + ': ' + mistake.message), ['13: Grid has no member "Wrong".']);
});

test('a file with a Page block and a Control block has no problems, alone and linked', () => {
  const program = new Program(B);
  program.set('Home.bas', WHOLE);
  assert.deepStrictEqual(program.mistakes('Home.bas'), []);
  assert.deepStrictEqual(program.check(), []);
  assert.deepStrictEqual(program.mistakes('Home.bas'), []);
});

test('inside a block, completion offers its properties and the controls that fit there', () => {
  const program = new Program(B);
  program.set('Home.bas', FORM);
  const inColumn = labels(offered(program, 'Home.bas', FORM, 'End Button\n            '));
  ['Width', 'Visible', 'Button', 'TextBox', 'Row', 'AddressBox', 'End Column'].forEach((name) => assert.ok(inColumn.includes(name), name + ' in a Column'));
  assert.ok(!inColumn.includes('Column'), 'a Column goes in a Row only');
  assert.ok(!inColumn.includes('FormPage'), 'a form goes in nothing');
  const inRow = labels(offered(program, 'Home.bas', FORM, 'End Column\n        '));
  assert.ok(inRow.includes('Column'));
  const inButton = labels(offered(program, 'Home.bas', FORM, 'Caption = "Save"\n                '));
  assert.ok(inButton.includes('Caption') && inButton.includes('Style') && inButton.includes('End Button'));
  assert.ok(!inButton.includes('Label'), 'a Button holds nothing');
  assert.ok(!inButton.includes('Name'), 'what cannot be set is not offered');
  assert.deepStrictEqual(labels(offered(program, 'Home.bas', FORM, 'Style = ')).slice(0, 2), ['"primary"', '"secondary"']);
});

test('after the name of a control, completion offers its members, with their help', () => {
  const program = new Program(B);
  program.set('Home.bas', FORM);
  const items = offered(program, 'Home.bas', FORM, '        btnSave.');
  ['Caption', 'Style', 'Enabled', 'Visible', 'SetFocus', 'Name'].forEach((name) => assert.ok(labels(items).includes(name), name));
  assert.ok(!labels(items).includes('Click'), 'an event is not a member to write');
  const hover = program.project.hover('Home.bas', FORM.indexOf('Caption = "Save"') + 2);
  assert.strictEqual(hover.title, 'Property Caption As String  (Button)');
  assert.strictEqual(hover.description, 'The text on the button.');
  const events = program.project.objects('Home.bas').find((object) => object.label === 'btnSave').items.map((item) => item.name);
  assert.deepStrictEqual(events, ['Click', 'DblClick', 'GotFocus', 'LostFocus', 'KeyDown']);
});

test('a property that does not exist, and a value that is none of the choices, are problems', () => {
  const program = new Program(B);
  const text = WHOLE
    .replace('Title = "Notes"', 'Tittle = "Notes"')
    .replace('Caption = "Save"', 'Colour = "red"')
    .replace('"OUTLINE-DANGER"', '"purple"')
    .replace('Cell = "B1"', 'Sell = "B1"')
    .replace('btnSave.Caption = "Saved "', 'btnSave.Capton = "Saved "');
  program.set('Home.bas', text);
  const found = program.mistakes('Home.bas').map((m) => m.line + ' ' + text.slice(m.from, m.to) + ': ' + m.message.slice(0, 40));
  assert.deepStrictEqual(found, [
    '10 Tittle: Home has no member "Tittle".',
    '17 Colour: Button has no member "Colour".',
    '18 "purple": Style must be one of primary, secondary,',
    '27 Sell: AddressBox has no member "Sell".',
    '33 Capton: Button has no member "Capton".'
  ]);
});

test('with an application connected, the palette is still known beside what the application hands over', () => {
  const program = new Program(B);
  const read = normalize(JSON.stringify({
    globals: [{ name: 'Plan', type: 'PlanInfo' }],
    types: [
      { name: 'PlanInfo', members: [{ name: 'Title', type: 'String' }] },
      { name: 'Alert', description: 'The application\'s own.', members: [{ name: 'Ring', kind: 'method' }] }
    ]
  }));
  assert.deepStrictEqual(read.problems, []);
  program.setWorld(read.world);
  const text = WHOLE.replace('Title = addrHome.Name', 'Title = Plan.Title & Plan.Nope');
  program.set('Home.bas', text);
  assert.deepStrictEqual(program.check(), []);
  assert.deepStrictEqual(program.mistakes('Home.bas').map((m) => m.message), ['PlanInfo has no member "Nope".']);
  const alerts = program.project.world.types.filter((type) => type.name === 'Alert');
  assert.deepStrictEqual(alerts.map((type) => type.description), ['The application\'s own.'], 'where both name a type, the application\'s word stands');

  program.setWorld({ designers: {}, types: [], globals: [] });      // the application is gone
  program.set('Home.bas', WHOLE);
  assert.deepStrictEqual(program.check(), []);
  assert.deepStrictEqual(program.mistakes('Home.bas'), []);
});

test('the Studio\'s page and the library for a web page load the forms runtime after the engine', () => {
  ['renderer', 'web'].forEach((folder) => {
    assert.ok(fs.existsSync(path.join(ROOT, folder, 'dist', 'forms.js')), folder + '/dist/forms.js is built');
    const page = fs.readFileSync(path.join(ROOT, folder, 'index.html'), 'utf8');
    const engine = page.indexOf('dist/engine.js');
    const forms = page.indexOf('dist/forms.js');
    assert.ok(engine >= 0 && forms > engine && forms < page.indexOf('dist/lang.js'), folder + '/index.html');
  });
});
